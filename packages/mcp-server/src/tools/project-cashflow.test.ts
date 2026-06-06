import { describe, it, expect } from "vitest";
import { run } from "./project-cashflow.js";

/**
 * Caso de referencia (cifras en millones), calculado a mano para el año 1:
 *
 *   inversión = 50, base_sales = 100, growth = 0.10, vc_ratio = 0.6,
 *   fixed = 20, dep = 10, t = 0.35, cobro = 90 días, pago = 30 días, años = 5
 *
 *   Año 1: ventas = 100 ; costos var = 60 ; EBIT = 100−60−20−10 = 10
 *          impuesto = 10·0.35 = 3.5 ; NOPAT = 6.5
 *          AR = 100·90/365 = 24.6575342 ; AP = 60·30/365 = 4.9315068
 *          WC = 19.7260274 ; ΔWC = 19.7260274 (WC₀ = 0)
 *          FCF₁ = 6.5 + 10 − 19.7260274 = −3.2260274
 */
const INPUT = {
  initial_investment: 50,
  base_sales: 100,
  growth_rate: 0.1,
  variable_cost_ratio: 0.6,
  fixed_costs: 20,
  depreciation: 10,
  tax_rate: 0.35,
  collection_days: 90,
  payment_days: 30,
  years: 5,
};

describe("project_cashflow (T-105)", () => {
  const r = run(INPUT);

  it("año 0 = −inversión y hay N+1 flujos", () => {
    expect(r.cashflows[0]).toBe(-50);
    expect(r.cashflows).toHaveLength(6); // año 0..5
    expect(r.rows).toHaveLength(5);
  });

  it("año 1 coincide con el cálculo de referencia", () => {
    const y1 = r.rows[0];
    expect(y1.sales).toBeCloseTo(100, 10);
    expect(y1.ebit).toBeCloseTo(10, 10);
    expect(y1.taxes).toBeCloseTo(3.5, 10);
    expect(y1.nopat).toBeCloseTo(6.5, 10);
    expect(y1.working_capital).toBeCloseTo(19.7260274, 6);
    expect(y1.change_in_working_capital).toBeCloseTo(19.7260274, 6);
    expect(y1.free_cash_flow).toBeCloseTo(-3.2260274, 6);
  });

  it("las ventas crecen al ritmo del growth compuesto", () => {
    expect(r.rows[1].sales).toBeCloseTo(110, 10);
    expect(r.rows[4].sales).toBeCloseTo(100 * 1.1 ** 4, 10);
  });

  it("invariante FCF = NOPAT + amortización − ΔWC en cada año", () => {
    for (const row of r.rows) {
      expect(row.free_cash_flow).toBeCloseTo(
        row.nopat + row.depreciation - row.change_in_working_capital,
        10,
      );
    }
  });

  it("sin descalce (cobro = pago = 0) el WC es 0 y FCF = NOPAT + amortización", () => {
    const r2 = run({ ...INPUT, collection_days: 0, payment_days: 0 });
    for (const row of r2.rows) {
      expect(row.working_capital).toBe(0);
      expect(row.free_cash_flow).toBeCloseTo(row.nopat + row.depreciation, 10);
    }
  });

  it("más días de cobro empeoran el FCF del año 1 (descalce)", () => {
    const peor = run({ ...INPUT, collection_days: 180 });
    expect(peor.rows[0].free_cash_flow).toBeLessThan(r.rows[0].free_cash_flow);
  });
});
