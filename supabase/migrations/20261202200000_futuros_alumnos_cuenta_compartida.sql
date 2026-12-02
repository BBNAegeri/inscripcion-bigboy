begin;

create table crm_private.futuros_alumnos_cuenta (
  singleton boolean primary key default true check (singleton),
  usuario_id uuid not null references auth.users (id) on delete cascade
);
revoke all on crm_private.futuros_alumnos_cuenta from public, anon, authenticated;

do $$
declare
  cuenta uuid;
begin
  select id into strict cuenta
  from auth.users
  where lower(email) = 'bigboynautica@gmail.com'
    and email_confirmed_at is not null;

  insert into crm_private.futuros_alumnos_cuenta (usuario_id) values (cuenta);
exception
  when no_data_found then
    raise exception 'La cuenta bigboynautica@gmail.com no existe o no tiene el correo confirmado';
  when too_many_rows then
    raise exception 'Hay más de una cuenta confirmada para bigboynautica@gmail.com';
end;
$$;

create or replace function crm_private.puede_gestionar_futuros_alumnos()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from crm_private.futuros_alumnos_cuenta as cuenta
    where cuenta.usuario_id = (select auth.uid())
  );
$$;

drop table crm_private.futuros_alumnos_usuarios;

commit;
