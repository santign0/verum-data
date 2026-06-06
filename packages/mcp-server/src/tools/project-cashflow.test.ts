import { describe, it, expect } from "vitest";
import { run } from "./project-cashflow.js";

/**
 * Caso de referencia (cifras en millones), calculado a mano para el año 1 (SPEC §5.3):
 *
 *   inversión = 50, base_sales = 100, growth = 0.10, vc_ratio = 0.6, fixed = 20,
 *   asset_value = 50, useful_life = 5 ⇒ amortización = 10,
 *   t = 0.35, IIBB = 0.0433, municipal = 0.012 (Mar del Plata),
 *   cobro = 90 días, pago = 30 días, años = 5
 *
 *   Año 1: ventas = 100 ; costos var = 60
 *          impuestos s/ventas = 100·(0.0433+0.012) = 100·0.0553 = 5.53
 *          EBIT = 100 − 60 − 20 − 5.53 − 10 = 4.47
 *          imp. ganancias = 4.47·0.35 = 1.5645 ; NOPAT = 2.9055
 *          AR = 100·90/365 = 24.6575342 ; AP = 60·30/365 = 4.9315068
 *          WC = 19.7260274 ; ΔWC = 19.7260274 (WC₀ = 0)
 *          FCF₁ = 2.9055 + 10 − 19.7260274 = −6.8205274
 */
const INPUT = {
  initial_investment: 50,
  base_sales: 100,
  growth_rate: 0.1,
  variable_cost_ratio: 0.6,
  fixed_costs: 20,
  asset_value: 50,
  useful_life_years: 5,
  tax_rate: 0.35,
  iibb_rate: 0.0433,
  municipal_rate: 0.012,
  collection_days: 90,
  payment_days: 30,
  years: 5,
};

describe("project_cashflow (T-105)", () => {
  const r = run(INPUT);

  it("año 0 = −inversión y hay N+1 flujos", () => {
    expect(r.cashflows[0]).toBe(-50);
    expect(r.cashflows).toHaveLength(6);
    expect(r.rows).toHaveLength(5);
  });

  it("amortización = valor de activos / vida útil", () => {
    expect(r.annual_depreciation).toBe(10);
    expect(r.rows[0].depreciation).toBe(10);
  });

  it("año 1 coincide con el cálculo de referencia (con impuestos sobre ventas)", () => {
    const y1 = r.rows[0];
    expect(y1.sales).toBeCloseTo(100, 10);
    expect(y1.revenue_taxes).toBeCloseTo(5.53, 10);
    expect(y1.ebit).toBeCloseTo(4.47, 10);
    expect(y1.income_tax).toBeCloseTo(1.5645, 10);
    expect(y1.nopat).toBeCloseTo(2.9055, 10);
    expect(y1.working_capital).toBeCloseTo(19.7260274, 6);
    expect(y1.free_cash_flow).toBeCloseTo(-6.8205274, 6);
  });

  it("las ventas crecen al ritmo del growth compuesto", () => {
    expect(r.rows[1].sales).toBeCloseTo(110, 10);
    expect(r.rows[4].sales).toBeCloseTo(100 * 1.1 ** 4, 10);
  });

  it("invariante FCF = NOPAT + amortización − ΔWC", () => {
    for (const row of r.rows) {
      expect(row.free_cash_flow).toBeCloseTo(
        row.nopat + row.depreciation - row.change_in_working_capital,
        10,
      );
    }
  });

  it("los impuestos sobre ventas reducen el EBIT (IIBB + municipal)", () => {
    const sinImpuestos = run({ ...INPUT, iibb_rate: 0, municipal_rate: 0 });
    expect(r.rows[0].ebit).toBeLessThan(sinImpuestos.rows[0].ebit);
    expect(r.rows[0].revenue_taxes).toBeCloseTo(5.53, 10);
    expect(sinImpuestos.rows[0].revenue_taxes).toBe(0);
  });

  it("sin descalce (cobro = pago = 0) el WC es 0 y FCF = NOPAT + amortización", () => {
    const r2 = run({ ...INPUT, collection_days: 0, payment_days: 0 });
    for (const row of r2.rows) {
      expect(row.working_capital).toBe(0);
      expect(row.free_cash_flow).toBeCloseTo(row.nopat + row.depreciation, 10);
    }
  });

  it("aplica IIBB 4,33% por defecto si no se pasa", () => {
    const r3 = run({
      initial_investment: 0,
      base_sales: 100,
      growth_rate: 0,
      variable_cost_ratio: 0.5,
      fixed_costs: 0,
      asset_value: 0,
      useful_life_years: 5,
      tax_rate: 0.35,
      collection_days: 0,
      payment_days: 0,
      years: 1,
    });
    expect(r3.rows[0].revenue_taxes).toBeCloseTo(4.33, 10); // 100·0.0433
  });
});
