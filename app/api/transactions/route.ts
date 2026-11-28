import { NextResponse, connection } from "next/server";
import { supabase } from "@/lib/supabase";

export type TransactionRow = {
  id: number;
  created_at: string;
  energy_kwh: number;
  amount_usd: number;
  amount_sol: number;
  neighbor_savings_usd: number;
  co2_saved_kg: number;
  tx_hash: string;
  buyer_wallet: string;
};

export type Totals = {
  energyKwh: number;
  savingsUsd: number;
  incomeUsd: number;
  incomeSol: number;
  co2Kg: number;
  count: number;
};

export type BuyerSummary = {
  buyer: string;
  energyKwh: number;
  amountSol: number;
  amountUsd: number;
  count: number;
  lastAt: string;
};

// Últimas transacciones + totales para los KPIs del dashboard.
export async function GET() {
  await connection();

  const { data, error } = await supabase
    .from("transactions")
    .select("id, created_at, energy_kwh, amount_usd, amount_sol, neighbor_savings_usd, co2_saved_kg, tx_hash, buyer_wallet")
    .order("id", { ascending: false })
    .limit(1000);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const rows = (data ?? []).map((r) => ({
    ...r,
    energy_kwh: Number(r.energy_kwh),
    amount_usd: Number(r.amount_usd),
    amount_sol: Number(r.amount_sol),
    neighbor_savings_usd: Number(r.neighbor_savings_usd),
    co2_saved_kg: Number(r.co2_saved_kg),
  })) as TransactionRow[];

  const totals: Totals = rows.reduce(
    (t, r) => ({
      energyKwh: t.energyKwh + r.energy_kwh,
      savingsUsd: t.savingsUsd + r.neighbor_savings_usd,
      incomeUsd: t.incomeUsd + r.amount_usd,
      incomeSol: t.incomeSol + r.amount_sol,
      co2Kg: t.co2Kg + r.co2_saved_kg,
      count: t.count + 1,
    }),
    { energyKwh: 0, savingsUsd: 0, incomeUsd: 0, incomeSol: 0, co2Kg: 0, count: 0 }
  );

  // Resumen por Casa Vecina: cuánta energía compró y cuánto pagó cada wallet
  const map = new Map<string, BuyerSummary>();
  for (const r of rows) {
    const key = r.buyer_wallet ?? "desconocida";
    const b = map.get(key) ?? { buyer: key, energyKwh: 0, amountSol: 0, amountUsd: 0, count: 0, lastAt: r.created_at };
    b.energyKwh += r.energy_kwh;
    b.amountSol += r.amount_sol;
    b.amountUsd += r.amount_usd;
    b.count += 1;
    if (r.created_at > b.lastAt) b.lastAt = r.created_at;
    map.set(key, b);
  }
  const byBuyer = [...map.values()].sort((a, b) => b.energyKwh - a.energyKwh);

  return NextResponse.json({ ok: true, totals, rows: rows.slice(0, 20), byBuyer });
}