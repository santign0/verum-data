import { describe, it, expect } from "vitest";
import { run } from "./calc-wacc.js";

/**
 * Caso de referencia (balance-ejemplo + mocks), calculado a mano (SPEC §5.1):
 *
 *   E = 250, D = 220 ⇒ (D/E)_pyme = 0.88 ; Kd = 0.218 ; t = 0.35
 *   comparable: βL = 1.2 ; (D/E)_comp = 0.08
 *   risk_free = 0.043 ; market_premium = 0.055 ; riesgo país = 650 bps = 0.065
 *   inflación = 0.20
 *
 *   βu = 1.2 / (1 + 0.65·0.08) = 1.2 / 1.052           = 1.14068441
 *   βL_pyme = 1.14068441 · (1 + 0.65·0.88) = ·1.572     = 1.79315589
 *   Ke = 0.043 + 1.79315589·0.055 + 0.065              = 0.20662357
 *   Kd·(1−t) = 0.218·0.65                              = 0.1417
 *   wE = 250/470 = 0.53191489 ; wD = 220/470 = 0.46808511
 *   WACC_usd = 0.53191489·0.20662357 + 0.46808511·0.1417 = 0.17623381
 *   WACC = (1+0.17623381)·(1+0.20) − 1                 = 0.41148057
 */
const INPUT = {
  equity: 250,
  debt: 220,
  cost_of_debt: 0.218,
  tax_rate: 0.35,
  risk_free: 0.043,
  comparable_beta: 1.2,
  comparable_debt_to_equity: 0.08,
  market_premium: 0.055,
  country_risk_bps: 650,
  inflation_annual: 0.2,
};

describe("calc_wacc (T-104)", () => {
  const r = run(INPUT);

  it("desapalanca y reapalanca el beta (Hamada)", () => {
    expect(r.beta_unlevered).toBeCloseTo(1.14068441, 6);
    expect(r.beta_relevered).toBeCloseTo(1.79315589, 6);
    expect(r.pyme_debt_to_equity).toBeCloseTo(0.88, 10);
  });

  it("Ke (CAPM con beta reapalancado) = 0.20662357", () => {
    expect(r.ke).toBeCloseTo(0.20662357, 6);
  });

  it("Kd después de impuestos = 0.1417", () => {
    expect(r.kd_after_tax).toBeCloseTo(0.1417, 10);
  });

  it("ponderaciones E/(D+E) y D/(D+E)", () => {
    expect(r.weight_equity).toBeCloseTo(250 / 470, 10);
    expect(r.weight_debt).toBeCloseTo(220 / 470, 10);
  });

  it("WACC en USD = 0.17623381 (antes de inflación)", () => {
    expect(r.wacc_usd).toBeCloseTo(0.17623381, 6);
  });

  it("WACC nominal en pesos (Fisher) = 0.41148057", () => {
    expect(r.wacc).toBeCloseTo(0.41148057, 6);
  });

  it("devuelve el desglose por componente", () => {
    expect(r.risk_free).toBe(0.043);
    expect(r.market_premium).toBe(0.055);
    expect(r.country_risk).toBeCloseTo(0.065, 10);
    expect(r.inflation_annual).toBe(0.2);
    expect(r.explanation).toMatch(/WACC/);
  });

  it("sin deuda, beta reapalancado = beta desapalancado", () => {
    const r2 = run({ ...INPUT, debt: 0 });
    expect(r2.weight_debt).toBe(0);
    expect(r2.beta_relevered).toBeCloseTo(r2.beta_unlevered, 10);
  });
});
