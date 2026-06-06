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

/**
 * Formato de estados financieros reales (NIIF), como los de Havanna:
 * etiqueta + nº de nota + dos columnas (toma la primera, año más reciente),
 * separador de miles es-AR y negativos entre paréntesis.
 */
const NIIF_TEXT = [
  "Estado Consolidado de Situación Financiera",
  "Al 31 de diciembre de 2025 y 2024",
  " 31.12.2025 31.12.2024",
  "ACTIVO",
  "Total del Activo no corriente88.454.041.417          85.687.228.983",
  "Total del Activo corriente49.121.195.122          47.786.949.508",
  "Total del Activo137.575.236.539        133.474.178.491",
  "Total del Pasivo no corriente44.523.641.637          19.498.000.000",
  "Total del Pasivo corriente",
  "29.482.710.714",
  "Total del Pasivo74.006.352.351",
  "Total del Patrimonio63.568.884.188",
  "Estado Consolidado de Resultados",
  " Ingresos por ventas ",
  "7",
  "     157.888.483.622 ",
  "     155.123.066.526 ",
  " Costo de ventas ",
  "10",
  "     (77.959.284.488)",
  " Ganancia operativa ",
  "27.746.275.711",
  " Costos financieros ",
  "9",
  "     (17.866.594.346)",
  " Resultado antes del impuesto a las ganancias ",
  "19.588.792.844",
  " Impuesto a las ganancias ",
  "11",
  "     (7.693.188.533)",
  " Resultado del ejercicio ",
  "11.895.604.311",
].join("\n");

describe("parse_balance — formato NIIF real (T-201/Havanna)", () => {
  const r = run({ text: NIIF_TEXT });

  it("toma la primera columna (ejercicio más reciente) de la situación financiera", () => {
    expect(r.assets_total).toBe(137_575_236_539);
    expect(r.assets_current).toBe(49_121_195_122);
    expect(r.assets_non_current).toBe(88_454_041_417);
    expect(r.liabilities_total).toBe(74_006_352_351);
    expect(r.liabilities_current).toBe(29_482_710_714);
    expect(r.liabilities_non_current).toBe(44_523_641_637);
    expect(r.equity).toBe(63_568_884_188);
  });

  it("respeta la ecuación contable", () => {
    expect(r.assets_total).toBe((r.liabilities_total ?? 0) + (r.equity ?? 0));
  });

  it("extrae el estado de resultados con negativos entre paréntesis", () => {
    expect(r.sales).toBe(157_888_483_622);
    expect(r.cogs).toBe(77_959_284_488); // (77.959.284.488) → magnitud
    expect(r.ebit).toBe(27_746_275_711);
    expect(r.interest).toBe(17_866_594_346);
    expect(r.net_income).toBe(11_895_604_311);
  });

  it("detecta el año fiscal más reciente, no el comparativo", () => {
    expect(r.fiscal_year).toBe(2025);
  });

  it("no confunde el nº de nota con un monto", () => {
    // 'Ingresos por ventas / 7 / 157.888...' no debe devolver 7
    expect(r.sales).not.toBe(7);
  });

  it("deriva la tasa de impuesto efectiva del estado de resultados", () => {
    // (19.588.792.844 − 11.895.604.311) / 19.588.792.844 ≈ 0.3927
    expect(r.tax_rate).toBeCloseTo(0.3927, 3);
    expect(r.missing_fields).not.toContain("tax_rate");
  });

  it("NO deriva plazos por defecto (derive_terms=false → los pregunta el chat)", () => {
    expect(r.collection_days).toBeNull();
    expect(r.payment_days).toBeNull();
    expect(r.missing_fields).toContain("collection_days");
  });

  it("con derive_terms estima el plazo de cobro resolviendo la nota pegada", () => {
    // 'Créditos por ventas 1621.234.036.070' (nota 16 pegada) / ventas · 365 ≈ 49 días
    // (descarta la lectura 621.234... que daría >1000 días)
    const text = NIIF_TEXT + "\nCréditos por ventas 1621.234.036.070";
    const d = run({ text, derive_terms: true });
    expect(d.collection_days).toBe(49);
    expect(d.confidence.collection_days).toBe(0.5);
    expect(d.missing_fields).not.toContain("collection_days");
  });

  it("con derive_terms estima deuda financiera (préstamos) y deriva el Kd", () => {
    const text = NIIF_TEXT + "\nPréstamos (Nota 25) 35.503.231.856";
    const d = run({ text, derive_terms: true });
    expect(d.financial_debt).toBe(35_503_231_856);
    // Kd = intereses 17.866.594.346 / 35.503.231.856 ≈ 0.503
    expect(d.cost_of_debt).toBeCloseTo(0.503, 2);
    expect(d.confidence.financial_debt).toBe(0.4);
  });
});
