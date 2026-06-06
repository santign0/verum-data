import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Cliente tipado de Supabase para el MVP (sin auth, una sesión demo).
 *
 * Usa la anon key — suficiente para el MVP sin RLS por usuario. Las env vars
 * se leen de SUPABASE_URL / SUPABASE_ANON_KEY (ver .env.example).
 */

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Faltan SUPABASE_URL y/o SUPABASE_ANON_KEY. Copiá .env.example a .env y completalas.",
  );
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);

export type { Database } from "./database.types";
