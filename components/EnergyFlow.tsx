"use client";

import type { TickResult } from "@/lib/simulation";

// Colores por papel: se usan igual en toda la app
export const ROLE = {
  solar: "#f47230", // Casa Solar (vende) = naranja, igual que "Generación solar" en la gráfica
  vecina: "#257de0", // Casa Vecina (compra) = azul, igual que "Energía al vecino" en la gráfica
  solana: "#7c3aed", // Pagos en Solana = violeta
};

// Velocidad del flujo: más energía, puntos más rápidos
function duration(kw: number) {
  return `${Math.min(6, Math.max(0.6, 1.6 / Math.max(kw, 0.05)))}s`;
}

function HouseIcon({ x, color, panels }: { x: number; color: string; panels?: boolean }) {
  return (
    <g transform={`translate(${x},70)`}>
      {/* techo */}
      <path d="M-62 40 L0 -8 L62 40 Z" fill={color} opacity={0.18} stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
      {panels && (
        <g>
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x={-40 + i * 22}
              y={14 - i * 0}
              width={18}
              height={12}
              rx={2}
              fill="#1e3a8a"
              opacity={0.85}
            />
          ))}
        </g>
      )}
      {/* cuerpo */}
      <rect x={-50} y={40} width={100} height={62} rx={4} fill="#fff" stroke={color} strokeWidth={2.5} />
      <rect x={-12} y={66} width={24} height={36} rx={2} fill={color} opacity={0.25} />
      <rect x={-40} y={52} width={18} height={16} rx={2} fill={color} opacity={0.15} />
      <rect x={22} y={52} width={18} height={16} rx={2} fill={color} opacity={0.15} />
    </g>
  );
}

export function EnergyFlow({
  last,
  running,
  paymentsActive,
  progress,
}: {
  last: TickResult | null;
  running: boolean;
  paymentsActive: boolean;
  progress: number; // 0–100, energía acumulada para el próximo pago
}) {
  const solar = last?.solarKw ?? 0;
  const house = last?.houseKw ?? 0;
  const p2p = last?.p2pKw ?? 0;
  const irr = last?.irradiance ?? 0;
  const sunOpacity = 0.25 + Math.min(1, irr / 900) * 0.75;
  const play = running ? "running" : "paused";

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <style>{`@keyframes sp2p-flow { to { stroke-dashoffset: -40; } }`}</style>
      <svg viewBox="0 0 900 230" className="mx-auto h-auto w-full max-w-4xl" role="img" aria-label="Flujo de energía y pagos entre las casas">
        {/* Sol */}
        <g opacity={sunOpacity}>
          <circle cx={70} cy={48} r={26} fill="#fbbf24" />
          {Array.from({ length: 8 }).map((_, i) => {
            const a = (i * Math.PI) / 4;
            return (
              <line
                key={i}
                x1={70 + Math.cos(a) * 34}
                y1={48 + Math.sin(a) * 34}
                x2={70 + Math.cos(a) * 44}
                y2={48 + Math.sin(a) * 44}
                stroke="#fbbf24"
                strokeWidth={4}
                strokeLinecap="round"
              />
            );
          })}
        </g>
        <text x={70} y={112} textAnchor="middle" fontSize={13} fill="#64748b">
          {irr > 0 ? `${irr.toFixed(0)} W/m²` : "noche"}
        </text>

        {/* Rayos del sol hacia los paneles */}
        <path d="M100 62 L205 88" stroke="#e2e8f0" strokeWidth={4} strokeLinecap="round" fill="none" />
        {solar > 0 && (
          <path
            d="M100 62 L205 88"
            stroke="#fbbf24"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray="4 16"
            fill="none"
            style={{ animation: `sp2p-flow ${duration(solar)} linear infinite`, animationPlayState: play }}
          />
        )}

        {/* Casas */}
        <HouseIcon x={260} color={ROLE.solar} panels />
        <HouseIcon x={680} color={ROLE.vecina} />
        <text x={260} y={200} textAnchor="middle" fontSize={15} fontWeight={600} fill="#0f172a">
          Casa Solar · vende
        </text>
        <text x={260} y={220} textAnchor="middle" fontSize={13} fill="#64748b">
          genera {solar.toFixed(2)} kW · usa {house.toFixed(2)} kW
        </text>
        <text x={680} y={200} textAnchor="middle" fontSize={15} fontWeight={600} fill="#0f172a">
          Casa Vecina · compra
        </text>
        <text x={680} y={220} textAnchor="middle" fontSize={13} fill="#64748b">
          recibe {p2p.toFixed(2)} kW
        </text>

        {/* Energía: Casa Solar → Casa Vecina */}
        <path d="M325 130 C 430 95, 520 95, 615 130" stroke="#e2e8f0" strokeWidth={6} strokeLinecap="round" fill="none" />
        {p2p > 0 && (
          <path
            d="M325 130 C 430 95, 520 95, 615 130"
            stroke={ROLE.vecina}
            strokeWidth={4 + Math.min(6, p2p * 4)}
            strokeLinecap="round"
            strokeDasharray="4 16"
            fill="none"
            style={{ animation: `sp2p-flow ${duration(p2p)} linear infinite`, animationPlayState: play }}
          />
        )}
        <text x={470} y={92} textAnchor="middle" fontSize={13} fill={p2p > 0 ? "#0f172a" : "#94a3b8"}>
          {p2p > 0 ? `⚡ ${p2p.toFixed(2)} kW de energía` : "sin excedente para vender"}
        </text>

        {/* Pagos: Casa Vecina → Casa Solar (en Solana) */}
        <path d="M615 165 C 520 190, 430 190, 325 165" stroke="#ede9fe" strokeWidth={4} strokeLinecap="round" fill="none" />
        {paymentsActive && p2p > 0 && (
          <path
            d="M615 165 C 520 190, 430 190, 325 165"
            stroke={ROLE.solana}
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray="2 18"
            fill="none"
            style={{ animation: `sp2p-flow 2.5s linear infinite`, animationPlayState: play }}
          />
        )}
        {/* Moneda de Solana con el avance hacia el próximo pago */}
        <g transform="translate(470,170)">
          <circle r={17} fill="#fff" stroke="#ede9fe" strokeWidth={4} />
          <circle
            r={17}
            fill="none"
            stroke={ROLE.solana}
            strokeWidth={4}
            strokeDasharray={`${(progress / 100) * 106.8} 106.8`}
            transform="rotate(-90)"
            strokeLinecap="round"
          />
          <text y={5} textAnchor="middle" fontSize={14} fontWeight={700} fill={ROLE.solana}>
            ◎
          </text>
        </g>
        <text x={470} y={222} textAnchor="middle" fontSize={12} fill="#64748b">
          {paymentsActive ? "pago en SOL cada 0.5 kWh" : "pagos en pausa"}
        </text>
      </svg>
    </section>
  );
}