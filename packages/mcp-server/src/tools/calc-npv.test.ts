import { describe, it, expect } from "vitest";
import { run, npv, irr, classify } from "./calc-npv.js";

/**
 * Caso de referencia: flujos [-100, 30, 40, 50, 60], tasa 10%.
 * (verificable en Excel/numpy)
 *
 *   VPN = -100 + 30/1.1 + 40/1.21 + 50/1.331 + 60/1.4641 = 38.87712588
 *   TIR ≈ 0.24888336
 */
const CFS = [-100, 30, 40, 50, 60];

describe("npv()", () => {
  it("descuenta los flujos a la tasa dada", () => {
    expect(npv(0.1, CFS)).toBeCloseTo(38.87712588, 6);
  });
  it("a tasa 0 es la suma simple", () => {
    expect(npv(0, CFS)).toBeCloseTo(80, 10);
  });
});

describe("irr()", () => {
  it("encuentra la TIR del caso de referencia", () => {
    const r = irr(CFS)!;
    expect(r).toBeCloseTo(0.24888336, 5);
    expect(npv(r, CFS)).toBeCloseTo(0, 6);
  });
  it("devuelve null si no hay cambio de signo", () => {
    expect(irr([10, 20, 30])).toBeNull();
    expect(irr([-10, -20])).toBeNull();
  });
});

describe("classify() — bandas del veredicto (§5.4)", () => {
  it("amarillo dentro de la banda, verde/rojo fuera", () => {
    expect(classify(0, 5)).toBe("amarillo");
    expect(classify(5, 5)).toBe("amarillo"); // frontera inclusive
    expect(classify(-5, 5)).toBe("amarillo");
    expect(classify(6, 5)).toBe("verde");
    expect(classify(-6, 5)).toBe("rojo");
  });
});

describe("calc_npv (T-106)", () => {
  it("VPN claramente positivo ⇒ veredicto verde", () => {
    const r = run({ cashflows: CFS, discount_rate: 0.1 });
    expect(r.npv).toBeCloseTo(38.87712588, 6);
    expect(r.irr).toBeCloseTo(0.24888336, 5);
    expect(r.threshold_band).toBeCloseTo(5, 10); // 5% de I₀=100
    expect(r.verdict).toBe("verde");
    expect(r.explanation).toMatch(/crea valor/i);
  });

  it("VPN claramente negativo ⇒ veredicto rojo", () => {
    const r = run({ cashflows: [-100, 10, 10, 10], discount_rate: 0.1 });
    expect(r.npv).toBeCloseTo(-75.13148009, 6);
    expect(r.verdict).toBe("rojo");
    expect(r.explanation).toMatch(/destruye valor|cierre/i);
  });

  it("VPN dentro del 5% de I₀ ⇒ veredicto amarillo (equilibrio)", () => {
    // I₀ = 100 ⇒ banda = 5. Buscamos flujos con VPN pequeño.
    // [-100, 30, 30, 30, 30] a 10%: VPN ≈ -4.90 ⇒ |VPN| < 5 ⇒ amarillo.
    const r = run({ cashflows: [-100, 30, 30, 30, 30], discount_rate: 0.1 });
    expect(Math.abs(r.npv)).toBeLessThanOrEqual(r.threshold_band);
    expect(r.verdict).toBe("amarillo");
    expect(r.explanation).toMatch(/equilibrio|optimizar/i);
  });

  it("usa initial_investment para la banda cuando se provee", () => {
    const r = run({ cashflows: [-100, 30, 40, 50, 60], discount_rate: 0.1, initial_investment: 1000 });
    // banda = 50 ; VPN ≈ 38.88 < 50 ⇒ amarillo
    expect(r.threshold_band).toBeCloseTo(50, 10);
    expect(r.verdict).toBe("amarillo");
  });

  it("descontar a la TIR da VPN ≈ 0 (frontera)", () => {
    const tir = irr(CFS)!;
    const r = run({ cashflows: CFS, discount_rate: tir });
    expect(r.npv).toBeCloseTo(0, 6);
  });
});
