begin;

create table public.publicidad_ajustes (
  curso text primary key check (curso in ('PER', 'PY', 'CY')),
  convocatoria text not null check (length(convocatoria) <= 100),
  examen date,
  inicio date,
  horario text not null check (length(horario) <= 250)
);

create table public.publicidad_bajas (
  correo text primary key check (correo = lower(trim(correo)) and length(correo) <= 254),
  fecha timestamptz not null default now()
);

create table public.publicidad_envios (
  curso text not null check (curso in ('PER', 'PY', 'CY')),
  convocatoria_clave text not null check (length(convocatoria_clave) between 1 and 100),
  correo text not null,
  alumno_id text not null,
  prueba boolean not null,
  asunto text not null,
  ajustes jsonb not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'enviado')),
  gmail_id text,
  fecha timestamptz not null default now(),
  primary key (curso, convocatoria_clave, correo, prueba)
);

alter table public.publicidad_ajustes enable row level security;
alter table public.publicidad_bajas enable row level security;
alter table public.publicidad_envios enable row level security;

revoke all on public.publicidad_ajustes, public.publicidad_bajas, public.publicidad_envios
  from public, anon, authenticated;
grant select, insert, update on public.publicidad_ajustes to authenticated;
grant select, insert on public.publicidad_bajas to authenticated;
grant select on public.publicidad_envios to authenticated;
grant select on public.publicidad_bajas to service_role;
grant select, insert, update, delete on public.publicidad_envios to service_role;

create policy publicidad_ajustes_gestion on public.publicidad_ajustes for all to authenticated
  using ((select crm_private.puede_gestionar_futuros_alumnos()))
  with check ((select crm_private.puede_gestionar_futuros_alumnos()));
create policy publicidad_bajas_lectura on public.publicidad_bajas for select to authenticated
  using ((select crm_private.puede_gestionar_futuros_alumnos()));
create policy publicidad_bajas_alta on public.publicidad_bajas for insert to authenticated
  with check ((select crm_private.puede_gestionar_futuros_alumnos()));
create policy publicidad_envios_lectura on public.publicidad_envios for select to authenticated
  using ((select crm_private.puede_gestionar_futuros_alumnos()));

commit;
