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

export function run(input: ProjectCashflowInput): ProjectCashflowOutput {
  const {
    initial_investment,
    base_sales,
    growth_rate,
    variable_cost_ratio,
    fixed_costs,
    depreciation,
    tax_rate,
    collection_days,
    payment_days,
    years,
  } = input;

  const rows: ProjectCashflowOutput["rows"] = [];
  const cashflows: number[] = [-initial_investment]; // año 0

  let prevWorkingCapital = 0;

  for (let t = 1; t <= years; t++) {
    const sales = base_sales * (1 + growth_rate) ** (t - 1);
    const variable_costs = variable_cost_ratio * sales;
    const ebit = sales - variable_costs - fixed_costs - depreciation;

    // Sin escudo fiscal cuando hay pérdida (simplificación del MVP).
    const taxes = ebit > 0 ? ebit * tax_rate : 0;
    const nopat = ebit - taxes;

    // Descalce de plazos → capital de trabajo:
    //   cuentas por cobrar = ventas · (días de cobro / 365)
    //   cuentas por pagar  = compras (≈ costos variables) · (días de pago / 365)
    const accountsReceivable = sales * (collection_days / 365);
    const accountsPayable = variable_costs * (payment_days / 365);
    const working_capital = accountsReceivable - accountsPayable;
    const change_in_working_capital = working_capital - prevWorkingCapital;
    prevWorkingCapital = working_capital;

    // La amortización no es salida de caja; un aumento de WC consume caja.
    const free_cash_flow = nopat + depreciation - change_in_working_capital;

    rows.push({
      year: t,
      sales,
      variable_costs,
      fixed_costs,
      depreciation,
      ebit,
      taxes,
      nopat,
      working_capital,
      change_in_working_capital,
      free_cash_flow,
    });
    cashflows.push(free_cash_flow);
  }

  return outputSchema.parse({ rows, cashflows });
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
