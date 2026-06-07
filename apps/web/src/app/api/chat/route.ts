import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { loadEnv } from "@/lib/env";
import { buildSystem, type Assumption } from "@/lib/agent/system-prompt";
import { agentTools, executeTool, MAX_TOOL_CALLS } from "@/lib/agent/tools";
import type { ParseBalanceOutput } from "@cashflow/mcp-server/tools/parse-balance";

export const runtime = "nodejs";
export const maxDuration = 60;

loadEnv();

// El proxy del evento (LiteLLM) usa un certificado autofirmado.
if (
  process.env.ANTHROPIC_BASE_URL &&
  !process.env.ANTHROPIC_BASE_URL.includes("api.anthropic.com")
) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

const DEFAULT_MODEL = "claude-sonnet-4-6";
const MAX_HISTORY = 20;

// Tipos mínimos (evitan depender de subpaths internos del SDK).
type MessageParam = { role: "user" | "assistant"; content: unknown };
interface Usage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

interface ChatRequest {
  messages: { role: "user" | "assistant"; content: string }[];
  balance?: ParseBalanceOutput | null;
  assumptions?: Assumption[];
  sessionId?: string;
}

function getApiKey(): string | undefined {
  return process.env.ANTHROPIC_AUTH_TOKEN ?? process.env.ANTHROPIC_API_KEY;
}

function logUsage(label: string, u: Usage): void {
  console.log(
    `[chat] ${label} usage in=${u.input_tokens} out=${u.output_tokens} ` +
      `cache_w=${u.cache_creation_input_tokens ?? 0} cache_r=${u.cache_read_input_tokens ?? 0}`,
  );
}

export async function POST(req: Request): Promise<Response> {
  let body: ChatRequest;
  try {
    body = (await req.json()) as ChatRequest;
  } catch {
    return NextResponse.json({ error: "Body inválido (se espera JSON)." }, { status: 400 });
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Falta la API key del proxy (ANTHROPIC_AUTH_TOKEN)." },
      { status: 500 },
    );
  }

  const model = process.env.LLM_MODEL ?? DEFAULT_MODEL;
  const client = new Anthropic({
    apiKey,
    baseURL: process.env.ANTHROPIC_BASE_URL, // proxy LiteLLM; si no está, API directa
    maxRetries: 4, // el proxy del evento tiene rate limit; reintentar 429/5xx con backoff
  });

  const system = buildSystem(body.balance ?? null, body.assumptions ?? []);
  const tools = agentTools();

  // Truncado de historial: la DB (balance + assumptions en el system) es la
  // memoria de largo plazo; al contexto solo van los últimos N mensajes.
  const convo: MessageParam[] = (body.messages ?? [])
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content }));

  const toolLog: { name: string }[] = [];
  let toolCalls = 0;

  try {
    for (let turn = 0; turn < MAX_TOOL_CALLS + 1; turn++) {
      const resp = await client.messages.create({
        model,
        max_tokens: 2048,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        system: system as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        tools: tools as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        messages: convo as any,
      });
      logUsage(`turn ${turn}`, resp.usage);

      if (resp.stop_reason !== "tool_use") {
        const text = resp.content
          .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
          .map((b) => b.text)
          .join("\n");
        return NextResponse.json({ reply: text, toolCalls: toolLog, stopped: false });
      }

      convo.push({ role: "assistant", content: resp.content });
      const results: unknown[] = [];
      let budgetHit = false;

      for (const block of resp.content) {
        if (block.type !== "tool_use") continue;
        if (toolCalls >= MAX_TOOL_CALLS) {
          budgetHit = true;
          break;
        }
        toolCalls++;
        toolLog.push({ name: block.name });
        let content: string;
        let isError = false;
        try {
          const result = await executeTool(block.name, block.input, { sessionId: body.sessionId });
          content = JSON.stringify(result);
        } catch (e) {
          content = JSON.stringify({ error: e instanceof Error ? e.message : String(e) });
          isError = true;
        }
        results.push({
          type: "tool_result",
          tool_use_id: block.id,
          content,
          is_error: isError,
        });
      }

      if (budgetHit) {
        return NextResponse.json(
          {
            reply:
              "Uf, esta consulta me pidió demasiados cálculos de una sola vez. Vayamos por partes: " +
              "¿qué número querés que veamos primero — el WACC, los flujos o el veredicto?",
            toolCalls: toolLog,
            stopped: "budget",
          },
          { status: 200 },
        );
      }

      convo.push({ role: "user", content: results });
    }

    return NextResponse.json(
      {
        reply:
          "Esta consulta requirió demasiados pasos. Probemos enfocarnos en una sola pregunta concreta.",
        toolCalls: toolLog,
        stopped: "budget",
      },
      { status: 200 },
    );
  } catch (e) {
    console.error("[chat] error:", e);
    const status = (e as { status?: number })?.status;
    let error: string;
    let httpStatus = 502;
    if (status === 429) {
      error =
        "El consultor está recibiendo muchas consultas (límite del proxy del evento). " +
        "Esperá unos segundos y reintentá.";
      httpStatus = 429;
    } else if (status === 401 || status === 403) {
      error = "Problema de autenticación con el proxy del modelo. Revisá la API key.";
      httpStatus = 502;
    } else {
      error = "Tuvimos un problema procesando tu consulta. Reintentá en un momento.";
    }
    return NextResponse.json({ error }, { status: httpStatus });
  }
}
