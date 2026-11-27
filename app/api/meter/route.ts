import { NextResponse, connection } from "next/server";
import { getMeterKeypair } from "@/lib/meter";

// Devuelve solo la dirección PÚBLICA del medidor (para crear el canal desde Phantom).
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ ok: true, publicKey: getMeterKeypair().publicKey.toBase58() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}