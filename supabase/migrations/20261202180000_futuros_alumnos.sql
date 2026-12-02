begin;

create table public.futuros_alumnos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  telefono text not null check (
    char_length(telefono) <= 64
    and telefono ~ '^[+]?[0-9[:space:]().-]+$'
    and char_length(regexp_replace(telefono, '[^0-9]', '', 'g')) between 6 and 15
  ),
  nombre text check (char_length(nombre) <= 160),
  curso text check (curso in ('LN', 'PNB', 'PER', 'PY', 'CY')),
  convocatoria text check (char_length(convocatoria) <= 40),
  anio smallint check (anio between 2020 and 2100),
  estado text not null default 'nuevo' check (estado in ('nuevo', 'contactado', 'matriculado', 'cerrado')),
  observaciones text check (char_length(observaciones) <= 2000),
  created_at timestamptz not null default now()
);

create index futuros_alumnos_owner_created_idx
  on public.futuros_alumnos (owner_id, created_at desc, id desc);

alter table public.futuros_alumnos enable row level security;
revoke all on public.futuros_alumnos from public, anon, authenticated;
-- Browser access is granted only by the follow-up migration, with its private allowlist.

commit;
