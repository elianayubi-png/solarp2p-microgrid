"use client";

import { Coins, Leaf, PiggyBank, Zap } from "lucide-react";
import type { Totals } from "@/app/api/transactions/route";
import { plural } from "@/lib/text";
import { ROLE } from "@/components/EnergyFlow";

// Bloque 1: los 4 indicadores, calculados desde las transacciones guardadas en Supabase.
export function KpiBar({ totals }: { totals: Totals | null }) {
  const t = totals ?? { energyKwh: 0, savingsUsd: 0, incomeUsd: 0, incomeSol: 0, co2Kg: 0, count: 0 };
  const items = [
    {
      icon: Zap,
      accent: ROLE.vecina,
      label: "Energía P2P total",
      value: `${t.energyKwh.toFixed(3)} kWh`,
      note: `${plural(t.count, "pago", "pagos")} en Solana`,
    },
    {
      icon: PiggyBank,
      accent: ROLE.vecina,
      label: "Ahorro de la Casa Vecina",
      value: `$${t.savingsUsd.toFixed(4)}`,
      note: "vs. tarifa de red 0.10 USD/kWh",
    },
    {
      icon: Coins,
      accent: ROLE.solar,
      label: "Ingresos de la Casa Solar",
      value: `$${t.incomeUsd.toFixed(4)}`,
      note: `${t.incomeSol.toFixed(6)} SOL`,
    },
    {
      icon: Leaf,
      accent: "#00b894",
      label: "CO₂ evitado",
      value: `${t.co2Kg.toFixed(3)} kg`,
      note: "factor conservador 0.25 kg CO₂/kWh (oficial solar: 0.4922)",
    },
  ];

  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ icon: Icon, label, value, note, accent }) => (
        <div
          key={label}
          className="rounded-xl border border-slate-200 bg-white p-4"
          style={{ borderTopWidth: 4, borderTopColor: accent }}
        >
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Icon size={16} aria-hidden style={{ color: accent }} />
            {label}
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
          <div className="mt-1 text-xs text-slate-500">{note}</div>
        </div>
      ))}
    </section>
  );
}