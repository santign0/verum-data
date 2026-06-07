# CLAUDE.md — Guía para agentes

## Proyecto
Simulador financiero IA para PyMEs argentinas: ingesta de balance (PDF) + chat consultor (Claude API) + motor financiero vía MCP server (WACC, cash flow, VPN, descalce de plazos).

## Metodología
**spec → agent → resultado.**
0. `ARQUITECTURA.md` define la arquitectura objetivo (3 capas + roadmap por grupos); el MVP implementa solo el Grupo B.
1. Leé `SPEC.md` (fuente de verdad del producto) antes de tocar código.
2. Tomá UNA tarea de `BACKLOG.md`, respetando dependencias y orden de fases.
3. Implementá, verificá los criterios de aceptación de la tarea, y recién ahí pasá a la siguiente.
4. Si el spec es ambiguo, preguntá al usuario — no asumas.

## Stack
- Monorepo pnpm: `apps/web` (Next.js App Router + TypeScript + Tailwind) y `packages/mcp-server` (TypeScript, `@modelcontextprotocol/sdk`).
- DB: Supabase (PostgreSQL). Migraciones en `supabase/migrations/`.
- LLM: Claude vía el **proxy del evento (LiteLLM sobre AWS Bedrock)**, consumido con `@anthropic-ai/sdk` (baseURL + key `sk-...`) y tool use.
- Tests: vitest (unit), Playwright (E2E). QA es obligatorio: ninguna tarea se cierra con tests en rojo.
- Deploy: Vercel.

## Reglas
- **El LLM nunca calcula a mano**: todo número financiero sale de las tools del MCP server.
- Datos de mercado (riesgo país, T-bonds, comparables) son **mocks** desde `fixtures/market-data.json` — no agregar APIs externas en el MVP.
- UI y textos en **español rioplatense**, lenguaje de dueño de PyME (sin jerga contable innecesaria).
- Sin auth en el MVP: una sola sesión demo.
- Validar inputs/outputs de tools con zod.
- Fórmulas financieras: seguir SPEC.md §5 al pie de la letra; los unit tests deben documentar el cálculo de referencia.
- **El LLM nunca scrapea ni consulta fuentes externas en tiempo de conversación**: lee datos ya ingestados en Supabase (o fixtures). La ingesta es responsabilidad de **pipelines programados** (ver `ARQUITECTURA.md`).
- **Nunca recomendar inversiones de mercado** (comprar acciones, etc.): el enfoque es cotizar flujos y comparar escenarios. Evita además el territorio regulatorio del asesoramiento financiero.

## Reglas del LLM y presupuesto (~USD 198 por equipo, tope absoluto)
- **Proveedor: proxy del evento (LiteLLM sobre Bedrock)**, consumido con `@anthropic-ai/sdk` apuntando a `ANTHROPIC_BASE_URL` con la key `sk-...` (`ANTHROPIC_AUTH_TOKEN`). Requiere `NODE_TLS_REJECT_UNAUTHORIZED=0` (cert autofirmado).
- **Modelo configurable**: `LLM_MODEL` (`claude-sonnet-4-6` default, `claude-haiku-4-5` en desarrollo).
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
Ver `.env.example`: `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN` (key `sk-...`), `NODE_TLS_REJECT_UNAUTHORIZED=0`, `LLM_MODEL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
