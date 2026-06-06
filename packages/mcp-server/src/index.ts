#!/usr/bin/env node
/**
 * CashFlow Pilot — MCP Server (motor financiero).
 *
 * Expone las 6 tools financieras del SPEC §4.1 vía transporte stdio.
 * Conectable a Claude Desktop / Claude Code, o consumido por la web app.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

export { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`${SERVER_NAME}@${SERVER_VERSION} escuchando en stdio.`);
}

// Solo arranca el transporte cuando se ejecuta como binario (no al importarlo).
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
