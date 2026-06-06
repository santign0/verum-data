import { z } from "zod";
import type { ToolDef } from "./types.js";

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
  beta: z.number(),
  sector_return: z.number(),
  t_bond_10y: z.number(),
  country_risk_bps: z.number(),
  market_premium: z.number(),
  as_of: z.string(),
  source: z.literal("mock"),
} as const;
export const outputSchema = z.object(outputShape);
export type GetMarketDataOutput = z.infer<typeof outputSchema>;

export function run(_input: GetMarketDataInput): GetMarketDataOutput {
  throw new Error("get_market_data: no implementado todavía (ver T-103)");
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
