import { Keypair } from "@solana/web3.js";
import fs from "fs";

const envPath = ".env.local";
const env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const add = [];
let key = null;
if (!env.includes("METER_AUTHORITY_SECRET=")) {
  key = Keypair.generate();
  add.push("METER_AUTHORITY_SECRET=" + JSON.stringify(Array.from(key.secretKey)));
} else {
  const line = env.split(/\r?\n/).find((l) => l.startsWith("METER_AUTHORITY_SECRET="));
  key = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(line.slice("METER_AUTHORITY_SECRET=".length))));
}
const defaults = {
  NEXT_PUBLIC_RPC_URL: "https://api.devnet.solana.com",
  NEXT_PUBLIC_SELLER_WALLET: "2CPJBUb1WqfXqsTbF8sZWfG3FAFCwPbxgNeGvj2iuyyh",
  NEXT_PUBLIC_BUYER_WALLET: "DNWBpYb9JTqJDLGe3MCpGPuTHP1ET8Q5TBL2BY2xaScK",
};
for (const [k, v] of Object.entries(defaults)) if (!env.includes(k + "=")) add.push(`${k}=${v}`);
if (add.length) fs.appendFileSync(envPath, (env.endsWith("\n") || env === "" ? "" : "\n") + add.join("\n") + "\n");
console.log("Direccion PUBLICA del medidor:", key.publicKey.toBase58());