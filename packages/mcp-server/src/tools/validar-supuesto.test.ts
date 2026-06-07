import { describe, it, expect } from "vitest";
import { run } from "./validar-supuesto.js";

describe("validar_supuesto (T-108b / ARQUITECTURA §4)", () => {
  it("crecimiento 50% con histórico −5% ⇒ plausibilidad baja con evidencia", () => {
    const r = run({ key: "growth_rate", valor_propuesto: 0.5, historico: -0.05 });
    expect(r.plausibilidad).toBe("baja");
    expect(r.evidencia.length).toBeGreaterThan(0);
    expect(r.evidencia.join(" ")).toMatch(/-5\.0%.*50\.0%/);
  });

  it("crecimiento coherente con el histórico ⇒ alta", () => {
    const r = run({ key: "growth_rate", valor_propuesto: 0.06, historico: 0.05 });
    expect(r.plausibilidad).toBe("alta");
  });

  it("diferencia moderada ⇒ media", () => {
    const r = run({ key: "growth_rate", valor_propuesto: 0.15, historico: 0.05 });
    expect(r.plausibilidad).toBe("media");
  });

  it("sin histórico ni benchmark ⇒ media con aviso de cautela", () => {
    const r = run({ key: "growth_rate", valor_propuesto: 0.3 });
    expect(r.plausibilidad).toBe("media");
    expect(r.evidencia.join(" ")).toMatch(/cautela/i);
  });

  it("toma la peor plausibilidad entre histórico y benchmark", () => {
    // coherente con histórico (alta) pero muy lejos del benchmark (baja) ⇒ baja
    const r = run({ key: "growth_rate", valor_propuesto: 0.3, historico: 0.28, benchmark: 0.05 });
    expect(r.plausibilidad).toBe("baja");
    expect(r.evidencia.length).toBe(2);
  });
});
