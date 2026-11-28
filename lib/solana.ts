import { PublicKey } from "@solana/web3.js";
import type { Idl } from "@coral-xyz/anchor";
import idlJson from "./idl/solarp2p.json";

// Datos públicos del contrato y de las wallets (se pueden usar en el navegador y en el servidor).
export const IDL = idlJson as Idl;

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";

function requirePublicKey(name: string, value: string | undefined): PublicKey {
  if (!value) throw new Error(`Falta ${name} en .env.local`);
  return new PublicKey(value);
}

export const PROGRAM_ID = requirePublicKey("NEXT_PUBLIC_PROGRAM_ID", process.env.NEXT_PUBLIC_PROGRAM_ID);
export const SELLER = requirePublicKey("NEXT_PUBLIC_SELLER_WALLET", process.env.NEXT_PUBLIC_SELLER_WALLET);

// 0.07 USD/kWh ÷ 150 USD/SOL = 0.000466667 SOL/kWh = 466,667 lamports/kWh
export const PRICE_LAMPORTS_PER_KWH = 466_667;
export const LAMPORTS_PER_SOL = 1_000_000_000;

/** Dirección del canal Casa Solar ↔ una Casa Vecina (misma fórmula que el contrato). */
export function channelPda(buyer: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [new TextEncoder().encode("channel"), SELLER.toBytes(), buyer.toBytes()],
    PROGRAM_ID
  );
  return pda;
}

/** Mismo cálculo entero que hace el contrato: Wh × precio ÷ 1000. */
export function lamportsForWh(energyWh: number): number {
  return Math.floor((energyWh * PRICE_LAMPORTS_PER_KWH) / 1000);
}

/** "DNWBpY…aScK" */
export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function explorerTxUrl(txHash: string): string {
  return `https://explorer.solana.com/tx/${txHash}?cluster=devnet`;
}