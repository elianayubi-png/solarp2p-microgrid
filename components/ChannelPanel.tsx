"use client";

import { useCallback, useEffect, useState } from "react";
import { AnchorProvider, BN, BorshAccountsCoder, Program } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import dynamic from "next/dynamic";
import {
  BUYER,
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

type ChannelInfo = {
  availableSol: number;
  totalWh: number;
  settlements: number;
  meterAuthority: string;
};

const DEPOSIT_SOL = 0.5;

// Panel de la Casa Vecina: conectar Phantom, crear el canal y depositar.
export function ChannelPanel() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const [channel, setChannel] = useState<ChannelInfo | null | undefined>(undefined);
  const [meterKey, setMeterKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tx?: string; error?: boolean } | null>(null);

  const isBuyer = wallet?.publicKey.equals(BUYER) ?? false;

  const refresh = useCallback(async () => {
    try {
      const info = await connection.getAccountInfo(channelPda());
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
  }, [connection]);

  useEffect(() => {
    void refresh();
    fetch("/api/meter")
      .then((r) => r.json())
      .then((d) => (d.ok ? setMeterKey(d.publicKey) : setMessage({ text: d.error, error: true })))
      .catch(() => setMessage({ text: "No se pudo obtener la llave del medidor", error: true }));
    const id = setInterval(refresh, 15000);
    return () => clearInterval(id);
  }, [refresh]);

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
      setMessage({ text: `${label} falló: ${(e as Error).message}`, error: true });
    } finally {
      setBusy(false);
    }
  }

  const createChannel = () =>
    run("Crear canal", () =>
      program()
        .methods.initializeChannel(new BN(PRICE_LAMPORTS_PER_KWH), new PublicKey(meterKey!))
        .accounts({
          channel: channelPda(),
          buyer: wallet!.publicKey,
          seller: SELLER,
          systemProgram: SystemProgram.programId,
        })
        .rpc()
    );

  const deposit = () =>
    run(`Depositar ${DEPOSIT_SOL} SOL`, () =>
      program()
        .methods.deposit(new BN(Math.round(DEPOSIT_SOL * LAMPORTS_PER_SOL)))
        .accounts({ channel: channelPda(), buyer: wallet!.publicKey, systemProgram: SystemProgram.programId })
        .rpc()
    );

  const meterMismatch = channel && meterKey && channel.meterAuthority !== meterKey;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Depósito de la Casa Vecina en Solana</h2>
        <WalletMultiButton />
      </div>

      {wallet && !isBuyer && (
        <p className="mt-2 text-amber-700">
          La wallet conectada no es la Casa Vecina. Cambia de cuenta en Phantom a la que termina en{" "}
          {BUYER.toBase58().slice(-6)}.
        </p>
      )}

      <div className="mt-3">
        {channel === undefined && <p>Leyendo el canal…</p>}
        {channel === null && <p>El canal todavía no existe.</p>}
        {channel && (
          <div className="space-y-1">
            <p>
              Saldo disponible para pagar: <b>{channel.availableSol.toFixed(4)} SOL</b>
            </p>
            <p>
              Histórico guardado en Solana: <b>{(channel.totalWh / 1000).toFixed(3)} kWh</b> en{" "}
              <b>{plural(channel.settlements, "pago", "pagos")}</b>
            </p>
            <p className="text-xs text-slate-500">
              Lo registra el contrato desde que se creó el canal y nadie puede editarlo ni borrarlo. Los indicadores de
              arriba muestran lo guardado en la base de datos.
            </p>
          </div>
        )}
        {meterMismatch && (
          <p className="mt-1 text-red-600">
            Este canal se creó con otra llave del medidor; los pagos van a fallar.
          </p>
        )}
      </div>

      <div className="mt-3 flex gap-3">
        <button
          onClick={createChannel}
          disabled={busy || !isBuyer || channel !== null || !meterKey}
          className="rounded bg-black px-3 py-2 text-white disabled:opacity-40"
        >
          Crear canal
        </button>
        <button
          onClick={deposit}
          disabled={busy || !isBuyer || !channel}
          className="rounded bg-black px-3 py-2 text-white disabled:opacity-40"
        >
          Depositar {DEPOSIT_SOL} SOL
        </button>
      </div>

      {message && (
        <p className={`mt-3 ${message.error ? "text-red-600" : "text-green-700"}`}>
          {message.text}{" "}
          {message.tx && (
            <a className="underline" href={explorerTxUrl(message.tx)} target="_blank" rel="noreferrer">
              ver en el explorador
            </a>
          )}
        </p>
      )}
    </section>
  );
}