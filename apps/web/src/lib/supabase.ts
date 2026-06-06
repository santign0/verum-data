import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Cliente tipado de Supabase para el MVP (sin auth, una sesión demo).
 *
 * Lazy y tolerante: si faltan las env vars, devuelve null en vez de tirar —
 * así la demo local funciona sin Supabase (la persistencia es best-effort) y se
 * activa automáticamente cuando se configuran SUPABASE_URL / SUPABASE_ANON_KEY.
 */

let cached: SupabaseClient<Database> | null | undefined;

export function getSupabase(): SupabaseClient<Database> | null {
  if (cached !== undefined) return cached;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.warn(
      "[supabase] SUPABASE_URL/SUPABASE_ANON_KEY no configuradas: la persistencia queda deshabilitada (demo local).",
    );
    cached = null;
    return cached;
  }

  cached = createClient<Database>(url, key);
  return cached;
}

export type { Database } from "./database.types";
