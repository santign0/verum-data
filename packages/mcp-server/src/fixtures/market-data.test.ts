import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import { marketDataSchema } from "./market-data.schema";

const jsonPath = fileURLToPath(new URL("./market-data.json", import.meta.url));
const raw = JSON.parse(readFileSync(jsonPath, "utf-8"));

describe("market-data.json (fixture)", () => {
  it("valida contra el schema zod", () => {
    const result = marketDataSchema.safeParse(raw);
    expect(result.success).toBe(true);
  });

  it("contiene los valores macro del spec (§6)", () => {
    const data = marketDataSchema.parse(raw);
    expect(data.macro.t_bond_10y).toBe(0.043);
    expect(data.macro.country_risk_bps).toBe(650);
    expect(data.macro.market_premium).toBe(0.055);
    expect(data.macro.inflation_annual).toBe(0.2);
    expect(data.macro.debt_beta).toBe(0.2);
    expect(data.macro.usd_rate).toBeGreaterThan(0);
  });

  it("incluye el comparable YETI con beta 1.2 y su D/E", () => {
    const data = marketDataSchema.parse(raw);
    expect(data.comparables.YETI).toBeDefined();
    expect(data.comparables.YETI.beta).toBe(1.2);
    expect(data.comparables.YETI.debt_to_equity).toBe(0.08);
  });

  it("incluye impuestos sobre ventas: IIBB 4,33% y tasas municipales", () => {
    const data = marketDataSchema.parse(raw);
    expect(data.revenue_taxes.iibb_rate).toBe(0.0433);
    expect(data.revenue_taxes.municipal_rates.CABA).toBeGreaterThanOrEqual(0);
    expect(data.revenue_taxes.municipal_rates["Mar del Plata"]).toBeDefined();
    expect(data.revenue_taxes.municipal_rates["Córdoba"]).toBeDefined();
  });
});
