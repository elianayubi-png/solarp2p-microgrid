import { Keypair } from "@solana/web3.js";

// SOLO SERVIDOR: lee la llave privada del medidor desde .env.local / Vercel.
// Nunca importes este archivo desde un componente del navegador.
let cached: Keypair | null = null;

export function getMeterKeypair(): Keypair {
  if (cached) return cached;
  const secret = process.env.METER_AUTHORITY_SECRET;
  if (!secret) throw new Error("Falta METER_AUTHORITY_SECRET en .env.local");
  cached = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));
  return cached;
}