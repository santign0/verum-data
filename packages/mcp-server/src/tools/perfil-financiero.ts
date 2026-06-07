import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * perfil_financiero — infiere señales del negocio desde el balance parseado, para
 * que la IA arranque el descubrimiento con evidencia (no de cero). Determinista.
 * Detecta entre otras cosas la "letalidad oculta" (SPEC §1): resultado neto
 * positivo mientras la operación central pierde.
 */

const num = z.number().nullable().default(null);

export const inputShape = {
  sales: num,
  cogs: num,
  opex: num,
  ebit: num,
  net_income: num,
  equity: num,
  financial_debt: num,
  liabilities_total: num,
  assets_current: num,
  liabilities_current: num,
  collection_days: num,
  payment_days: num,
} as const;
export const inputSchema = z.object(inputShape);
export type PerfilFinancieroInput = z.input<typeof inputSchema>;

export const outputShape = {
  gross_margin: z.number().nullable(),
  operating_margin: z.number().nullable(),
  net_margin: z.number().nullable(),
  debt_to_equity: z.number().nullable(),
  current_ratio: z.number().nullable(),
  term_gap_days: z.number().nullable(),
  hidden_lethality: z.boolean().describe("Resultado neto positivo pero operación en pérdida"),
  signals: z.array(z.string()).describe("Lecturas del negocio en lenguaje de dueño de PyME"),
} as const;
export const outputSchema = z.object(outputShape);
export type PerfilFinancieroOutput = z.infer<typeof outputSchema>;

/** a/b con guardas (null si falta algún dato o b = 0). */
function ratio(a: number | null, b: number | null): number | null {
  if (a === null || b === null || b === 0) return null;
  return a / b;
}

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

export function run(rawInput: PerfilFinancieroInput): PerfilFinancieroOutput {
  const i = inputSchema.parse(rawInput);

  const gross_margin = i.sales !== null && i.cogs !== null ? ratio(i.sales - i.cogs, i.sales) : null;
  const operating_margin = ratio(i.ebit, i.sales);
  const net_margin = ratio(i.net_income, i.sales);
  const debt_to_equity = ratio(i.financial_debt ?? i.liabilities_total, i.equity);
  const current_ratio = ratio(i.assets_current, i.liabilities_current);
  const term_gap_days =
    i.collection_days !== null && i.payment_days !== null
      ? i.collection_days - i.payment_days
      : null;

  const hidden_lethality = i.net_income !== null && i.ebit !== null && i.net_income > 0 && i.ebit <= 0;

  const signals: string[] = [];
  if (hidden_lethality) {
    signals.push(
      "Letalidad oculta: tu resultado da positivo, pero la operación central (vender) no gana plata; el número se salva por lo financiero. Es una alerta.",
    );
  }
  if (operating_margin !== null) {
    if (operating_margin <= 0) signals.push("La operación no genera ganancia (margen operativo ≤ 0).");
    else if (operating_margin < 0.05) signals.push(`Margen operativo muy ajustado (${pct(operating_margin)}).`);
  }
  if (gross_margin !== null && gross_margin < 0.2) {
    signals.push(`Margen bruto bajo (${pct(gross_margin)}): poco colchón sobre el costo de ventas.`);
  }
  if (term_gap_days !== null && term_gap_days > 30) {
    signals.push(`Descalce de plazos: cobrás ${term_gap_days} días después de pagar; te financia el capital de trabajo.`);
  }
  if (current_ratio !== null && current_ratio < 1) {
    signals.push("Liquidez ajustada: el pasivo corriente supera al activo corriente.");
  }
  if (debt_to_equity !== null && debt_to_equity > 1) {
    signals.push(`Endeudamiento alto (D/E ${debt_to_equity.toFixed(2)}).`);
  }
  if (signals.length === 0) {
    signals.push("Sin alertas evidentes en el balance; conviene confirmar el rubro y el modelo de negocio.");
  }

  return outputSchema.parse({
    gross_margin,
    operating_margin,
    net_margin,
    debt_to_equity,
    current_ratio,
    term_gap_days,
    hidden_lethality,
    signals,
  });
}

export const def: ToolDef = {
  name: "perfil_financiero",
  description:
    "Infiere señales del negocio desde el balance (márgenes, endeudamiento, liquidez, descalce " +
    "de plazos y 'letalidad oculta'). Usala al inicio para arrancar el descubrimiento del negocio " +
    "con evidencia, antes de pedir supuestos.",
  inputShape,
  outputShape,
  run,
};
