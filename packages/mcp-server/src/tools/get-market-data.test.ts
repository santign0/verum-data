import { describe, it, expect } from "vitest";
import { run } from "./get-market-data.js";

describe("get_market_data (T-103)", () => {
  it("devuelve YETI con beta 1.2 y todos los campos del spec", () => {
    const r = run({ ticker: "YETI" });
    expect(r.beta).toBe(1.2);
    expect(r.ticker).toBe("YETI");
    expect(r.name).toContain("Yeti");
    expect(r.sector).toBe("consumo durable");
    expect(r.price_usd).toBeGreaterThan(0);
    expect(r.sector_return).toBe(0.09);
    expect(r.t_bond_10y).toBe(0.043);
    expect(r.country_risk_bps).toBe(650);
    expect(r.market_premium).toBe(0.055);
    expect(r.debt_to_equity).toBe(0.08);
    expect(r.debt_beta).toBe(0.2);
    expect(r.inflation_annual).toBe(0.2);
    expect(r.usd_rate).toBeGreaterThan(0);
    expect(r.iibb_rate).toBe(0.0433);
    expect(r.municipal_rates["Mar del Plata"]).toBe(0.012);
    expect(r.source).toBe("mock");
    expect(r.as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("resuelve el ticker sin distinguir mayúsculas", () => {
    expect(run({ ticker: "yeti" }).ticker).toBe("YETI");
    expect(run({ ticker: " stanley " }).ticker).toBe("STANLEY");
  });

  it("lanza error con un comparable inexistente", () => {
    expect(() => run({ ticker: "NOEXISTE" })).toThrow(/no encontrado/i);
  });
});
