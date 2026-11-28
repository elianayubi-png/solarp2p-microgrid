"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DAY_START } from "@/lib/solarData";
import { computeTick, nextHour, PARAMS, type Controls, type TickResult } from "@/lib/simulation";

/**
 * Función que liquida la energía acumulada. Devuelve true si el pago se confirmó.
 * Si no se pasa ninguna (pagos en pausa), la energía se acumula y se paga cuando se reactiven.
 */
export type SettleFn = (energyKwh: number) => Promise<boolean>;

/**
 * meterPin: clave del medidor. Sin ella, la simulación corre pero no guarda lecturas ni paga.
 */
export function useSimulator(settle?: SettleFn, meterPin?: string) {
  const [running, setRunning] = useState(false);
  const [controls, setControls] = useState<Controls>({ kNube: 1, pCasa: 0.5, pVecino: 1 });
  const [hour, setHour] = useState(DAY_START);
  const [last, setLast] = useState<TickResult | null>(null);
  const [history, setHistory] = useState<TickResult[]>([]);
  const [accumulated, setAccumulated] = useState(0);
  const [settledKwh, setSettledKwh] = useState(0);
  const [settlements, setSettlements] = useState(0);
  const [settling, setSettling] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  // Refs: valores que el temporizador lee siempre actualizados
  const controlsRef = useRef(controls);
  const hourRef = useRef(hour);
  const accRef = useRef(0);
  const settlingRef = useRef(false);
  const settleRef = useRef(settle);
  const pinRef = useRef(meterPin);
  const lastHourRef = useRef<number | null>(null);

  useEffect(() => {
    controlsRef.current = controls;
    // Al mover un slider, el punto actual se recalcula al instante (solo la vista: no suma energía)
    const h = lastHourRef.current;
    if (h === null) return;
    const updated = computeTick(h, controls);
    setLast(updated);
    setHistory((hist) => (hist.length ? [...hist.slice(0, -1), updated] : hist));
  }, [controls]);
  useEffect(() => {
    settleRef.current = settle;
  }, [settle]);
  useEffect(() => {
    pinRef.current = meterPin;
  }, [meterPin]);

  const runSettlement = useCallback(async () => {
    // El "candado": nunca dos liquidaciones a la vez
    if (settlingRef.current || accRef.current < PARAMS.THRESHOLD_KWH) return;
    // Sin función de pago (pagos en pausa): la energía se sigue acumulando y se paga después
    const settleFn = settleRef.current;
    if (!settleFn) return;
    settlingRef.current = true;
    setSettling(true);
    const amount = accRef.current;
    try {
      const ok = await settleFn(amount);
      if (ok) {
        // Solo se descuenta lo liquidado; lo que llegó mientras tanto se conserva
        accRef.current = Math.max(0, accRef.current - amount);
        setAccumulated(accRef.current);
        setSettledKwh((v) => v + amount);
        setSettlements((v) => v + 1);
      }
      // Si falló, el acumulado se conserva y se reintenta en el siguiente tick
    } finally {
      settlingRef.current = false;
      setSettling(false);
    }
  }, []);

  const tick = useCallback(() => {
    const result = computeTick(hourRef.current, controlsRef.current);
    lastHourRef.current = result.hour;

    setLast(result);
    setHistory((h) => [...h.slice(-47), result]); // ventana de 48 ticks

    accRef.current += result.energyKwh;
    setAccumulated(accRef.current);

    // Guardar la lectura en Supabase sin detener el reloj (solo con la clave del medidor)
    if (pinRef.current) {
      fetch("/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...result, pin: pinRef.current }),
      })
        .then(async (res) => {
          const data = await res.json();
          setTelemetryError(data.ok ? null : data.error ?? "Error desconocido");
        })
        .catch((e) => setTelemetryError(String(e)));
    } else {
      setTelemetryError(null);
    }

    void runSettlement();

    hourRef.current = nextHour(hourRef.current);
    setHour(hourRef.current);
  }, [runSettlement]);

  useEffect(() => {
    if (!running) return;
    tick(); // primer tick inmediato al presionar Iniciar
    const id = setInterval(tick, PARAMS.TICK_MS);
    return () => clearInterval(id);
  }, [running, tick]);

  return {
    running,
    toggle: () => setRunning((r) => !r),
    controls,
    setControls,
    hour,
    last,
    history,
    accumulated,
    settledKwh,
    settlements,
    settling,
    telemetryError,
  };
}