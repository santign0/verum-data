import { describe, it, expect } from "vitest";
import { run } from "./calc-wacc.js";

/**
 * Caso de referencia (balance-ejemplo + mocks), calculado a mano (SPEC §5.1):
 * Hamada CON beta de la deuda (βd = 0.2, default de mercado).
 *
 *   E = 250, D = 220 ⇒ (D/E)_pyme = 0.88 ; Kd = 0.218 ; t = 0.35
 *   comparable: βL = 1.2 ; (D/E)_comp = 0.08 ; βd = 0.2
 *   risk_free = 0.043 ; market_premium = 0.055 ; riesgo país = 650 bps = 0.065 ; inflación = 0.20
 *
 *   βu = (1.2 + 0.2·0.65·0.08) / (1 + 0.65·0.08) = 1.2104/1.052     = 1.15057034
 *   βL_pyme = βu + (βu − 0.2)·0.65·0.88                              = 1.69429658
 *   Ke = 0.043 + 1.69429658·0.055 + 0.065                           = 0.20118631
 *   Kd·(1−t) = 0.218·0.65                                           = 0.1417
 *   WACC_usd = 0.53191489·0.20118631 + 0.46808511·0.1417            = 0.17334165
 *   WACC = (1+0.17334165)·(1+0.20) − 1                              = 0.40800998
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

  it("desapalanca y reapalanca el beta (Hamada con βd)", () => {
    expect(r.beta_unlevered).toBeCloseTo(1.15057034, 6);
    expect(r.beta_relevered).toBeCloseTo(1.69429658, 6);
    expect(r.debt_beta).toBe(0.2);
    expect(r.pyme_debt_to_equity).toBeCloseTo(0.88, 10);
  });

  it("Ke (CAPM con beta reapalancado) = 0.20118631", () => {
    expect(r.ke).toBeCloseTo(0.20118631, 6);
  });

  it("Kd después de impuestos = 0.1417", () => {
    expect(r.kd_after_tax).toBeCloseTo(0.1417, 10);
  });

  it("ponderaciones E/(D+E) y D/(D+E)", () => {
    expect(r.weight_equity).toBeCloseTo(250 / 470, 10);
    expect(r.weight_debt).toBeCloseTo(220 / 470, 10);
  });

  it("WACC en USD = 0.17334165 (antes de inflación)", () => {
    expect(r.wacc_usd).toBeCloseTo(0.17334165, 6);
  });

  it("WACC nominal en pesos (Fisher) = 0.40800998", () => {
    expect(r.wacc).toBeCloseTo(0.40800998, 6);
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

  it("por defecto el Kd no se dolariza (cost_of_debt_usd = Kd de entrada)", () => {
    expect(r.cost_of_debt_usd).toBe(0.218);
    expect(r.kd_after_tax).toBeCloseTo(0.1417, 10);
  });

  it("con cost_of_debt_is_ars_nominal dolariza el Kd (Fisher inverso)", () => {
    const r2 = run({ ...INPUT, cost_of_debt_is_ars_nominal: true });
    // (1.218 / 1.20) − 1 = 0.015
    expect(r2.cost_of_debt_usd).toBeCloseTo(0.015, 6);
    expect(r2.cost_of_debt_input).toBe(0.218);
    expect(r2.kd_after_tax).toBeCloseTo(0.015 * 0.65, 8);
  });
});
