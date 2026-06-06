import { NextResponse } from "next/server";
// pdf-parse: importamos el subpath interno para evitar el código de debug de su index.
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { run as parseBalance } from "@cashflow/mcp-server/tools/parse-balance";
import { getSupabase } from "@/lib/supabase";
import type { Json } from "@/lib/database.types";

export const runtime = "nodejs";

const DEMO_COMPANY = "Demo PyME";

export async function POST(req: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Enviá el PDF como multipart/form-data." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "Subí un archivo PDF del balance." }, { status: 400 });
  }

  let text: string;
  try {
    const data = await pdfParse(Buffer.from(await file.arrayBuffer()));
    text = data.text ?? "";
  } catch {
    return NextResponse.json({ error: "No pude leer el PDF." }, { status: 422 });
  }
  if (!text.trim()) {
    return NextResponse.json(
      { error: "El PDF no tiene texto extraíble (¿es un escaneo/imagen?)." },
      { status: 422 },
    );
  }

  // En producción los plazos los pregunta el chat; en preview/local se derivan
  // automáticamente de los anexos (heurística).
  const deriveTerms = process.env.VERCEL_ENV !== "production";
  const parsed = parseBalance({ text, derive_terms: deriveTerms });

  // Persistencia best-effort: solo si Supabase está configurado.
  let persisted = false;
  let companyId: string | undefined;
  let balanceId: string | undefined;
  const supabase = getSupabase();
  if (supabase) {
    try {
      const { data: existing } = await supabase
        .from("companies")
        .select("id")
        .eq("name", DEMO_COMPANY)
        .limit(1)
        .maybeSingle();

      companyId = existing?.id;
      if (!companyId) {
        const { data: created, error } = await supabase
          .from("companies")
          .insert({ name: DEMO_COMPANY })
          .select("id")
          .single();
        if (error) throw error;
        companyId = created.id;
      }

      const { data: balance, error: balErr } = await supabase
        .from("balances")
        .insert({
          company_id: companyId,
          raw_text: text,
          parsed_json: parsed as unknown as Json,
          fiscal_year: parsed.fiscal_year,
        })
        .select("id")
        .single();
      if (balErr) throw balErr;

      balanceId = balance.id;
      persisted = true;
    } catch (e) {
      console.error("[balance] no se pudo persistir:", e);
    }
  }

  return NextResponse.json({ parsed, persisted, companyId, balanceId });
}
