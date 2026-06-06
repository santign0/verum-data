/**
 * Smoke test de la base (T-002).
 *
 * Verifica que la migración 0001_init.sql está aplicada y que se puede
 * insertar/leer/borrar contra Supabase. Requiere SUPABASE_URL y
 * SUPABASE_ANON_KEY en el entorno (o en .env).
 *
 * Uso: pnpm db:smoke
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../apps/web/src/lib/database.types";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error(
    "✗ Faltan SUPABASE_URL / SUPABASE_ANON_KEY. Completalos en .env antes de correr el smoke test.",
  );
  process.exit(1);
}

const supabase = createClient<Database>(url, key);

async function main(): Promise<void> {
  const name = `smoke-test-${Date.now()}`;

  // INSERT
  const { data: inserted, error: insertError } = await supabase
    .from("companies")
    .insert({ name })
    .select()
    .single();

  if (insertError) throw new Error(`insert falló: ${insertError.message}`);
  console.log(`✓ insert  → company ${inserted.id} (${inserted.name})`);

  // SELECT
  const { data: fetched, error: selectError } = await supabase
    .from("companies")
    .select("id, name, created_at")
    .eq("id", inserted.id)
    .single();

  if (selectError) throw new Error(`select falló: ${selectError.message}`);
  if (fetched.name !== name) throw new Error("el registro leído no coincide");
  console.log(`✓ select  → ${fetched.name} @ ${fetched.created_at}`);

  // DELETE (cleanup)
  const { error: deleteError } = await supabase
    .from("companies")
    .delete()
    .eq("id", inserted.id);

  if (deleteError) throw new Error(`delete falló: ${deleteError.message}`);
  console.log(`✓ delete  → company ${inserted.id} eliminada`);

  console.log("\n✅ DB smoke test OK: la migración está aplicada y el CRUD funciona.");
}

main().catch((err) => {
  console.error(`\n✗ DB smoke test FALLÓ: ${err.message}`);
  process.exit(1);
});
