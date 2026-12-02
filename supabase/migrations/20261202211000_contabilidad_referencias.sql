begin;

create table public.contabilidad_referencias (
  ejercicio integer primary key check (ejercicio between 2020 and 2100),
  criterio text not null,
  partidas jsonb not null check (jsonb_typeof(partidas) = 'array')
);

alter table public.contabilidad_referencias enable row level security;
revoke all on public.contabilidad_referencias from public, anon, authenticated;
grant select on public.contabilidad_referencias to authenticated;

create policy contabilidad_referencias_cuenta_gestion on public.contabilidad_referencias
  for select to authenticated
  using ((select crm_private.puede_gestionar_futuros_alumnos()));

commit;
