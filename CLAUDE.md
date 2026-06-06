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
- LLM: Claude API (`claude-sonnet-4-6`) con tool use.
- Tests: vitest (unit), Playwright (E2E). QA es obligatorio: ninguna tarea se cierra con tests en rojo.
- Deploy: Vercel.

## Reglas
- **El LLM nunca calcula a mano**: todo número financiero sale de las tools del MCP server.
- Datos de mercado (riesgo país, T-bonds, comparables) son **mocks** desde `fixtures/market-data.json` — no agregar APIs externas en el MVP.
- UI y textos en **español rioplatense**, lenguaje de dueño de PyME (sin jerga contable innecesaria).
- Sin auth en el MVP: una sola sesión demo.
- Validar inputs/outputs de tools con zod.
- Fórmulas financieras: seguir SPEC.md §5 al pie de la letra; los unit tests deben documentar el cálculo de referencia.

## Comandos
```bash
pnpm install          # deps
pnpm dev              # web app local
pnpm -r build         # build de todos los packages
pnpm -r test          # unit tests
pnpm e2e              # Playwright
```

## Variables de entorno
Ver `.env.example`: `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
