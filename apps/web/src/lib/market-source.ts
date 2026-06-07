import { getSupabase } from "@/lib/supabase";

/**
 * Lectura de datos de mercado desde la capa de datos (ARQUITECTURA §3): el motor
 * lee de `market_metrics` (sembrada por seed/pipeline) con **fallback al fixture**.
 *
 * En el MVP, si no hay Supabase configurado o la tabla está vacía, se devuelve
 * null y el consumidor usa el fixture (get_market_data del MCP server). El LLM
 * nunca scrapea: solo lee datos ya ingestados o el fixture.
 */
export async function getMarketMetricsFromDb(): Promise<Record<string, number> | null> {
  const supabase = getSupabase();
  if (!supabase) return null; // sin DB → fallback al fixture
  try {
    const { data, error } = await supabase.from("market_metrics").select("key, value");
    if (error || !data || data.length === 0) return null;
    const map: Record<string, number> = {};
    for (const row of data) map[row.key] = row.value;
    return map;
  } catch {
    return null; // ante cualquier problema, fallback al fixture
  }
}
