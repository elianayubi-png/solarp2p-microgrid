import { timingSafeEqual } from "crypto";

// SOLO SERVIDOR: valida el PIN del demo contra la variable DEMO_PIN.
// Mientras el medidor es simulado, el PIN reemplaza la firma que tendría un medidor físico.
export type PinCheck = "ok" | "bad" | "not-configured";

export function checkDemoPin(pin: unknown): PinCheck {
  const expected = process.env.DEMO_PIN;
  if (!expected) return "not-configured";
  if (typeof pin !== "string") return "bad";
  const a = Buffer.from(pin);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? "ok" : "bad";
}

export function pinErrorMessage(result: PinCheck): string {
  return result === "not-configured"
    ? "Falta configurar DEMO_PIN en el servidor; no se firman pagos."
    : "Clave del medidor incorrecta o faltante.";
}