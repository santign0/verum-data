import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * parse_balance — texto plano del balance → JSON estructurado.
 * Implementación: T-102.
 */

export const inputShape = {
  text: z.string().min(1).describe("Texto plano extraído del PDF del balance"),
} as const;
export const inputSchema = z.object(inputShape);
export type ParseBalanceInput = z.infer<typeof inputSchema>;

export const outputShape = {
  fiscal_year: z.number().int().nullable(),
  assets_current: z.number().nullable(),
  assets_non_current: z.number().nullable(),
  assets_total: z.number().nullable(),
  liabilities_current: z.number().nullable(),
  liabilities_non_current: z.number().nullable(),
  liabilities_total: z.number().nullable(),
  equity: z.number().nullable(),
  sales: z.number().nullable(),
  cogs: z.number().nullable(),
  opex: z.number().nullable(),
  depreciation: z.number().nullable(),
  ebit: z.number().nullable(),
  interest: z.number().nullable(),
  net_income: z.number().nullable(),
  financial_debt: z.number().nullable(),
  cost_of_debt: z.number().nullable(),
  tax_rate: z.number().nullable(),
  collection_days: z.number().nullable(),
  payment_days: z.number().nullable(),
  confidence: z.record(z.string(), z.number()).describe("Confianza 0-1 por campo extraído"),
  missing_fields: z.array(z.string()).describe("Campos no encontrados (la IA los preguntará)"),
} as const;
export const outputSchema = z.object(outputShape);
export type ParseBalanceOutput = z.infer<typeof outputSchema>;

export function run(_input: ParseBalanceInput): ParseBalanceOutput {
  throw new Error("parse_balance: no implementado todavía (ver T-102)");
}

export const def: ToolDef = {
  name: "parse_balance",
  description:
    "Extrae las partidas clave de un balance (activos, pasivos, patrimonio, ventas, " +
    "costos, amortizaciones, costo de deuda) desde el texto plano del PDF.",
  inputShape,
  outputShape,
  run,
};
