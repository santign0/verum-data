import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * calc_wacc — WACC = E/(D+E)·Ke + D/(D+E)·Kd·(1−t)  (SPEC §5.1)
 * Ke = risk_free + beta·market_premium + riesgo país.
 * Implementación: T-104.
 */

export const inputShape = {
  equity: z.number().positive().describe("E: patrimonio neto"),
  debt: z.number().nonnegative().describe("D: deuda financiera"),
  cost_of_debt: z.number().describe("Kd: costo de deuda (decimal, ej. 0.218)"),
  tax_rate: z.number().min(0).max(1).describe("t: tasa de impuesto (decimal)"),
  risk_free: z.number().describe("Tasa libre de riesgo (T-bond, decimal)"),
  beta: z.number().describe("Beta del comparable"),
  market_premium: z.number().describe("Prima de mercado (decimal)"),
  country_risk_bps: z.number().describe("Riesgo país en puntos básicos (ej. 650)"),
} as const;
export const inputSchema = z.object(inputShape);
export type CalcWaccInput = z.infer<typeof inputSchema>;

export const outputShape = {
  wacc: z.number(),
  ke: z.number(),
  kd_after_tax: z.number(),
  weight_equity: z.number(),
  weight_debt: z.number(),
  risk_free: z.number(),
  beta: z.number(),
  market_premium: z.number(),
  country_risk: z.number().describe("Riesgo país en decimal (bps/10000)"),
  explanation: z.string(),
} as const;
export const outputSchema = z.object(outputShape);
export type CalcWaccOutput = z.infer<typeof outputSchema>;

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

export function run(input: CalcWaccInput): CalcWaccOutput {
  const { equity, debt, cost_of_debt, tax_rate, risk_free, beta, market_premium } = input;

  // Riesgo país: de puntos básicos a decimal (650 bps = 0.065).
  const country_risk = input.country_risk_bps / 10000;

  // Ke (CAPM + riesgo país): retorno que exige el dueño por su capital.
  const ke = risk_free + beta * market_premium + country_risk;

  // Kd después del escudo fiscal.
  const kd_after_tax = cost_of_debt * (1 - tax_rate);

  // Ponderaciones por estructura de capital.
  const total = equity + debt;
  const weight_equity = equity / total;
  const weight_debt = debt / total;

  const wacc = weight_equity * ke + weight_debt * kd_after_tax;

  const explanation =
    `Tu costo de capital (WACC) es ${pct(wacc)}: es el rendimiento mínimo que tu ` +
    `negocio tiene que generar para no destruir valor. Sale de combinar lo que ` +
    `exigís vos como dueño (${pct(ke)}, ponderado ${pct(weight_equity)}) con el ` +
    `costo de la deuda ya descontado el ahorro de impuestos (${pct(kd_after_tax)}, ` +
    `ponderado ${pct(weight_debt)}).`;

  return outputSchema.parse({
    wacc,
    ke,
    kd_after_tax,
    weight_equity,
    weight_debt,
    risk_free,
    beta,
    market_premium,
    country_risk,
    explanation,
  });
}

export const def: ToolDef = {
  name: "calc_wacc",
  description:
    "Calcula el WACC (costo promedio ponderado del capital) con CAPM + riesgo país " +
    "y tax shield. Devuelve el desglose por componente, no solo el número final.",
  inputShape,
  outputShape,
  run,
};
