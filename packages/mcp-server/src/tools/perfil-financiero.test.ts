import { describe, it, expect } from "vitest";
import { run } from "./perfil-financiero.js";

describe("perfil_financiero", () => {
  it("calcula los ratios principales", () => {
    const r = run({
      sales: 1000,
      cogs: 600,
      opex: 250,
      ebit: 100,
      net_income: 45,
      equity: 500,
      financial_debt: 300,
      assets_current: 400,
      liabilities_current: 200,
      collection_days: 90,
      payment_days: 30,
    });
    expect(r.gross_margin).toBeCloseTo(0.4, 10);
    expect(r.operating_margin).toBeCloseTo(0.1, 10);
    expect(r.net_margin).toBeCloseTo(0.045, 10);
    expect(r.debt_to_equity).toBeCloseTo(0.6, 10);
    expect(r.current_ratio).toBeCloseTo(2, 10);
    expect(r.term_gap_days).toBe(60);
    expect(r.hidden_lethality).toBe(false);
  });

  it("detecta la letalidad oculta (neto + con operación en pérdida)", () => {
    const r = run({ sales: 1000, ebit: -10, net_income: 20 });
    expect(r.hidden_lethality).toBe(true);
    expect(r.signals.join(" ")).toMatch(/letalidad oculta/i);
  });

  it("señala el descalce de plazos", () => {
    const r = run({ collection_days: 90, payment_days: 30 });
    expect(r.term_gap_days).toBe(60);
    expect(r.signals.join(" ")).toMatch(/descalce/i);
  });

  it("tolera un balance incompleto (ratios en null)", () => {
    const r = run({ sales: 1000 });
    expect(r.operating_margin).toBeNull();
    expect(r.debt_to_equity).toBeNull();
    expect(r.signals.length).toBeGreaterThan(0);
  });
});
