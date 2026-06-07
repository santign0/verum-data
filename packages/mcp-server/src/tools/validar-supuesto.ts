import { z } from "zod";
import type { ToolDef } from "./types.js";

/**
 * validar_supuesto — el "agente cuestionador" (ARQUITECTURA §4).
 *
 * Compara un supuesto propuesto contra evidencia dura (histórico del balance y/o
 * benchmark de mercado) y devuelve una plausibilidad + la evidencia. El motor da
 * la evidencia; el LLM hace el diálogo socrático (cuestiona antes de registrar).
 */

export const inputShape = {
  key: z.string().min(1).describe("Supuesto a validar (ej. 'growth_rate')"),
  valor_propuesto: z.number().describe("Valor propuesto por el usuario (decimal para tasas)"),
  historico: z
    .number()
    .nullable()
    .default(null)
    .describe("Valor histórico de referencia (del balance), si existe"),
  benchmark: z
    .number()
    .nullable()
    .default(null)
    .describe("Benchmark de mercado/sector (de market-data), si existe"),
} as const;
export const inputSchema = z.object(inputShape);
export type ValidarSupuestoInput = z.input<typeof inputSchema>;

export const outputShape = {
  key: z.string(),
  valor_propuesto: z.number(),
  plausibilidad: z.enum(["alta", "media", "baja"]),
  evidencia: z.array(z.string()),
} as const;
export const outputSchema = z.object(outputShape);
export type ValidarSupuestoOutput = z.infer<typeof outputSchema>;

type Nivel = "alta" | "media" | "baja";
const ORDEN: Record<Nivel, number> = { alta: 0, media: 1, baja: 2 };

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

/** Clasifica la distancia de un valor propuesto respecto de una referencia (en puntos). */
function comparar(propuesto: number, ref: number, etiqueta: string): { nivel: Nivel; ev: string } {
  const gap = propuesto - ref;
  const abs = Math.abs(gap);
  const cambiaSigno = ref < 0 && propuesto > 0;
  const base = `${etiqueta}: referencia ${pct(ref)} vs. propuesto ${pct(propuesto)} (Δ ${pct(gap)}).`;

  if (abs >= 0.2 || (cambiaSigno && propuesto >= 0.15)) {
    return {
      nivel: "baja",
      ev: `${base} La diferencia es muy grande${cambiaSigno ? " y revierte una tendencia negativa" : ""}; requiere una justificación concreta.`,
    };
  }
  if (abs >= 0.08) {
    return { nivel: "media", ev: `${base} La diferencia es moderada; conviene fundamentarla.` };
  }
  return { nivel: "alta", ev: `${base} Es coherente con la referencia.` };
}

export function run(rawInput: ValidarSupuestoInput): ValidarSupuestoOutput {
  const input = inputSchema.parse(rawInput);
  const { key, valor_propuesto, historico, benchmark } = input;

  const evidencia: string[] = [];
  const niveles: Nivel[] = [];

  if (historico !== null) {
    const { nivel, ev } = comparar(valor_propuesto, historico, "Histórico del balance");
    evidencia.push(ev);
    niveles.push(nivel);
  }
  if (benchmark !== null) {
    const { nivel, ev } = comparar(valor_propuesto, benchmark, "Benchmark de mercado");
    evidencia.push(ev);
    niveles.push(nivel);
  }

  let plausibilidad: Nivel;
  if (niveles.length === 0) {
    plausibilidad = "media";
    evidencia.push(
      "No hay histórico ni benchmark para validar este supuesto; tomarlo con cautela y pedir fundamento.",
    );
  } else {
    plausibilidad = niveles.reduce((peor, n) => (ORDEN[n] > ORDEN[peor] ? n : peor), "alta" as Nivel);
  }

  return outputSchema.parse({ key, valor_propuesto, plausibilidad, evidencia });
}

export const def: ToolDef = {
  name: "validar_supuesto",
  description:
    "Valida el realismo de un supuesto (ej. crecimiento de ventas) contra el histórico del " +
    "balance y/o un benchmark de mercado. Devuelve plausibilidad (alta/media/baja) y la " +
    "evidencia. Usala ANTES de registrar un supuesto; si la plausibilidad es media/baja, " +
    "cuestionalo con el usuario citando la evidencia.",
  inputShape,
  outputShape,
  run,
};
