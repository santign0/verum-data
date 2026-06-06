-- CashFlow Pilot — esquema inicial (SPEC.md §4.3)
-- Simulador financiero IA para PyMEs argentinas.
-- MVP sin auth: una sola sesión demo, sin RLS por usuario.

-- gen_random_uuid() viene de pgcrypto (disponible por defecto en Supabase).
create extension if not exists pgcrypto;

-- Empresas (la PyME bajo análisis).
create table if not exists companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

-- Balances cargados (PDF) — "ancla de verdad".
create table if not exists balances (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references companies (id) on delete cascade,
  raw_text     text,                 -- texto extraído del PDF
  parsed_json  jsonb,                -- salida de parse_balance
  fiscal_year  integer,
  created_at   timestamptz not null default now()
);

-- Sesiones de simulación (un ping-pong de principio a fin).
create table if not exists sessions (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies (id) on delete cascade,
  status      text not null default 'abierta'
               check (status in ('abierta', 'completada', 'archivada')),
  created_at  timestamptz not null default now()
);

-- Historial del chat consultor.
create table if not exists messages (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references sessions (id) on delete cascade,
  role        text not null check (role in ('user', 'assistant', 'system')),
  content     text not null,
  created_at  timestamptz not null default now()
);

-- Supuestos acordados en el ping-pong (clave/valor + origen del dato).
create table if not exists assumptions (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references sessions (id) on delete cascade,
  key         text not null,
  value       text not null,
  source      text not null default 'usuario'
               check (source in ('usuario', 'balance', 'mercado', 'ia')),
  created_at  timestamptz not null default now()
);

-- Resultados del motor financiero por simulación.
create table if not exists simulations (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references sessions (id) on delete cascade,
  inputs_json     jsonb not null,     -- supuestos usados
  cashflows_json  jsonb not null,     -- flujos años 0-5
  wacc            numeric,
  npv             numeric,
  irr             numeric,
  verdict         text check (verdict in ('verde', 'rojo')),
  created_at      timestamptz not null default now()
);

-- Índices sobre las foreign keys (lecturas por relación).
create index if not exists idx_balances_company    on balances (company_id);
create index if not exists idx_sessions_company     on sessions (company_id);
create index if not exists idx_messages_session     on messages (session_id);
create index if not exists idx_assumptions_session  on assumptions (session_id);
create index if not exists idx_simulations_session  on simulations (session_id);
