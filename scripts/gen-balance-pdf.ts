/**
 * Genera fixtures/balance-ejemplo.pdf (T-003).
 *
 * Balance simple de una PyME de termos (tipo "Lumilagro") con partidas
 * numéricas extraíbles como texto: activos, pasivos, patrimonio, ventas,
 * costos, amortizaciones, costo de deuda y plazos de cobro/pago.
 *
 * Uso: pnpm gen:balance-pdf
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, "../fixtures/balance-ejemplo.pdf");

// Cifras en millones de ARS — Estado de Situación Patrimonial al 31/12/2025.
// Activo = Pasivo + Patrimonio Neto (565 = 315 + 250).
const EMPRESA = "Termos del Sur S.A. (PyME tipo Lumilagro)";
const ANIO_FISCAL = 2025;

async function main(): Promise<void> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // ---- Página 1: Estado de Situación Patrimonial ----
  const p1 = pdf.addPage([595, 842]); // A4
  let y = 800;

  const title = (page: PDFPage, text: string) => {
    page.drawText(text, { x: 50, y, size: 16, font: bold, color: rgb(0, 0, 0) });
    y -= 14;
    page.drawText(`${EMPRESA}  -  Ejercicio ${ANIO_FISCAL}  (cifras en millones de ARS)`, {
      x: 50, y, size: 9, font, color: rgb(0.3, 0.3, 0.3),
    });
    y -= 26;
  };

  const section = (page: PDFPage, text: string) => {
    y -= 6;
    page.drawText(text, { x: 50, y, size: 12, font: bold });
    y -= 18;
  };

  const line = (page: PDFPage, label: string, value: string, f: PDFFont = font) => {
    page.drawText(label, { x: 64, y, size: 11, font: f });
    page.drawText(value, { x: 470, y, size: 11, font: f });
    y -= 17;
  };

  title(p1, "Estado de Situación Patrimonial");

  section(p1, "ACTIVO");
  line(p1, "Caja y bancos", "$ 25");
  line(p1, "Créditos por ventas (cobro a 90 días)", "$ 180");
  line(p1, "Bienes de cambio (inventario)", "$ 140");
  line(p1, "Total Activo Corriente", "$ 345", bold);
  y -= 4;
  line(p1, "Bienes de uso (neto de amortizaciones)", "$ 220");
  line(p1, "Amortizaciones acumuladas", "$ 80");
  line(p1, "Total Activo No Corriente", "$ 220", bold);
  y -= 4;
  line(p1, "TOTAL ACTIVO", "$ 565", bold);

  section(p1, "PASIVO");
  line(p1, "Deudas comerciales (pago a 30 días)", "$ 95");
  line(p1, "Deudas bancarias corto plazo", "$ 70");
  line(p1, "Total Pasivo Corriente", "$ 165", bold);
  y -= 4;
  line(p1, "Préstamos bancarios largo plazo", "$ 150");
  line(p1, "Total Pasivo No Corriente", "$ 150", bold);
  y -= 4;
  line(p1, "TOTAL PASIVO", "$ 315", bold);

  section(p1, "PATRIMONIO NETO");
  line(p1, "Total Patrimonio Neto", "$ 250", bold);

  // ---- Página 2: Estado de Resultados ----
  const p2 = pdf.addPage([595, 842]);
  y = 800;
  title(p2, "Estado de Resultados");

  section(p2, "RESULTADOS DEL EJERCICIO");
  line(p2, "Ventas", "$ 820");
  line(p2, "Costo de mercaderías vendidas", "$ -520");
  line(p2, "Resultado bruto", "$ 300", bold);
  y -= 4;
  line(p2, "Gastos de administración y comercialización", "$ -150");
  line(p2, "Amortizaciones del ejercicio", "$ -40");
  line(p2, "Resultado operativo (EBIT)", "$ 110", bold);
  y -= 4;
  line(p2, "Intereses y gastos financieros", "$ -48");
  line(p2, "Resultado antes de impuestos", "$ 62", bold);
  line(p2, "Impuesto a las ganancias (35%)", "$ -22");
  line(p2, "Resultado neto", "$ 40", bold);

  section(p2, "NOTAS FINANCIERAS");
  line(p2, "Deuda financiera total", "$ 220");
  line(p2, "Costo de deuda (Kd) anual", "21,8%");
  line(p2, "Tasa de impuesto a las ganancias", "35%");
  line(p2, "Plazo promedio de cobro", "90 días");
  line(p2, "Plazo promedio de pago a proveedores", "30 días");

  // useObjectStreams:false => tabla xref clásica, compatible con pdf-parse (T-201).
  const bytes = await pdf.save({ useObjectStreams: false });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, bytes);
  console.log(`✓ PDF generado: ${OUT} (${bytes.length} bytes, ${pdf.getPageCount()} páginas)`);
}

main().catch((err) => {
  console.error(`✗ Falló la generación del PDF: ${err.message}`);
  process.exit(1);
});
