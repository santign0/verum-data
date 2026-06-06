import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * parse_balance — texto plano del balance → JSON estructurado.
 * Implementación: T-102.
 */

export const inputShape = {
  text: z.string().min(1).describe("Texto plano extraído del PDF del balance"),
} as const;
export const inputSchema = z.object(inputShape);
export type ParseBalanceInput = z.infer<typeof inputSchema>;

export const outputShape = {
  fiscal_year: z.number().int().nullable(),
  assets_current: z.number().nullable(),
  assets_non_current: z.number().nullable(),
  assets_total: z.number().nullable(),
  liabilities_current: z.number().nullable(),
  liabilities_non_current: z.number().nullable(),
  liabilities_total: z.number().nullable(),
  equity: z.number().nullable(),
  sales: z.number().nullable(),
  cogs: z.number().nullable(),
  opex: z.number().nullable(),
  depreciation: z.number().nullable(),
  ebit: z.number().nullable(),
  interest: z.number().nullable(),
  net_income: z.number().nullable(),
  financial_debt: z.number().nullable(),
  cost_of_debt: z.number().nullable(),
  tax_rate: z.number().nullable(),
  collection_days: z.number().nullable(),
  payment_days: z.number().nullable(),
  confidence: z.record(z.string(), z.number()).describe("Confianza 0-1 por campo extraído"),
  missing_fields: z.array(z.string()).describe("Campos no encontrados (la IA los preguntará)"),
} as const;
export const outputSchema = z.object(outputShape);
export type ParseBalanceOutput = z.infer<typeof outputSchema>;

/** Parsea un número en formato es-AR ("1.234,56" → 1234.56). */
export function parseEsNumber(raw: string): number | null {
  let s = raw.trim();
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", "."); // punto=miles, coma=decimal
  } else {
    s = s.replace(/\.(?=\d{3}(\D|$))/g, ""); // puntos de miles sin decimales
  }
  const n = Number.parseFloat(s);
  return Number.isNaN(n) ? null : n;
}

type Kind = "money" | "percent" | "days" | "year";

interface FieldCfg {
  key: keyof ParseBalanceOutput;
  re: RegExp;
  kind: Kind;
  /** Para egresos: normaliza a magnitud positiva (el ER los muestra negativos). */
  abs?: boolean;
}

// El texto de pdf-parse concatena etiqueta y valor: "Ventas$ 820".
const NUM = String.raw`(-?[\d.,]+)`;
const FIELDS: FieldCfg[] = [
  { key: "fiscal_year", re: /Ejercicio\s+(\d{4})/i, kind: "year" },
  { key: "assets_current", re: new RegExp(`Activo Corriente\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "assets_non_current", re: new RegExp(`Activo No Corriente\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "assets_total", re: new RegExp(`TOTAL ACTIVO\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "liabilities_current", re: new RegExp(`Pasivo Corriente\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "liabilities_non_current", re: new RegExp(`Pasivo No Corriente\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "liabilities_total", re: new RegExp(`TOTAL PASIVO\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "equity", re: new RegExp(`Patrimonio Neto\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "sales", re: new RegExp(`Ventas\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "cogs", re: new RegExp(`Costo de mercader[ií]as vendidas\\$\\s*${NUM}`, "i"), kind: "money", abs: true },
  { key: "opex", re: new RegExp(`Gastos de administraci[oó]n y comercializaci[oó]n\\$\\s*${NUM}`, "i"), kind: "money", abs: true },
  { key: "depreciation", re: new RegExp(`Amortizaciones del ejercicio\\$\\s*${NUM}`, "i"), kind: "money", abs: true },
  { key: "ebit", re: new RegExp(`Resultado operativo \\(EBIT\\)\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "interest", re: new RegExp(`Intereses y gastos financieros\\$\\s*${NUM}`, "i"), kind: "money", abs: true },
  { key: "net_income", re: new RegExp(`Resultado neto\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "financial_debt", re: new RegExp(`Deuda financiera total\\$\\s*${NUM}`, "i"), kind: "money" },
  { key: "cost_of_debt", re: new RegExp(`Costo de deuda \\(Kd\\)[^%\\d]*${NUM}\\s*%`, "i"), kind: "percent" },
  { key: "tax_rate", re: new RegExp(`Tasa de impuesto a las ganancias[^%\\d]*${NUM}\\s*%`, "i"), kind: "percent" },
  { key: "collection_days", re: new RegExp(`Plazo promedio de cobro[^\\d]*${NUM}\\s*d[ií]as`, "i"), kind: "days" },
  { key: "payment_days", re: new RegExp(`Plazo promedio de pago a proveedores[^\\d]*${NUM}\\s*d[ií]as`, "i"), kind: "days" },
];

function coerce(raw: string, kind: Kind, abs: boolean): number | null {
  if (kind === "year") {
    const y = Number.parseInt(raw, 10);
    return Number.isNaN(y) ? null : y;
  }
  const n = parseEsNumber(raw);
  if (n === null) return null;
  if (kind === "percent") return n / 100;
  return abs ? Math.abs(n) : n;
}

export function run(input: ParseBalanceInput): ParseBalanceOutput {
  const text = input.text;
  const confidence: Record<string, number> = {};
  const missing: string[] = [];

  // Inicializa todos los campos numéricos en null.
  const out: Record<string, unknown> = {};
  for (const f of FIELDS) out[f.key as string] = null;

  for (const f of FIELDS) {
    const m = f.re.exec(text);
    const value = m ? coerce(m[1], f.kind, f.abs ?? false) : null;
    if (value === null) {
      missing.push(f.key as string);
    } else {
      out[f.key as string] = value;
      confidence[f.key as string] = 0.95;
    }
  }

  out.confidence = confidence;
  out.missing_fields = missing;
  return outputSchema.parse(out);
}

export const def: ToolDef = {
  name: "parse_balance",
  description:
    "Extrae las partidas clave de un balance (activos, pasivos, patrimonio, ventas, " +
    "costos, amortizaciones, costo de deuda) desde el texto plano del PDF.",
  inputShape,
  outputShape,
  run,
};
