# SPEC — Simulador Financiero IA para PyMEs ("CashFlow Pilot")

> Metodología del proyecto: **spec → agent → resultado**. Este documento es el "qué" y el "cómo".
> Los agentes de Claude Code ejecutan las tareas de `BACKLOG.md` usando este spec como fuente de verdad.
> Documento de origen: `Análisis Estratégico_ IA para la Supervivencia y Optimización Financiera de la PyME Argentina.pdf`

---

## 1. Problema

Las PyMEs argentinas enfrentan una crisis de **visibilidad financiera** en un contexto de apertura económica:

- Estructuras de costos diseñadas para una economía cerrada que no resisten la competencia global.
- Decisiones tomadas por "olfato" (el dueño + 2 personas de confianza), sin herramientas de simulación.
- ERPs con datos erróneos ("la mentira operativa") que impiden decidir sobre la realidad.
- **Descalce de plazos** no calculado: cobrar a 90 días y pagar a 30 en un entorno de alta tasa destruye valor sin que el balance lo muestre.
- El negocio puede parecer rentable en el balance mientras la operación central muere (letalidad oculta).

## 2. Solución

Una herramienta de IA conversacional que actúa como **consultor financiero senior** del dueño de la PyME:

1. **Ancla de verdad**: ingesta del último balance auditado (PDF) para establecer activos, deudas y amortizaciones reales — evitando el dato erróneo del ERP.
2. **Ping-pong dialéctico**: el dueño describe su negocio o una nueva unidad en lenguaje natural; la IA pregunta, cuestiona supuestos ("¿estás seguro de crecer 30% si tu sector decreció el año pasado?") y construye el modelo financiero.
3. **Motor financiero duro**: cálculo de WACC, proyección de cash flow, descuento de flujos, descalce de plazos y **veredicto VPN** (verde = viable / rojo = quema valor).

Lo que a un analista senior le toma dos semanas, la herramienta lo resuelve en una conversación.

## 3. Alcance del MVP

### Incluido
| # | Funcionalidad | Descripción |
|---|---------------|-------------|
| F1 | Ingesta de balance | Upload de PDF → extracción de partidas clave → persistencia como "ancla de verdad" |
| F2 | Ping-pong conversacional | Chat con Claude que entrevista al dueño, valida coherencia contra el balance y arma los supuestos del modelo |
| F3 | Motor financiero | WACC, proyección de flujos (5 años), VPN, descalce de plazos, valor presente real de cada venta |
| F4 | Veredicto y planilla | Resultado VPN verde/rojo + tabla de flujos proyectados visible en la UI |

### Excluido del MVP (futuro)
- Autenticación y multiusuario (una sola sesión demo).
- Datos externos en vivo (Yahoo Finance, riesgo país, tasas municipales) → **mockeados con valores realistas**.
- Scraping de normativa impositiva municipal.
- Integración con ERPs.

## 4. Arquitectura

```
┌─────────────────────────────┐
│   Web App (Next.js)         │  Vercel
│   - Chat UI (ping-pong)     │
│   - Upload de balance PDF   │
│   - Dashboard de resultados │
└──────────┬──────────────────┘
           │ API routes
┌──────────▼──────────────────┐      ┌──────────────────────┐
│   Orquestador (Claude API)  │◄────►│  MCP Server          │
│   - tool use loop           │      │  (finance-tools)     │
│   - system prompt consultor │      │  - calc_wacc         │
└──────────┬──────────────────┘      │  - project_cashflow  │
           │                         │  - calc_npv          │
┌──────────▼──────────────────┐      │  - calc_term_gap     │
│   Supabase (PostgreSQL)     │      │  - get_market_data*  │
│   - balances, sesiones,     │      │  - parse_balance     │
│     supuestos, simulaciones │      └──────────────────────┘
└─────────────────────────────┘      * mock (riesgo país, T-bonds,
                                       comparables tipo Yeti)
```

### Componentes

**1. MCP Server (`packages/mcp-server`)** — TypeScript, SDK oficial `@modelcontextprotocol/sdk`.
Expone las tools financieras. Doble uso:
- Consumido por la web app vía el loop de tool use de Claude API.
- Conectable directamente a Claude Desktop / Claude Code (transporte stdio) para demo alternativa.

Tools:
| Tool | Input | Output |
|------|-------|--------|
| `parse_balance` | texto extraído del PDF | JSON estructurado: activos, pasivos, patrimonio, ventas, costos, amortizaciones |
| `calc_wacc` | deuda, equity, costo de deuda del balance, mocks (risk-free, riesgo país, market premium) | WACC % con desglose de componentes |
| `project_cashflow` | supuestos (ventas, costos, plazos de cobro/pago, inversión inicial, crecimiento) | flujos años 0–5 |
| `calc_npv` | flujos + tasa de descuento | VPN + veredicto (verde/rojo) + TIR |
| `calc_term_gap` | precio, días de cobro, días de pago, tasa | valor presente real de la venta (ej. $100 a 110 días ≈ $84) y costo del descalce |
| `get_market_data` | ticker comparable (ej. YETI) | datos **mockeados** realistas: cotización, beta, retorno sectorial, riesgo país, T-bond rate |

**2. Web App (`apps/web`)** — Next.js 14+ (App Router), deploy en Vercel.
- `/` → landing mínima + CTA "Iniciar simulación".
- `/simulacion` → flujo principal: upload de balance → chat → dashboard de resultados.
- API routes: `/api/chat` (loop Claude + tools), `/api/balance` (upload + parse).
- UI en español, lenguaje del dueño de PyME (no jerga contable).

**3. Base de datos (Supabase / PostgreSQL)**

```sql
companies      (id, name, created_at)
balances       (id, company_id, raw_text, parsed_json, fiscal_year, created_at)
sessions       (id, company_id, status, created_at)
messages       (id, session_id, role, content, created_at)
assumptions    (id, session_id, key, value, source, created_at)  -- supuestos acordados en el ping-pong
simulations    (id, session_id, inputs_json, cashflows_json, wacc, npv, irr, verdict, created_at)
```

**4. LLM** — Claude API (Anthropic), modelo `claude-sonnet-4-6`. System prompt: consultor financiero senior que entrevista, cuestiona supuestos contra el balance y llama a las tools del MCP server. Nunca inventa números: todo cálculo pasa por las tools.

**5. QA** — Playwright. Tests E2E del flujo completo con un balance de ejemplo y respuestas predefinidas.

## 5. Metodología financiera (reglas del motor)

1. **WACC** = E/(D+E)·Ke + D/(D+E)·Kd·(1−t)
   - Ke = risk-free (T-bond mock: 4.3%) + beta comparable (mock YETI: 1.2) × market premium (mock: 5.5%) + riesgo país (mock: 650 bps)
   - Kd = costo de deuda extraído del balance.
2. **Proyección de flujos**: 5 años. Crecimiento propuesto por el usuario, validado contra histórico del balance.
3. **VPN** = Σ FCFₜ/(1+WACC)ᵗ − Inversión₀. Verde si > 0, rojo si ≤ 0.
4. **Descalce de plazos**: VP de cada cobro = monto/(1+tasa_diaria)^días. Reportar pérdida por descalce vs. cobro contado.
5. **Validación de coherencia**: si el crecimiento propuesto supera ±X% el histórico, la IA debe cuestionarlo antes de aceptar el supuesto.

## 6. Datos mockeados (fixtures)

Archivo `packages/mcp-server/src/fixtures/market-data.json` con valores realistas y fecha de referencia:
- T-bond 10Y: 4.3% · Riesgo país AR: 650 bps · Market premium: 5.5%
- Comparables: YETI (beta 1.2), STANLEY, sector consumo durable.
- Balance de ejemplo: `fixtures/balance-ejemplo.pdf` (PyME tipo "Lumilagro": termos, ventas ~$X, cobro 90 días, pago 30 días).

## 7. Criterios de éxito de la demo

1. Subo el balance de ejemplo → la app muestra las partidas extraídas.
2. Escribo: "quiero abrir una nueva línea de termos premium, invierto $50M, estimo vender 30% más cada año" → la IA me cuestiona el 30% contra el histórico.
3. Acordamos supuestos → la IA llama a las tools → veo planilla de flujos + WACC + VPN con veredicto verde/rojo.
4. El descalce de plazos aparece explícito: "tu venta de $100 cobrada a 110 días vale $84 hoy".
5. Tests de Playwright en verde sobre este flujo.

## 8. Stack resumido

| Capa | Tecnología |
|------|-----------|
| Frontend + API | Next.js (App Router) en Vercel |
| LLM | Claude API (tool use) |
| Tools financieras | MCP server TypeScript (`@modelcontextprotocol/sdk`) |
| DB | Supabase (PostgreSQL) |
| PDF parsing | extracción de texto en API route (`pdf-parse` o similar) + tool `parse_balance` |
| QA | Playwright |
| Repo | Monorepo (pnpm workspaces): `apps/web` + `packages/mcp-server` |
