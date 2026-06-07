# SPEC — Simulador Financiero IA para PyMEs ("CashFlow Pilot")

> Metodología del proyecto: **spec → agent → resultado**. Este documento es el "qué" y el "cómo".
> Los agentes de Claude Code ejecutan las tareas de `BACKLOG.md` usando este spec como fuente de verdad.
> Documento de origen: `Análisis Estratégico_ IA para la Supervivencia y Optimización Financiera de la PyME Argentina.pdf`
>
> **Arquitectura objetivo:** ver [`ARQUITECTURA.md`](ARQUITECTURA.md) (3 capas: motor de cálculo / datos con pipelines de ingesta / orquestador LLM, y roadmap por grupos A-D). Este MVP implementa **solo el Grupo B** (motor financiero) con datos de mercado **mockeados** (fixture); los pipelines reales (mercado, legal, Tango) y los Grupos A/C/D son post-MVP.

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
| F2 | Ping-pong conversacional | Chat con Claude que primero **investiga el negocio** (fase de descubrimiento: infiere el perfil financiero del balance y pregunta qué hace la PyME), luego entrevista al dueño, valida coherencia contra el balance y arma los supuestos del modelo |
| F3 | Motor financiero | WACC, proyección de flujos (5 años), VPN, descalce de plazos, valor presente real de cada venta |
| F4 | Veredicto y planilla | Resultado VPN verde/amarillo/rojo + tabla de flujos proyectados visible en la UI |
| F5 | Export a Excel | Planilla de valuación `.xlsx` con los resultados calculados por el motor (sin fórmulas embebidas); supuestos del ping-pong |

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
| `parse_balance` | texto extraído del PDF | JSON estructurado: activos, pasivos, patrimonio, ventas, costos, amortizaciones, vida útil de activos |
| `calc_wacc` | deuda, equity y Kd del balance; mocks (risk-free, riesgo país, market premium, **D/E del comparable, inflación**) | WACC con desglose: **beta desapalancado y reapalancado** (§5.1), Ke, ajuste por inflación |
| `calc_apv` | flujos sin apalancar, Ku, intereses por período, Kd, tasa impositiva | APV = VPN sin deuda + VP del escudo fiscal (§5.2), para nuevas unidades con deuda significativa |
| `project_cashflow` | supuestos (ventas, costos, plazos de cobro/pago 90–110d, inversión, crecimiento, **valor y vida útil de activos**, **municipio**) | flujos años 0–5 con **IIBB 4,33% + tasa municipal** y amortización por vida útil |
| `calc_npv` | flujos + tasa de descuento + inversión inicial | VPN + TIR + veredicto **tres niveles** (verde/amarillo/rojo, §5.4) |
| `calc_term_gap` | precio, días de cobro, días de pago, tasa | valor presente real de la venta (ej. $100 a 110 días ≈ $84) y costo del descalce |
| `get_market_data` | ticker comparable (ej. YETI) | datos **mockeados**: cotización, beta, **D/E**, retorno sectorial, riesgo país, T-bond, **inflación**, **IIBB y tasas municipales** |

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

**4. LLM** — Claude vía el **proxy del evento (LiteLLM sobre AWS Bedrock)**, consumido como la API de Anthropic normal (`@anthropic-ai/sdk` con `baseURL` + key `sk-...`). System prompt: consultor financiero senior que entrevista, cuestiona supuestos contra el balance y llama a las tools del MCP server. Nunca inventa números: todo cálculo pasa por las tools.

Configuración y control de costos (presupuesto ~USD 198 por equipo, tope absoluto):
- **Conexión**: `ANTHROPIC_BASE_URL` (proxy), `ANTHROPIC_AUTH_TOKEN` (key `sk-...`), `NODE_TLS_REJECT_UNAUTHORIZED=0` (el proxy usa cert autofirmado).
- **Modelo configurable** vía `LLM_MODEL` (`claude-sonnet-4-6` default; `claude-haiku-4-5`, ~3-5× más barato, en desarrollo).
- **Prompt caching**: `cache_control` sobre el system prompt y el bloque del balance parseado (~90% menos costo de input por turno).
- **Tope de loop**: máximo **15 tool calls por turno**; si se supera, cortar y devolver error amigable.
- **max_tokens** ~2048 por llamada; **loggear usage** (input/output tokens) de cada request.
- **Truncado de historial**: una vez persistidos los supuestos en `assumptions`, enviar solo los **últimos 20 mensajes**. La DB (balance + assumptions en el system prompt) es la memoria de largo plazo.

**5. QA y deploy** — Playwright para E2E del flujo completo (balance de ejemplo + respuestas predefinidas) y vitest para unit. **Gate de deploy**: producción (Vercel) solo se actualiza tras CI completo en verde — lint + build + unit (vitest) + E2E (Playwright). Ningún push a `main` con CI rojo llega a prod (GitHub Actions como gate + branch protection).

## 5. Metodología financiera (reglas del motor)

> Fuente metodológica: `Guía Técnica: Modelado de Flujos Financieros y Evaluación de Rentabilidad para PyMEs.pdf`. Todos los flujos y tasas se modelan en **términos nominales en pesos** (la realidad argentina exige incorporar inflación explícitamente).

### 5.1 WACC (estructura de capital estable)

`WACC_usd = E/(D+E)·Ke + D/(D+E)·Kd·(1−t)`

- **Beta desapalancado y reapalancado** (no se usa el beta del comparable directo), con **beta de la deuda** `βd` (Hamada con deuda riesgosa):
  - `βu = (βL_comp + βd·(1−t)·(D/E)_comp) / (1 + (1−t)·(D/E)_comp)` — desapalanca el comparable global (YETI).
  - `βL_pyme = βu + (βu − βd)·(1−t)·(D/E)_pyme` — reapalanca con la estructura de capital de la PyME (D/E del balance).
  - **`βd`**: idealmente se estima de los datos del comparable en Yahoo Finance (deuda, equity, beta del equity); en el MVP es un mock = **0.2** (promedio de mercado). Con `βd = 0` se reduce a la fórmula clásica.
  - Por simplicidad del MVP se usa la tasa impositiva local `t` en ambos pasos (aproximación documentada).
  - Datos del comparable (deuda/equity/beta) provienen de Yahoo Finance → mockeados en `market-data.json`.
- **Ke (CAPM + riesgo país)** = `risk_free` (T-bond US mock 4.3%) + `βL_pyme · market_premium` (mock 5.5%) + `riesgo país` (mock 650 bps).
- **Kd** = costo de deuda del balance; con escudo fiscal `Kd·(1−t)`. Si el Kd es **nominal en pesos** (caso argentino), se **dolariza** antes de combinarlo con Ke (USD): `Kd_usd = (1+Kd_pesos)/(1+inflación) − 1` (Fisher inverso), para no mezclar monedas en el WACC.
- **Ajuste por inflación (mandatorio, Fisher)**: la tasa anterior está en términos USD; se lleva a pesos nominales:
  `WACC = (1 + WACC_usd)·(1 + inflación) − 1` (inflación mock anual). Sin este ajuste el modelo no refleja la realidad argentina.

### 5.2 APV (Adjusted Present Value) — nuevas unidades de negocio

Cuando el proyecto es una **nueva unidad de negocio** financiada con deuda significativa (el apalancamiento cambia drásticamente y no es estable), se usa APV en vez de WACC:

`APV = VPN(flujos, Ku) + VP(escudo fiscal de la deuda)`

- `Ku` = costo del capital **sin apalancar** = `risk_free + βu · market_premium + riesgo país`, ajustado por inflación (Fisher).
- Escudo fiscal por período: `tax_shield_t = t · interés_t`; se descuenta a `Kd`: `VP = Σ tax_shield_t/(1+Kd)ᵗ`.
- La IA decide WACC vs. APV según si la estructura de deuda es estable (WACC) o cambia drásticamente por el financiamiento del proyecto (APV), y se lo explica al usuario.

### 5.3 Proyección de flujos (5 años, nominales)

- **Ingresos**: proyectados con el desfasaje financiero real — cobranzas entre **90 y 110 días** después de la venta (capital de trabajo). Los plazos se estiman idealmente de los **anexos del balance**: plazo de cobro `DSO = créditos por ventas / ventas · 365`; plazo de pago `DPO = cuentas por pagar (proveedores) / compras · 365`. En estados NIIF los anexos traen los montos pegados al nº de nota (extracción ambigua), así que por ahora estos plazos se confirman en el ping-pong; la metodología queda documentada para automatizarla.
- **Tasas e impuestos explícitos** (no un % genérico): **Ingresos Brutos 4,33%** + **tasa municipal** específica (CABA, Mar del Plata, Córdoba — mock en fixtures), ambas sobre ventas. Su omisión "se come" el crédito fiscal de IVA.
- **Amortizaciones**: derivadas del **valor y vida útil de los activos** del balance (`amortización = valor_activos / vida_útil`), no de un supuesto del usuario.
- **Impuesto a las ganancias** sobre EBIT positivo (sin escudo en pérdida).
- `FCF = NOPAT + amortización − ΔCapital de trabajo`; año 0 = −inversión.

### 5.4 VPN — veredicto de tres niveles

`VPN = Σ FCFₜ/(1+tasa)ᵗ` (la tasa es WACC o, en APV, el resultado ajustado). Banda del amarillo: `|VPN| < 5% · Inversión₀`.

- 🟢 **Verde** (`VPN > banda`): rentable, el retorno supera el costo de oportunidad. Ideal para expandir/mantener.
- 🟡 **Amarillo** (`|VPN| ≤ banda`): punto de equilibrio. Solo cubre el costo del capital; requiere optimización de costos **urgente** para no caer en rojo.
- 🔴 **Rojo** (`VPN < −banda`): destrucción de valor. "Puede no cerrar mañana, pero en un año el cierre es inevitable."

### 5.5 Descalce de plazos

VP de cada cobro = `monto/(1+tasa_diaria)^días`. Reportar la pérdida por descalce vs. cobro contado.

### 5.6 Validación de coherencia

Si el crecimiento propuesto supera el histórico del balance, la IA debe cuestionarlo (ping-pong) antes de aceptar el supuesto.

## 6. Datos mockeados (fixtures)

Archivo `packages/mcp-server/src/fixtures/market-data.json` con valores realistas y fecha de referencia:
- T-bond 10Y: 4.3% · Riesgo país AR: 650 bps · Market premium: 5.5% · **Inflación anual: 20%**
- Comparables: YETI (beta 1.2, **D/E 0.08**), STANLEY (beta 1.1, **D/E 0.15**), sector consumo durable.
- **Impuestos sobre ventas**: Ingresos Brutos 4,33% + tasas municipales mock por municipio: CABA, Mar del Plata, Córdoba.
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
| LLM | Claude vía proxy LiteLLM del evento (`@anthropic-ai/sdk` con baseURL, tool use) |
| Tools financieras | MCP server TypeScript (`@modelcontextprotocol/sdk`) |
| DB | Supabase (PostgreSQL) |
| PDF parsing | extracción de texto en API route (`pdf-parse` o similar) + tool `parse_balance` |
| QA | Playwright |
| Repo | Monorepo (pnpm workspaces): `apps/web` + `packages/mcp-server` |
