import { z } from "zod";

/**
 * Schema de los datos de mercado mockeados (SPEC.md §6).
 * La tool get_market_data (T-103) lee de este fixture.
 */

export const comparableSchema = z.object({
  name: z.string().min(1),
  sector: z.string().min(1),
  price_usd: z.number().positive(),
  beta: z.number().positive(),
  debt_to_equity: z.number().nonnegative().describe("D/E del comparable, para desapalancar beta"),
  sector_return: z.number(),
});

export const marketDataSchema = z.object({
  as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "fecha ISO YYYY-MM-DD"),
  source: z.literal("mock"),
  macro: z.object({
    t_bond_10y: z.number(),
    country_risk_bps: z.number().int().nonnegative(),
    market_premium: z.number(),
    inflation_annual: z.number().describe("Inflación anual esperada (decimal)"),
    debt_beta: z.number().describe("Beta de la deuda (promedio de mercado, ~0.2)"),
    usd_rate: z.number().positive().describe("Cotización del dólar hoy (ARS/USD), editable"),
  }),
  revenue_taxes: z.object({
    iibb_rate: z.number().nonnegative().describe("Ingresos Brutos (decimal, ej. 0.0433)"),
    municipal_rates: z
      .record(z.string(), z.number().nonnegative())
      .describe("Tasa municipal sobre ventas por municipio"),
  }),
  comparables: z.record(z.string(), comparableSchema).refine(
    (c) => Object.keys(c).length > 0,
    "debe haber al menos un comparable",
  ),
});

export type MarketData = z.infer<typeof marketDataSchema>;
export type Comparable = z.infer<typeof comparableSchema>;
