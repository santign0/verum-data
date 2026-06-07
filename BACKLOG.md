# BACKLOG — Tareas para agentes Claude Code

> Ejecutar en orden por fase. Cada tarea es atómica: un agente la toma, la completa y verifica sus criterios de aceptación antes de pasar a la siguiente. Fuente de verdad: `SPEC.md`.

---

## Fase 0 — Fundaciones

### T-001 · Scaffold del monorepo
**Qué:** Crear monorepo pnpm con `apps/web` (Next.js App Router, TypeScript, Tailwind) y `packages/mcp-server` (TypeScript).
**Cómo:** `pnpm dlx create-next-app` para la web; `tsc` + `@modelcontextprotocol/sdk` para el server. Configurar `pnpm-workspace.yaml`, ESLint, `.env.example` (ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY).
**Archivos:** `pnpm-workspace.yaml`, `apps/web/*`, `packages/mcp-server/package.json`, `.env.example`, `.gitignore`.
**Aceptación:** `pnpm install && pnpm -r build` corre sin errores; `pnpm dev` levanta la web en localhost.

### T-002 · Esquema de base de datos en Supabase
**Qué:** Crear las tablas del spec (§4.3): `companies`, `balances`, `sessions`, `messages`, `assumptions`, `simulations`.
**Cómo:** Migración SQL en `supabase/migrations/0001_init.sql`. Cliente tipado en `apps/web/lib/supabase.ts`.
**Aceptación:** La migración corre limpia en un proyecto Supabase nuevo; insert/select de prueba funciona desde un script `scripts/db-smoke.ts`.

### T-003 · Fixtures de datos mockeados
**Qué:** Crear `packages/mcp-server/src/fixtures/market-data.json` (T-bond 4.3%, riesgo país 650 bps, market premium 5.5%, comparables YETI/STANLEY con betas) y `fixtures/balance-ejemplo.pdf` (PyME de termos: balance simple de 2 páginas con activos, pasivos, ventas, costos, amortizaciones, costo de deuda).
**Cómo:** Generar el PDF con script (`scripts/gen-balance-pdf.ts` usando pdf-lib) para que sea reproducible.
**Aceptación:** El JSON valida contra un schema zod; el PDF se genera y contiene partidas numéricas extraíbles como texto.

---

## Fase 1 — MCP Server (motor financiero)

### T-101 · Esqueleto del MCP server
**Qué:** Server MCP con transporte stdio que registra las 6 tools del spec (§4.1) con schemas zod de input/output.
**Archivos:** `packages/mcp-server/src/index.ts`, `src/tools/*.ts`.
**Aceptación:** `npx @modelcontextprotocol/inspector` lista las 6 tools con sus schemas. El server se puede registrar en Claude Desktop/Code.

### T-102 · Tool `parse_balance`
**Qué:** Recibe texto plano del balance, devuelve JSON estructurado (activos, pasivos, patrimonio, ventas, costos, amortizaciones, costo de deuda, año fiscal).
**Cómo:** Parsing por heurísticas + regex sobre el formato del fixture. Devolver `confidence` por campo y lista de campos no encontrados (la IA los preguntará en el chat).
**Aceptación:** Unit test (vitest) parsea el texto del balance-ejemplo y extrae todas las partidas con valores correctos.

### T-103 · Tool `get_market_data` (mock)
**Qué:** Recibe ticker/sector, devuelve datos del fixture `market-data.json` con disclaimer `"source": "mock"`.
**Aceptación:** Unit test: `get_market_data({ticker:"YETI"})` devuelve beta 1.2 y todos los campos del spec.

### T-104 · Tool `calc_wacc`
**Qué:** Implementa WACC según spec §5.1: **beta desapalancado del comparable y reapalancado con la estructura de capital de la PyME** (Hamada), CAPM + riesgo país, Kd del balance con tax shield, y **ajuste por inflación (Fisher)** a pesos nominales. No usar el beta del comparable directo.
**Aceptación:** Unit tests con caso de referencia calculado a mano (documentado en el test, incluyendo βu, βL_pyme y el ajuste por inflación). Devuelve desglose por componente, no solo el número final.

### T-105 · Tool `project_cashflow`
**Qué:** Proyección de flujos años 0–5 (nominales) desde supuestos: inversión inicial, ventas base, crecimiento %, costos fijos/variables, plazos de cobro/pago (90–110d). **Impuestos explícitos sobre ventas: Ingresos Brutos 4,33% + tasa municipal** (según municipio, mock en fixtures). **Amortización derivada del valor y vida útil de los activos** del balance (no supuesto del usuario). Impuesto a las ganancias sobre EBIT positivo.
**Aceptación:** Unit tests: caso base documentado; los flujos reflejan el descalce de plazos (capital de trabajo) y los impuestos sobre ventas; amortización = valor_activos/vida_útil; año 0 = −inversión.

### T-106 · Tool `calc_npv`
**Qué:** VPN = Σ FCFₜ/(1+WACC)ᵗ. Devuelve VPN, TIR, veredicto de **tres niveles** `"verde"|"amarillo"|"rojo"` (§5.4, banda del amarillo `|VPN| < 5%·I₀`) y explicación en lenguaje de dueño de PyME con el mensaje de la guía para cada nivel.
**Aceptación:** Unit tests contra valores verificados con fórmulas financieras estándar (numpy/Excel documentado), incluyendo un caso de cada veredicto (verde/amarillo/rojo) y la frontera de la banda.

### T-107 · Tool `calc_term_gap`
**Qué:** Valor presente real de una venta cobrada a N días vs. pago a proveedores a M días, con tasa anual dada. Reproduce el ejemplo del spec: $100 a 110 días con tasa alta ≈ $84.
**Aceptación:** Unit test con el ejemplo del spec; devuelve pérdida absoluta y % por descalce.

### T-108 · Tool `calc_apv`
**Qué:** APV (Adjusted Present Value) según spec §5.2, para nuevas unidades de negocio con deuda significativa donde el apalancamiento NO es estable: `APV = VPN(flujos, Ku) + VP(escudo fiscal)`. Ku = costo de capital sin apalancar (beta desapalancado) ajustado por inflación; escudo fiscal `t·interés_t` descontado a Kd. Devuelve veredicto de tres niveles (§5.4) y desglose (base sin deuda + valor del escudo).
**Aceptación:** Unit tests con caso de referencia a mano (VPN sin deuda + VP del escudo); valida que con deuda 0 APV = VPN sin apalancar. Documentar cuándo la IA elige APV vs. WACC.

### T-109 · Tool `validar_supuesto` (agente cuestionador)
**Qué:** Tool `validar_supuesto(key, valor_propuesto)` en el MCP server (ARQUITECTURA §4). Compara el supuesto contra evidencia disponible —histórico del balance parseado y benchmarks de `fixtures/market-data.json`— y devuelve `{plausibilidad: "alta"|"media"|"baja", evidencia: [...]}` con schema zod. Integrarla al system prompt: si la plausibilidad es media/baja, el modelo cuestiona el supuesto ANTES de registrarlo; si el usuario insiste, etiqueta el escenario como "optimista" y ofrece correr el caso conservador en paralelo.
**Archivos:** `packages/mcp-server/src/tools/validar-supuesto.ts`, `apps/web/src/lib/agent/system-prompt.ts`.
**Aceptación:** Unit tests: crecimiento propuesto 50% con histórico −5% → plausibilidad "baja" con la evidencia correcta. El system prompt instruye el cuestionamiento previo al registro.
**Estado:** ✅ implementada (la tool es la 8ª del server; 5 unit tests en verde; regla agregada al system prompt).

### T-110 · Fase de descubrimiento del negocio
**Qué:** Antes de simular, la IA investiga **qué hace** la PyME (descubrimiento guiado, sin scraping): tool `perfil_financiero` que infiere señales del balance (márgenes, endeudamiento, liquidez, descalce, "letalidad oculta"); el system prompt arranca con una fase de descubrimiento (presenta lo inferido + pregunta actividad/rubro/modelo de venta) y guarda el perfil con `save_profile` en la tabla `company_profile`. El dueño no salta directo a los números.
**Archivos:** `packages/mcp-server/src/tools/perfil-financiero.ts`, `apps/web/src/lib/agent/system-prompt.ts`, `apps/web/src/lib/agent/tools.ts`, `supabase/migrations/0003_company_profile.sql`.
**Aceptación:** ante un "decime directo si conviene X", la IA infiere del balance y conduce el descubrimiento antes de simular; el perfil se persiste en `company_profile`.
**Estado:** ✅ implementada (perfil_financiero = 9ª tool, 4 tests; save_profile; verificado end-to-end con el chat).

---

## Fase 2 — Web App

### T-201 · Upload e ingesta de balance
**Qué:** Página `/simulacion`: dropzone de PDF → `/api/balance` extrae texto (pdf-parse) → llama `parse_balance` → guarda en `balances` → muestra las partidas extraídas en una card editable ("ancla de verdad").
**Aceptación:** Subir `balance-ejemplo.pdf` muestra las partidas correctas; quedan persistidas en Supabase; campos con baja confianza se marcan visualmente.

### T-202 · Loop de chat con Claude + tools MCP
**Qué:** `/api/chat`: loop de tool use con Claude API. Las tools del MCP server se exponen al modelo (importar las funciones del package directamente o vía cliente MCP). System prompt del consultor senior (spec §4.4): entrevista, cuestiona supuestos contra el balance cargado, registra supuestos acordados en `assumptions`, nunca calcula a mano.
**Configuración y costos (spec §4.4):**
- Modelo desde `LLM_MODEL` (default `claude-sonnet-4-6`).
- **Prompt caching** con `cache_control` en el system prompt y el bloque del balance parseado.
- **Tope de 15 tool calls por turno**: si se supera, cortar el loop y devolver un mensaje de error amigable.
- `max_tokens` ~2048 por llamada y **log del usage** (input/output tokens) por request en consola.
- **Truncado de historial** a los últimos 20 mensajes una vez que los supuestos están en `assumptions` (la DB es la memoria de largo plazo).
**Archivos:** `apps/web/app/api/chat/route.ts`, `apps/web/lib/agent/system-prompt.ts`, `apps/web/lib/agent/tools.ts`.
**Aceptación:** Conversación de prueba: proponer crecimiento 30% con histórico negativo → el modelo cuestiona el supuesto. Los cálculos del chat provienen de tool calls (verificable en logs). El modelo sale de `LLM_MODEL`; el system prompt y el balance van con `cache_control`; el loop corta a las 15 tool calls; se loggea el usage por request.

### T-203 · UI del chat (ping-pong)
**Qué:** Componente de chat en `/simulacion`: streaming de respuestas, indicador de tool calls ("calculando WACC…"), historial persistido en `messages`.
**Aceptación:** El chat funciona end-to-end contra `/api/chat`; refresh de página recupera el historial de la sesión.

### T-204 · Dashboard de resultados
**Qué:** Cuando el modelo ejecuta `calc_npv`, persistir la simulación y renderizar: veredicto VPN (verde/rojo grande), tabla de flujos 0–5, desglose WACC, card de descalce de plazos ("tu venta de $100 vale $84 hoy").
**Aceptación:** Tras una simulación completa, el dashboard muestra los 4 bloques con los números de la tool, no inventados; la simulación queda en `simulations`.

### T-205 · Landing + flujo completo
**Qué:** Landing `/` con problema/solución (1 pantalla, español, tono dueño de PyME) y CTA → `/simulacion`. Pulir navegación del flujo: upload → chat → dashboard.
**Aceptación:** Un usuario nuevo completa el flujo entero sin instrucciones externas.

### T-206 · Export de la planilla de valuación (Excel)
**Qué:** Generar en cualquier momento un `.xlsx` (la "Planilla de Valuación") con los **resultados que calcula el motor** — sin fórmulas embebidas, para robustez. Orquestador `runValuation` (mcp-server) compone las tools (mercado → WACC → flujos → VPN → descalce); `/api/export` arma el workbook (Resumen, WACC, Flujos 0–N, Descalce, Supuestos) con `exceljs`. Los supuestos vienen del balance + lo acordado en el **ping-pong** (no de un formulario manual).
**Archivos:** `packages/mcp-server/src/valuation.ts`, `apps/web/src/app/api/export/route.ts`, `apps/web/src/lib/valuation-inputs.ts`, `apps/web/src/components/ExportButton.tsx`.
**Aceptación:** Subir un balance real → botón "Exportar planilla" descarga un `.xlsx` con los valores del motor (VAN, TIR, WACC, flujos por año, descalce). Verificado con el balance de Havanna.
**Pendiente:** conectar los supuestos acordados en el chat (T-202) al export (hoy usa balance + defaults).

---

## Fase 3 — QA y Deploy

### T-301 · Tests E2E con Playwright
**Qué:** Suite Playwright del flujo crítico: (1) upload del balance-ejemplo y verificación de partidas; (2) conversación scripted (mockear respuesta de Claude con fixture) hasta el veredicto; (3) dashboard renderiza VPN, flujos y descalce.
**Archivos:** `apps/web/e2e/*.spec.ts`, `playwright.config.ts`, mocks de Bedrock.
**Aceptación:** `pnpm e2e` en verde local y en CI.
**Estado:** (1) smoke implementado y verde (`e2e/smoke.spec.ts`: landing → upload → partidas). (2) y (3) pendientes — dependen de T-202 verificado y T-204 (dashboard).

### T-302 · CI con GitHub Actions (gate de deploy)
**Qué:** Workflow en cada PR y en push a `main`: **lint + build + unit tests (vitest) + Playwright**. Este pipeline es el **gate de producción**: el deploy a prod solo ocurre si CI está en verde.
**Aceptación:** Pipeline verde en el repo. Un push con tests en rojo **bloquea** el deploy a prod (no se promueve a producción).

### T-303 · Deploy en Vercel + Supabase producción (solo tras CI verde)
**Qué:** Conectar repo a Vercel, configurar env vars (incluida `LLM_MODEL`), correr migración en Supabase cloud, verificar el flujo completo en la URL pública. **El deploy a producción se dispara únicamente después de que el CI completo (lint + build + vitest + Playwright) pasó en verde** — vía GitHub Actions como gate + branch protection en `main`, con Vercel deployando a prod solo tras el CI verde. Regla: "ningún deploy a prod sin `pnpm -r test` y `pnpm e2e` en verde".
**Aceptación:** Demo funcional en URL de Vercel con el balance de ejemplo; un commit con CI rojo no actualiza la URL de producción. Flujo documentado en README y CLAUDE.md.

### T-304 · README para entrega (GitHub)
**Qué:** README.md con: problema (visibilidad financiera de la PyME argentina), solución (consultor IA + motor financiero), demo (GIF/screenshots + URL), arquitectura (diagrama), cómo correr local, cómo conectar el MCP server a Claude Desktop, stack, metodología spec→agent→resultado y el **flujo de deploy con gate de CI** ("ningún deploy a prod sin `pnpm -r test` y `pnpm e2e` en verde").
**Aceptación:** Una persona externa entiende el problema, la solución y puede correr el proyecto siguiendo solo el README.

---

## Dependencias

```
T-001 → todo lo demás
T-002 → T-201, T-202, T-204
T-003 → T-102, T-103, T-201, T-301
T-101 → T-102…T-109
T-102…T-109 → T-202
T-202 → T-203 → T-204 → T-205
T-205 → T-301 → T-302 → T-303 → T-304
```

---

## Roadmap post-MVP (épicas, sin atomizar)

Visión completa en [`ARQUITECTURA.md`](ARQUITECTURA.md) §5-6. El MVP cubre el Grupo B; estas épicas son la expansión natural y se atomizarán al planificarlas.

- **v1.1 — Escenarios comparados**: además de `validar_supuesto` (ya en T-109), correr en paralelo escenario optimista vs. conservador y comparar VPNs en el dashboard.
- **v2 — Integración Tango + Grupo A** (ARQUITECTURA §3, §5-A): pipeline de ingesta de Tango vía **API REST** (facturación, plazos reales de cobro, clientes, stock) → tablas operativas; tools de consulta `query_*` (ventas, rentabilidad, sueldos, cobranzas, stock, proveedores) con cita de fuente obligatoria.
- **v2.x — Pipelines reales (reemplazan mocks)** (ARQUITECTURA §3): jobs programados (Vercel Cron / Supabase Edge Functions) que llenan `market_metrics` (mercado: Yahoo Finance, T-bonds, riesgo país) y `legal_kb` (marcos contable/tributario/laboral).
- **v2.x — Grupo C, marco legal + disclaimer** (ARQUITECTURA §5-C): cálculo de indemnizaciones por despido sobre `legal_kb`, siempre con "validalo con tu abogado".
- **v2.x — Grupo D, research con fuentes** (ARQUITECTURA §5-D): reemplazo de materias primas caras vía búsqueda web citada. Es research, no finanzas: feature separada del motor.
