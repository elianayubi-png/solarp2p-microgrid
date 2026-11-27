import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { round } from "@/lib/simulation";

// Recibe un tick del simulador y lo guarda en la tabla telemetry.
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }

  const fields = ["hour", "irradiance", "solarKw", "houseKw", "neighborKw", "p2pKw"] as const;
  for (const f of fields) {
    if (typeof body[f] !== "number" || !Number.isFinite(body[f])) {
      return NextResponse.json({ ok: false, error: `Falta o es inválido: ${f}` }, { status: 400 });
    }
  }
  const n = (f: (typeof fields)[number]) => body[f] as number;

  // Redondeo según los decimales de cada columna en Supabase
  const { error } = await supabase.from("telemetry").insert({
    simulated_hour: round(n("hour"), 2),
    irradiance_wm2: round(n("irradiance"), 2),
    solar_kw: round(n("solarKw"), 3),
    house_load_kw: round(n("houseKw"), 3),
    neighbor_load_kw: round(n("neighborKw"), 3),
    p2p_power_kw: round(n("p2pKw"), 3),
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}