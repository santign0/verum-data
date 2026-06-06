import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * calc_npv — VPN = Σ FCFₜ/(1+WACC)ᵗ − I₀  (SPEC §5.3)
 * cashflows[0] es el flujo del año 0 (típicamente −inversión).
 * Veredicto: verde si VPN > 0, rojo si ≤ 0. Implementación: T-106.
 */

export const inputShape = {
  cashflows: z
    .array(z.number())
    .min(2)
    .describe("Flujos por período [año0, año1, ...]; año0 suele ser negativo"),
  discount_rate: z.number().describe("Tasa de descuento (WACC, decimal)"),
} as const;
export const inputSchema = z.object(inputShape);
export type CalcNpvInput = z.infer<typeof inputSchema>;

export const outputShape = {
  npv: z.number(),
  irr: z.number().nullable().describe("TIR (decimal) o null si no converge"),
  verdict: z.enum(["verde", "rojo"]),
  discount_rate: z.number(),
  explanation: z.string().describe("Explicación en lenguaje de dueño de PyME"),
} as const;
export const outputSchema = z.object(outputShape);
export type CalcNpvOutput = z.infer<typeof outputSchema>;

export function run(_input: CalcNpvInput): CalcNpvOutput {
  throw new Error("calc_npv: no implementado todavía (ver T-106)");
}

export const def: ToolDef = {
  name: "calc_npv",
  description:
    "Calcula el Valor Presente Neto (VPN) y la TIR de una serie de flujos descontados " +
    "a la tasa dada (WACC). Devuelve veredicto verde (>0) / rojo (≤0) y una explicación.",
  inputShape,
  outputShape,
  run,
};
