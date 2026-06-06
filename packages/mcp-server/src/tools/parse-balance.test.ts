import { describe, it, expect } from "vitest";
import { run, parseEsNumber } from "./parse-balance.js";

/**
 * Texto tal como lo extrae pdf-parse de fixtures/balance-ejemplo.pdf (T-003).
 * pdf-parse concatena etiqueta y valor: "Ventas$ 820".
 */
const BALANCE_TEXT = [
  "Estado de Situación Patrimonial",
  "Termos del Sur S.A. (PyME tipo Lumilagro)  -  Ejercicio 2025  (cifras en millones de ARS)",
  "ACTIVO",
  "Caja y bancos$ 25",
  "Créditos por ventas (cobro a 90 días)$ 180",
  "Bienes de cambio (inventario)$ 140",
  "Total Activo Corriente$ 345",
  "Bienes de uso (neto de amortizaciones)$ 220",
  "Amortizaciones acumuladas$ 80",
  "Total Activo No Corriente$ 220",
  "TOTAL ACTIVO$ 565",
  "PASIVO",
  "Deudas comerciales (pago a 30 días)$ 95",
  "Deudas bancarias corto plazo$ 70",
  "Total Pasivo Corriente$ 165",
  "Préstamos bancarios largo plazo$ 150",
  "Total Pasivo No Corriente$ 150",
  "TOTAL PASIVO$ 315",
  "PATRIMONIO NETO",
  "Total Patrimonio Neto$ 250",
  "Estado de Resultados",
  "RESULTADOS DEL EJERCICIO",
  "Ventas$ 820",
  "Costo de mercaderías vendidas$ -520",
  "Resultado bruto$ 300",
  "Gastos de administración y comercialización$ -150",
  "Amortizaciones del ejercicio$ -40",
  "Resultado operativo (EBIT)$ 110",
  "Intereses y gastos financieros$ -48",
  "Resultado antes de impuestos$ 62",
  "Impuesto a las ganancias (35%)$ -22",
  "Resultado neto$ 40",
  "NOTAS FINANCIERAS",
  "Deuda financiera total$ 220",
  "Costo de deuda (Kd) anual21,8%",
  "Tasa de impuesto a las ganancias35%",
  "Plazo promedio de cobro90 días",
  "Plazo promedio de pago a proveedores30 días",
].join("\n");

describe("parseEsNumber", () => {
  it("interpreta el formato es-AR", () => {
    expect(parseEsNumber("565")).toBe(565);
    expect(parseEsNumber("-520")).toBe(-520);
    expect(parseEsNumber("21,8")).toBe(21.8);
    expect(parseEsNumber("1.234,5")).toBe(1234.5);
    expect(parseEsNumber("1.234.567")).toBe(1234567);
  });
});

describe("parse_balance (T-102)", () => {
  const r = run({ text: BALANCE_TEXT });

  // Valores de referencia del balance-ejemplo (egresos como magnitud positiva).
  const expected = {
    fiscal_year: 2025,
    assets_current: 345,
    assets_non_current: 220,
    assets_total: 565,
    liabilities_current: 165,
    liabilities_non_current: 150,
    liabilities_total: 315,
    equity: 250,
    sales: 820,
    cogs: 520,
    opex: 150,
    depreciation: 40,
    ebit: 110,
    interest: 48,
    net_income: 40,
    financial_debt: 220,
    cost_of_debt: 0.218,
    tax_rate: 0.35,
    collection_days: 90,
    payment_days: 30,
  };

  for (const [key, value] of Object.entries(expected)) {
    it(`extrae ${key} = ${value}`, () => {
      expect(r[key as keyof typeof expected]).toBeCloseTo(value, 6);
    });
  }

  it("no marca campos faltantes y asigna confianza a cada uno", () => {
    expect(r.missing_fields).toEqual([]);
    expect(Object.keys(r.confidence)).toHaveLength(Object.keys(expected).length);
  });

  it("respeta la ecuación contable: Activo = Pasivo + Patrimonio", () => {
    expect(r.assets_total).toBe((r.liabilities_total ?? 0) + (r.equity ?? 0));
  });

  it("reporta los campos no encontrados en missing_fields", () => {
    const partial = run({ text: "Ventas$ 100\nTOTAL ACTIVO$ 500" });
    expect(partial.sales).toBe(100);
    expect(partial.assets_total).toBe(500);
    expect(partial.missing_fields).toContain("equity");
    expect(partial.missing_fields).toContain("tax_rate");
    expect(partial.confidence.equity).toBeUndefined();
  });
});
