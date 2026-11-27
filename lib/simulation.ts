import { DAY_END, DAY_START, irradianceAt } from "./solarData";

// Parámetros del modelo. Cambia aquí el umbral o el tiempo por tick si el equipo decide otra cosa.
export const PARAMS = {
  P_NOM_KWP: 3.3, // potencia instalada (kWp)
  G_STC: 1000, // irradiancia de referencia (W/m²)
  PR: 0.8, // performance ratio
  TICK_MS: 5000, // cada cuánto avanza el reloj (ms reales)
  TICK_HOURS: 0.25, // cuánto tiempo simulado representa un tick (15 min)
  THRESHOLD_KWH: 0.5, // energía acumulada que dispara una liquidación
  T_RED: 0.1, // tarifa de la red (USD/kWh)
  T_P2P: 0.07, // tarifa P2P (USD/kWh)
  SOL_PRICE_USD: 150, // referencia de conversión
  CO2_KG_PER_KWH: 0.25, // factor de emisión
};

export type Controls = {
  kNube: number; // 0.1 – 1.0
  pCasa: number; // kW, 0.3 – 3.0
  pVecino: number; // kW, 0.2 – 3.0
};

export type TickResult = {
  hour: number;
  irradiance: number; // W/m² ya multiplicada por k_nube
  solarKw: number;
  houseKw: number;
  neighborKw: number;
  p2pKw: number;
  energyKwh: number; // energía P2P de este tick
};

/** Fórmulas por tick (Fase 3 de la guía). */
export function computeTick(hour: number, c: Controls): TickResult {
  const gEff = irradianceAt(hour) * c.kNube;
  const solarKw = PARAMS.P_NOM_KWP * (gEff / PARAMS.G_STC) * PARAMS.PR;
  const excedente = Math.max(0, solarKw - c.pCasa);
  const p2pKw = Math.min(excedente, c.pVecino);
  return {
    hour,
    irradiance: gEff,
    solarKw,
    houseKw: c.pCasa,
    neighborKw: c.pVecino,
    p2pKw,
    energyKwh: p2pKw * PARAMS.TICK_HOURS,
  };
}

/** Avanza el reloj; al pasar las 17:30 vuelve a las 06:30. */
export function nextHour(hour: number): number {
  const next = hour + PARAMS.TICK_HOURS;
  return next > DAY_END + 1e-9 ? DAY_START : next;
}

/** 12.5 → "12:30" */
export function formatHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function round(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}