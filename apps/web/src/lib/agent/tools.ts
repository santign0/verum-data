import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { toolDefs } from "@cashflow/mcp-server/tools";
import { getSupabase } from "@/lib/supabase";

/** Tope de tool calls por turno de usuario (protección de presupuesto). */
export const MAX_TOOL_CALLS = 15;

/** Tool en el formato que espera Bedrock/Anthropic. */
export interface AgentTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

function jsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  const s = zodToJsonSchema(schema, { $refStrategy: "none" }) as Record<string, unknown>;
  delete s.$schema;
  return s;
}

const defByName = new Map(toolDefs.map((d) => [d.name, d]));

const saveAssumptionsInput = z.object({
  assumptions: z
    .array(
      z.object({
        key: z.string().min(1),
        value: z.string().min(1),
        source: z.enum(["usuario", "balance", "mercado", "ia"]).default("ia"),
      }),
    )
    .min(1),
});

const saveProfileInput = z.object({
  actividad: z.string().optional().describe("Qué hace el negocio"),
  rubro: z.string().optional().describe("Sector / industria"),
  modelo_venta: z.string().optional().describe("Cómo vende: mayorista/minorista/mixto, canales"),
  notas: z.string().optional().describe("Otras notas del descubrimiento"),
});

const DEMO_COMPANY = "Demo PyME";

/** Lista de tools expuestas al modelo: el motor + save_assumptions + save_profile. */
export function agentTools(): AgentTool[] {
  const financial = toolDefs.map((d) => ({
    name: d.name,
    description: d.description,
    input_schema: jsonSchema(z.object(d.inputShape)),
  }));
  financial.push({
    name: "save_assumptions",
    description:
      "Registra los supuestos acordados con el dueño (clave/valor) para persistirlos como " +
      "memoria de largo plazo de la sesión. Usala cada vez que cierres un supuesto.",
    input_schema: jsonSchema(saveAssumptionsInput),
  });
  financial.push({
    name: "save_profile",
    description:
      "Guarda el perfil del negocio descubierto (actividad, rubro, modelo de venta, notas). " +
      "Usala al cerrar la fase de descubrimiento, antes de simular.",
    input_schema: jsonSchema(saveProfileInput),
  });
  return financial;
}

export interface ToolContext {
  sessionId?: string;
}

/** Ejecuta una tool por nombre, validando el input con zod. */
export async function executeTool(
  name: string,
  input: unknown,
  ctx: ToolContext,
): Promise<unknown> {
  if (name === "save_assumptions") {
    const { assumptions } = saveAssumptionsInput.parse(input);
    const supabase = getSupabase();
    if (!supabase || !ctx.sessionId) {
      return { saved: 0, note: "no persistido (sin Supabase o sin sesión)" };
    }
    const rows = assumptions.map((a) => ({
      session_id: ctx.sessionId!,
      key: a.key,
      value: a.value,
      source: a.source,
    }));
    const { error } = await supabase.from("assumptions").insert(rows);
    if (error) return { saved: 0, error: error.message };
    return { saved: rows.length };
  }

  if (name === "save_profile") {
    const profile = saveProfileInput.parse(input);
    const supabase = getSupabase();
    if (!supabase) return { saved: 0, note: "no persistido (sin Supabase)" };
    // Empresa demo (find-or-create), igual que en /api/balance.
    const { data: existing } = await supabase
      .from("companies")
      .select("id")
      .eq("name", DEMO_COMPANY)
      .limit(1)
      .maybeSingle();
    let companyId = existing?.id;
    if (!companyId) {
      const { data: created, error } = await supabase
        .from("companies")
        .insert({ name: DEMO_COMPANY })
        .select("id")
        .single();
      if (error) return { saved: 0, error: error.message };
      companyId = created.id;
    }
    const { error } = await supabase
      .from("company_profile")
      .upsert({ company_id: companyId, ...profile, updated_at: new Date().toISOString() }, {
        onConflict: "company_id",
      });
    if (error) return { saved: 0, error: error.message };
    return { saved: 1 };
  }

  const def = defByName.get(name);
  if (!def) throw new Error(`Tool desconocida: ${name}`);
  // Validamos el input del modelo contra el schema de la tool antes de ejecutar.
  const parsed = z.object(def.inputShape).parse(input);
  return def.run(parsed);
}
