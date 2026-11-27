// Datos reales PVGIS-ERA5: Santa Isabel, Azuay (lat -3.336, lon -79.290)
// Promedio diario de agosto, plano inclinado 10°, azimut 0°, hora local UTC-5.
// G(i) en W/m², solo horas con generación.
export const SOLAR_DATA = [
  { hour: 6.5, irradiance: 10.72 },
  { hour: 7.5, irradiance: 149.58 },
  { hour: 8.5, irradiance: 347.57 },
  { hour: 9.5, irradiance: 536.58 },
  { hour: 10.5, irradiance: 658.61 },
  { hour: 11.5, irradiance: 715.63 },
  { hour: 12.5, irradiance: 718.4 },
  { hour: 13.5, irradiance: 650.92 },
  { hour: 14.5, irradiance: 533.16 },
  { hour: 15.5, irradiance: 386.83 },
  { hour: 16.5, irradiance: 228.28 },
  { hour: 17.5, irradiance: 78.68 },
];

export const DAY_START = 6.5;
export const DAY_END = 17.5;

/** Irradiancia (W/m²) a cualquier hora del día, interpolando entre los puntos horarios. */
export function irradianceAt(hour: number): number {
  if (hour < DAY_START || hour > DAY_END) return 0;
  for (let i = 0; i < SOLAR_DATA.length - 1; i++) {
    const a = SOLAR_DATA[i];
    const b = SOLAR_DATA[i + 1];
    if (hour >= a.hour && hour <= b.hour) {
      const t = (hour - a.hour) / (b.hour - a.hour);
      return a.irradiance + t * (b.irradiance - a.irradiance);
    }
  }
  return SOLAR_DATA[SOLAR_DATA.length - 1].irradiance;
}