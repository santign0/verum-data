# CashFlow Pilot

**Consultor financiero IA para PyMEs argentinas.** Subís tu balance, conversás con un
consultor senior que cuestiona tus supuestos contra los números reales, y obtenés un
veredicto duro de viabilidad: WACC, flujos proyectados, VPN y descalce de plazos.

## Problema

La PyME argentina pasó de una economía cerrada a competencia abierta. Las decisiones por
"olfato", los datos erróneos del ERP y el **descalce de plazos** no calculado (cobrar a 90
días y pagar a 30 con tasas altas) destruyen valor sin que el balance lo muestre. Un negocio
puede parecer rentable mientras su operación central muere.

## Solución

1. **Ancla de verdad**: ingesta del último balance auditado (PDF) → partidas reales.
2. **Ping-pong dialéctico**: la IA entrevista al dueño y cuestiona supuestos
   ("¿seguro crecés 30% si tu sector cayó?").
3. **Motor financiero duro**: WACC (con beta desapalancado/reapalancado e inflación),
   APV para nuevas unidades, proyección de flujos con impuestos reales (IIBB + municipales),
   VPN con veredicto 🟢 verde / 🟡 amarillo / 🔴 rojo, y descalce de plazos.

Lo que a un analista senior le toma dos semanas, acá se resuelve en una conversación.

## Arquitectura

```
Web App (Next.js) ──► /api/chat ──► Claude (AWS Bedrock, tool use) ──► MCP server
   /simulacion         /api/balance                                    (finance-tools)
   landing             pdf-parse + parse_balance                       7 tools financieras
        │
        └──► Supabase (PostgreSQL): companies, balances, sessions, messages,
                                     assumptions, simulations
```

- **`packages/mcp-server`** (TypeScript, `@modelcontextprotocol/sdk`): 7 tools financieras
  (`parse_balance`, `get_market_data`, `calc_wacc`, `calc_apv`, `project_cashflow`,
  `calc_npv`, `calc_term_gap`). Conectable también a Claude Desktop/Code vía stdio.
- **`apps/web`** (Next.js App Router): upload de balance, chat ping-pong y dashboard.
- Datos de mercado (riesgo país, T-bonds, comparables, inflación, impuestos) son **mocks**
  en `packages/mcp-server/src/fixtures/market-data.json`.

## Stack

Monorepo pnpm · Next.js 14 · TypeScript · Tailwind · MCP server · Claude vía AWS Bedrock ·
Supabase (PostgreSQL) · vitest + Playwright · deploy en Vercel.

## Correr local

```bash
pnpm install
cp .env.example .env   # completar credenciales (ver abajo)
pnpm -r build          # build de packages (mcp-server) + web
pnpm dev               # web en http://localhost:3000
pnpm -r test           # unit tests (vitest)
```

### Variables de entorno (`.env`)

```
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_SESSION_TOKEN=...          # solo credenciales temporales (STS)
LLM_MODEL=<model-id-de-bedrock>   # ej. inference profile us.anthropic.claude-...
SUPABASE_URL=...              # opcional: sin esto, la persistencia se desactiva (demo local)
SUPABASE_ANON_KEY=...
```

> El LLM corre sobre **AWS Bedrock** (no la API directa de Anthropic). Sin credenciales de
> Bedrock, la ingesta de balance funciona igual; el chat devuelve un error controlado.

### MCP server en Claude Desktop / Code

```bash
pnpm --filter @cashflow/mcp-server build
# registrar el binario dist/index.js (transporte stdio) en la config de Claude Desktop
```

## Deploy en Vercel

- **Root Directory**: `apps/web` (Vercel detecta el workspace pnpm y instala desde la raíz).
- **Build Command** (`apps/web/vercel.json`): buildea primero el `mcp-server` y luego la web.
- Cargar las env vars en el proyecto de Vercel (`AWS_*`, `LLM_MODEL`, opcional `SUPABASE_*`).
  Con `vercel env add` o desde el dashboard. Sin las de Bedrock, el chat devuelve error
  controlado; la landing y la ingesta de balance funcionan igual.
- **Gate de CI**: ningún deploy a producción sin `pnpm -r test` y `pnpm e2e` en verde
  (lint + build + unit + E2E). Los pushes a `main` con CI rojo no se promueven a prod.

## Metodología

`spec → agent → resultado`: `SPEC.md` es la fuente de verdad del producto; `BACKLOG.md`
tiene las tareas atómicas (con criterios de aceptación) que los agentes ejecutan en orden.
