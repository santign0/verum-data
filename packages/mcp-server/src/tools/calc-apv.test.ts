import { describe, it, expect } from "vitest";
import { run, pvTaxShield } from "./calc-apv.js";

/**
 * Caso de referencia (verificable en Python/Excel), SPEC §5.2:
 *
 *   flujos sin apalancar = [-100, 30, 40, 50, 60] ; Ku = 0.12
 *   intereses = [10, 8, 6, 4] ; t = 0.35 ; Kd = 0.10
 *
 *   base_npv = Σ CFₜ/(1.12)ᵗ                       = 32.39356648
 *   VP escudo = Σ (0.35·interésₜ)/(1.10)ᵗ          =  8.02984769
 *   APV = 32.39356648 + 8.02984769                 = 40.42341417
 */
const INPUT = {
  cashflows: [-100, 30, 40, 50, 60],
  unlevered_cost_of_equity: 0.12,
  interest_payments: [10, 8, 6, 4],
  tax_rate: 0.35,
  cost_of_debt: 0.1,
};

describe("pvTaxShield()", () => {
  it("descuenta el escudo fiscal a Kd", () => {
    expect(pvTaxShield([10, 8, 6, 4], 0.35, 0.1)).toBeCloseTo(8.02984769, 6);
  });
  it("sin intereses el escudo es 0", () => {
    expect(pvTaxShield([0, 0, 0], 0.35, 0.1)).toBe(0);
  });
});

describe("calc_apv (T-108)", () => {
  const r = run(INPUT);

  it("base_npv = VPN de los flujos descontados a Ku", () => {
    expect(r.base_npv).toBeCloseTo(32.39356648, 6);
  });

  it("pv_tax_shield = VP del escudo fiscal", () => {
    expect(r.pv_tax_shield).toBeCloseTo(8.02984769, 6);
  });

  it("APV = base_npv + escudo fiscal", () => {
    expect(r.apv).toBeCloseTo(40.42341417, 6);
    expect(r.apv).toBeCloseTo(r.base_npv + r.pv_tax_shield, 10);
  });

  it("veredicto de tres niveles con banda 5% de I₀", () => {
    expect(r.threshold_band).toBeCloseTo(5, 10); // 5% de 100
    expect(r.verdict).toBe("verde"); // 40.4 > 5
  });

  it("sin deuda (intereses 0) APV = VPN sin apalancar", () => {
    const r2 = run({ ...INPUT, interest_payments: [0, 0, 0, 0] });
    expect(r2.pv_tax_shield).toBe(0);
    expect(r2.apv).toBeCloseTo(r2.base_npv, 10);
  });

  it("más deuda (más intereses) ⇒ mayor APV por el escudo fiscal", () => {
    const masDeuda = run({ ...INPUT, interest_payments: [20, 18, 16, 14] });
    expect(masDeuda.apv).toBeGreaterThan(r.apv);
  });
});
