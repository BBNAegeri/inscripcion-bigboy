begin;

-- Keep CRM membership independent of Academia and ordinary Supabase Auth access.
create schema crm_private;
revoke all on schema crm_private from public, anon, authenticated;
grant usage on schema crm_private to authenticated;

create table crm_private.futuros_alumnos_usuarios (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null unique check (nombre in ('Rafael', 'Pilar'))
);
revoke all on crm_private.futuros_alumnos_usuarios from public, anon, authenticated;

create function crm_private.puede_gestionar_futuros_alumnos()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from crm_private.futuros_alumnos_usuarios as usuario
    where usuario.usuario_id = (select auth.uid())
  );
$$;
revoke all on function crm_private.puede_gestionar_futuros_alumnos() from public, anon, authenticated;
grant execute on function crm_private.puede_gestionar_futuros_alumnos() to authenticated;

alter table public.futuros_alumnos
  drop constraint futuros_alumnos_curso_check,
  drop constraint futuros_alumnos_telefono_check,
  drop constraint futuros_alumnos_convocatoria_check,
  drop constraint futuros_alumnos_estado_check,
  drop constraint futuros_alumnos_observaciones_check,
  add column practica text,
  add column fecha_independiente date,
  add column updated_at timestamptz not null default now(),
  add column telefono_normalizado text generated always as (
    case
      when telefono ~ '^[[:space:]]*[+]' then regexp_replace(telefono, '[^0-9]', '', 'g')
      when left(regexp_replace(telefono, '[^0-9]', '', 'g'), 2) = '00'
        then substr(regexp_replace(telefono, '[^0-9]', '', 'g'), 3)
      when char_length(regexp_replace(telefono, '[^0-9]', '', 'g')) = 9
        then '34' || regexp_replace(telefono, '[^0-9]', '', 'g')
      else regexp_replace(telefono, '[^0-9]', '', 'g')
    end
  ) stored;

-- Preserve legacy month labels that cannot be mapped to a fixed call without guessing.
update public.futuros_alumnos
set observaciones = concat_ws(E'\n', nullif(observaciones, ''), 'Convocatoria anterior: ' || convocatoria),
    convocatoria = null
where nullif(btrim(convocatoria), '') is not null
  and (anio is null or lower(btrim(convocatoria)) not in ('abril', 'julio', 'septiembre', 'diciembre'));

update public.futuros_alumnos
set convocatoria = nullif(lower(btrim(convocatoria)), ''),
    estado = case estado when 'nuevo' then 'pendiente' when 'cerrado' then 'descartado' else estado end;

-- Allow legacy notes plus the preserved call label, bounded for all new writes.
alter table public.futuros_alumnos
  alter column estado set default 'pendiente',
  add constraint futuros_alumnos_telefono_check check (
    char_length(telefono) <= 64
    and telefono ~ '^[+]?[0-9[:space:]().-]+$'
    and char_length(telefono_normalizado) between 6 and 15
  ) not valid,
  add constraint futuros_alumnos_observaciones_check check (char_length(observaciones) <= 2100),
  add constraint futuros_alumnos_curso_check check (curso in ('LN','PNB','PER','PY','CY','PRACTICAS')),
  add constraint futuros_alumnos_practica_check check (
    (curso is not distinct from 'PRACTICAS' and practica is not null
      and practica in ('radio','pnb','per_motor','per_vela','per_vela_motor','ampliacion_per','py','cy'))
    or (curso is distinct from 'PRACTICAS' and practica is null)
  ),
  add constraint futuros_alumnos_convocatoria_check check (
    convocatoria is null or (convocatoria in ('abril','julio','septiembre','diciembre') and anio is not null)
  ),
  add constraint futuros_alumnos_fecha_check check (
    fecha_independiente is null or (
      curso is not null and curso in ('LN','PRACTICAS')
      and convocatoria is null and anio is null
      and fecha_independiente between date '2020-01-01' and date '2100-12-31'
    )
  ),
  add constraint futuros_alumnos_estado_check check (
    estado in ('pendiente','contactado','confirmado','formulario_enviado','matriculado','descartado')
  );

drop index public.futuros_alumnos_owner_created_idx;
create index futuros_alumnos_created_idx on public.futuros_alumnos (created_at desc, id desc);
create index futuros_alumnos_telefono_idx on public.futuros_alumnos (telefono_normalizado);

create function crm_private.marcar_actualizacion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;
revoke all on function crm_private.marcar_actualizacion() from public, anon, authenticated;
create trigger futuros_alumnos_updated_at
before update on public.futuros_alumnos
for each row execute function crm_private.marcar_actualizacion();

revoke all on public.futuros_alumnos from public, anon, authenticated;
grant select, delete on public.futuros_alumnos to authenticated;
grant insert (id, telefono, nombre, curso, practica, convocatoria, anio, fecha_independiente, estado, observaciones)
  on public.futuros_alumnos to authenticated;
grant update (telefono, nombre, curso, practica, convocatoria, anio, fecha_independiente, estado, observaciones)
  on public.futuros_alumnos to authenticated;
drop policy if exists futuros_alumnos_read_own on public.futuros_alumnos;
drop policy if exists futuros_alumnos_insert_own on public.futuros_alumnos;
drop policy if exists futuros_alumnos_update_own on public.futuros_alumnos;
create policy futuros_alumnos_usuarios_autorizados on public.futuros_alumnos
  for all to authenticated
  using ((select crm_private.puede_gestionar_futuros_alumnos()))
  with check ((select crm_private.puede_gestionar_futuros_alumnos()));

-- A read of the table alone cannot distinguish an empty CRM from denied access.
create function public.futuros_alumnos_acceso()
returns boolean
language sql stable security invoker
set search_path = ''
as $$ select crm_private.puede_gestionar_futuros_alumnos(); $$;
revoke all on function public.futuros_alumnos_acceso() from public, anon, authenticated;
grant execute on function public.futuros_alumnos_acceso() to authenticated;

commit;
