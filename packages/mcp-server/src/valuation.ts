import { z } from "zod";
import { run as getMarketData } from "./tools/get-market-data.js";
import { run as calcWacc, type CalcWaccOutput } from "./tools/calc-wacc.js";
import { run as projectCashflow, type ProjectCashflowOutput } from "./tools/project-cashflow.js";
import { run as calcNpv, type CalcNpvOutput } from "./tools/calc-npv.js";
import { run as calcTermGap, type CalcTermGapOutput } from "./tools/calc-term-gap.js";

/**
 * Orquestador determinístico del motor financiero. Corre las tools en orden
 * (mercado → WACC → flujos → VPN → descalce) y arma la valuación completa.
 *
 * Es la base del export a Excel: el modelo calcula todos los valores; la
 * planilla solo lleva resultados, sin fórmulas embebidas.
 */

export const valuationInputSchema = z.object({
  // De la empresa / balance
  equity: z.number().positive(),
  debt: z.number().nonnegative(),
  cost_of_debt: z.number(),
  tax_rate: z.number().min(0).max(1),
  // Mercado (mock)
  comparable_ticker: z.string().default("YETI"),
  municipality: z.string().optional(),
  // Proyecto
  initial_investment: z.number().nonnegative(),
  base_sales: z.number(),
  growth_rate: z.number(),
  variable_cost_ratio: z.number().min(0).max(1),
  fixed_costs: z.number().nonnegative(),
  asset_value: z.number().nonnegative(),
  useful_life_years: z.number().positive(),
  collection_days: z.number().nonnegative().default(90),
  payment_days: z.number().nonnegative().default(30),
  years: z.number().int().positive().max(10).default(5),
});
export type ValuationInput = z.input<typeof valuationInputSchema>;

export interface Valuation {
  market: ReturnType<typeof getMarketData>;
  wacc: CalcWaccOutput;
  cashflow: ProjectCashflowOutput;
  npv: CalcNpvOutput;
  termGap: CalcTermGapOutput;
  inputs: z.infer<typeof valuationInputSchema>;
}

export function runValuation(rawInput: ValuationInput): Valuation {
  const input = valuationInputSchema.parse(rawInput);

  const market = getMarketData({ ticker: input.comparable_ticker });

  const wacc = calcWacc({
    equity: input.equity,
    debt: input.debt,
    cost_of_debt: input.cost_of_debt,
    cost_of_debt_is_ars_nominal: true, // el Kd del balance argentino es nominal en pesos
    tax_rate: input.tax_rate,
    risk_free: market.t_bond_10y,
    comparable_beta: market.beta,
    comparable_debt_to_equity: market.debt_to_equity,
    debt_beta: market.debt_beta,
    market_premium: market.market_premium,
    country_risk_bps: market.country_risk_bps,
    inflation_annual: market.inflation_annual,
  });

  const municipal_rate = input.municipality
    ? (market.municipal_rates[input.municipality] ?? 0)
    : 0;

  const cashflow = projectCashflow({
    initial_investment: input.initial_investment,
    base_sales: input.base_sales,
    growth_rate: input.growth_rate,
    variable_cost_ratio: input.variable_cost_ratio,
    fixed_costs: input.fixed_costs,
    asset_value: input.asset_value,
    useful_life_years: input.useful_life_years,
    tax_rate: input.tax_rate,
    iibb_rate: market.iibb_rate,
    municipal_rate,
    collection_days: input.collection_days,
    payment_days: input.payment_days,
    years: input.years,
  });

  const npv = calcNpv({
    cashflows: cashflow.cashflows,
    discount_rate: wacc.wacc,
    initial_investment: input.initial_investment > 0 ? input.initial_investment : undefined,
  });

  // Descalce de plazos sobre una venta tipo (ventas base), a la tasa del WACC.
  const termGap = calcTermGap({
    amount: input.base_sales,
    collection_days: input.collection_days,
    payment_days: input.payment_days,
    annual_rate: wacc.wacc,
  });

  return { market, wacc, cashflow, npv, termGap, inputs: input };
}
