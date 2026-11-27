"use client";

import { useCallback, useState } from "react";
import { useSimulator } from "@/hooks/useSimulator";
import { formatHour, PARAMS } from "@/lib/simulation";
import { explorerTxUrl } from "@/lib/solana";
import { SolanaProviders } from "@/components/SolanaProviders";
import { ChannelPanel } from "@/components/ChannelPanel";

// Pantalla de prueba (Fases 3 y 4). En la Fase 5 se reemplaza por el dashboard completo.
export default function Home() {
  return (
    <SolanaProviders>
      <Simulator />
    </SolanaProviders>
  );
}

type SettleResult = { txHash: string; energyKwh: number; amountLamports: number; dbError: string | null };

function Simulator() {
  const [onChain, setOnChain] = useState(true);
  const [lastSettle, setLastSettle] = useState<SettleResult | null>(null);
  const [settleError, setSettleError] = useState<string | null>(null);

  // Liquidación real: el servidor firma con la llave del medidor y paga en Solana
  const settleOnChain = useCallback(async (energyKwh: number) => {
    try {
      const res = await fetch("/api/settle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ energyKwh }),
      });
      const data = await res.json();
      if (!data.ok) {
        setSettleError(data.error ?? "Error desconocido");
        return false;
      }
      setSettleError(data.dbError ? `Pago hecho, pero no se guardó en Supabase: ${data.dbError}` : null);
      setLastSettle(data);
      return true;
    } catch (e) {
      setSettleError(String(e));
      return false;
    }
  }, []);

  const sim = useSimulator(onChain ? settleOnChain : undefined);
  const progress = Math.min(100, (sim.accumulated / PARAMS.THRESHOLD_KWH) * 100);

  return (
    <main className="mx-auto max-w-3xl p-6 font-sans">
      <h1 className="text-2xl font-bold">SolarP2P Microgrid — simulador</h1>
      <p className="text-sm text-gray-500">Santa Isabel, Azuay · datos PVGIS de agosto</p>

      <ChannelPanel />

      <label className="mt-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={onChain} onChange={(e) => setOnChain(e.target.checked)} />
        Liquidar en Solana devnet (si lo desmarcas, las liquidaciones son simuladas)
      </label>

      {lastSettle && (
        <p className="mt-2 text-sm text-green-700">
          Último pago: {lastSettle.energyKwh.toFixed(3)} kWh → {lastSettle.amountLamports.toLocaleString()} lamports ·{" "}
          <a className="underline" href={explorerTxUrl(lastSettle.txHash)} target="_blank" rel="noreferrer">
            ver transacción
          </a>
        </p>
      )}
      {settleError && <p className="mt-2 text-sm text-red-600">Liquidación: {settleError}</p>}

      <div className="mt-6 flex items-center gap-4">
        <button
          onClick={sim.toggle}
          className="rounded bg-black px-4 py-2 font-semibold text-white"
        >
          {sim.running ? "Pausar" : "Iniciar"}
        </button>
        <span className="text-3xl font-mono">{formatHour(sim.last?.hour ?? sim.hour)}</span>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-3 text-sm">
        <Stat label="Irradiancia efectiva" value={`${(sim.last?.irradiance ?? 0).toFixed(1)} W/m²`} />
        <Stat label="Generación solar" value={`${(sim.last?.solarKw ?? 0).toFixed(3)} kW`} />
        <Stat label="Consumo Casa Solar" value={`${(sim.last?.houseKw ?? 0).toFixed(2)} kW`} />
        <Stat label="Demanda Casa Vecina" value={`${(sim.last?.neighborKw ?? 0).toFixed(2)} kW`} />
        <Stat label="Flujo P2P" value={`${(sim.last?.p2pKw ?? 0).toFixed(3)} kW`} />
        <Stat label={onChain ? "Liquidaciones en Solana" : "Liquidaciones (simuladas)"} value={`${sim.settlements} · ${sim.settledKwh.toFixed(3)} kWh`} />
      </section>

      <section className="mt-6">
        <div className="flex justify-between text-sm">
          <span>Hacia la próxima liquidación</span>
          <span>
            {sim.accumulated.toFixed(3)} / {PARAMS.THRESHOLD_KWH} kWh {sim.settling && "· liquidando…"}
          </span>
        </div>
        <div className="mt-1 h-3 w-full rounded bg-gray-200">
          <div className="h-3 rounded bg-green-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </section>

      <section className="mt-6 space-y-4">
        <Slider
          label="Nubosidad (k_nube)"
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
      </section>

      <p className="mt-6 text-sm">
        Supabase:{" "}
        {sim.telemetryError ? (
          <span className="text-red-600">error — {sim.telemetryError}</span>
        ) : (
          <span className="text-green-700">{sim.history.length > 0 ? "guardando ticks" : "esperando inicio"}</span>
        )}
      </p>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border p-3">
      <div className="text-gray-500">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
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
        <span className="font-mono">{props.value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        className="w-full"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}