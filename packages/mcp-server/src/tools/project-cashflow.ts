import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * project_cashflow — proyección de flujos años 0–5 (nominales). SPEC §5.3.
 *
 * - Impuestos sobre ventas explícitos: IIBB (4,33%) + tasa municipal.
 * - Amortización derivada del valor y vida útil de los activos (no supuesto).
 * - Descalce de plazos reflejado vía capital de trabajo (cobranzas 90–110 días).
 */

export const inputShape = {
  initial_investment: z.number().nonnegative().describe("Inversión inicial (año 0)"),
  base_sales: z.number().describe("Ventas del año 1 (base)"),
  growth_rate: z.number().describe("Crecimiento anual de ventas (decimal, ej. 0.3)"),
  variable_cost_ratio: z.number().min(0).max(1).describe("Costos variables como % de ventas"),
  fixed_costs: z.number().nonnegative().describe("Costos fijos anuales"),
  asset_value: z.number().nonnegative().describe("Valor de los activos a amortizar (del balance)"),
  useful_life_years: z.number().positive().describe("Vida útil de los activos en años"),
  tax_rate: z.number().min(0).max(1).describe("Tasa de impuesto a las ganancias (decimal)"),
  iibb_rate: z.number().min(0).max(1).default(0.0433).describe("Ingresos Brutos sobre ventas"),
  municipal_rate: z.number().min(0).max(1).default(0).describe("Tasa municipal sobre ventas"),
  collection_days: z.number().nonnegative().default(0).describe("Días de cobro a clientes (90–110)"),
  payment_days: z.number().nonnegative().default(0).describe("Días de pago a proveedores"),
  years: z.number().int().positive().max(10).default(5).describe("Cantidad de años a proyectar"),
} as const;
export const inputSchema = z.object(inputShape);
// z.input: los campos con .default() son opcionales en la entrada.
export type ProjectCashflowInput = z.input<typeof inputSchema>;

export const yearRowSchema = z.object({
  year: z.number().int(),
  sales: z.number(),
  variable_costs: z.number(),
  fixed_costs: z.number(),
  revenue_taxes: z.number().describe("IIBB + tasa municipal sobre ventas"),
  depreciation: z.number().describe("Amortización anual = valor activos / vida útil"),
  ebit: z.number(),
  income_tax: z.number().describe("Impuesto a las ganancias sobre EBIT positivo"),
  nopat: z.number().describe("Resultado operativo neto de impuestos"),
  working_capital: z.number(),
  change_in_working_capital: z.number(),
  free_cash_flow: z.number(),
});

export const outputShape = {
  rows: z.array(yearRowSchema).describe("Detalle por año (1..N)"),
  cashflows: z.array(z.number()).describe("FCF por período [año0, año1, ...]; año0 = −inversión"),
  annual_depreciation: z.number().describe("Amortización anual derivada de los activos"),
} as const;
export const outputSchema = z.object(outputShape);
export type ProjectCashflowOutput = z.infer<typeof outputSchema>;

export function run(rawInput: ProjectCashflowInput): ProjectCashflowOutput {
  // Parsea para aplicar defaults (IIBB 4,33%, etc.) cuando se llama run() directo.
  const input = inputSchema.parse(rawInput);
  const {
    initial_investment,
    base_sales,
    growth_rate,
    variable_cost_ratio,
    fixed_costs,
    asset_value,
    useful_life_years,
    tax_rate,
    iibb_rate,
    municipal_rate,
    collection_days,
    payment_days,
    years,
  } = input;

  // Amortización del valor de los activos a lo largo de su vida útil.
  const depreciation = asset_value / useful_life_years;
  const salesTaxRate = iibb_rate + municipal_rate;

  const rows: ProjectCashflowOutput["rows"] = [];
  const cashflows: number[] = [-initial_investment]; // año 0

  let prevWorkingCapital = 0;

  for (let t = 1; t <= years; t++) {
    const sales = base_sales * (1 + growth_rate) ** (t - 1);
    const variable_costs = variable_cost_ratio * sales;
    const revenue_taxes = sales * salesTaxRate; // IIBB + municipal
    const ebit = sales - variable_costs - fixed_costs - revenue_taxes - depreciation;

    // Impuesto a las ganancias: sin escudo fiscal cuando hay pérdida (MVP).
    const income_tax = ebit > 0 ? ebit * tax_rate : 0;
    const nopat = ebit - income_tax;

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
      revenue_taxes,
      depreciation,
      ebit,
      income_tax,
      nopat,
      working_capital,
      change_in_working_capital,
      free_cash_flow,
    });
    cashflows.push(free_cash_flow);
  }

  return outputSchema.parse({ rows, cashflows, annual_depreciation: depreciation });
}

export const def: ToolDef = {
  name: "project_cashflow",
  description:
    "Proyecta los flujos de fondos libres (FCF) a N años (default 5) en pesos nominales: " +
    "ventas con crecimiento, impuestos sobre ventas explícitos (IIBB + municipal), " +
    "amortización por vida útil de los activos, impuesto a las ganancias y el impacto del " +
    "descalce de plazos (capital de trabajo, cobranzas 90–110 días).",
  inputShape,
  outputShape,
  run,
};
