"use client";

import { useEffect, useRef, useState } from "react";
import type { ParseBalanceOutput } from "@cashflow/mcp-server/tools/parse-balance";

type Msg = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Quiero abrir una línea de termos premium: invierto $50M y estimo vender 30% más cada año.",
  "¿Mi negocio actual crea o destruye valor?",
  "¿Cuánto me cuesta cobrar a 90 días?",
];

export function Chat({ balance }: { balance: ParseBalanceOutput }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tools, setTools] = useState<string[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send(text: string) {
    const clean = text.trim();
    if (!clean || loading) return;
    const next: Msg[] = [...messages, { role: "user", content: clean }];
    setMessages(next);
    setInput("");
    setLoading(true);
    setError(null);
    setTools([]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next, balance }),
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

  return (
    <section className="mt-10">
      <h2 className="mb-3 text-lg font-semibold">Hablá con el consultor</h2>

      <div className="flex h-[28rem] flex-col rounded-xl border border-neutral-200">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-sm text-neutral-500">
                Contame qué querés evaluar. Por ejemplo:
              </p>
              <div className="flex flex-col gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => void send(s)}
                    className="rounded-lg border border-neutral-200 px-3 py-2 text-left text-sm text-neutral-600 transition-colors hover:border-emerald-400 hover:bg-emerald-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${
                  m.role === "user"
                    ? "bg-emerald-600 text-white"
                    : "bg-neutral-100 text-neutral-800"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-neutral-100 px-4 py-2 text-sm text-neutral-500">
                {tools.length > 0 ? `Calculando (${tools.join(", ")})…` : "Pensando…"}
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex gap-2 border-t border-neutral-200 p-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Escribí tu consulta…"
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
        <p className="mt-2 text-xs text-neutral-400">
          Última respuesta usó: {tools.join(", ")}
        </p>
      )}
    </section>
  );
}
