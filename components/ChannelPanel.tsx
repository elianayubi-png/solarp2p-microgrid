"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AnchorProvider, BN, BorshAccountsCoder, Program } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import {
  IDL,
  LAMPORTS_PER_SOL,
  PRICE_LAMPORTS_PER_KWH,
  PROGRAM_ID,
  SELLER,
  channelPda,
  explorerTxUrl,
} from "@/lib/solana";
import { plural } from "@/lib/text";

// El botón de Phantom solo se dibuja en el navegador (evita el error de "hydration")
const WalletMultiButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  { ssr: false }
);

/** Recorre el error y sus causas internas (Phantom, Anchor, Solana) para mostrar el detalle real. */
function describeError(e: unknown): { hint: string | null; detail: string } {
  const parts: string[] = [];
  const logs: string[] = [];
  let cur: unknown = e;
  for (let i = 0; i < 5 && cur; i++) {
    const err = cur as {
      name?: string;
      message?: string;
      code?: number | string;
      logs?: string[];
      error?: unknown;
      cause?: unknown;
      originalError?: unknown;
    };
    const piece = [err.name, err.code !== undefined ? `código ${err.code}` : null, err.message]
      .filter(Boolean)
      .join(": ");
    if (piece && !parts.includes(piece)) parts.push(piece);
    if (Array.isArray(err.logs)) logs.push(...err.logs);
    cur = err.error ?? err.cause ?? err.originalError;
  }
  const detail = [parts.join(" → ") || String(e), logs.length ? `Logs: ${logs.slice(-4).join(" | ")}` : ""]
    .filter(Boolean)
    .join(" · ");

  const t = detail.toLowerCase();
  const hint = t.includes("reject")
    ? "Se rechazó la transacción en Phantom."
    : t.includes("no record of a prior credit") || t.includes("insufficient")
      ? "La wallet no tiene SOL suficiente en devnet. Revisa que Phantom esté en Devnet (no Testnet) y que tenga saldo."
      : t.includes("already in use")
        ? "El canal ya existe. Recarga la página."
        : t.includes("blockhash")
          ? "La red tardó demasiado en confirmar. Recarga la página e intenta otra vez."
          : t.includes("unexpected error")
            ? "Phantom no dio más detalle. Revisa que esté en Devnet (no Testnet), quita el sitio de las apps conectadas en Phantom y vuelve a conectar."
            : null;
  return { hint, detail };
}

type ChannelInfo = {
  availableSol: number;
  totalWh: number;
  settlements: number;
  meterAuthority: string;
};

// Panel de la Casa Vecina: la wallet conectada en Phantom abre su canal, deposita y puede retirar.
export function ChannelPanel() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const [channel, setChannel] = useState<ChannelInfo | null | undefined>(undefined);
  const [walletSol, setWalletSol] = useState<number | null>(null);
  const [meterKey, setMeterKey] = useState<string | null>(null);
  const [depositSol, setDepositSol] = useState("0.1");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tx?: string; error?: boolean; detail?: string } | null>(
    null
  );

  const buyer = wallet?.publicKey ?? null;
  const isSeller = buyer?.equals(SELLER) ?? false;

  const refresh = useCallback(async () => {
    if (!buyer) {
      setChannel(undefined);
      setWalletSol(null);
      return;
    }
    try {
      setWalletSol((await connection.getBalance(buyer)) / LAMPORTS_PER_SOL);
      const info = await connection.getAccountInfo(channelPda(buyer));
      if (!info) {
        setChannel(null);
        return;
      }
      const data = new BorshAccountsCoder(IDL).decode("MeterChannel", info.data);
      const rentMin = await connection.getMinimumBalanceForRentExemption(info.data.length);
      setChannel({
        availableSol: Math.max(0, info.lamports - rentMin) / LAMPORTS_PER_SOL,
        totalWh: Number(data.totalWh.toString()),
        settlements: Number(data.settlementCount.toString()),
        meterAuthority: (data.meterAuthority as PublicKey).toBase58(),
      });
    } catch (e) {
      setMessage({ text: `No se pudo leer el canal: ${(e as Error).message}`, error: true });
    }
  }, [connection, buyer]);

  useEffect(() => {
    void refresh();
    const id = setInterval(refresh, 15000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    fetch("/api/meter")
      .then((r) => r.json())
      .then((d) => (d.ok ? setMeterKey(d.publicKey) : setMessage({ text: d.error, error: true })))
      .catch(() => setMessage({ text: "No se pudo obtener la llave del medidor", error: true }));
  }, []);

  function program() {
    if (!wallet) throw new Error("Conecta Phantom primero");
    return new Program(IDL, PROGRAM_ID, new AnchorProvider(connection, wallet, { commitment: "confirmed" }));
  }

  async function run(label: string, action: () => Promise<string>) {
    setBusy(true);
    setMessage({ text: `${label}… aprueba en Phantom` });
    try {
      const tx = await action();
      setMessage({ text: `${label}: listo`, tx });
      await refresh();
    } catch (e) {
      console.error(`[SolarP2P] ${label} falló:`, e);
      const { hint, detail } = describeError(e);
      setMessage({ text: `${label} falló.${hint ? ` ${hint}` : ""}`, error: true, detail });
      // A veces la transacción entra aunque Phantom reporte error: se vuelve a leer el canal
      void refresh();
    } finally {
      setBusy(false);
    }
  }

  const createChannel = () =>
    run("Crear canal", () =>
      program()
        .methods.initializeChannel(new BN(PRICE_LAMPORTS_PER_KWH), new PublicKey(meterKey!))
        .accounts({
          channel: channelPda(buyer!),
          buyer: buyer!,
          seller: SELLER,
          systemProgram: SystemProgram.programId,
        })
        .rpc()
    );

  const depositAmount = Number(depositSol);
  const depositValid = Number.isFinite(depositAmount) && depositAmount >= 0.01 && depositAmount <= 2;

  const deposit = () =>
    run(`Depositar ${depositAmount} SOL`, () =>
      program()
        .methods.deposit(new BN(Math.round(depositAmount * LAMPORTS_PER_SOL)))
        .accounts({ channel: channelPda(buyer!), buyer: buyer!, systemProgram: SystemProgram.programId })
        .rpc()
    );

  const withdraw = () =>
    run("Retirar saldo", () =>
      program().methods.withdraw().accounts({ channel: channelPda(buyer!), buyer: buyer! }).rpc()
    );

  const meterMismatch = channel && meterKey && channel.meterAuthority !== meterKey;

  return (
    <section
      className="rounded-xl border border-slate-200 bg-white p-4 text-sm"
      style={{ borderTopWidth: 4, borderTopColor: "#257de0" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Tu depósito como Casa Vecina</h2>
          <p className="text-xs text-slate-500">
            Conecta tu Phantom en la red de prueba (devnet). Tu wallet será la Casa Vecina y pagará a la Casa Solar.
          </p>
        </div>
        <WalletMultiButton />
      </div>

      {!buyer && <p className="mt-3">Conecta Phantom para crear tu canal y pagar la energía que recibes.</p>}

      {isSeller && (
        <p className="mt-3 text-amber-700">
          Esta wallet es la Casa Solar (quien recibe los pagos). Para probar como Casa Vecina, conecta otra cuenta.
        </p>
      )}

      {buyer && !isSeller && (
        <>
          <div className="mt-3 space-y-1">
            {walletSol !== null && (
              <p>
                Saldo de tu wallet: <b>{walletSol.toFixed(4)} SOL</b>
                {walletSol < 0.05 && (
                  <span className="text-amber-700"> · pide SOL de prueba en un faucet de devnet</span>
                )}
              </p>
            )}
            {channel === undefined && <p>Leyendo tu canal…</p>}
            {channel === null && <p>Todavía no tienes canal. Créalo y luego deposita.</p>}
            {channel && (
              <>
                <p>
                  Saldo disponible para pagar: <b>{channel.availableSol.toFixed(4)} SOL</b>
                </p>
                <p>
                  Tu histórico guardado en Solana: <b>{(channel.totalWh / 1000).toFixed(3)} kWh</b> en{" "}
                  <b>{plural(channel.settlements, "pago", "pagos")}</b>
                </p>
                <p className="text-xs text-slate-500">
                  Lo registra el contrato desde que creaste el canal y nadie puede editarlo ni borrarlo. Los
                  indicadores de arriba suman los pagos de todas las casas guardados en la base de datos.
                </p>
              </>
            )}
            {meterMismatch && (
              <p className="text-red-600">Este canal se creó con otra llave del medidor; los pagos van a fallar.</p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={createChannel}
              disabled={busy || channel !== null || !meterKey}
              className="rounded bg-black px-3 py-2 text-white disabled:opacity-40"
            >
              Crear canal
            </button>
            <input
              type="number"
              min={0.01}
              max={2}
              step={0.01}
              value={depositSol}
              onChange={(e) => setDepositSol(e.target.value)}
              className="w-20 rounded border border-slate-300 px-2 py-2"
              aria-label="Monto a depositar en SOL"
            />
            <button
              onClick={deposit}
              disabled={busy || !channel || !depositValid}
              className="rounded bg-black px-3 py-2 text-white disabled:opacity-40"
            >
              Depositar SOL
            </button>
            <button
              onClick={withdraw}
              disabled={busy || !channel || channel.availableSol <= 0}
              className="rounded border border-slate-300 px-3 py-2 disabled:opacity-40"
            >
              Retirar saldo
            </button>
          </div>
          {!depositValid && <p className="mt-1 text-xs text-red-600">El depósito debe estar entre 0.01 y 2 SOL.</p>}
        </>
      )}

      {message && (
        <p className={`mt-3 ${message.error ? "text-red-600" : "text-green-700"}`}>
          {message.text}{" "}
          {message.tx && (
            <a className="underline" href={explorerTxUrl(message.tx)} target="_blank" rel="noreferrer">
              ver en el explorador
            </a>
          )}
          {message.detail && (
            <span className="mt-1 block break-all text-xs text-slate-500">Detalle técnico: {message.detail}</span>
          )}
        </p>
      )}
    </section>
  );
}