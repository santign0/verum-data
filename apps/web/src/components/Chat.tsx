"use client";

import { useEffect, useRef, useState } from "react";
import type { ParseBalanceOutput } from "@cashflow/mcp-server/tools/parse-balance";

type Msg = { role: "user" | "assistant"; content: string; hidden?: boolean };

// Mensaje que dispara la apertura: la IA hace la lectura del balance y arranca
// el descubrimiento. No se muestra como burbuja (es el "kickoff").
const KICKOFF =
  "Acabo de cargar mi balance. Arrancá vos: hacé una lectura rápida de lo que ves " +
  "y preguntame lo que necesites para entender mi negocio antes de simular.";

export function Chat({ balance }: { balance: ParseBalanceOutput }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tools, setTools] = useState<string[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Apertura automática: la IA conduce el descubrimiento sobre el balance cargado.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void send(KICKOFF, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(text: string, hidden = false) {
    const clean = text.trim();
    if (!clean || loading) return;
    const next: Msg[] = [...messages, { role: "user", content: clean, hidden }];
    setMessages(next);
    if (!hidden) setInput("");
    setLoading(true);
    setError(null);
    setTools([]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: next.map((m) => ({ role: m.role, content: m.content })),
          balance,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo obtener respuesta.");
        return;
      }
      if (Array.isArray(data.toolCalls)) {
        setTools(data.toolCalls.map((t: { name: string }) => t.name));
      }
      setMessages((m) => [...m, { role: "assistant", content: data.reply }]);
    } catch {
      setError("Error de red al hablar con el consultor.");
    } finally {
      setLoading(false);
    }
  }

  const visible = messages.filter((m) => !m.hidden);

  return (
    <section className="mt-10">
      <h2 className="mb-3 text-lg font-semibold">Hablá con el consultor</h2>

      <div className="chat-box flex h-[28rem] flex-col rounded-xl border border-neutral-200">
        <div className="chat-scroll flex-1 space-y-3 overflow-y-auto p-4">
          {visible.length === 0 && loading && (
            <p className="text-sm text-neutral-500">Analizando tu balance…</p>
          )}

          {visible.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${
                  m.role === "user" ? "bg-emerald-600 text-white" : "bg-neutral-100 text-neutral-800"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}

          {loading && visible.length > 0 && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-neutral-100 px-4 py-2 text-sm text-neutral-500">
                {tools.length > 0 ? `Calculando (${tools.join(", ")})…` : "Pensando…"}
              </div>
            </div>
          )}

          {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="chat-noprint flex gap-2 border-t border-neutral-200 p-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Respondé o escribí tu consulta…"
            className="flex-1 rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-40"
          >
            Enviar
          </button>
        </form>
      </div>
      {tools.length > 0 && !loading && (
        <p className="mt-2 text-xs text-neutral-400">Última respuesta usó: {tools.join(", ")}</p>
      )}
    </section>
  );
}
