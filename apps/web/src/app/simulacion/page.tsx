"use client";

import { useState } from "react";
import type { ParseBalanceOutput } from "@cashflow/mcp-server/tools/parse-balance";
import { Chat } from "@/components/Chat";
import { ExportButton } from "@/components/ExportButton";

// Inflación mock (coincide con market-data.json) para dolarizar el Kd en la UI.
const INFLATION_MOCK = 0.2;

type FieldKind = "money" | "percent" | "days" | "year";
type NumericKey = Exclude<keyof ParseBalanceOutput, "confidence" | "missing_fields">;

type FieldMeta = { key: NumericKey; label: string; kind: FieldKind };
type FieldGroup = { title: string; fields: FieldMeta[] };

const GROUPS: FieldGroup[] = [
  {
    title: "Activos y pasivos",
    fields: [
      { key: "assets_current", label: "Activo corriente", kind: "money" },
      { key: "assets_non_current", label: "Activo no corriente", kind: "money" },
      { key: "assets_total", label: "Total activo", kind: "money" },
      { key: "liabilities_current", label: "Pasivo corriente", kind: "money" },
      { key: "liabilities_non_current", label: "Pasivo no corriente", kind: "money" },
      { key: "liabilities_total", label: "Total pasivo", kind: "money" },
      { key: "equity", label: "Patrimonio neto", kind: "money" },
      { key: "financial_debt", label: "Deuda financiera", kind: "money" },
    ],
  },
  {
    title: "Resultados del ejercicio",
    fields: [
      { key: "sales", label: "Ventas", kind: "money" },
      { key: "cogs", label: "Costo de ventas", kind: "money" },
      { key: "opex", label: "Gastos de adm. y comercialización", kind: "money" },
      { key: "depreciation", label: "Amortizaciones", kind: "money" },
      { key: "ebit", label: "Resultado operativo (EBIT)", kind: "money" },
      { key: "interest", label: "Intereses y gastos financieros", kind: "money" },
      { key: "net_income", label: "Resultado neto", kind: "money" },
    ],
  },
  {
    title: "Condiciones financieras",
    fields: [
      { key: "cost_of_debt", label: "Costo de deuda (Kd)", kind: "percent" },
      { key: "tax_rate", label: "Tasa de impuesto", kind: "percent" },
      { key: "collection_days", label: "Plazo de cobro", kind: "days" },
      { key: "payment_days", label: "Plazo de pago", kind: "days" },
      { key: "fiscal_year", label: "Año fiscal", kind: "year" },
    ],
  },
];

type Values = Record<NumericKey, number | null>;

function toValues(parsed: ParseBalanceOutput): Values {
  const v = {} as Values;
  for (const group of GROUPS) {
    for (const f of group.fields) v[f.key] = parsed[f.key] as number | null;
  }
  return v;
}

/** Valor a mostrar en el input. Moneda con separador de miles (10.000.000). */
function toDisplay(value: number | null, kind: FieldKind): string {
  if (value === null || Number.isNaN(value)) return "";
  if (kind === "money") return value.toLocaleString("es-AR", { maximumFractionDigits: 2 });
  if (kind === "percent") return String(+(value * 100).toFixed(4));
  return String(value);
}

/** Valor a guardar a partir del input. */
function fromDisplay(raw: string, kind: FieldKind): number | null {
  if (raw.trim() === "") return null;
  if (kind === "money") {
    // Quita separadores de miles (puntos); coma = decimal.
    const n = Number(raw.replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, ""));
    return Number.isNaN(n) ? null : n;
  }
  const n = Number(raw);
  if (Number.isNaN(n)) return null;
  return kind === "percent" ? n / 100 : n;
}

const suffix: Record<FieldKind, string> = { money: "$", percent: "%", days: "días", year: "" };

export default function SimulacionPage() {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [values, setValues] = useState<Values | null>(null);
  const [parsed, setParsed] = useState<ParseBalanceOutput | null>(null);
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [persisted, setPersisted] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [usdRate, setUsdRate] = useState(1460); // dólar hoy (mock), editable a mano

  async function upload(file: File) {
    setStatus("loading");
    setError(null);
    setFileName(file.name);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/balance", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo procesar el balance.");
        setStatus("error");
        return;
      }
      const parsedData = data.parsed as ParseBalanceOutput;
      setParsed(parsedData);
      setValues(toValues(parsedData));
      setMissing(new Set(parsedData.missing_fields));
      setPersisted(Boolean(data.persisted));
      setStatus("done");
    } catch {
      setError("Error de red al subir el balance.");
      setStatus("error");
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void upload(file);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <header className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight">Verum Data</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Subí el balance de tu PyME. Es el <strong>ancla de verdad</strong>: a partir de
          ahí construimos la simulación.
        </p>
      </header>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging ? "border-emerald-500 bg-emerald-50" : "border-neutral-300 hover:border-neutral-400"
        }`}
      >
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
          }}
        />
        <span className="text-sm font-medium">
          {fileName ?? "Arrastrá el PDF del balance o hacé clic para elegirlo"}
        </span>
        <span className="mt-1 text-xs text-neutral-400">Solo PDF · último balance auditado</span>
      </label>

      {status === "loading" && (
        <p className="mt-6 text-sm text-neutral-500">Leyendo el balance…</p>
      )}
      {status === "error" && error && (
        <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      {status === "done" && values && (
        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Partidas extraídas</h2>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-xs text-neutral-500">
                Dólar
                <input
                  type="number"
                  step="any"
                  value={usdRate}
                  onChange={(e) => setUsdRate(Number(e.target.value) || 0)}
                  className="w-20 rounded-md border border-neutral-200 px-2 py-1 text-right text-xs"
                  aria-label="Cotización del dólar (ARS/USD)"
                />
              </label>
              {parsed && <ExportButton balance={{ ...parsed, ...values }} usdRate={usdRate} />}
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  persisted ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                }`}
              >
                {persisted ? "Guardado" : "Demo local"}
              </span>
            </div>
          </div>

          {missing.size > 0 && (
            <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Algunos datos no se detectaron con confianza. Están marcados en ámbar —
              completalos o corregilos antes de seguir.
            </p>
          )}

          <div className="space-y-6">
            {GROUPS.map((group) => (
              <div key={group.title} className="rounded-xl border border-neutral-200 p-4">
                <h3 className="mb-3 text-sm font-semibold text-neutral-700">{group.title}</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {group.fields.map((f) => {
                    const isMissing = missing.has(f.key);

                    // Kd: mostramos SOLO el costo de deuda después de impuestos y
                    // dolarizado (el que usa el WACC); el nominal en pesos se obvia.
                    if (f.key === "cost_of_debt") {
                      const kd = values.cost_of_debt;
                      const tax = values.tax_rate;
                      const kdAtUsd =
                        kd !== null && tax !== null
                          ? ((1 + kd) / (1 + INFLATION_MOCK) - 1) * (1 - tax)
                          : null;
                      return (
                        <label key={f.key} className="flex flex-col gap-1">
                          <span className="text-xs text-neutral-500">
                            Costo de deuda (Kd) · after-tax, USD
                          </span>
                          <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2">
                            <span className="w-full text-sm text-neutral-800">
                              {kdAtUsd !== null ? (kdAtUsd * 100).toFixed(1) : "—"}
                            </span>
                            <span className="text-xs text-neutral-400">%</span>
                          </div>
                          <span className="text-xs text-neutral-400">
                            Dolarizado y neto de impuestos; es el que entra al WACC.
                          </span>
                        </label>
                      );
                    }

                    return (
                      <label key={f.key} className="flex flex-col gap-1">
                        <span className="text-xs text-neutral-500">{f.label}</span>
                        <div
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                            isMissing ? "border-amber-400 bg-amber-50" : "border-neutral-200"
                          }`}
                        >
                          <input
                            type={f.kind === "money" ? "text" : "number"}
                            inputMode={f.kind === "money" ? "decimal" : undefined}
                            step="any"
                            data-testid={`field-${f.key}`}
                            value={toDisplay(values[f.key], f.kind)}
                            placeholder={isMissing ? "Completá este dato" : ""}
                            onChange={(e) =>
                              setValues((prev) =>
                                prev ? { ...prev, [f.key]: fromDisplay(e.target.value, f.kind) } : prev,
                              )
                            }
                            className="w-full bg-transparent text-sm outline-none"
                          />
                          {suffix[f.kind] && (
                            <span className="text-xs text-neutral-400">{suffix[f.kind]}</span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {status === "done" && parsed && values && (
        <Chat balance={{ ...parsed, ...values }} />
      )}
    </main>
  );
}
