import { z } from "zod";
import type { ToolDef } from "./types.js";
import { unleverBeta, releverBeta, capm, fisherNominal, fisherReal } from "../finance.js";

/**
 * calc_wacc (SPEC §5.1). Estructura de capital estable.
 *
 *   βu = βL_comp / (1 + (1−t)·(D/E)_comp)      [desapalancar]
 *   βL_pyme = βu · (1 + (1−t)·(D/E)_pyme)       [reapalancar]
 *   Ke = risk_free + βL_pyme·market_premium + riesgo país
 *   WACC_usd = E/(D+E)·Ke + D/(D+E)·Kd·(1−t)
 *   WACC = (1 + WACC_usd)·(1 + inflación) − 1   [ajuste Fisher → pesos nominales]
 */

export const inputShape = {
  equity: z.number().positive().describe("E: patrimonio neto de la PyME (del balance)"),
  debt: z.number().nonnegative().describe("D: deuda financiera de la PyME (del balance)"),
  cost_of_debt: z.number().describe("Kd: costo de deuda del balance (decimal, ej. 0.218)"),
  cost_of_debt_is_ars_nominal: z
    .boolean()
    .default(false)
    .describe("Si el Kd es nominal en pesos, se dolariza (Fisher inverso) antes del WACC"),
  tax_rate: z.number().min(0).max(1).describe("t: tasa de impuesto a las ganancias (decimal)"),
  risk_free: z.number().describe("Tasa libre de riesgo (T-bond US, decimal)"),
  comparable_beta: z.number().describe("Beta apalancado del comparable global (ej. YETI)"),
  comparable_debt_to_equity: z.number().nonnegative().describe("D/E del comparable"),
  debt_beta: z.number().default(0.2).describe("Beta de la deuda (promedio de mercado ~0.2)"),
  market_premium: z.number().describe("Prima de mercado (decimal)"),
  country_risk_bps: z.number().describe("Riesgo país en puntos básicos (ej. 650)"),
  inflation_annual: z.number().describe("Inflación anual esperada (decimal) — ajuste mandatorio"),
} as const;
export const inputSchema = z.object(inputShape);
export type CalcWaccInput = z.input<typeof inputSchema>;

export const outputShape = {
  wacc: z.number().describe("WACC nominal en pesos (ajustado por inflación) — tasa de descuento"),
  wacc_usd: z.number().describe("WACC en términos USD, antes del ajuste por inflación"),
  ke: z.number().describe("Costo del patrimonio (CAPM + riesgo país)"),
  cost_of_debt_input: z.number().describe("Kd tal como entró"),
  cost_of_debt_usd: z.number().describe("Kd dolarizado (USD) usado en el WACC"),
  kd_after_tax: z.number().describe("Kd (USD) después del escudo fiscal"),
  weight_equity: z.number(),
  weight_debt: z.number(),
  beta_unlevered: z.number(),
  beta_relevered: z.number(),
  debt_beta: z.number(),
  pyme_debt_to_equity: z.number(),
  risk_free: z.number(),
  market_premium: z.number(),
  country_risk: z.number().describe("Riesgo país en decimal (bps/10000)"),
  inflation_annual: z.number(),
  explanation: z.string(),
} as const;
export const outputSchema = z.object(outputShape);
export type CalcWaccOutput = z.infer<typeof outputSchema>;

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

export function run(rawInput: CalcWaccInput): CalcWaccOutput {
  const input = inputSchema.parse(rawInput); // aplica default de debt_beta
  const {
    equity,
    debt,
    cost_of_debt,
    tax_rate,
    risk_free,
    comparable_beta,
    comparable_debt_to_equity,
    debt_beta,
    market_premium,
    inflation_annual,
  } = input;

  const country_risk = input.country_risk_bps / 10000;

  // Desapalancar el beta del comparable y reapalancar con la D/E de la PyME,
  // considerando el beta de la deuda (Hamada con deuda riesgosa).
  const pyme_debt_to_equity = debt / equity;
  const beta_unlevered = unleverBeta(comparable_beta, comparable_debt_to_equity, tax_rate, debt_beta);
  const beta_relevered = releverBeta(beta_unlevered, pyme_debt_to_equity, tax_rate, debt_beta);

  // Ke (CAPM + riesgo país) y Kd con escudo fiscal.
  // Si el Kd viene nominal en pesos, se dolariza para ser coherente con Ke (USD).
  const ke = capm(risk_free, beta_relevered, market_premium, country_risk);
  const cost_of_debt_usd = input.cost_of_debt_is_ars_nominal
    ? fisherReal(cost_of_debt, inflation_annual)
    : cost_of_debt;
  const kd_after_tax = cost_of_debt_usd * (1 - tax_rate);

  // Ponderaciones y WACC en USD; luego ajuste por inflación a pesos nominales.
  const total = equity + debt;
  const weight_equity = equity / total;
  const weight_debt = debt / total;
  const wacc_usd = weight_equity * ke + weight_debt * kd_after_tax;
  const wacc = fisherNominal(wacc_usd, inflation_annual);

  const explanation =
    `Tu costo de capital (WACC) es ${pct(wacc)} en pesos: el rendimiento mínimo que tu ` +
    `negocio tiene que generar para no destruir valor. Partimos del beta de un comparable ` +
    `global, lo desapalancamos (${beta_unlevered.toFixed(2)}) y lo reapalancamos con tu ` +
    `estructura de deuda (${beta_relevered.toFixed(2)}). En dólares da ${pct(wacc_usd)}; ` +
    `sumando la inflación esperada (${pct(inflation_annual)}) llegamos a ${pct(wacc)}.`;

  return outputSchema.parse({
    wacc,
    wacc_usd,
    ke,
    cost_of_debt_input: cost_of_debt,
    cost_of_debt_usd,
    kd_after_tax,
    weight_equity,
    weight_debt,
    beta_unlevered,
    beta_relevered,
    debt_beta,
    pyme_debt_to_equity,
    risk_free,
    market_premium,
    country_risk,
    inflation_annual,
    explanation,
  });
}

export const def: ToolDef = {
  name: "calc_wacc",
  description:
    "Calcula el WACC para una estructura de capital estable: desapalanca el beta del " +
    "comparable global y lo reapalanca con la estructura de la PyME (Hamada), aplica CAPM + " +
    "riesgo país, tax shield y ajuste por inflación (pesos nominales). Devuelve el desglose " +
    "por componente. Para nuevas unidades con deuda significativa, usar calc_apv.",
  inputShape,
  outputShape,
  run,
};
