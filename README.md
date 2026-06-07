# Verum Data

**Consultor financiero IA para PyMEs argentinas.** Subís tu balance, el consultor investiga
qué hace tu negocio, cuestiona tus supuestos contra los números reales, y te da un veredicto
duro de viabilidad: WACC, flujos proyectados, VPN y descalce de plazos — y lo exportás a Excel.

> **El motor mide, el LLM dialoga.** Todo número sale de tools deterministas; el LLM orquesta
> la conversación, repregunta y cita la evidencia. Nunca calcula a mano ni scrapea.

## Problema

La PyME argentina pasó de una economía cerrada a competencia abierta. Las decisiones por
"olfato", los datos erróneos del ERP y el **descalce de plazos** no calculado (cobrar a 90
días y pagar a 30 con tasas altas) destruyen valor sin que el balance lo muestre. Un negocio
puede parecer rentable mientras su operación central muere ("letalidad oculta").

## Solución

1. **Ancla de verdad**: ingesta del último balance auditado (PDF) → partidas reales. Soporta
   estados financieros NIIF reales (separador de miles, columnas comparativas, notas).
2. **Descubrimiento + ping-pong**: la IA primero infiere el perfil financiero del balance y
   pregunta qué hace el negocio; luego cuestiona los supuestos (valida realismo: "nunca
   creciste más de 8% y proponés 50%, ¿qué cambió?").
3. **Motor financiero duro**: WACC (beta desapalancado/reapalancado con beta de la deuda,
   riesgo país, ajuste por inflación y Kd dolarizado), APV para nuevas unidades, proyección de
   flujos con impuestos reales (IIBB + tasas municipales), VPN con veredicto
   🟢 verde / 🟡 amarillo / 🔴 rojo, y descalce de plazos.
4. **Export**: planilla de valuación `.xlsx` con los valores calculados por el motor.

Lo que a un analista senior le toma dos semanas, acá se resuelve en una conversación.

## 🚀 Probala vos mismo (paso a paso)

**App online:** **https://verum-data.vercel.app**

### Paso 0 — Descargá el balance de prueba
La app necesita un balance en PDF. Usá este (estado financiero **real** de Havanna Holding S.A.,
público), con el que la herramienta está calibrada y funciona de forma óptima:

➡️ **Descargar:** https://github.com/santign0/verum-data/raw/main/fixtures/balance-havanna.pdf

(Guardalo en tu compu; lo vas a subir en el paso 2.)

### Paso 1 — Entrá y arrancá
Abrí **https://verum-data.vercel.app** → botón **"Iniciar simulación"**.

### Paso 2 — Cargá el balance
**Arrastrá el PDF** que descargaste al recuadro (o hacé clic para elegirlo). En un segundo, la
app **lee el balance solo** y muestra las **partidas extraídas**.

### Paso 3 — Mirá lo que entendió ("ancla de verdad")
Vas a ver los números del balance, ya ordenados y editables:
- **Activos, pasivos y patrimonio** (ej. Total del Activo $137.575.236.539).
- **Resultados**: ventas, costo de ventas, EBIT, resultado neto.
- **Condiciones financieras**: **costo de deuda (Kd) ya dolarizado y neto de impuestos**, tasa
  de impuesto, plazos de cobro y pago. Todo se puede corregir a mano si querés.

### Paso 4 — Conversá con el consultor (lo más interesante 👇)
El chat **abre solo** leyendo tu balance y te hace preguntas para entender el negocio. **Animate
a tirarle consultas reales** — probá, por ejemplo:
- *"¿Mi negocio crea o destruye valor?"*
- *"Quiero abrir una nueva línea de alfajores premium: invierto 50.000 millones y estimo crecer
  30% al año. ¿Conviene?"*
- *"¿Cuánto me cuesta cobrar a 90 días?"* (descalce de plazos)
- *"¿Y si en vez de crecer 30% crezco 10%? Compará los dos escenarios."*
- *"¿Conviene financiar esa unidad con deuda nueva?"*

Va a **cuestionar tus supuestos** (si proponés un crecimiento irreal te lo marca con evidencia
del balance) y, para cada número, usar el motor financiero: **WACC, flujos proyectados, VPN con
veredicto 🟢 verde / 🟡 amarillo / 🔴 rojo, TIR y descalce de plazos**. Ningún número está
inventado: todos salen de las herramientas de cálculo.

### Paso 5 — Llevate la planilla
Botón **"Exportar planilla (Excel)"** (arriba de las partidas): descarga un `.xlsx` con la
valuación completa — **VPN en $ y en USD**, flujos año por año, desglose del WACC y el descalce.
La **cotización del dólar es editable** (al lado del botón) por si querés otro tipo de cambio.

> 💡 Tips: el consultor responde mejor si le das contexto (qué hacés, montos, plazos). Si el
> chat tarda o avisa que hay muchas consultas, esperá unos segundos y reintentá (es el límite
> del proxy compartido del evento). La ingesta del balance y el Excel funcionan siempre.

### Nota técnica
La herramienta está **probada y calibrada con el balance de Havanna** (incluido en
`fixtures/balance-havanna.pdf`): con él extrae todas las partidas y deriva plazos, deuda y Kd.
Con otros balances NIIF argentinos en español funciona en las partidas estándar; lo que no
detecte queda editable a mano. **Para la mejor experiencia, usá el balance de Havanna.**

## Arquitectura

Tres capas (detalle y roadmap en [`ARQUITECTURA.md`](ARQUITECTURA.md)). El MVP implementa el
**Grupo B** (motor financiero) con datos de mercado **mockeados**.

```
CAPA 3 · Orquestador LLM   Claude (proxy del evento) + system prompt consultor + tool use
        │ tools (MCP)      Repregunta, cuestiona, explica. No calcula, no scrapea.
CAPA 1 · Motor (MCP server)  9 tools deterministas (zod + unit tests)
        │ lee de
CAPA 2 · Datos (Supabase)  Alimentada por pipelines programados (post-MVP); MVP: fixtures
```

- **`packages/mcp-server`** (TypeScript, `@modelcontextprotocol/sdk`): 9 tools —
  `parse_balance`, `get_market_data`, `calc_wacc`, `calc_apv`, `project_cashflow`,
  `calc_npv`, `calc_term_gap`, `validar_supuesto`, `perfil_financiero`. Conectable también a
  Claude Desktop/Code vía stdio. Orquestador `runValuation` para el export.
- **`apps/web`** (Next.js App Router): upload de balance (`/api/balance`), chat ping-pong
  (`/api/chat`), export (`/api/export`), landing y `/simulacion`.
- **Datos de mercado** (riesgo país, T-bonds, comparables, inflación, impuestos, beta de
  deuda) son **mocks** en `packages/mcp-server/src/fixtures/market-data.json`.
- **DB** (Supabase/PostgreSQL): `companies`, `balances`, `sessions`, `messages`,
  `assumptions`, `simulations`, `company_profile`, `market_metrics`, `legal_kb`.

## LLM

Claude vía el **proxy del evento (LiteLLM sobre AWS Bedrock)**, consumido como la API de
Anthropic normal (`@anthropic-ai/sdk` con `baseURL` + key `sk-...`). Control de costos:
prompt caching, tope de 15 tool calls/turno, `max_tokens` 2048, log de usage, truncado de
historial a 20 mensajes y reintentos con backoff ante el rate limit. **Nunca recomienda
inversiones de mercado**: cotiza flujos y compara escenarios.

## Stack

Monorepo pnpm · Next.js 14 · TypeScript · Tailwind · MCP server · Claude vía proxy LiteLLM ·
Supabase (PostgreSQL) · vitest (96 unit tests) + Playwright (E2E) · deploy en Vercel.

## Correr local

```bash
pnpm install
cp .env.example .env    # completar credenciales (ver abajo)
pnpm -r build           # build de mcp-server + web
pnpm dev                # web en http://localhost:3000
pnpm -r test            # unit tests (vitest)
pnpm e2e                # E2E (Playwright)
```

Scripts útiles: `pnpm gen:balance-pdf` (genera el balance de ejemplo), `pnpm db:smoke`
(smoke de Supabase), `pnpm db:seed-market` (siembra `market_metrics` desde el fixture),
`pnpm typecheck` (scripts).

**Balances de ejemplo** (para probar la ingesta en `/simulacion`): `fixtures/balance-ejemplo.pdf`
(PyME simple generada) y `fixtures/balance-havanna.pdf` (estado financiero **NIIF real** de
Havanna Holding S.A., público, para replicar el parser de balances reales).

### Variables de entorno (`.env`)

```
# LLM vía el proxy del evento (LiteLLM sobre Bedrock), como API de Anthropic
ANTHROPIC_BASE_URL=https://litellm-alb-1708856422.us-east-1.elb.amazonaws.com
ANTHROPIC_AUTH_TOKEN=sk-...        # la key del evento (la da la organización)
LLM_MODEL=claude-sonnet-4-6        # o claude-haiku-4-5 (más barato, para dev)
NODE_TLS_REJECT_UNAUTHORIZED=0     # el proxy usa cert autofirmado

# Supabase (opcional: sin esto la persistencia se desactiva; la demo igual funciona)
SUPABASE_URL=...
SUPABASE_ANON_KEY=...
```

> Sin la key del proxy, la ingesta de balance y el export funcionan igual; el chat devuelve
> un error controlado. La migración SQL vive en `supabase/migrations/`.

### MCP server en Claude Desktop / Code

```bash
pnpm --filter @cashflow/mcp-server build
# registrar el binario dist/index.js (transporte stdio) en la config de Claude Desktop
```

## Deploy en Vercel

- **Root Directory**: `apps/web` (Vercel detecta el workspace pnpm e instala desde la raíz).
- **Build Command** (`apps/web/vercel.json`): buildea primero `mcp-server` y luego la web.
- Cargar las env vars del proxy y (opcional) Supabase en el proyecto de Vercel.
- **Auto-deploy**: el repo está conectado a Vercel — cada push a `main` deploya producción
  y cada PR genera un preview automáticamente.
- **Gate de CI**: ningún deploy a producción sin `pnpm -r test` y `pnpm e2e` en verde
  (lint + build + unit + E2E, ver `.github/workflows/ci.yml`). Los pushes a `main` con CI
  rojo no se promueven a prod (branch protection).

## Roadmap

MVP actual: Grupo B (motor + descubrimiento + validación de supuestos). Post-MVP (ver
`ARQUITECTURA.md` §5-6 y la sección "Roadmap post-MVP" de `BACKLOG.md`): integración Tango
(Grupo A), pipelines reales de mercado y marco legal, indemnizaciones (Grupo C), research de
materias primas (Grupo D).

## Metodología

`spec → agent → resultado`: `ARQUITECTURA.md` (arquitectura objetivo) y `SPEC.md` (fuente de
verdad del producto) guían; `BACKLOG.md` tiene las tareas atómicas con criterios de
aceptación que los agentes ejecutan en orden. QA obligatorio: ninguna tarea cierra con tests
en rojo.
