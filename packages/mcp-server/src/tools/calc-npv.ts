import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * calc_npv — VPN = Σ FCFₜ/(1+tasa)ᵗ  (SPEC §5.4)
 * cashflows[0] es el flujo del año 0 (típicamente −inversión).
 * Veredicto de tres niveles con banda del amarillo |VPN| ≤ 5%·I₀:
 *   verde (rentable) / amarillo (equilibrio) / rojo (destruye valor).
 */

export const inputShape = {
  cashflows: z
    .array(z.number())
    .min(2)
    .describe("Flujos por período [año0, año1, ...]; año0 suele ser negativo"),
  discount_rate: z.number().describe("Tasa de descuento (WACC, decimal)"),
  initial_investment: z
    .number()
    .positive()
    .optional()
    .describe("Inversión inicial I₀ para la banda del amarillo; default |cashflows[0]|"),
} as const;
export const inputSchema = z.object(inputShape);
export type CalcNpvInput = z.infer<typeof inputSchema>;

export const outputShape = {
  npv: z.number(),
  irr: z.number().nullable().describe("TIR (decimal) o null si no converge"),
  verdict: z.enum(["verde", "amarillo", "rojo"]),
  threshold_band: z.number().describe("Banda del amarillo: 5% de la inversión inicial"),
  discount_rate: z.number(),
  explanation: z.string().describe("Explicación en lenguaje de dueño de PyME"),
} as const;
export const outputSchema = z.object(outputShape);
export type CalcNpvOutput = z.infer<typeof outputSchema>;

/** VPN = Σ CFₜ/(1+rate)ᵗ, con t = índice del flujo (0-based). */
export function npv(rate: number, cashflows: number[]): number {
  return cashflows.reduce((acc, cf, t) => acc + cf / (1 + rate) ** t, 0);
}

/** TIR por bisección. Devuelve null si los flujos no cambian de signo. */
export function irr(cashflows: number[]): number | null {
  const hasPos = cashflows.some((c) => c > 0);
  const hasNeg = cashflows.some((c) => c < 0);
  if (!hasPos || !hasNeg) return null;

  const f = (r: number) => npv(r, cashflows);
  let lo = -0.9999;
  let hi = 1;
  let flo = f(lo);
  let fhi = f(hi);

  // Expande el límite superior hasta encontrar cambio de signo.
  let guard = 0;
  while (flo * fhi > 0 && hi < 1e7 && guard < 200) {
    hi *= 2;
    fhi = f(hi);
    guard++;
  }
  if (flo * fhi > 0) return null;

  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.abs(fm) < 1e-9) return mid;
    if (flo * fm < 0) {
      hi = mid;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

function money(x: number): string {
  return x.toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

/** Veredicto de tres niveles según VPN y la banda del amarillo (SPEC §5.4). */
export function classify(value: number, band: number): "verde" | "amarillo" | "rojo" {
  if (Math.abs(value) <= band) return "amarillo";
  return value > 0 ? "verde" : "rojo";
}

export function run(input: CalcNpvInput): CalcNpvOutput {
  const { cashflows, discount_rate } = input;
  const value = npv(discount_rate, cashflows);
  const rate = irr(cashflows);

  // Banda del amarillo: 5% de la inversión inicial.
  const i0 = input.initial_investment ?? Math.abs(cashflows[0]);
  const threshold_band = 0.05 * i0;
  const verdict = classify(value, threshold_band);

  const tirTxt = rate !== null ? ` Tu rendimiento (TIR) es ${pct(rate)}.` : "";
  let explanation: string;
  if (verdict === "verde") {
    explanation =
      `🟢 El proyecto crea valor: descontado a tu costo de capital (${pct(discount_rate)}), ` +
      `hoy vale $${money(value)} más de lo que invertís. Es buen escenario para expandir o ` +
      `mantener la unidad.${tirTxt}`;
  } else if (verdict === "amarillo") {
    explanation =
      `🟡 Punto de equilibrio: el VPN es prácticamente cero ($${money(value)}). El negocio no ` +
      `gana dinero real, solo cubre el costo del capital. Necesitás optimizar costos de forma ` +
      `urgente para no caer en zona roja.${tirTxt}`;
  } else {
    explanation =
      `🔴 El proyecto destruye valor: hoy te resta $${money(Math.abs(value))} descontado a ` +
      `${pct(discount_rate)}. La advertencia es clara: puede no cerrar mañana, pero en un año ` +
      `el cierre es inevitable.${tirTxt}`;
  }

  return outputSchema.parse({
    npv: value,
    irr: rate,
    verdict,
    threshold_band,
    discount_rate,
    explanation,
  });
}

export const def: ToolDef = {
  name: "calc_npv",
  description:
    "Calcula el Valor Presente Neto (VPN) y la TIR de una serie de flujos descontados " +
    "a la tasa dada (WACC o APV). Devuelve veredicto de tres niveles — verde (rentable), " +
    "amarillo (equilibrio, |VPN| ≤ 5%·I₀), rojo (destruye valor) — y una explicación.",
  inputShape,
  outputShape,
  run,
};
