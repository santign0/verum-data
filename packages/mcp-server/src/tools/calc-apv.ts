import { z } from "zod";
import type { ToolDef } from "./types.js";
import { npv, classify } from "./calc-npv.js";

/**
 * calc_apv — Adjusted Present Value (SPEC §5.2).
 *
 * Para nuevas unidades de negocio con deuda significativa donde el apalancamiento
 * NO es estable (el WACC pierde validez):
 *
 *   APV = VPN(flujos, Ku) + VP(escudo fiscal)
 *   VP(escudo) = Σ (t · interésₜ)/(1+Kd)ᵗ
 *
 * Ku = costo de capital SIN apalancar (beta desapalancado), ya ajustado por inflación.
 */

export const inputShape = {
  cashflows: z
    .array(z.number())
    .min(2)
    .describe("FCF sin apalancar por período [año0, año1, ...]; año0 = −inversión"),
  unlevered_cost_of_equity: z.number().describe("Ku: costo de capital sin apalancar (decimal)"),
  interest_payments: z
    .array(z.number().nonnegative())
    .describe("Intereses de la deuda por período (años 1..N, alineado a cashflows[1..N])"),
  tax_rate: z.number().min(0).max(1).describe("Tasa de impuesto a las ganancias (decimal)"),
  cost_of_debt: z.number().describe("Kd: tasa a la que se descuenta el escudo fiscal (decimal)"),
  initial_investment: z
    .number()
    .positive()
    .optional()
    .describe("Inversión inicial I₀ para la banda del amarillo; default |cashflows[0]|"),
} as const;
export const inputSchema = z.object(inputShape);
export type CalcApvInput = z.infer<typeof inputSchema>;

export const outputShape = {
  apv: z.number(),
  base_npv: z.number().describe("VPN de los flujos descontados a Ku (proyecto sin deuda)"),
  pv_tax_shield: z.number().describe("Valor presente del escudo fiscal de la deuda"),
  verdict: z.enum(["verde", "amarillo", "rojo"]),
  threshold_band: z.number(),
  explanation: z.string(),
} as const;
export const outputSchema = z.object(outputShape);
export type CalcApvOutput = z.infer<typeof outputSchema>;

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}
function money(x: number): string {
  return x.toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

/** VP del escudo fiscal: Σ (t·interésₜ)/(1+Kd)ᵗ, t = 1..N. */
export function pvTaxShield(
  interestPayments: number[],
  taxRate: number,
  costOfDebt: number,
): number {
  return interestPayments.reduce(
    (acc, interest, i) => acc + (taxRate * interest) / (1 + costOfDebt) ** (i + 1),
    0,
  );
}

export function run(input: CalcApvInput): CalcApvOutput {
  const { cashflows, unlevered_cost_of_equity, interest_payments, tax_rate, cost_of_debt } = input;

  const base_npv = npv(unlevered_cost_of_equity, cashflows);
  const pv_tax_shield = pvTaxShield(interest_payments, tax_rate, cost_of_debt);
  const apv = base_npv + pv_tax_shield;

  const i0 = input.initial_investment ?? Math.abs(cashflows[0]);
  const threshold_band = 0.05 * i0;
  const verdict = classify(apv, threshold_band);

  const explanation =
    `APV = $${money(base_npv)} (proyecto sin deuda, descontado a Ku ${pct(unlevered_cost_of_equity)}) ` +
    `+ $${money(pv_tax_shield)} (ahorro de impuestos por tomar deuda) = $${money(apv)}. ` +
    `Usamos APV porque esta nueva unidad cambia mucho tu nivel de endeudamiento y el WACC ` +
    `dejaría de ser representativo. Veredicto: ${verdict}.`;

  return outputSchema.parse({
    apv,
    base_npv,
    pv_tax_shield,
    verdict,
    threshold_band,
    explanation,
  });
}

export const def: ToolDef = {
  name: "calc_apv",
  description:
    "Calcula el APV (Adjusted Present Value) para nuevas unidades de negocio financiadas con " +
    "deuda significativa (apalancamiento no estable, donde el WACC pierde validez): VPN del " +
    "proyecto sin deuda (a Ku) + valor presente del escudo fiscal. Veredicto de tres niveles.",
  inputShape,
  outputShape,
  run,
};
