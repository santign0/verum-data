import type { ZodRawShape } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/**
 * Definición común de una tool financiera.
 *
 * `run` es una función pura (sin MCP) — así los unit tests de T-102..T-107
 * la prueban directo. El SDK valida input contra `inputShape` y el
 * `structuredContent` contra `outputShape` (SPEC: validar I/O con zod).
 */
export interface ToolDef {
  name: string;
  description: string;
  inputShape: ZodRawShape;
  outputShape: ZodRawShape;
  // El input ya viene parseado/validado por el SDK contra inputShape.
  run: (input: any) => unknown | Promise<unknown>;
}

/** Registra una tool en el server MCP envolviendo su `run`. */
export function registerToolDef(server: McpServer, def: ToolDef): void {
  server.registerTool(
    def.name,
    {
      description: def.description,
      inputSchema: def.inputShape,
      outputSchema: def.outputShape,
    },
    async (args: unknown) => {
      const result = await def.run(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result as Record<string, unknown>,
      };
    },
  );
}
