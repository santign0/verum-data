# ARQUITECTURA — Visión de capas y roadmap funcional

> Referencia de diseño para el equipo y los agentes. El MVP (SPEC.md) implementa un subconjunto;
> este documento define la arquitectura objetivo y qué cae en cada fase.
> Origen: notas de brainstorming del equipo (NOTAS VERUM) ordenadas y validadas técnicamente.

---

## 1. Principio rector

**El motor mide, el LLM dialoga.** Todo número sale de tools deterministas (MCP server);
el LLM orquesta la conversación, repregunta, cuestiona supuestos con la evidencia que le
devuelven las tools y cita siempre la fuente de los datos. El LLM nunca scrapea ni calcula
en el momento: lee datos ya ingestados y almacenados.

## 2. Las tres capas

```
┌──────────────────────────────────────────────────────────────┐
│ CAPA 3 · ORQUESTADOR LLM (UX)                                │
│ Claude + system prompt consultor + tool use                  │
│ Repregunta, cuestiona, explica. No calcula, no scrapea.      │
└────────────────────────────┬─────────────────────────────────┘
                             │ tools (MCP)
┌────────────────────────────▼─────────────────────────────────┐
│ CAPA 1 · MOTOR DE CÁLCULO (MCP server)                       │
│ parse_balance · calc_wacc · project_cashflow · calc_npv      │
│ calc_term_gap · get_market_data · validar_supuesto           │
│ + tools de consulta operativa (query_*)                      │
│ Determinista, zod, unit tests con cálculo de referencia.     │
└────────────────────────────┬─────────────────────────────────┘
                             │ lee de
┌────────────────────────────▼─────────────────────────────────┐
│ CAPA 2 · DATOS (Supabase/PostgreSQL)                         │
│ Alimentada por PIPELINES DE INGESTA programados, nunca       │
│ por scraping en tiempo de conversación.                      │
└──────────────────────────────────────────────────────────────┘
```

## 3. Capa de datos: pipelines de ingesta

Patrón único: **job programado → fetch/parse → normalizar → upsert en Supabase**.
El motor y el LLM solo leen tablas. Tres pipelines con frecuencias distintas:

| Pipeline | Fuente | Frecuencia | Destino | Estado |
|---|---|---|---|---|
| **Mercado** | Yahoo Finance (beta de comparables p/ desapalancar y reapalancar), T-bonds, riesgo país (fuentes oficiales) | Diaria | `market_metrics(key, value, source, fetched_at)` | MVP: **mock** desde `fixtures/market-data.json`. Post-MVP: job real (Vercel Cron / Supabase Edge Function) |
| **Marcos legales** | Páginas oficiales: marco contable (plan de cuentas, qué información tiene cada apartado del balance), marco tributario/empresarial (impuestos, regímenes PyME, créditos), marco laboral (indemnizaciones, paritarias, cargas sociales) | Semanal/mensual | `legal_kb(tema, seccion, contenido, fuente, vigencia, fetched_at)` | Post-MVP |
| **Operativos de la empresa** | Tango vía **API REST** (ApiTiendas / ApiClientes) — NO es scraping: comprobantes de facturación, condiciones de venta (plazos reales de cobro), clientes, cuentas corrientes, precios, stock | Diaria u on-demand | `ventas`, `compras`, `clientes`, `stock`, `sueldos`, ... | Post-MVP (v2) |

Notas:
- El **marco legal contable** es además el schema de referencia de `parse_balance`: encasilla el balance para saber qué cuenta es qué.
- La API de Tango **no expone** el balance contable (pasivos, amortizaciones, patrimonio): el balance auditado en PDF sigue siendo el ancla de verdad. Tango aporta la operación real (facturación, plazos de cobro efectivos).
- Tabla genérica `market_metrics` = el "diccionario clave→valor" con `fetched_at` para saber frescura del dato.

## 4. El agente cuestionador (validación de realismo)

No se entrena ningún modelo. El cuestionamiento emerge de **una tool + una regla de prompt**:

- Tool `validar_supuesto(key, valor_propuesto)`: compara contra evidencia dura — histórico del balance, facturación real (Tango), benchmark del sector (`market_metrics`). Devuelve `{plausibilidad: alta|media|baja, evidencia: [...]}`.
- Regla del system prompt: si la plausibilidad es media/baja, cuestionar ANTES de registrar el supuesto ("nunca creciste más de 8% y proponés 50%: ¿qué cambió?").
- El motor **siempre cotiza igual** un escenario poco plausible, pero lo etiqueta ("escenario optimista") y ofrece correr en paralelo el caso conservador para comparar VPNs.
- División de trabajo: **motor = evidencia, LLM = diálogo socrático.**

## 5. Catálogo de capacidades (inputs del usuario, clasificados)

### Grupo A — Consultas sobre datos estructurados (v2, requiere pipeline Tango)
Mismo patrón técnico para todas: tools de consulta sobre Postgres (`query_ventas`, `query_costos`, `query_sueldos`, `query_stock`, `query_cobranzas`...) + repregunta de filtros en el chat + cita de fuente obligatoria ("según tus facturas de Tango de marzo").

- Ventas del mes (con filtros conversacionales)
- Rentabilidad por producto / cliente / contable / financiera (ping-pong para elegir el corte)
- Sueldos por centro de costo (lista + gráfico de torta); total sueldos, cargas sociales, ART, obra social
- Flujo de caja entre períodos (pasado/presente/futuro) con detalle por movimiento
- Costos de materias primas (cantidad, costo total $/USD, costo unitario)
- Rotación de stock (última reposición, antigüedad)
- Pagos a proveedores (total a pagar, detalle por proveedor); proveedores pagados fuera de término
- Ratio de cobranza (fecha factura vs fecha cobro); clientes con mora y monto; clientes que pagan tarde y por cuánto; interés implícito por cobro tardío
- Evolución de costos en el tiempo con explicación de desfasajes (ej. retroactivo de paritarias)

### Grupo B — Motor financiero (MVP, ya en SPEC/BACKLOG)
- ¿Mi negocio es rentable? → tabla de flujos + VPN
- Evaluación de nueva unidad de negocio (ping-pong → supuestos → WACC/APV → veredicto)
- Excedente de caja → **cotizar escenarios comparados** (VPN de aplicarlo a X vs. pérdida por inflación en caja). **Nunca recomendar inversiones de mercado** (compra de acciones, etc.): el enfoque es cotizar flujos, no dar consejos de inversión. Evita además territorio regulatorio de asesoramiento financiero.
- Simulación de licitación (ping-pong)
- Diagnóstico de caída de ventas (Grupo A + motor)

### Grupo C — Marco legal + disclaimer humano (post-MVP, requiere `legal_kb`)
- Costo de indemnización por despido: sin causa → calcular según marco legal + "validalo con tu abogado"; con causa → derivar directo al abogado.

### Grupo D — Research con fuentes (post-MVP, feature separada)
- Reemplazo de materia prima cuyo precio se disparó: búsqueda web con casos de uso citados. Es research, no finanzas: no mezclar con el motor.

### Fuera de alcance (decisión de producto)
- Recomendaciones de inversión en mercado de capitales.
- Plan de vacaciones de empleados (scheduling, otro producto).

## 6. Secuencia de implementación

1. **MVP (actual)**: Grupo B con datos de mercado mockeados. Es el corazón del producto.
2. **v1.1**: tool `validar_supuesto` + escenarios comparados (optimista/conservador).
3. **v2**: pipeline Tango + Grupo A (la expansión natural: reusa la integración y multiplica casos de uso diarios).
4. **v2.x**: pipelines de mercado y legal reales (reemplazan mocks), Grupo C, Grupo D.
