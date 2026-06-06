import { describe, it, expect } from "vitest";
import { run } from "./calc-wacc.js";

/**
 * Caso de referencia (balance-ejemplo + mocks del spec), calculado a mano:
 *
 *   E = 250, D = 220, Kd = 0.218, t = 0.35
 *   risk_free = 0.043, beta = 1.2, market_premium = 0.055, country_risk = 650 bps = 0.065
 *
 *   Ke = 0.043 + 1.2·0.055 + 0.065 = 0.043 + 0.066 + 0.065 = 0.174
 *   Kd·(1−t) = 0.218 · 0.65 = 0.1417
 *   wE = 250/470 = 0.53191489 ; wD = 220/470 = 0.46808511
 *   WACC = 0.53191489·0.174 + 0.46808511·0.1417 = 0.09255319 + 0.06632766 = 0.15888085
 */
const INPUT = {
  equity: 250,
  debt: 220,
  cost_of_debt: 0.218,
  tax_rate: 0.35,
  risk_free: 0.043,
  beta: 1.2,
  market_premium: 0.055,
  country_risk_bps: 650,
};

describe("calc_wacc (T-104)", () => {
  const r = run(INPUT);

  it("Ke (CAPM + riesgo país) = 0.174", () => {
    expect(r.ke).toBeCloseTo(0.174, 10);
  });

  it("Kd después de impuestos = 0.1417", () => {
    expect(r.kd_after_tax).toBeCloseTo(0.1417, 10);
  });

  it("ponderaciones E/(D+E) y D/(D+E)", () => {
    expect(r.weight_equity).toBeCloseTo(250 / 470, 10);
    expect(r.weight_debt).toBeCloseTo(220 / 470, 10);
    expect(r.weight_equity + r.weight_debt).toBeCloseTo(1, 10);
  });

  it("WACC = 0.15888085", () => {
    expect(r.wacc).toBeCloseTo(0.15888085, 8);
  });

  it("devuelve el desglose por componente y convierte riesgo país a decimal", () => {
    expect(r.risk_free).toBe(0.043);
    expect(r.beta).toBe(1.2);
    expect(r.market_premium).toBe(0.055);
    expect(r.country_risk).toBeCloseTo(0.065, 10);
    expect(r.explanation).toMatch(/WACC/);
  });

  it("sin deuda, WACC = Ke", () => {
    const r2 = run({ ...INPUT, debt: 0 });
    expect(r2.weight_debt).toBe(0);
    expect(r2.wacc).toBeCloseTo(r2.ke, 10);
  });
});
