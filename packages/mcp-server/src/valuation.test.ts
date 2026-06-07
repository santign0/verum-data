import { describe, it, expect } from "vitest";
import { runValuation } from "./valuation.js";

const INPUT = {
  equity: 250,
  debt: 220,
  cost_of_debt: 0.218,
  tax_rate: 0.35,
  comparable_ticker: "YETI",
  municipality: "Mar del Plata",
  initial_investment: 50,
  base_sales: 100,
  growth_rate: 0.1,
  variable_cost_ratio: 0.6,
  fixed_costs: 20,
  asset_value: 50,
  useful_life_years: 5,
  collection_days: 90,
  payment_days: 30,
  years: 5,
};

describe("runValuation (orquestador del motor)", () => {
  const v = runValuation(INPUT);

  it("encadena mercado → WACC → flujos → VPN", () => {
    expect(v.market.ticker).toBe("YETI");
    // WACC con βd y Kd dolarizado: Kd_usd=(1.218/1.20)-1=0.015 ⇒ WACC≈0.33389
    expect(v.wacc.wacc).toBeCloseTo(0.33389338, 6);
    expect(v.wacc.cost_of_debt_usd).toBeCloseTo(0.015, 6);
    expect(v.cashflow.cashflows).toHaveLength(6); // año 0..5
    expect(v.cashflow.cashflows[0]).toBe(-50);
  });

  it("descuenta los flujos del proyecto al WACC calculado", () => {
    // el VPN usa exactamente la tasa del WACC del paso anterior
    expect(v.npv.discount_rate).toBeCloseTo(v.wacc.wacc, 10);
    expect(["verde", "amarillo", "rojo"]).toContain(v.npv.verdict);
  });

  it("incluye el descalce de plazos a la tasa del WACC", () => {
    expect(v.termGap.net_gap_days).toBe(60);
    expect(v.termGap.present_value).toBeLessThan(v.termGap.nominal_amount);
  });

  it("aplica la tasa municipal del municipio elegido", () => {
    // Mar del Plata = 1,2% + IIBB 4,33% sobre ventas del año 1 (100)
    expect(v.cashflow.rows[0].revenue_taxes).toBeCloseTo(5.53, 10);
  });
});
