import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { toolDefs, registerToolDef } from "./tools/index.js";

export const SERVER_NAME = "cashflow-mcp";
export const SERVER_VERSION = "0.1.0";

/**
 * Crea el server MCP con las 6 tools financieras registradas.
 * Reutilizable por el entrypoint stdio (index.ts) y por los tests.
 */
export function createServer(): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  for (const def of toolDefs) {
    registerToolDef(server, def);
  }

  return server;
}
