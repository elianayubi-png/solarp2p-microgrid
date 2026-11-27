import { NextResponse, connection } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET() {
  await connection();

  const { error: insertError } = await supabase.from("telemetry").insert({
    simulated_hour: 12.5,
    irradiance_wm2: 718.4,
    solar_kw: 1.897,
    house_load_kw: 0.5,
    neighbor_load_kw: 1.0,
    p2p_power_kw: 1.0,
  });

  if (insertError) {
    return NextResponse.json({ ok: false, paso: "insertar", error: insertError.message }, { status: 500 });
  }

  const { data, error: readError } = await supabase
    .from("telemetry")
    .select("*")
    .order("id", { ascending: false })
    .limit(1);

  if (readError) {
    return NextResponse.json({ ok: false, paso: "leer", error: readError.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, ultima_fila: data?.[0] });
}
