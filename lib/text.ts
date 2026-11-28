/** 1 → "1 pago", 3 → "3 pagos" */
export function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}