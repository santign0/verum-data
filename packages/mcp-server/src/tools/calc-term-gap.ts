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
export type CalcTermGapInput = z.input<typeof inputSchema>;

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

function money(x: number): string {
  return x.toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

export function run(rawInput: CalcTermGapInput): CalcTermGapOutput {
  const { amount, collection_days, payment_days, annual_rate } = inputSchema.parse(rawInput);

  // Tasa diaria efectiva a partir de la anual: (1+i)^(1/365) − 1.
  const daily_rate = (1 + annual_rate) ** (1 / 365) - 1;

  // Valor presente del cobro a N días.
  const present_value = amount / (1 + daily_rate) ** collection_days;
  const loss_absolute = amount - present_value;
  const loss_pct = loss_absolute / amount;
  const net_gap_days = collection_days - payment_days;

  const explanation =
    `Tu venta de $${money(amount)} cobrada a ${collection_days} días vale $${money(present_value)} ` +
    `hoy: el plazo te come $${money(loss_absolute)} (${(loss_pct * 100).toFixed(1)}%) a una tasa ` +
    `anual del ${(annual_rate * 100).toFixed(1)}%. ` +
    (net_gap_days > 0
      ? `Como además pagás a proveedores a ${payment_days} días, financiás ${net_gap_days} días de descalce.`
      : `Cobrás antes (o igual) de lo que pagás: no hay descalce que financiar.`);

  return outputSchema.parse({
    nominal_amount: amount,
    present_value,
    loss_absolute,
    loss_pct,
    daily_rate,
    net_gap_days,
    explanation,
  });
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
