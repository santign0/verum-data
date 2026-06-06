import { config } from "dotenv";
import { resolve } from "node:path";

/**
 * Carga el .env de la raíz del monorepo (Next corre desde apps/web, así que
 * su carga automática no alcanza el .env raíz). No pisa variables ya presentes
 * en el entorno. Idempotente.
 */
let loaded = false;

export function loadEnv(): void {
  if (loaded) return;
  config({ path: resolve(process.cwd(), "../../.env") });
  config(); // también un .env local en apps/web, si existe
  loaded = true;
}
