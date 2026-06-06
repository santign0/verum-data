/**
 * Helpers financieros puros compartidos por las tools (SPEC §5).
 */

/** Desapalanca un beta (Hamada): quita el efecto de la deuda del comparable. */
export function unleverBeta(betaLevered: number, debtToEquity: number, taxRate: number): number {
  return betaLevered / (1 + (1 - taxRate) * debtToEquity);
}

/** Reapalanca un beta con la estructura de capital (D/E) de la PyME. */
export function releverBeta(betaUnlevered: number, debtToEquity: number, taxRate: number): number {
  return betaUnlevered * (1 + (1 - taxRate) * debtToEquity);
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
