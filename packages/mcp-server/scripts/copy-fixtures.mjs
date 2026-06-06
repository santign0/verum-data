// Copia los .json de src/fixtures a dist/fixtures (tsc no emite archivos .json).
import { mkdirSync, readdirSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const srcDir = join(root, "src", "fixtures");
const outDir = join(root, "dist", "fixtures");

mkdirSync(outDir, { recursive: true });
const jsons = readdirSync(srcDir).filter((f) => f.endsWith(".json"));
for (const f of jsons) {
  copyFileSync(join(srcDir, f), join(outDir, f));
}
console.log(`✓ Copiados ${jsons.length} fixture(s) JSON a dist/fixtures`);
