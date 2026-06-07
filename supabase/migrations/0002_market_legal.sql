-- CashFlow Pilot — capa de datos para pipelines de ingesta (ARQUITECTURA §3).
-- Estas tablas las alimentan PIPELINES PROGRAMADOS (post-MVP), nunca scraping en
-- tiempo de conversación. En el MVP, market_metrics se siembra desde el fixture
-- (scripts/seed-market-metrics.ts) y el motor lee con fallback al fixture.

-- Datos de mercado: diccionario clave→valor con frescura (fetched_at).
-- Ej.: macro.t_bond_10y, comparable.YETI.beta, revenue_taxes.iibb_rate.
create table if not exists market_metrics (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique,
  value       numeric not null,
  source      text not null,
  fetched_at  timestamptz not null default now()
);

-- Base de conocimiento de marcos legales (contable, tributario, laboral).
-- Post-MVP: la alimenta el pipeline de marcos legales.
create table if not exists legal_kb (
  id          uuid primary key default gen_random_uuid(),
  tema        text not null,            -- contable | tributario | laboral
  seccion     text not null,
  contenido   text not null,
  fuente      text not null,
  vigencia    text,                     -- período de vigencia (texto libre)
  fetched_at  timestamptz not null default now()
);

create index if not exists idx_market_metrics_key on market_metrics (key);
create index if not exists idx_legal_kb_tema on legal_kb (tema);
