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

export function run(_input: CalcWaccInput): CalcWaccOutput {
  throw new Error("calc_wacc: no implementado todavía (ver T-104)");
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
