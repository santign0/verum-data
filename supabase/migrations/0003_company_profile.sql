-- CashFlow Pilot — perfil del negocio (fase de descubrimiento).
-- La IA investiga qué hace la PyME antes de simular: infiere del balance
-- (perfil_financiero) y pregunta al dueño (actividad, rubro, modelo de venta).

create table if not exists company_profile (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null unique references companies (id) on delete cascade,
  actividad           text,            -- qué hace el negocio
  rubro               text,            -- sector / industria
  modelo_venta        text,            -- mayorista / minorista / mixto, canales
  notas               text,            -- otras notas del descubrimiento
  perfil_financiero   jsonb,           -- señales inferidas del balance (tool perfil_financiero)
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_company_profile_company on company_profile (company_id);
