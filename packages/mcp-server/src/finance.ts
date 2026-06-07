/**
 * Helpers financieros puros compartidos por las tools (SPEC §5).
 */

/**
 * Desapalanca un beta (Hamada con deuda riesgosa): quita el efecto de la deuda
 * del comparable, considerando el beta de la deuda (βd).
 *   βu = (βL + βd·(1−t)·(D/E)) / (1 + (1−t)·(D/E))
 * Con βd = 0 se reduce a la fórmula clásica.
 */
export function unleverBeta(
  betaLevered: number,
  debtToEquity: number,
  taxRate: number,
  debtBeta = 0,
): number {
  const factor = (1 - taxRate) * debtToEquity;
  return (betaLevered + debtBeta * factor) / (1 + factor);
}

/**
 * Reapalanca un beta con la estructura de capital (D/E) de la PyME:
 *   βL = βu + (βu − βd)·(1−t)·(D/E)
 */
export function releverBeta(
  betaUnlevered: number,
  debtToEquity: number,
  taxRate: number,
  debtBeta = 0,
): number {
  return betaUnlevered + (betaUnlevered - debtBeta) * (1 - taxRate) * debtToEquity;
}

/** CAPM + riesgo país: Ke = rf + beta·premium + riesgo país. */
export function capm(
  riskFree: number,
  beta: number,
  marketPremium: number,
  countryRisk: number,
): number {
  return riskFree + beta * marketPremium + countryRisk;
}

/** Fisher: pasa una tasa real/USD a nominal en pesos incorporando inflación. */
export function fisherNominal(rate: number, inflation: number): number {
  return (1 + rate) * (1 + inflation) - 1;
}

/** Fisher inverso: pasa una tasa nominal en pesos a términos reales/USD (dolariza). */
export function fisherReal(nominalRate: number, inflation: number): number {
  return (1 + nominalRate) / (1 + inflation) - 1;
}
