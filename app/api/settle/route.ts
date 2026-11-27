import { NextResponse } from "next/server";
import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import { Connection, Transaction, VersionedTransaction } from "@solana/web3.js";
import { getMeterKeypair } from "@/lib/meter";
import { supabase } from "@/lib/supabase";
import { PARAMS, round } from "@/lib/simulation";
import {
  BUYER,
  IDL,
  LAMPORTS_PER_SOL,
  PROGRAM_ID,
  RPC_URL,
  SELLER,
  channelPda,
  lamportsForWh,
} from "@/lib/solana";

// El medidor firma la liquidación en Solana y la registra en Supabase.
export async function POST(request: Request) {
  let energyKwh: number;
  try {
    energyKwh = Number((await request.json()).energyKwh);
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }
  if (!Number.isFinite(energyKwh) || energyKwh <= 0 || energyKwh > 50) {
    return NextResponse.json({ ok: false, error: "energyKwh fuera de rango" }, { status: 400 });
  }

  const energyWh = Math.round(energyKwh * 1000);
  if (energyWh <= 0) {
    return NextResponse.json({ ok: false, error: "Energía demasiado pequeña" }, { status: 400 });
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
      .accounts({ channel: channelPda(), seller: SELLER, meterAuthority: meter.publicKey })
      .rpc();
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    const friendly = msg.includes("InsufficientDeposit")
      ? "El depósito del canal no alcanza. La Casa Vecina debe depositar más SOL."
      : msg.includes("AccountNotInitialized") || msg.includes("3012")
        ? "El canal todavía no existe. Créalo desde Phantom con la Casa Vecina."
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
    buyer_wallet: BUYER.toBase58(),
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