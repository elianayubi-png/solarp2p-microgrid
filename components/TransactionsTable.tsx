"use client";

import { ExternalLink } from "lucide-react";
import type { TransactionRow } from "@/app/api/transactions/route";
import { explorerTxUrl } from "@/lib/solana";

// Bloque 4: tabla en vivo de liquidaciones desde Supabase, con enlace al explorador de Solana.
export function TransactionsTable({ rows, error }: { rows: TransactionRow[]; error: string | null }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold text-slate-900">Liquidaciones en Solana devnet</h2>
      {error && <p className="mt-2 text-sm text-red-600">No se pudieron leer las transacciones: {error}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr className="border-b border-slate-200">
              <th className="py-2 pr-4 font-medium">Hora</th>
              <th className="py-2 pr-4 text-right font-medium">Energía (kWh)</th>
              <th className="py-2 pr-4 text-right font-medium">Pago (USD)</th>
              <th className="py-2 pr-4 text-right font-medium">Pago (SOL)</th>
              <th className="py-2 pr-4 text-right font-medium">Ahorro vecino (USD)</th>
              <th className="py-2 pr-4 text-right font-medium">CO₂ (kg)</th>
              <th className="py-2 font-medium">Transacción</th>
            </tr>
          </thead>
          <tbody className="tabular-nums text-slate-800">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 text-center text-slate-500">
                  Todavía no hay liquidaciones.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-slate-100">
                <td className="py-2 pr-4">{new Date(r.created_at).toLocaleTimeString("es-EC")}</td>
                <td className="py-2 pr-4 text-right">{r.energy_kwh.toFixed(4)}</td>
                <td className="py-2 pr-4 text-right">{r.amount_usd.toFixed(4)}</td>
                <td className="py-2 pr-4 text-right">{r.amount_sol.toFixed(6)}</td>
                <td className="py-2 pr-4 text-right">{r.neighbor_savings_usd.toFixed(4)}</td>
                <td className="py-2 pr-4 text-right">{r.co2_saved_kg.toFixed(4)}</td>
                <td className="py-2">
                  <a
                    href={explorerTxUrl(r.tx_hash)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-blue-700 underline"
                  >
                    {r.tx_hash.slice(0, 6)}…{r.tx_hash.slice(-4)}
                    <ExternalLink size={12} aria-hidden />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}