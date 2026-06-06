#!/usr/bin/env node
/**
 * CashFlow Pilot — MCP Server (motor financiero).
 *
 * Esqueleto inicial (T-001). El registro de las 6 tools financieras
 * (parse_balance, get_market_data, calc_wacc, project_cashflow, calc_npv,
 * calc_term_gap) se implementa en T-101 según SPEC.md §4.1.
 */

export const SERVER_NAME = "cashflow-mcp";
export const SERVER_VERSION = "0.1.0";

async function main(): Promise<void> {
  // El transporte stdio y el registro de tools llegan en T-101.
  console.error(`${SERVER_NAME}@${SERVER_VERSION} — esqueleto listo (tools pendientes en T-101).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
