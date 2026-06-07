"use client";

import { useState } from "react";
import type { ParseBalanceOutput } from "@cashflow/mcp-server/tools/parse-balance";

/**
 * Genera la planilla de valuación (.xlsx) con los resultados que calcula el
 * motor. Los supuestos vienen del balance + lo acordado en el ping-pong
 * (assumptions); no hay carga manual.
 */
export function ExportButton({
  balance,
  assumptions,
  companyName,
  usdRate,
}: {
  balance: ParseBalanceOutput;
  assumptions?: unknown;
  companyName?: string;
  usdRate?: number;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function exportXlsx() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ balance, assumptions, companyName, usd_rate: usdRate }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "No se pudo generar el Excel.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "planilla-valuacion.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Error de red al exportar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end">
      <button
        onClick={() => void exportXlsx()}
        disabled={loading}
        className="rounded-lg border border-emerald-600 px-3 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-40"
      >
        {loading ? "Generando…" : "⬇ Exportar planilla (Excel)"}
      </button>
      {error && <span className="mt-1 text-xs text-red-600">{error}</span>}
    </div>
  );
}
