import type { ParseBalanceOutput } from "@cashflow/mcp-server/tools/parse-balance";
import type { ValuationInput } from "@cashflow/mcp-server/valuation";

/**
 * Arma los inputs del motor a partir del balance (ancla de verdad) + los
 * supuestos acordados en el ping-pong. Los supuestos llegan del chat (no de un
 * formulario manual); lo que falte se deriva del balance con defaults sensatos.
 */

type Assumptions = Record<string, string | number | undefined>;

function num(v: unknown): number | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isNaN(n) ? undefined : n;
}

/** Acepta supuestos como objeto plano o como array [{key, value}] (de la tabla assumptions). */
export function normalizeAssumptions(raw: unknown): Assumptions {
  if (Array.isArray(raw)) {
    const o: Assumptions = {};
    for (const it of raw) {
      if (it && typeof it === "object" && "key" in it) {
        o[String((it as { key: string }).key)] = (it as { value: string | number }).value;
      }
    }
    return o;
  }
  if (raw && typeof raw === "object") return raw as Assumptions;
  return {};
}

export function buildValuationInput(
  balance: ParseBalanceOutput,
  assumptionsRaw: unknown,
): ValuationInput {
  const a = normalizeAssumptions(assumptionsRaw);

  const equityFromBalance =
    balance.equity ?? (balance.assets_total ?? 0) - (balance.liabilities_total ?? 0);
  const equity = num(a.equity) ?? (equityFromBalance > 0 ? equityFromBalance : 1);
  const vcRatio =
    num(a.variable_cost_ratio) ??
    (balance.cogs && balance.sales ? balance.cogs / balance.sales : 0.6);

  return {
    equity,
    debt: num(a.debt) ?? balance.financial_debt ?? balance.liabilities_total ?? 0,
    cost_of_debt: num(a.cost_of_debt) ?? balance.cost_of_debt ?? 0.218,
    tax_rate: num(a.tax_rate) ?? balance.tax_rate ?? 0.35,
    comparable_ticker: (a.comparable_ticker as string) ?? "YETI",
    municipality: a.municipality as string | undefined,
    initial_investment: num(a.initial_investment) ?? 0,
    base_sales: num(a.base_sales) ?? balance.sales ?? 0,
    growth_rate: num(a.growth_rate) ?? 0,
    variable_cost_ratio: Math.min(Math.max(vcRatio, 0), 1),
    fixed_costs: num(a.fixed_costs) ?? balance.opex ?? 0,
    asset_value: num(a.asset_value) ?? balance.assets_non_current ?? 0,
    useful_life_years: num(a.useful_life_years) ?? 10,
    collection_days: num(a.collection_days) ?? balance.collection_days ?? 90,
    payment_days: num(a.payment_days) ?? balance.payment_days ?? 30,
    years: num(a.years) ?? 5,
  };
}
