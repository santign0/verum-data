import { describe, it, expect } from "vitest";
import { run } from "./calc-term-gap.js";

/**
 * Ejemplo del spec (§5.5): una venta de $100 cobrada a ~110 días con tasa alta
 * vale ≈ $84 hoy.
 *
 *   tasa anual = 0.78 ⇒ tasa diaria = 1.78^(1/365) − 1
 *   VP = 100 / 1.78^(110/365) = 84.05  ⇒  pérdida ≈ 15.95 (15.95%)
 */
describe("calc_term_gap (T-107)", () => {
  it("reproduce el ejemplo del spec: $100 a 110 días ≈ $84", () => {
    const r = run({ amount: 100, collection_days: 110, payment_days: 0, annual_rate: 0.78 });
    expect(r.present_value).toBeCloseTo(84.05, 1);
    expect(r.present_value).toBeGreaterThan(83);
    expect(r.present_value).toBeLessThan(85);
    expect(r.loss_absolute).toBeCloseTo(100 - r.present_value, 10);
    expect(r.loss_pct).toBeCloseTo(r.loss_absolute / 100, 10);
  });

  it("calcula la tasa diaria efectiva desde la anual", () => {
    const r = run({ amount: 100, collection_days: 110, annual_rate: 0.78 });
    expect(r.daily_rate).toBeCloseTo(1.78 ** (1 / 365) - 1, 12);
    // Consistencia: VP = monto/(1+tasa_diaria)^días
    expect(r.present_value).toBeCloseTo(100 / (1 + r.daily_rate) ** 110, 8);
  });

  it("calcula el descalce neto (cobro − pago)", () => {
    const r = run({ amount: 100, collection_days: 90, payment_days: 30, annual_rate: 0.5 });
    expect(r.net_gap_days).toBe(60);
    expect(r.explanation).toMatch(/descalce/i);
  });

  it("sin plazo de cobro no hay pérdida (VP = monto)", () => {
    const r = run({ amount: 100, collection_days: 0, annual_rate: 0.78 });
    expect(r.present_value).toBeCloseTo(100, 10);
    expect(r.loss_absolute).toBeCloseTo(0, 10);
    expect(r.loss_pct).toBeCloseTo(0, 10);
  });

  it("a mayor tasa, mayor pérdida por descalce", () => {
    const baja = run({ amount: 100, collection_days: 110, annual_rate: 0.3 });
    const alta = run({ amount: 100, collection_days: 110, annual_rate: 1.2 });
    expect(alta.loss_absolute).toBeGreaterThan(baja.loss_absolute);
  });
});
