import { describe, it, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "./server.js";
import { toolDefs } from "./tools/index.js";

const EXPECTED = [
  "parse_balance",
  "get_market_data",
  "calc_wacc",
  "calc_apv",
  "project_cashflow",
  "calc_npv",
  "calc_term_gap",
  "validar_supuesto",
  "perfil_financiero",
];

async function connect() {
  const server = createServer();
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  return client;
}

describe("MCP server (T-101)", () => {
  it("registra exactamente las 9 tools del spec", () => {
    expect(toolDefs.map((t) => t.name).sort()).toEqual([...EXPECTED].sort());
  });

  it("lista las 9 tools vía el protocolo MCP con su input schema", async () => {
    const client = await connect();
    const { tools } = await client.listTools();

    expect(tools.map((t) => t.name).sort()).toEqual([...EXPECTED].sort());
    for (const tool of tools) {
      expect(tool.inputSchema, `${tool.name} sin inputSchema`).toBeDefined();
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.description, `${tool.name} sin description`).toBeTruthy();
    }
    await client.close();
  });
});
