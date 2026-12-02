begin;

create table public.contabilidad_movimientos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null check (fecha between date '2020-01-01' and date '2100-12-31'),
  tipo text not null check (tipo in ('Ingreso', 'Gasto')),
  categoria text not null check (length(btrim(categoria)) between 1 and 80),
  concepto text not null check (length(btrim(concepto)) between 1 and 200),
  importe numeric(12,2) not null check (importe > 0 and importe <> 'NaN'::numeric),
  referencia text not null default '' check (length(referencia) <= 120),
  anulado boolean not null default false,
  creado_en timestamptz not null default now()
);

create index contabilidad_movimientos_fecha_idx on public.contabilidad_movimientos (fecha, id);
alter table public.contabilidad_movimientos enable row level security;
revoke all on public.contabilidad_movimientos from public, anon, authenticated;
grant select on public.contabilidad_movimientos to authenticated;
grant insert (id, fecha, tipo, categoria, concepto, importe, referencia)
  on public.contabilidad_movimientos to authenticated;
grant update (anulado) on public.contabilidad_movimientos to authenticated;

create policy contabilidad_cuenta_gestion on public.contabilidad_movimientos
  to authenticated
  using ((select crm_private.puede_gestionar_futuros_alumnos()))
  with check ((select crm_private.puede_gestionar_futuros_alumnos()));

commit;
