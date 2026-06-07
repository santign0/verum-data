import ExcelJS from "exceljs";
import { runValuation } from "@cashflow/mcp-server/valuation";
import type { ParseBalanceOutput } from "@cashflow/mcp-server/tools/parse-balance";
import { buildValuationInput } from "@/lib/valuation-inputs";

export const runtime = "nodejs";

interface ExportRequest {
  balance: ParseBalanceOutput;
  assumptions?: unknown;
  companyName?: string;
  usd_rate?: number; // cotización del dólar (ARS/USD) para mostrar montos en USD
}

const MONEY = '#,##0';
const USD = '#,##0';
const PCT = '0.0%';

export async function POST(req: Request): Promise<Response> {
  let body: ExportRequest;
  try {
    body = (await req.json()) as ExportRequest;
  } catch {
    return new Response(JSON.stringify({ error: "Body inválido." }), { status: 400 });
  }
  if (!body?.balance) {
    return new Response(JSON.stringify({ error: "Falta el balance." }), { status: 400 });
  }

  const input = buildValuationInput(body.balance, body.assumptions);
  const v = runValuation(input);

  // Cotización del dólar (editable). Default: la del fixture vía get_market_data.
  const usdRate = body.usd_rate && body.usd_rate > 0 ? body.usd_rate : v.market.usd_rate;
  const toUsd = (ars: number) => ars / usdRate;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Verum Data";
  wb.created = new Date();

  // ---- Resumen ----
  const resumen = wb.addWorksheet("Resumen");
  resumen.columns = [{ width: 32 }, { width: 22 }];
  resumen.addRow(["Verum Data — Valuación"]);
  resumen.getRow(1).font = { bold: true, size: 14 };
  resumen.addRow([body.companyName ?? "Empresa", ""]);
  resumen.addRow([]);
  const verdictTxt = { verde: "🟢 VERDE — crea valor", amarillo: "🟡 AMARILLO — equilibrio", rojo: "🔴 ROJO — destruye valor" }[v.npv.verdict];
  resumen.addRow(["Veredicto", verdictTxt]);
  const vanRow = resumen.addRow(["VAN (VPN) en $", v.npv.npv]);
  vanRow.getCell(2).numFmt = MONEY;
  const vanUsdRow = resumen.addRow(["VAN (VPN) en USD", toUsd(v.npv.npv)]);
  vanUsdRow.getCell(2).numFmt = USD;
  const tirRow = resumen.addRow(["TIR", v.npv.irr ?? "n/d"]);
  if (v.npv.irr !== null) tirRow.getCell(2).numFmt = PCT;
  const waccRow = resumen.addRow(["WACC (nominal $)", v.wacc.wacc]);
  waccRow.getCell(2).numFmt = PCT;
  const rateRow = resumen.addRow(["Cotización dólar (ARS/USD)", usdRate]);
  rateRow.getCell(2).numFmt = MONEY;

  // ---- WACC ----
  const w = wb.addWorksheet("WACC");
  w.columns = [{ width: 34 }, { width: 18 }];
  w.addRow(["Componente", "Valor"]).font = { bold: true };
  const wlines: [string, number, string][] = [
    ["Beta desapalancado (βu)", v.wacc.beta_unlevered, "0.000"],
    ["Beta reapalancado (βL PyME)", v.wacc.beta_relevered, "0.000"],
    ["D/E de la PyME", v.wacc.pyme_debt_to_equity, "0.00"],
    ["Tasa libre de riesgo", v.wacc.risk_free, PCT],
    ["Prima de mercado", v.wacc.market_premium, PCT],
    ["Riesgo país", v.wacc.country_risk, PCT],
    ["Costo del patrimonio (Ke)", v.wacc.ke, PCT],
    ["Kd después de impuestos", v.wacc.kd_after_tax, PCT],
    ["Ponderación equity (E/V)", v.wacc.weight_equity, PCT],
    ["Ponderación deuda (D/V)", v.wacc.weight_debt, PCT],
    ["Inflación anual", v.wacc.inflation_annual, PCT],
    ["WACC en USD", v.wacc.wacc_usd, PCT],
    ["WACC nominal en pesos", v.wacc.wacc, PCT],
  ];
  for (const [label, val, fmt] of wlines) {
    const r = w.addRow([label, val]);
    r.getCell(2).numFmt = fmt;
  }

  // ---- Flujos (años 0..N) ----
  const f = wb.addWorksheet("Flujos");
  const header = [
    "Concepto",
    "Año 0",
    ...v.cashflow.rows.map((r) => `Año ${r.year}`),
  ];
  f.addRow(header).font = { bold: true };
  const rows = v.cashflow.rows;
  const wacc = v.wacc.wacc;
  const line = (label: string, year0: number | "", values: number[]) => {
    const row = f.addRow([label, year0, ...values]);
    for (let c = 2; c <= header.length; c++) row.getCell(c).numFmt = MONEY;
    return row;
  };
  line("Ventas", "", rows.map((r) => r.sales));
  line("Costos variables", "", rows.map((r) => -r.variable_costs));
  line("Costos fijos", "", rows.map((r) => -r.fixed_costs));
  line("Impuestos s/ventas (IIBB+municipal)", "", rows.map((r) => -r.revenue_taxes));
  line("Amortización", "", rows.map((r) => -r.depreciation));
  line("EBIT", "", rows.map((r) => r.ebit));
  line("Impuesto a las ganancias", "", rows.map((r) => -r.income_tax));
  line("NOPAT", "", rows.map((r) => r.nopat));
  line("Capital de trabajo", "", rows.map((r) => r.working_capital));
  line("Δ Capital de trabajo", "", rows.map((r) => -r.change_in_working_capital));
  line("Inversión inicial", -input.initial_investment, rows.map(() => 0));
  line("Flujo de fondos (FCF)", v.cashflow.cashflows[0], v.cashflow.cashflows.slice(1));
  line("FCF en USD", toUsd(v.cashflow.cashflows[0]), v.cashflow.cashflows.slice(1).map(toUsd));
  const discounted = v.cashflow.cashflows.map((cf, t) => cf / (1 + wacc) ** t);
  line("FCF descontado", discounted[0], discounted.slice(1));
  const vanRow2 = f.addRow(["VAN (Σ FCF descontado)", v.npv.npv]);
  vanRow2.font = { bold: true };
  vanRow2.getCell(2).numFmt = MONEY;
  f.columns.forEach((col) => (col.width = 22));

  // ---- Descalce ----
  const d = wb.addWorksheet("Descalce de plazos");
  d.columns = [{ width: 34 }, { width: 20 }];
  d.addRow(["Concepto", "Valor"]).font = { bold: true };
  const dgap: [string, number, string][] = [
    ["Venta nominal", v.termGap.nominal_amount, MONEY],
    ["Valor presente (a " + v.termGap.net_gap_days + "d)", v.termGap.present_value, MONEY],
    ["Pérdida por descalce", v.termGap.loss_absolute, MONEY],
    ["Pérdida %", v.termGap.loss_pct, PCT],
    ["Días de descalce neto", v.termGap.net_gap_days, "0"],
  ];
  for (const [label, val, fmt] of dgap) {
    const r = d.addRow([label, val]);
    r.getCell(2).numFmt = fmt;
  }

  // ---- Supuestos ----
  const s = wb.addWorksheet("Supuestos");
  s.columns = [{ width: 30 }, { width: 20 }];
  s.addRow(["Supuesto", "Valor"]).font = { bold: true };
  for (const [k, val] of Object.entries(v.inputs)) {
    // El Kd nominal en pesos se obvia; el que importa (after-tax USD) va en la hoja WACC.
    if (k === "cost_of_debt") continue;
    s.addRow([k, val as string | number]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const filename = `planilla-valuacion-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new Response(buffer, {
    status: 200,
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename}"`,
    },
  });
}
