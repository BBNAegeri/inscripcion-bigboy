-- Reversión operativa. Conserva los contactos, las columnas y las políticas RLS.
begin;
delete from crm_private.futuros_alumnos_cuenta;
commit;
