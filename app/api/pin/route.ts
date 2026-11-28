import { NextResponse } from "next/server";
import { checkDemoPin, pinErrorMessage } from "@/lib/pin";

// Verifica el PIN sin hacer ningún pago (para que la pantalla confirme si es correcto).
export async function POST(request: Request) {
  let pin: unknown;
  try {
    pin = (await request.json()).pin;
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }
  const result = checkDemoPin(pin);
  if (result !== "ok") {
    return NextResponse.json({ ok: false, error: pinErrorMessage(result) }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}