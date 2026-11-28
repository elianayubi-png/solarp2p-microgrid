"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DAY_START } from "@/lib/solarData";
import { formatHour, type TickResult } from "@/lib/simulation";

// Colores categóricos validados (orden fijo, contraste revisado con el validador de la guía de gráficas).
const SERIES = [
  { key: "p2pKw", name: "Energía al vecino (P2P)", color: "#257de0" },
  { key: "solarKw", name: "Generación solar", color: "#f47230" },
  { key: "houseKw", name: "Consumo Casa Solar", color: "#00b894" },
] as const;

// Bloque 3: gráfica en tiempo real del día simulado actual.
export function LiveChart({ history, current }: { history: TickResult[]; current: TickResult | null }) {
  // Solo el día en curso: desde el último reinicio a las 06:30
  let start = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].hour === DAY_START) {
      start = i;
      break;
    }
  }
  const data = history.slice(start).map((t) => ({ ...t, label: formatHour(t.hour) }));
  const last = current ?? data[data.length - 1];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold text-slate-900">Potencia en tiempo real (kW)</h2>
        {/* Leyenda con el valor actual: la identidad no depende solo del color */}
        <ul className="flex flex-wrap gap-4 text-sm text-slate-700">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span className="inline-block h-0.5 w-4 rounded" style={{ background: s.color }} aria-hidden />
              {s.name}
              <span className="tabular-nums font-medium">{last ? (last[s.key] as number).toFixed(2) : "—"}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-3 h-72">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Presiona Iniciar para ver la simulación
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid stroke="#eef0f3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#666" }} tickLine={false} axisLine={{ stroke: "#d0d4da" }} minTickGap={24} />
              <YAxis tick={{ fontSize: 12, fill: "#666" }} tickLine={false} axisLine={false} domain={[0, 3]} />
              <Tooltip
                formatter={(v, name) => [`${Number(v).toFixed(3)} kW`, name]}
                labelFormatter={(l) => `Hora ${l}`}
                contentStyle={{ borderRadius: 8, borderColor: "#e2e8f0", fontSize: 13 }}
              />
              {SERIES.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}