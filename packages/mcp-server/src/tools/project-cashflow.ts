import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * project_cashflow — proyección de flujos años 0–5 desde supuestos.
 * Refleja el descalce de plazos vía capital de trabajo. Implementación: T-105.
 */

export const inputShape = {
  initial_investment: z.number().nonnegative().describe("Inversión inicial (año 0)"),
  base_sales: z.number().describe("Ventas del año 1 (base)"),
  growth_rate: z.number().describe("Crecimiento anual de ventas (decimal, ej. 0.3)"),
  variable_cost_ratio: z.number().min(0).max(1).describe("Costos variables como % de ventas"),
  fixed_costs: z.number().nonnegative().describe("Costos fijos anuales"),
  depreciation: z.number().nonnegative().default(0).describe("Amortización anual"),
  tax_rate: z.number().min(0).max(1).describe("Tasa de impuesto (decimal)"),
  collection_days: z.number().nonnegative().default(0).describe("Días de cobro a clientes"),
  payment_days: z.number().nonnegative().default(0).describe("Días de pago a proveedores"),
  years: z.number().int().positive().max(10).default(5).describe("Cantidad de años a proyectar"),
} as const;
export const inputSchema = z.object(inputShape);
export type ProjectCashflowInput = z.infer<typeof inputSchema>;

export const yearRowSchema = z.object({
  year: z.number().int(),
  sales: z.number(),
  variable_costs: z.number(),
  fixed_costs: z.number(),
  depreciation: z.number(),
  ebit: z.number(),
  taxes: z.number(),
  nopat: z.number().describe("Resultado operativo neto de impuestos"),
  working_capital: z.number(),
  change_in_working_capital: z.number(),
  free_cash_flow: z.number(),
});

export const outputShape = {
  rows: z.array(yearRowSchema).describe("Detalle por año (1..N)"),
  cashflows: z.array(z.number()).describe("FCF por período [año0, año1, ...]; año0 = −inversión"),
} as const;
export const outputSchema = z.object(outputShape);
export type ProjectCashflowOutput = z.infer<typeof outputSchema>;

export function run(_input: ProjectCashflowInput): ProjectCashflowOutput {
  throw new Error("project_cashflow: no implementado todavía (ver T-105)");
}

export const def: ToolDef = {
  name: "project_cashflow",
  description:
    "Proyecta los flujos de fondos libres (FCF) de un proyecto a N años (default 5) " +
    "a partir de supuestos, incluyendo el impacto del descalce de plazos en el capital de trabajo.",
  inputShape,
  outputShape,
  run,
};
