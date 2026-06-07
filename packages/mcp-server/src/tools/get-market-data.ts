import { z } from "zod";
import type { ToolDef } from "./types.js";
import { marketDataSchema, type MarketData } from "../fixtures/market-data.schema.js";
// Import estático del JSON: funciona en Node (con copy a dist) y al bundlear (webpack).
import marketData from "../fixtures/market-data.json" with { type: "json" };

/**
 * get_market_data — datos de mercado MOCKEADOS desde market-data.json.
 * Implementación: T-103.
 */

export const inputShape = {
  ticker: z.string().min(1).describe("Ticker/comparable, ej. YETI o STANLEY"),
} as const;
export const inputSchema = z.object(inputShape);
export type GetMarketDataInput = z.infer<typeof inputSchema>;

export const outputShape = {
  ticker: z.string(),
  name: z.string(),
  sector: z.string(),
  price_usd: z.number(),
  beta: z.number().describe("Beta apalancado del comparable (desapalancar antes de usar)"),
  debt_to_equity: z.number().describe("D/E del comparable, para desapalancar el beta"),
  sector_return: z.number(),
  t_bond_10y: z.number(),
  country_risk_bps: z.number(),
  market_premium: z.number(),
  debt_beta: z.number().describe("Beta de la deuda (promedio de mercado)"),
  inflation_annual: z.number().describe("Inflación anual esperada (ajuste mandatorio del WACC)"),
  usd_rate: z.number().describe("Cotización del dólar hoy (ARS/USD)"),
  iibb_rate: z.number().describe("Ingresos Brutos sobre ventas"),
  municipal_rates: z.record(z.string(), z.number()).describe("Tasa municipal sobre ventas por municipio"),
  as_of: z.string(),
  source: z.literal("mock"),
} as const;
export const outputSchema = z.object(outputShape);
export type GetMarketDataOutput = z.infer<typeof outputSchema>;

let cache: MarketData | null = null;

/** Valida market-data.json (cacheado). El build copia el JSON a dist/fixtures. */
export function loadMarketData(): MarketData {
  if (cache) return cache;
  cache = marketDataSchema.parse(marketData);
  return cache;
}

export function run(input: GetMarketDataInput): GetMarketDataOutput {
  const data = loadMarketData();
  const key = input.ticker.trim().toUpperCase();
  const comparable = data.comparables[key];
  if (!comparable) {
    const disponibles = Object.keys(data.comparables).join(", ");
    throw new Error(`Comparable '${input.ticker}' no encontrado. Disponibles: ${disponibles}`);
  }
  return outputSchema.parse({
    ticker: key,
    name: comparable.name,
    sector: comparable.sector,
    price_usd: comparable.price_usd,
    beta: comparable.beta,
    debt_to_equity: comparable.debt_to_equity,
    sector_return: comparable.sector_return,
    t_bond_10y: data.macro.t_bond_10y,
    country_risk_bps: data.macro.country_risk_bps,
    market_premium: data.macro.market_premium,
    debt_beta: data.macro.debt_beta,
    inflation_annual: data.macro.inflation_annual,
    usd_rate: data.macro.usd_rate,
    iibb_rate: data.revenue_taxes.iibb_rate,
    municipal_rates: data.revenue_taxes.municipal_rates,
    as_of: data.as_of,
    source: "mock",
  });
}

export const def: ToolDef = {
  name: "get_market_data",
  description:
    "Devuelve datos de mercado MOCKEADOS (riesgo país, T-bond, prima de mercado, " +
    "beta y retorno sectorial de un comparable). source siempre = 'mock'.",
  inputShape,
  outputShape,
  run,
};
