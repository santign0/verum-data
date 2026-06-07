import type { ToolDef } from "./types.js";
import { def as parseBalance } from "./parse-balance.js";
import { def as getMarketData } from "./get-market-data.js";
import { def as calcWacc } from "./calc-wacc.js";
import { def as calcApv } from "./calc-apv.js";
import { def as projectCashflow } from "./project-cashflow.js";
import { def as calcNpv } from "./calc-npv.js";
import { def as calcTermGap } from "./calc-term-gap.js";
import { def as validarSupuesto } from "./validar-supuesto.js";
import { def as perfilFinanciero } from "./perfil-financiero.js";

/** Tools del SPEC §4.1 (motor financiero + validador + perfil del negocio). */
export const toolDefs: ToolDef[] = [
  parseBalance,
  getMarketData,
  calcWacc,
  calcApv,
  projectCashflow,
  calcNpv,
  calcTermGap,
  validarSupuesto,
  perfilFinanciero,
];

export { registerToolDef } from "./types.js";
export type { ToolDef } from "./types.js";
