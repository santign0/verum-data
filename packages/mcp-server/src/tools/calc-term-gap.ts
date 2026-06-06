import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * calc_term_gap — valor presente real de una venta cobrada a N días (SPEC §5.4).
 * VP = monto/(1+tasa_diaria)^días. Ejemplo del spec: $100 a 110 días ≈ $84.
 * Implementación: T-107.
 */

export const inputShape = {
  amount: z.number().positive().describe("Monto nominal de la venta"),
  collection_days: z.number().nonnegative().describe("Días hasta cobrar al cliente"),
  payment_days: z.number().nonnegative().default(0).describe("Días hasta pagar a proveedores"),
  annual_rate: z.number().describe("Tasa anual de referencia (decimal, ej. 0.578)"),
} as const;
export const inputSchema = z.object(inputShape);
export type CalcTermGapInput = z.infer<typeof inputSchema>;

export const outputShape = {
  nominal_amount: z.number(),
  present_value: z.number().describe("Valor presente del cobro a N días"),
  loss_absolute: z.number().describe("Pérdida por descalce vs. cobro contado"),
  loss_pct: z.number().describe("Pérdida como % del monto nominal"),
  daily_rate: z.number(),
  net_gap_days: z.number().describe("collection_days − payment_days"),
  explanation: z.string(),
} as const;
export const outputSchema = z.object(outputShape);
export type CalcTermGapOutput = z.infer<typeof outputSchema>;

export function run(_input: CalcTermGapInput): CalcTermGapOutput {
  throw new Error("calc_term_gap: no implementado todavía (ver T-107)");
}

export const def: ToolDef = {
  name: "calc_term_gap",
  description:
    "Calcula el valor presente real de una venta cobrada a plazo y la pérdida por " +
    "descalce de plazos (cobrar tarde, pagar temprano) dada una tasa anual.",
  inputShape,
  outputShape,
  run,
};
