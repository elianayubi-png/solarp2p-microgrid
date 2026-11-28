import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { round } from "@/lib/simulation";
import { DAY_END, DAY_START } from "@/lib/solarData";
import { checkDemoPin, pinErrorMessage } from "@/lib/pin";

// Recibe un tick del medidor simulado y lo guarda en la tabla telemetry.
// Solo con la clave del medidor, y solo si los valores son físicamente posibles.
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }

  const pinResult = checkDemoPin(body.pin);
  if (pinResult !== "ok") {
    return NextResponse.json({ ok: false, error: pinErrorMessage(pinResult) }, { status: 401 });
  }

  const fields = ["hour", "irradiance", "solarKw", "houseKw", "neighborKw", "p2pKw"] as const;
  for (const f of fields) {
    if (typeof body[f] !== "number" || !Number.isFinite(body[f])) {
      return NextResponse.json({ ok: false, error: `Falta o es inválido: ${f}` }, { status: 400 });
    }
  }
  const n = (f: (typeof fields)[number]) => body[f] as number;

  // Límites físicos del sistema simulado (3.3 kWp, pico PVGIS 718.4 W/m², sliders)
  const eps = 0.001;
  const fisico =
    n("hour") >= DAY_START - eps &&
    n("hour") <= DAY_END + eps &&
    n("irradiance") >= 0 &&
    n("irradiance") <= 720 &&
    n("solarKw") >= 0 &&
    n("solarKw") <= 1.9 &&
    n("houseKw") >= 0.3 - eps &&
    n("houseKw") <= 3 + eps &&
    n("neighborKw") >= 0.2 - eps &&
    n("neighborKw") <= 3 + eps &&
    n("p2pKw") >= 0 &&
    n("p2pKw") <= Math.min(n("solarKw"), n("neighborKw")) + eps;
  if (!fisico) {
    return NextResponse.json({ ok: false, error: "Lectura fuera de los límites físicos" }, { status: 422 });
  }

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