# Futuros alumnos v4.12

Rafael y Pilar inician sesión con la misma cuenta de Supabase Auth. El CRM resuelve una sola vez el UUID del correo confirmado `bigboynautica@gmail.com` dentro de `auth.users`. La política RLS compara el UUID de la sesión con ese UUID guardado. Un correo sin confirmar, inexistente o ambiguo impide aplicar la migración final. Desde el navegador no se puede modificar el acceso. La cuenta compartida sincroniza las fichas entre dispositivos, aunque el sistema no distingue qué persona hizo cada cambio.

## Copia de seguridad previa

1. Confirma el nombre y la referencia del proyecto en el Dashboard de Supabase. Anota también el commit publicado de GitHub Pages y qué migraciones del CRM están ya aplicadas.
2. En **Database → Backups**, comprueba que existe una copia recuperable y anota su fecha UTC. Si tu plan permite una copia bajo demanda, genera una justo antes del cambio. Si no puedes generar una y necesitas un respaldo más reciente, usa un volcado lógico de las tablas de la aplicación con credenciales de administración y guárdalo fuera del repositorio. Un CSV de contactos no sustituye un respaldo de la base ni de Auth.
3. Si ya existe `public.futuros_alumnos`, exporta también esa tabla desde Table Editor como respaldo puntual del CRM. Restringe el acceso al exportado, que contiene datos personales. Comprueba en un entorno aislado que puedes recuperar los datos necesarios y conserva la copia hasta validar el cambio.

## SQL definitivo

En **Authentication → Users**, comprueba que el correo indicado esté confirmado. El SQL obtiene su UUID del propio proyecto. Si ya aplicaste alguna de las migraciones, ejecuta solo las pendientes y respeta el orden:

1. [Crear la tabla](migrations/20261202180000_futuros_alumnos.sql).
2. [Añadir convocatorias, fechas y políticas RLS](migrations/20261202190000_futuros_alumnos_convocatorias.sql). Las convocatorias antiguas sin equivalencia se conservan en observaciones.
3. [Vincular la cuenta compartida por UUID](migrations/20261202200000_futuros_alumnos_cuenta_compartida.sql). Esta migración retira la configuración anterior de dos cuentas y deja una única entrada posible.

Cada archivo contiene una transacción. En el editor SQL de un proyecto autorizado, ejecuta cada archivo pendiente completo y comprueba su éxito antes de pasar al siguiente. En instalaciones nuevas el acceso permanece cerrado hasta la tercera migración.

## Reversión

1. Si se hubiera publicado la v4.12, vuelve a desplegar el commit estable anterior de GitHub Pages. La versión anterior de producción puede seguir trabajando con sus tablas habituales.
2. Ejecuta [desactivar el CRM](rollback/desactivar_futuros_alumnos.sql) en el proyecto autorizado. Elimina la autorización y conserva los contactos y las políticas RLS. Al actualizar la pantalla, la cuenta pierde acceso al CRM. Para comprobarlo, inicia sesión y confirma que el apartado indica que la cuenta no tiene acceso.
3. Para reactivar el CRM tras esa reversión, con la cuenta confirmada y verificada en Authentication, ejecuta desde el editor SQL:

```sql
insert into crm_private.futuros_alumnos_cuenta (usuario_id)
values ((
  select id from auth.users
  where lower(email) = 'bigboynautica@gmail.com'
    and email_confirmed_at is not null
));
```

La clave primaria impide una segunda entrada y la restricción `NOT NULL` impide autorizar si no hay coincidencia. Esta reversión es operativa. Para volver al esquema exacto previo, restaura la copia en un entorno aislado y revisa cómo recuperar solo lo necesario, ya que una restauración completa puede perder cambios de Academia posteriores a la copia.

## Prueba antes de publicar

**Sin conectar a Supabase.** Con Chromium y los paquetes `playwright` y `@electric-sql/pglite` disponibles, ejecuta desde la raíz de la rama:

```sh
node --test tests/*.test.cjs
node tests/futuros-alumnos.browser.cjs
node tests/course-search.browser.cjs
```

**Prueba manual de extremo a extremo.** Usa un proyecto Supabase de pruebas con datos ficticios y una cuenta confirmada para el correo indicado. Aplica ahí las migraciones. En una copia local del HTML de la rama, sustituye `SUPABASE_URL` y `SUPABASE_KEY` por la URL y la clave publicable del proyecto de pruebas. Sirve la carpeta mediante HTTP local, por ejemplo con `python -m http.server 8000`, y abre [el HTML de la v4.12](http://localhost:8000/Bigboy_Nautica_Gestion_v4.12_SUPABASE.html).

- Inicia sesión con la cuenta compartida en dos navegadores o perfiles. Crea y edita una ficha desde uno y comprueba que aparece en el otro al pulsar **Actualizar** o tras unos 15 segundos con el apartado visible.
- Prueba las convocatorias, las fechas independientes, el aviso de duplicados y el borrado con actualización de contadores. Comprueba el enlace del formulario de WhatsApp con un número de prueba, sin enviar una matrícula real.
- Inicia sesión con otra cuenta del proyecto de pruebas y verifica que el CRM le deniega el acceso. Ejecuta la reversión de prueba y confirma que también se deniega el acceso a la cuenta compartida, mientras se conservan las fichas.
- Si preparas un entorno de pruebas para Academia, usa también su esquema y datos ficticios para revisar las pantallas de alumnos, licencias y contabilidad. Evita reutilizar credenciales o datos de producción.
