# CLAUDE.md — Guía para agentes

## Proyecto
Simulador financiero IA para PyMEs argentinas: ingesta de balance (PDF) + chat consultor (Claude API) + motor financiero vía MCP server (WACC, cash flow, VPN, descalce de plazos).

## Metodología
**spec → agent → resultado.**
1. Leé `SPEC.md` (fuente de verdad del producto) antes de tocar código.
2. Tomá UNA tarea de `BACKLOG.md`, respetando dependencias y orden de fases.
3. Implementá, verificá los criterios de aceptación de la tarea, y recién ahí pasá a la siguiente.
4. Si el spec es ambiguo, preguntá al usuario — no asumas.

## Stack
- Monorepo pnpm: `apps/web` (Next.js App Router + TypeScript + Tailwind) y `packages/mcp-server` (TypeScript, `@modelcontextprotocol/sdk`).
- DB: Supabase (PostgreSQL). Migraciones en `supabase/migrations/`.
- LLM: Claude vía **AWS Bedrock** (`@anthropic-ai/bedrock-sdk`) con tool use.
- Tests: vitest (unit), Playwright (E2E). QA es obligatorio: ninguna tarea se cierra con tests en rojo.
- Deploy: Vercel.

## Reglas
- **El LLM nunca calcula a mano**: todo número financiero sale de las tools del MCP server.
- Datos de mercado (riesgo país, T-bonds, comparables) son **mocks** desde `fixtures/market-data.json` — no agregar APIs externas en el MVP.
- UI y textos en **español rioplatense**, lenguaje de dueño de PyME (sin jerga contable innecesaria).
- Sin auth en el MVP: una sola sesión demo.
- Validar inputs/outputs de tools con zod.
- Fórmulas financieras: seguir SPEC.md §5 al pie de la letra; los unit tests deben documentar el cálculo de referencia.

## Reglas del LLM y presupuesto (~USD 195 de créditos en AWS Bedrock)
- **Proveedor: AWS Bedrock** (`@anthropic-ai/bedrock-sdk`), no la API directa de Anthropic. Credenciales AWS por env.
- **Modelo configurable**: el modelo del ping-pong se lee de `LLM_MODEL` = model ID de Bedrock (default Sonnet). En desarrollo se puede usar un Haiku sin tocar código.
- **Prompt caching obligatorio** en `/api/chat`: marcar con `cache_control` el system prompt y el bloque del balance parseado (reduce ~90% el costo de input por turno).
- **Tope de tool calls**: máximo **15 tool calls por turno** de usuario; si se supera, cortar el loop y devolver un mensaje de error amigable.
- **max_tokens** razonable por llamada (ej. 2048) y **loggear el usage** (input/output tokens) de cada request en consola.
- **Truncado de historial**: con los supuestos ya persistidos en `assumptions`, enviar a la API solo los **últimos 20 mensajes**. La memoria de largo plazo es la DB (balance + assumptions inyectados en el system prompt), no el contexto.

## Deploy (gate de CI)
- **Ningún deploy a prod sin `pnpm -r test` y `pnpm e2e` en verde.** El deploy de Vercel a producción solo ocurre tras CI completo verde (lint + build + vitest + Playwright). Los pushes a `main` con CI rojo no llegan a prod (GitHub Actions como gate + branch protection; Vercel deploya solo tras CI verde).

## Comandos
```bash
pnpm install          # deps
pnpm dev              # web app local
pnpm -r build         # build de todos los packages
pnpm -r test          # unit tests
pnpm e2e              # Playwright
```

## Variables de entorno
Ver `.env.example`: `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (+ `AWS_SESSION_TOKEN` opcional), `LLM_MODEL` (model ID de Bedrock), `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
