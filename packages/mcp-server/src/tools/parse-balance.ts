import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * parse_balance — texto plano del balance → JSON estructurado.
 * Implementación: T-102.
 */

export const inputShape = {
  text: z.string().min(1).describe("Texto plano extraído del PDF del balance"),
  derive_terms: z
    .boolean()
    .default(false)
    .describe("Estimar plazos de cobro/pago (DSO/DPO) desde los anexos (heurística)"),
} as const;
export const inputSchema = z.object(inputShape);
export type ParseBalanceInput = z.input<typeof inputSchema>;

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

/**
 * Extrae el primer monto que aparece en una ventana de texto. Soporta:
 *  - formato real (estados NIIF): separador de miles "1.234.567", negativos
 *    entre paréntesis "(1.234)", dos columnas (toma la primera = año más reciente);
 *  - formato simple del fixture: "$ 820".
 * Ignora números cortos sin separador de miles (referencias a notas: 7, 13).
 */
export function extractAmount(window: string): number | null {
  // 1) Monto con separador de miles (real). Exige ≥2 grupos de miles (≥1.000.000)
  //    para no confundir referencias a notas ("10.2") ni números chicos sueltos.
  const miles = window.match(/\(?\s*-?\s*\d{1,3}(?:\.\d{3}){2,}(?:,\d+)?\s*\)?/);
  if (miles) return parseAmountToken(miles[0]);
  // 2) Monto estilo fixture: "$ 820" o "$ -520".
  const fix = window.match(/\$\s*-?\d+(?:[.,]\d+)?/);
  if (fix) return parseAmountToken(fix[0]);
  return null;
}

function parseAmountToken(raw: string): number | null {
  const negative = raw.includes("(") || /-/.test(raw);
  const cleaned = raw.replace(/[()$\s-]/g, "");
  const n = parseEsNumber(cleaned);
  if (n === null) return null;
  return negative ? -Math.abs(n) : n;
}

type Kind = "money" | "percent" | "days" | "year";

interface FieldCfg {
  key: keyof ParseBalanceOutput;
  /** Etiquetas candidatas (fixture + estados reales). */
  labels: RegExp[];
  kind: Kind;
  /** Para egresos: normaliza a magnitud positiva. */
  abs?: boolean;
  /** Captura directa (percent/days/year): grupo 1 = número. */
  direct?: RegExp[];
}

// Negative lookahead para que "Total del Activo/Pasivo" no matchee "... corriente".
const NOT_CORRIENTE = String.raw`(?![\s ]*(?:[Nn]o[\s ]+)?[Cc]orriente)`;

const FIELDS: FieldCfg[] = [
  {
    key: "fiscal_year",
    kind: "year",
    labels: [],
    direct: [/Ejercicio\s+(\d{4})/i, /\b31[.\/]12[.\/](\d{4})/, /diciembre de (\d{4})/i],
  },
  {
    key: "assets_current",
    kind: "money",
    labels: [/Total (?:del )?Activo[\s ]+[Cc]orriente/],
  },
  {
    key: "assets_non_current",
    kind: "money",
    labels: [/Total (?:del )?Activo[\s ]+[Nn]o[\s ]+[Cc]orriente/],
  },
  {
    key: "assets_total",
    kind: "money",
    labels: [new RegExp(`(?:Total del Activo|TOTAL ACTIVO)${NOT_CORRIENTE}`)],
  },
  {
    key: "liabilities_current",
    kind: "money",
    labels: [/Total (?:del )?Pasivo[\s ]+[Cc]orriente/],
  },
  {
    key: "liabilities_non_current",
    kind: "money",
    labels: [/Total (?:del )?Pasivo[\s ]+[Nn]o[\s ]+[Cc]orriente/],
  },
  {
    key: "liabilities_total",
    kind: "money",
    labels: [new RegExp(`(?:Total del Pasivo|TOTAL PASIVO)${NOT_CORRIENTE}`)],
  },
  {
    key: "equity",
    kind: "money",
    labels: [/Total (?:del )?[Pp]atrimonio(?:[\s ]+[Nn]eto)?/],
  },
  {
    key: "sales",
    kind: "money",
    labels: [/Ingresos por ventas/i, /(?<!por )\bVentas\b/i],
  },
  {
    key: "cogs",
    kind: "money",
    abs: true,
    labels: [/Costo de ventas/i, /Costo de mercader[ií]as vendidas/i],
  },
  {
    key: "opex",
    kind: "money",
    abs: true,
    labels: [/Gastos de administraci[oó]n y comercializaci[oó]n/i, /Gastos administrativos/i],
  },
  {
    key: "depreciation",
    kind: "money",
    abs: true,
    labels: [/Amortizaciones del ejercicio/i, /Depreciaci[oó]n(?:es)?\b/i],
  },
  {
    key: "ebit",
    kind: "money",
    labels: [/Ganancia operativa/i, /Resultado operativo(?:\s*\(EBIT\))?/i],
  },
  {
    key: "interest",
    kind: "money",
    abs: true,
    labels: [/Costos financieros/i, /Intereses y gastos financieros/i],
  },
  {
    key: "net_income",
    kind: "money",
    labels: [/Resultado del ejercicio/i, /Ganancia del ejercicio/i, /Resultado neto/i],
  },
  {
    key: "financial_debt",
    kind: "money",
    labels: [/Deuda financiera total/i],
  },
  {
    key: "cost_of_debt",
    kind: "percent",
    labels: [],
    direct: [/Costo de deuda \(Kd\)[^%\d]*(-?[\d.,]+)\s*%/i],
  },
  {
    key: "tax_rate",
    kind: "percent",
    labels: [],
    direct: [/Tasa de impuesto a las ganancias[^%\d]*(-?[\d.,]+)\s*%/i],
  },
  {
    key: "collection_days",
    kind: "days",
    labels: [],
    direct: [/Plazo promedio de cobro[^\d]*(-?[\d.,]+)\s*d[ií]as/i],
  },
  {
    key: "payment_days",
    kind: "days",
    labels: [],
    direct: [/Plazo promedio de pago a proveedores[^\d]*(-?[\d.,]+)\s*d[ií]as/i],
  },
];

const WINDOW = 60;

/** Busca un campo monetario recorriendo las ocurrencias de cada etiqueta. */
function findMoney(text: string, labels: RegExp[], abs: boolean): number | null {
  for (const label of labels) {
    const re = new RegExp(label.source, label.flags.includes("g") ? label.flags : label.flags + "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const start = m.index + m[0].length;
      const value = extractAmount(text.slice(start, start + WINDOW));
      if (value !== null) return abs ? Math.abs(value) : value;
      if (m.index === re.lastIndex) re.lastIndex++; // evita loop con match vacío
    }
  }
  return null;
}

function findDirect(text: string, res: RegExp[], kind: Kind): number | null {
  // El año fiscal es el ejercicio más reciente: tomamos el máximo año plausible
  // entre todas las fechas de cierre (evita quedarnos con el comparativo anterior).
  if (kind === "year") {
    let best: number | null = null;
    for (const re of res) {
      const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
      let m: RegExpExecArray | null;
      while ((m = g.exec(text)) !== null) {
        const y = Number.parseInt(m[1], 10);
        if (y >= 1990 && y <= 2100 && (best === null || y > best)) best = y;
        if (m.index === g.lastIndex) g.lastIndex++;
      }
    }
    return best;
  }
  for (const re of res) {
    const m = re.exec(text);
    if (!m) continue;
    const n = parseEsNumber(m[1]);
    if (n === null) continue;
    return kind === "percent" ? n / 100 : n;
  }
  return null;
}

/**
 * Estima un plazo (DSO/DPO) en días = monto / base · 365, resolviendo la nota
 * pegada al monto (ej. "Créditos por ventas16 21.234.036.070"): prueba quitar
 * 0–3 dígitos de prefijo (el nº de nota) y elige la lectura cuyo plazo cae en
 * el rango plausible. Devuelve null si ninguna es plausible.
 */
export function deriveTermDays(
  text: string,
  labels: RegExp[],
  base: number | null,
  minDays: number,
  maxDays: number,
): number | null {
  if (!base || base <= 0) return null;
  for (const label of labels) {
    const re = new RegExp(label.source, label.flags.includes("g") ? label.flags : label.flags + "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const win = text.slice(m.index + m[0].length, m.index + m[0].length + 30);
      const blob = win.match(/\d[\d.]*\d/);
      if (m.index === re.lastIndex) re.lastIndex++;
      if (!blob) continue;
      const s = blob[0];
      const firstSeg = s.split(".")[0];
      for (let cut = 0; cut <= Math.min(3, firstSeg.length - 1); cut++) {
        const cand = parseEsNumber(s.slice(cut));
        if (cand === null || cand <= 0) continue;
        const days = Math.round((cand / base) * 365);
        if (days >= minDays && days <= maxDays) return days;
      }
    }
  }
  return null;
}

/**
 * Estima un monto resolviendo la nota pegada (igual que deriveTermDays) y
 * eligiendo la primera lectura que cae en un rango plausible [minVal, maxVal].
 */
export function deriveAmount(
  text: string,
  labels: RegExp[],
  minVal: number,
  maxVal: number,
): number | null {
  for (const label of labels) {
    const re = new RegExp(label.source, label.flags.includes("g") ? label.flags : label.flags + "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const win = text.slice(m.index + m[0].length, m.index + m[0].length + 30);
      const blob = win.match(/\d[\d.]*\d/);
      if (m.index === re.lastIndex) re.lastIndex++;
      if (!blob) continue;
      const s = blob[0];
      const firstSeg = s.split(".")[0];
      for (let cut = 0; cut <= Math.min(3, firstSeg.length - 1); cut++) {
        const cand = parseEsNumber(s.slice(cut));
        if (cand !== null && cand >= minVal && cand <= maxVal) return cand;
      }
    }
  }
  return null;
}

export function run(rawInput: ParseBalanceInput): ParseBalanceOutput {
  const input = inputSchema.parse(rawInput);
  const text = input.text;
  const confidence: Record<string, number> = {};
  const missing: string[] = [];
  const out: Record<string, unknown> = {};

  for (const f of FIELDS) {
    const key = f.key as string;
    out[key] = null;
    let value: number | null = null;
    if (f.direct) value = findDirect(text, f.direct, f.kind);
    if (value === null && f.labels.length > 0) value = findMoney(text, f.labels, f.abs ?? false);

    if (value === null) {
      missing.push(key);
    } else {
      out[key] = value;
      confidence[key] = 0.9;
    }
  }

  // Derivación: tasa de impuesto efectiva = (result. antes de imp. − result. neto) / antes de imp.
  // En estados NIIF la tasa no figura explícita, pero se puede inferir del ER.
  if (out.tax_rate === null) {
    const pretax = findMoney(text, [/Resultado antes del impuesto/i], false);
    const net = out.net_income as number | null;
    if (pretax !== null && net !== null && pretax > 0 && pretax > net) {
      const rate = (pretax - net) / pretax;
      if (rate > 0 && rate < 0.7) {
        out.tax_rate = rate;
        confidence.tax_rate = 0.7; // derivado, menor confianza
        const i = missing.indexOf("tax_rate");
        if (i >= 0) missing.splice(i, 1);
      }
    }
  }

  // Derivación opcional de plazos desde los anexos (solo si se pide; ej. preview).
  // DSO = créditos por ventas / ventas · 365 ; DPO = proveedores / compras · 365.
  if (input.derive_terms) {
    if (out.collection_days === null) {
      const dso = deriveTermDays(text, [/Créditos por ventas/i], out.sales as number | null, 10, 240);
      if (dso !== null) {
        out.collection_days = dso;
        confidence.collection_days = 0.5; // derivado, baja confianza
        const i = missing.indexOf("collection_days");
        if (i >= 0) missing.splice(i, 1);
      }
    }
    if (out.payment_days === null) {
      const dpo = deriveTermDays(
        text,
        [/Cuentas por pagar/i, /Deudas comerciales/i],
        out.cogs as number | null,
        10,
        240,
      );
      if (dpo !== null) {
        out.payment_days = dpo;
        confidence.payment_days = 0.5;
        const i = missing.indexOf("payment_days");
        if (i >= 0) missing.splice(i, 1);
      }
    }

    // Deuda financiera (Préstamos) — plausible respecto del pasivo total.
    const pasivoRef = (out.liabilities_total as number | null) ?? (out.assets_total as number | null);
    if (out.financial_debt === null && pasivoRef) {
      const debt = deriveAmount(
        text,
        [/Préstamos \(Nota 25\)/i, /Préstamos no corrientes/i, /Préstamos/i],
        0.05 * pasivoRef,
        1.5 * pasivoRef,
      );
      if (debt !== null) {
        out.financial_debt = debt;
        confidence.financial_debt = 0.4;
        const i = missing.indexOf("financial_debt");
        if (i >= 0) missing.splice(i, 1);
      }
    }

    // Costo de deuda (Kd) derivado = intereses / deuda financiera.
    if (out.cost_of_debt === null && out.financial_debt && out.interest) {
      const kd = (out.interest as number) / (out.financial_debt as number);
      if (kd > 0.02 && kd < 3) {
        out.cost_of_debt = kd;
        confidence.cost_of_debt = 0.4;
        const i = missing.indexOf("cost_of_debt");
        if (i >= 0) missing.splice(i, 1);
      }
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
