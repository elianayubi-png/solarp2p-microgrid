"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Pause, Play, Sun } from "lucide-react";
import { useSimulator } from "@/hooks/useSimulator";
import { formatHour, PARAMS } from "@/lib/simulation";
import { LAMPORTS_PER_SOL, explorerTxUrl } from "@/lib/solana";
import { SolanaProviders } from "@/components/SolanaProviders";
import { ChannelPanel } from "@/components/ChannelPanel";
import { KpiBar } from "@/components/KpiBar";
import { LiveChart } from "@/components/LiveChart";
import { TransactionsTable } from "@/components/TransactionsTable";
import type { Totals, TransactionRow } from "@/app/api/transactions/route";

export default function Home() {
  return (
    <SolanaProviders>
      <Dashboard />
    </SolanaProviders>
  );
}

type SettleResult = { txHash: string; energyKwh: number; amountLamports: number; dbError: string | null };

function Dashboard() {
  const [onChain, setOnChain] = useState(true);
  const [lastSettle, setLastSettle] = useState<SettleResult | null>(null);
  const [settleError, setSettleError] = useState<string | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [txError, setTxError] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [pinOk, setPinOk] = useState(false);
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  // El PIN se recuerda solo en esta pestaña (se borra al cerrarla)
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("demoPin");
      if (saved) void verifyPin(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function verifyPin(value: string) {
    try {
      const data = await (
        await fetch("/api/pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: value }),
        })
      ).json();
      if (data.ok) {
        setPin(value);
        setPinOk(true);
        setPinMsg(null);
        try {
          sessionStorage.setItem("demoPin", value);
        } catch {}
      } else {
        setPinOk(false);
        setPinMsg(data.error ?? "Clave incorrecta");
      }
    } catch (e) {
      setPinOk(false);
      setPinMsg(String(e));
    }
  }

  const loadTransactions = useCallback(async () => {
    try {
      const data = await (await fetch("/api/transactions")).json();
      if (!data.ok) throw new Error(data.error);
      setTotals(data.totals);
      setRows(data.rows);
      setTxError(null);
    } catch (e) {
      setTxError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void loadTransactions();
    const id = setInterval(loadTransactions, 10000);
    return () => clearInterval(id);
  }, [loadTransactions]);

  // La Casa Vecina es la wallet conectada en Phantom
  const { publicKey } = useWallet();
  const buyer = publicKey?.toBase58() ?? null;

  // Liquidación real: el servidor firma con la llave del medidor y paga desde el canal de esa wallet
  const settleOnChain = useCallback(
    async (energyKwh: number) => {
      try {
        const res = await fetch("/api/settle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ energyKwh, pin, buyer }),
        });
        const data = await res.json();
        if (!data.ok) {
          setSettleError(data.error ?? "Error desconocido");
          return false;
        }
        setSettleError(data.dbError ? `Pago hecho, pero no se guardó en Supabase: ${data.dbError}` : null);
        setLastSettle(data);
        void loadTransactions();
        return true;
      } catch (e) {
        setSettleError(String(e));
        return false;
      }
    },
    [loadTransactions, pin, buyer]
  );

  const paymentsActive = onChain && pinOk && !!buyer;
  const sim = useSimulator(paymentsActive ? settleOnChain : undefined, pinOk ? pin : undefined);
  const progress = Math.min(100, (sim.accumulated / PARAMS.THRESHOLD_KWH) * 100);
  const last = sim.last;

  return (
    <main className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <div className="mx-auto max-w-7xl space-y-5 p-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-100 p-2 text-amber-600">
              <Sun size={28} aria-hidden />
            </div>
            <div>
              <h1 className="text-2xl font-bold">SolarP2P Microgrid</h1>
              <p className="text-sm text-slate-500">
                Santa Isabel, Azuay · datos reales PVGIS (agosto) · pagos P2P en Solana devnet
              </p>
            </div>
          </div>
          <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-medium text-violet-700">Red de prueba (devnet)</span>
        </header>

        {/* Bloque 1: KPIs */}
        <KpiBar totals={totals} />

        <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
          {/* Bloque 2: controles */}
          <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <button
                onClick={sim.toggle}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
              >
                {sim.running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
                {sim.running ? "Pausar" : "Iniciar"}
              </button>
              <div className="text-right">
                <div className="text-xs text-slate-500">Hora simulada</div>
                <div className="font-mono text-3xl tabular-nums">{formatHour(last?.hour ?? sim.hour)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-sm">
              <Mini label="Radiación solar" value={`${(last?.irradiance ?? 0).toFixed(0)} W/m²`} />
              <Mini label="Energía al vecino" value={`${(last?.p2pKw ?? 0).toFixed(3)} kW`} />
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <span>Energía para el próximo pago</span>
                <span className="tabular-nums">
                  {sim.accumulated.toFixed(3)} / {PARAMS.THRESHOLD_KWH} kWh
                </span>
              </div>
              <div className="mt-1 h-2.5 w-full rounded-full bg-slate-200">
                <div className="h-2.5 rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 h-4 text-xs text-slate-500">
                {sim.settling
                  ? "Registrando el pago en Solana…"
                  : !paymentsActive && sim.accumulated >= PARAMS.THRESHOLD_KWH
                    ? !pinOk
                      ? "Pagos en pausa: la energía se acumula y se pagará al ingresar la clave del medidor"
                      : !buyer
                        ? "Pagos en pausa: conecta Phantom para pagar desde tu canal"
                        : "Pagos en pausa: activa la casilla para pagar en Solana"
                    : ""}
              </p>
            </div>

            <div className="space-y-3">
              <Slider
                label="Factor de nubosidad (1 = día típico de agosto)"
                min={0.1} max={1} step={0.05}
                value={sim.controls.kNube}
                onChange={(v) => sim.setControls((c) => ({ ...c, kNube: v }))}
              />
              <Slider
                label="Consumo Casa Solar (kW)"
                min={0.3} max={3} step={0.1}
                value={sim.controls.pCasa}
                onChange={(v) => sim.setControls((c) => ({ ...c, pCasa: v }))}
              />
              <Slider
                label="Demanda Casa Vecina (kW)"
                min={0.2} max={3} step={0.1}
                value={sim.controls.pVecino}
                onChange={(v) => sim.setControls((c) => ({ ...c, pVecino: v }))}
              />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={onChain} onChange={(e) => setOnChain(e.target.checked)} />
              Pagar en Solana (red de prueba)
            </label>

            {/* PIN del operador: reemplaza, en la simulación, la firma de un medidor físico */}
            {pinOk ? (
              <p className="text-sm text-emerald-700">
                Clave del medidor verificada: las lecturas se pagan en Solana.{" "}
                <button
                  className="underline"
                  onClick={() => {
                    setPinOk(false);
                    setPin("");
                    try {
                      sessionStorage.removeItem("demoPin");
                    } catch {}
                  }}
                >
                  Salir
                </button>
              </p>
            ) : (
              <form
                className="space-y-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  void verifyPin(pin);
                }}
              >
                <label className="block text-sm font-medium">Clave del medidor (simulada)</label>
                <p className="text-xs text-slate-500">
                  En un sistema real, cada medidor firma sus lecturas con su propia llave. En este demo, esta clave cumple
                  ese papel: sin ella la simulación corre, pero las lecturas no se pagan.
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                    placeholder="Escribe la clave"
                  />
                  <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1 text-sm text-white">
                    Activar
                  </button>
                </div>
                {pinMsg && <p className="text-xs text-red-600">{pinMsg}</p>}
              </form>
            )}

            {lastSettle && (
              <p className="text-sm text-emerald-700">
                Último pago: {lastSettle.energyKwh.toFixed(3)} kWh →{" "}
                {(lastSettle.amountLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL ·{" "}
                <a className="underline" href={explorerTxUrl(lastSettle.txHash)} target="_blank" rel="noreferrer">
                  ver comprobante
                </a>
              </p>
            )}
            {settleError && <p className="text-sm text-red-600">Pago: {settleError}</p>}
            {sim.telemetryError && <p className="text-sm text-red-600">Registro de datos: {sim.telemetryError}</p>}
          </aside>

          {/* Bloque 3: gráfica + panel del canal */}
          <div className="space-y-5">
            <LiveChart history={sim.history} current={sim.last} />
            <ChannelPanel />
          </div>
        </div>

        {/* Bloque 4: tabla en vivo */}
        <TransactionsTable rows={rows} error={txError} />
      </div>
    </main>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Slider(props: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm">
      <div className="flex justify-between">
        <span>{props.label}</span>
        <span className="font-mono tabular-nums">{props.value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        className="w-full accent-slate-900"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}