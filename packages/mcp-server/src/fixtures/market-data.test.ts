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
  });

  it("incluye el comparable YETI con beta 1.2", () => {
    const data = marketDataSchema.parse(raw);
    expect(data.comparables.YETI).toBeDefined();
    expect(data.comparables.YETI.beta).toBe(1.2);
  });
});
