# Acceso a Futuros alumnos

La v4.12 utiliza la sesión existente de Supabase Auth. Cada persona debe iniciar sesión con su propia cuenta de Supabase. Rafael y Pilar comparten los contactos del CRM una vez registrados en la lista de acceso. Los demás usuarios quedan excluidos, aunque tengan acceso a otras partes del programa.

El formulario de matrícula se abre en WhatsApp con el enlace público y un mensaje preparado. Tras enviarlo, el operador puede cambiar el estado a **Formulario enviado**. Marcar un contacto como **Matriculado** solo cambia su estado en el CRM.

## Configuración en un entorno autorizado

1. Aplica las dos migraciones del CRM en orden. Si la primera ya se aplicó en un entorno de pruebas, la segunda conserva las fichas y traduce los estados anteriores. Las convocatorias antiguas sin equivalencia se conservan en observaciones.
2. Verifica los usuarios de Rafael y Pilar en **Authentication → Users**. Si falta una cuenta, invítala desde Supabase Auth y confirma con la persona su correo y su UUID. Usa los UUID reales de ese entorno.
3. Desde el editor SQL con una cuenta administradora, sustituye los dos valores del ejemplo por los UUID verificados. Los valores del ejemplo provocan un error de conversión si se ejecutan sin sustituirlos.

```sql
insert into crm_private.futuros_alumnos_usuarios (nombre, usuario_id)
values
  ('Rafael', 'UUID_VERIFICADO_DE_RAFAEL'::uuid),
  ('Pilar',  'UUID_VERIFICADO_DE_PILAR'::uuid)
on conflict (nombre) do update set usuario_id = excluded.usuario_id;
```

La clave foránea exige cuentas existentes de Supabase Auth. El navegador no tiene permisos para modificar la lista. Para retirar permisos, elimina la entrada correspondiente con una cuenta administradora.

Los cambios se consultan al abrir el apartado, al volver a la ventana y cada 15 segundos mientras el apartado está visible. El botón **Actualizar** permite solicitar una lectura inmediata.

## Pruebas locales

Las pruebas de navegador interceptan las peticiones de Supabase. Las de base de datos usan un PostgreSQL local en memoria con PGlite. Con `playwright`, Chromium y `@electric-sql/pglite` disponibles, ejecuta desde la raíz:

```sh
node --test tests/*.test.cjs
node tests/futuros-alumnos.browser.cjs
```
