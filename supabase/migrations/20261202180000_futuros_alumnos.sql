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
grant select on public.futuros_alumnos to authenticated;
grant insert (id, telefono, nombre, curso, convocatoria, anio, estado, observaciones)
  on public.futuros_alumnos to authenticated;
grant update (telefono, nombre, curso, convocatoria, anio, estado, observaciones)
  on public.futuros_alumnos to authenticated;

create policy futuros_alumnos_read_own on public.futuros_alumnos
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy futuros_alumnos_insert_own on public.futuros_alumnos
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy futuros_alumnos_update_own on public.futuros_alumnos
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

commit;
