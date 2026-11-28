"use client";

import { useCallback, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Activity, CircleCheck, House, ListOrdered, Pause, Play, Sun, X } from "lucide-react";
import { useSimulator } from "@/hooks/useSimulator";
import { formatHour, PARAMS } from "@/lib/simulation";
import { LAMPORTS_PER_SOL, SELLER, explorerTxUrl, shortAddress } from "@/lib/solana";
import { SolanaProviders } from "@/components/SolanaProviders";
import { ChannelPanel } from "@/components/ChannelPanel";
import { KpiBar } from "@/components/KpiBar";
import { EnergyFlow, ROLE } from "@/components/EnergyFlow";
import { LiveChart } from "@/components/LiveChart";
import { TransactionsTable } from "@/components/TransactionsTable";
import type { BuyerSummary, Totals, TransactionRow } from "@/app/api/transactions/route";

export default function Home() {
  return (
    <SolanaProviders>
      <Dashboard />
    </SolanaProviders>
  );
}

type Tab = "sim" | "solar" | "vecina" | "registro";

const TABS: { id: Tab; label: string; icon: typeof Sun; color: string }[] = [
  { id: "sim", label: "Simulación", icon: Activity, color: "#0f172a" },
  { id: "solar", label: "Casa Solar (vende)", icon: Sun, color: ROLE.solar },
  { id: "vecina", label: "Casa Vecina (compra)", icon: House, color: ROLE.vecina },
  { id: "registro", label: "Registro de pagos", icon: ListOrdered, color: ROLE.solana },
];

type SettleResult = { txHash: string; energyKwh: number; amountLamports: number; dbError: string | null };

function Dashboard() {
  const [onChain, setOnChain] = useState(true);
  const [lastSettle, setLastSettle] = useState<SettleResult | null>(null);
  const [settleError, setSettleError] = useState<string | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [byBuyer, setByBuyer] = useState<BuyerSummary[]>([]);
  const [txError, setTxError] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [pinOk, setPinOk] = useState(false);
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("sim");
  const [toast, setToast] = useState<SettleResult | null>(null);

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
      setByBuyer(data.byBuyer ?? []);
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
        setToast(data);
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

  // El aviso de pago desaparece solo después de unos segundos
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(id);
  }, [toast]);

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

        {/* Barra fija: se ve en todas las pestañas para saber que la simulación sigue corriendo */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-3">
            <button
              onClick={sim.toggle}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
            >
              {sim.running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
              {sim.running ? "Pausar" : "Iniciar"}
            </button>
            <span className="text-sm text-slate-500">
              {sim.running ? "Simulación en marcha" : "Simulación detenida"}
              {" · "}
              {paymentsActive ? "pagos en Solana activos" : "pagos en pausa"}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-slate-500">Hora simulada</span>
            <span className="font-mono text-2xl tabular-nums">{formatHour(last?.hour ?? sim.hour)}</span>
          </div>
        </div>

        {/* Pestañas */}
        <nav className="flex flex-wrap gap-2 border-b border-slate-200" role="tablist">
          {TABS.map(({ id, label, icon: Icon, color }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              style={tab === id ? { borderBottomColor: color } : undefined}
              className={`-mb-px inline-flex items-center gap-2 border-b-[3px] px-3 py-2 text-sm font-medium ${
                tab === id ? "text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon size={16} aria-hidden style={{ color }} />
              {label}
            </button>
          ))}
        </nav>

        {/* Pestaña 1: la simulación */}
        {tab === "sim" && (
          <div className="space-y-5">
            <EnergyFlow last={last} running={sim.running} paymentsActive={paymentsActive} progress={progress} />
            <KpiBar totals={totals} />
            <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
              <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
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
                <div className="h-2.5 rounded-full bg-violet-600 transition-all" style={{ width: `${progress}%` }} />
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
              <LiveChart history={sim.history} current={sim.last} />
            </div>
          </div>
        )}

        {/* Pestaña 2: lo que ve la Casa Solar (la que vende) */}
        {tab === "solar" && <SolarHouseView last={last} totals={totals} byBuyer={byBuyer} me={buyer} />}

        {/* Pestaña 3: lo que ve la Casa Vecina (la que compra) */}
        {tab === "vecina" && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <Card accent={ROLE.vecina} label="Recibiendo ahora" value={`${(last?.p2pKw ?? 0).toFixed(3)} kW`} note="energía solar del vecino" />
              <Card
                accent={ROLE.vecina}
                label="Tu demanda"
                value={`${(last?.neighborKw ?? sim.controls.pVecino).toFixed(2)} kW`}
                note="lo que tu casa necesita"
              />
              <Card
                accent={ROLE.solana}
                label="Pagos en esta sesión"
                value={`${sim.settlements}`}
                note={`${sim.settledKwh.toFixed(3)} kWh pagados`}
              />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div>
                <div className="flex justify-between text-sm">
                  <span>Energía para el próximo pago</span>
                  <span className="tabular-nums">
                    {sim.accumulated.toFixed(3)} / {PARAMS.THRESHOLD_KWH} kWh
                  </span>
                </div>
                <div className="mt-1 h-2.5 w-full rounded-full bg-slate-200">
                  <div className="h-2.5 rounded-full bg-violet-600 transition-all" style={{ width: `${progress}%` }} />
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

            </div>
            <ChannelPanel />
          </div>
        )}

        {/* Pestaña 4: registro de transacciones */}
        {tab === "registro" && <TransactionsTable rows={rows} error={txError} />}

        {/* Aviso de pago confirmado */}
        {toast && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
            style={{ borderLeftWidth: 5, borderLeftColor: ROLE.solana }}
          >
            <div className="flex items-start gap-3">
              <CircleCheck size={22} aria-hidden style={{ color: ROLE.solana }} className="mt-0.5 shrink-0" />
              <div className="flex-1 text-sm">
                <div className="font-semibold">Pago confirmado en Solana</div>
                <div className="tabular-nums text-slate-600">
                  {toast.energyKwh.toFixed(3)} kWh → {(toast.amountLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL
                </div>
                <a className="underline" href={explorerTxUrl(toast.txHash)} target="_blank" rel="noreferrer">
                  ver comprobante
                </a>
              </div>
              <button onClick={() => setToast(null)} aria-label="Cerrar aviso" className="text-slate-400 hover:text-slate-700">
                <X size={16} aria-hidden />
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function Card({ label, value, note, accent }: { label: string; value: string; note?: string; accent?: string }) {
  return (
    <div
      className="rounded-xl border border-slate-200 bg-white p-4"
      style={accent ? { borderTopWidth: 4, borderTopColor: accent } : undefined}
    >
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      {note && <div className="text-xs text-slate-500">{note}</div>}
    </div>
  );
}

// Vista de la Casa Solar: cuánto produce, cuánto usa, cuánto le vende al vecino y cuánto ha cobrado
function SolarHouseView({
  last,
  totals,
  byBuyer,
  me,
}: {
  last: ReturnType<typeof useSimulator>["last"];
  totals: Totals | null;
  byBuyer: BuyerSummary[];
  me: string | null;
}) {
  const { connection } = useConnection();
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const read = () =>
      connection
        .getBalance(SELLER)
        .then((b) => alive && setBalance(b / LAMPORTS_PER_SOL))
        .catch(() => alive && setBalance(null));
    void read();
    const id = setInterval(read, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [connection]);

  const t = totals ?? { energyKwh: 0, savingsUsd: 0, incomeUsd: 0, incomeSol: 0, co2Kg: 0, count: 0 };
  const solar = last?.solarKw ?? 0;
  const house = last?.houseKw ?? 0;
  const sold = last?.p2pKw ?? 0;
  const surplus = Math.max(0, solar - house);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card accent={ROLE.solar} label="Producción solar ahora" value={`${solar.toFixed(3)} kW`} note="paneles de 3.3 kWp" />
        <Card accent={ROLE.solar} label="Consumo propio" value={`${house.toFixed(2)} kW`} note="lo que usa la Casa Solar" />
        <Card accent={ROLE.vecina} label="Vendiendo al vecino" value={`${sold.toFixed(3)} kW`} note={`excedente disponible ${surplus.toFixed(3)} kW`} />
        <Card accent={ROLE.solana} label="Total cobrado" value={`${t.incomeSol.toFixed(6)} SOL`} note={`$${t.incomeUsd.toFixed(4)} · ${t.energyKwh.toFixed(3)} kWh vendidos`} />
      </div>
      <div
        className="rounded-xl border border-slate-200 bg-white p-4 text-sm"
        style={{ borderLeftWidth: 4, borderLeftColor: ROLE.solar }}
      >
        <div className="text-xs text-slate-500">Wallet de la Casa Solar (recibe los pagos)</div>
        <div className="mt-1 flex flex-wrap items-baseline gap-3">
          <a
            className="font-mono underline"
            href={`https://explorer.solana.com/address/${SELLER.toBase58()}?cluster=devnet`}
            target="_blank"
            rel="noreferrer"
          >
            {shortAddress(SELLER.toBase58())}
          </a>
          <span className="tabular-nums">Saldo: {balance === null ? "—" : `${balance.toFixed(6)} SOL`}</span>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          La Casa Solar no firma nada: el contrato le transfiere el pago desde el depósito del vecino cada vez que el
          medidor confirma 0.5 kWh entregados.
        </p>
      </div>

      {/* Resumen por cada Casa Vecina a la que se le vendió energía */}
      <div className="rounded-xl border border-slate-200 bg-white p-4" style={{ borderTopWidth: 4, borderTopColor: ROLE.solar }}>
        <h2 className="font-semibold">Ventas por Casa Vecina</h2>
        <p className="text-xs text-slate-500">Cuánta energía le vendió la Casa Solar a cada vecino y cuánto le ha pagado.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                <th className="py-2 pr-3 font-medium">Casa Vecina (wallet)</th>
                <th className="py-2 pr-3 text-right font-medium">Energía vendida (kWh)</th>
                <th className="py-2 pr-3 text-right font-medium">Pagado (SOL)</th>
                <th className="py-2 pr-3 text-right font-medium">Pagado (USD)</th>
                <th className="py-2 pr-3 text-right font-medium">Pagos</th>
                <th className="py-2 font-medium">Último pago</th>
              </tr>
            </thead>
            <tbody>
              {byBuyer.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-slate-500">
                    Todavía no hay ventas.
                  </td>
                </tr>
              ) : (
                byBuyer.map((b) => (
                  <tr key={b.buyer} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3">
                      <a
                        className="font-mono underline"
                        href={`https://explorer.solana.com/address/${b.buyer}?cluster=devnet`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {shortAddress(b.buyer)}
                      </a>
                      {me === b.buyer && (
                        <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">tú</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{b.energyKwh.toFixed(3)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{b.amountSol.toFixed(6)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">${b.amountUsd.toFixed(4)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{b.count}</td>
                    <td className="py-2 text-slate-600">
                      {new Date(b.lastAt).toLocaleString("es-EC", { dateStyle: "short", timeStyle: "short" })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {byBuyer.length > 1 && (
              <tfoot>
                <tr className="border-t border-slate-300 font-semibold">
                  <td className="py-2 pr-3">Total</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{t.energyKwh.toFixed(3)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{t.incomeSol.toFixed(6)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">${t.incomeUsd.toFixed(4)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{t.count}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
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