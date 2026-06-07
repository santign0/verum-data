/**
 * Siembra market_metrics desde el fixture (ARQUITECTURA §3): en el MVP NO hay
 * scraping — los datos de mercado se cargan una vez desde market-data.json.
 * Post-MVP, un pipeline programado reemplaza este seed con datos reales.
 *
 * Uso: pnpm db:seed-market   (requiere SUPABASE_URL / SUPABASE_ANON_KEY)
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../apps/web/src/lib/database.types";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error("✗ Faltan SUPABASE_URL / SUPABASE_ANON_KEY.");
  process.exit(1);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturePath = resolve(__dirname, "../packages/mcp-server/src/fixtures/market-data.json");
const data = JSON.parse(readFileSync(fixturePath, "utf-8"));

const SOURCE = "fixture:market-data.json";
const rows: { key: string; value: number; source: string }[] = [];
const push = (k: string, v: number) => rows.push({ key: k, value: v, source: SOURCE });

for (const [k, v] of Object.entries(data.macro)) push(`macro.${k}`, v as number);
push("revenue_taxes.iibb_rate", data.revenue_taxes.iibb_rate);
for (const [muni, v] of Object.entries(data.revenue_taxes.municipal_rates)) {
  push(`revenue_taxes.municipal.${muni}`, v as number);
}
for (const [ticker, c] of Object.entries<Record<string, unknown>>(data.comparables)) {
  for (const field of ["price_usd", "beta", "debt_to_equity", "sector_return"] as const) {
    if (typeof c[field] === "number") push(`comparable.${ticker}.${field}`, c[field] as number);
  }
}

async function main(): Promise<void> {
  const supabase = createClient<Database>(url!, key!);
  const { error } = await supabase
    .from("market_metrics")
    .upsert(rows.map((r) => ({ ...r, fetched_at: new Date().toISOString() })), { onConflict: "key" });
  if (error) throw new Error(error.message);
  console.log(`✅ market_metrics sembrada: ${rows.length} métricas desde el fixture.`);
}

main().catch((e) => {
  console.error("✗ seed falló:", e.message);
  process.exit(1);
});
