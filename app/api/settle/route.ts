import { NextResponse } from "next/server";
import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import { Connection, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { getMeterKeypair } from "@/lib/meter";
import { supabase } from "@/lib/supabase";
import { PARAMS, round } from "@/lib/simulation";
import { SOLAR_DATA } from "@/lib/solarData";
import { checkDemoPin, pinErrorMessage } from "@/lib/pin";
import {
  IDL,
  LAMPORTS_PER_SOL,
  PROGRAM_ID,
  RPC_URL,
  SELLER,
  channelPda,
  lamportsForWh,
} from "@/lib/solana";

// Límites físicos del sistema simulado
const MAX_IRRADIANCE = Math.max(...SOLAR_DATA.map((d) => d.irradiance)); // 718.4 W/m²
const P_CASA_MIN_KW = 0.3; // mínimo del slider "Consumo Casa Solar"
const P2P_MAX_KW = PARAMS.P_NOM_KWP * (MAX_IRRADIANCE / PARAMS.G_STC) * PARAMS.PR - P_CASA_MIN_KW; // ≈ 1.6 kW
const MIN_SECONDS_BETWEEN_PAYMENTS = 6; // en uso normal llegan cada ~10 s
const TICK_MARGIN = 2; // ticks extra: devnet puede tardar en confirmar el pago anterior

// El medidor firma la liquidación en Solana y la registra en Supabase.
export async function POST(request: Request) {
  let energyKwh: number;
  let pin: unknown;
  let buyer: PublicKey;
  try {
    const body = await request.json();
    energyKwh = Number(body.energyKwh);
    pin = body.pin;
    buyer = new PublicKey(String(body.buyer)); // la Casa Vecina = la wallet conectada en Phantom
  } catch {
    return NextResponse.json({ ok: false, error: "Datos inválidos o falta la wallet de la Casa Vecina" }, { status: 400 });
  }

  // 1) Solo el operador del demo (quien conoce el PIN) puede reportar energía para pagar
  const pinResult = checkDemoPin(pin);
  if (pinResult !== "ok") {
    return NextResponse.json({ ok: false, error: pinErrorMessage(pinResult) }, { status: 401 });
  }

  if (!Number.isFinite(energyKwh) || energyKwh <= 0 || energyKwh > 50) {
    return NextResponse.json({ ok: false, error: "energyKwh fuera de rango" }, { status: 400 });
  }

  const energyWh = Math.round(energyKwh * 1000);
  if (energyWh <= 0) {
    return NextResponse.json({ ok: false, error: "Energía demasiado pequeña" }, { status: 400 });
  }

  // --- Protección: rechazar pagos demasiado seguidos o con energía físicamente imposible ---
  const { data: ultimo, error: lastError } = await supabase
    .from("transactions")
    .select("created_at")
    .eq("buyer_wallet", buyer.toBase58()) // límites por cada Casa Vecina
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) {
    // Si no se puede verificar, no se firma (más seguro que pagar a ciegas)
    return NextResponse.json({ ok: false, error: "No se pudo verificar el último pago" }, { status: 503 });
  }

  const dtS = ultimo ? (Date.now() - new Date(ultimo.created_at).getTime()) / 1000 : 60;
  if (dtS < MIN_SECONDS_BETWEEN_PAYMENTS) {
    return NextResponse.json(
      { ok: false, error: `Pago demasiado seguido (${dtS.toFixed(1)} s desde el anterior). Se reintentará.` },
      { status: 429 }
    );
  }

  const ticks = Math.max(1, Math.ceil(dtS / (PARAMS.TICK_MS / 1000))) + TICK_MARGIN;
  const eMaxKwh = P2P_MAX_KW * PARAMS.TICK_HOURS * ticks;
  if (energyWh / 1000 > eMaxKwh) {
    return NextResponse.json(
      {
        ok: false,
        error: `Energía mayor a la posible: ${(energyWh / 1000).toFixed(3)} kWh en ${dtS.toFixed(0)} s (máximo ${eMaxKwh.toFixed(3)}). Se reintentará.`,
      },
      { status: 422 }
    );
  }

  let txHash: string;
  try {
    const meter = getMeterKeypair();
    const conn = new Connection(RPC_URL, "confirmed");
    const wallet = {
      publicKey: meter.publicKey,
      async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
        if (tx instanceof VersionedTransaction) tx.sign([meter]);
        else tx.partialSign(meter);
        return tx;
      },
      async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
        for (const tx of txs) {
          if (tx instanceof VersionedTransaction) tx.sign([meter]);
          else tx.partialSign(meter);
        }
        return txs;
      },
    };
    const provider = new AnchorProvider(conn, wallet, { commitment: "confirmed" });
    const program = new Program(IDL, PROGRAM_ID, provider);

    txHash = await program.methods
      .settleEnergy(new BN(energyWh))
      .accounts({ channel: channelPda(buyer), seller: SELLER, meterAuthority: meter.publicKey })
      .rpc();
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    const friendly = msg.includes("InsufficientDeposit")
      ? "El depósito del canal no alcanza. La Casa Vecina debe depositar más SOL."
      : msg.includes("AccountNotInitialized") || msg.includes("3012")
        ? "Tu wallet todavía no tiene canal. Créalo y deposita en el panel de Phantom."
        : msg;
    return NextResponse.json({ ok: false, error: friendly }, { status: 500 });
  }

  // El pago ya ocurrió en Solana: se calcula igual que el contrato y se guarda en Supabase
  const kwh = energyWh / 1000;
  const amountLamports = lamportsForWh(energyWh);
  const row = {
    energy_kwh: round(kwh, 4),
    amount_usd: round(kwh * PARAMS.T_P2P, 4),
    amount_sol: round(amountLamports / LAMPORTS_PER_SOL, 6),
    neighbor_savings_usd: round(kwh * (PARAMS.T_RED - PARAMS.T_P2P), 4),
    co2_saved_kg: round(kwh * PARAMS.CO2_KG_PER_KWH, 4),
    seller_wallet: SELLER.toBase58(),
    buyer_wallet: buyer.toBase58(),
    tx_hash: txHash,
  };
  const { error } = await supabase.from("transactions").insert(row);

  return NextResponse.json({
    ok: true,
    txHash,
    energyKwh: kwh,
    amountLamports,
    dbError: error?.message ?? null,
  });
}