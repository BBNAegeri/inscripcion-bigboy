# Publicidad en Gestión v4.12

El apartado **Publicidad** usa la sesión de Gestión y el permiso de la cuenta compartida. Guarda fechas y horarios por titulación en Supabase. Cada llamada a Gmail tiene un solo destinatario.

El editor reproduce las tres plantillas de `Bigboy_Nautica_Muestra_Email.html` y el mensaje adjunta el logotipo original en línea. Las ediciones se recuerdan por titulación en este navegador. **Guardar fechas y horario** sincroniza estos datos con Supabase. Preparar un envío también guarda las fechas.

## Preparar el primer envío

1. Conserva una copia recuperable de Supabase y el commit de Gestión actualmente publicado. Aplica la migración `20261205190115_publicidad.sql` después de las migraciones del CRM.
2. En un proyecto de Google Cloud con Gmail API habilitada, crea un cliente OAuth de tipo aplicación web. Registra como origen de JavaScript el origen HTTPS desde el que abrirás Gestión. En modo de pruebas de Google, autoriza como usuario de prueba a `bigboynautica@gmail.com`. Los permisos usados son `openid`, `email` y `https://www.googleapis.com/auth/gmail.send`.
3. La función usa el cliente OAuth del gestor publicado y limita la prueba a `bigboynautica@gmail.com` por defecto. Las variables `PUBLICIDAD_GOOGLE_CLIENT_ID` y `PUBLICIDAD_CORREO_PRUEBA` permiten sustituir el cliente público y el destinatario exclusivo de prueba. `PUBLICIDAD_ENVIO_REAL` debe permanecer en `false` durante las pruebas. Configura `PUBLICIDAD_ORIGENES` con los orígenes permitidos separados por comas si el origen difiere de `https://bbnaegeri.github.io`.
4. Despliega la función `publicidad` al proyecto correspondiente. La configuración de Supabase delega la validación del token en la función, que comprueba la sesión y la autorización del CRM antes de acceder al historial o enviar. La función comprueba también que el correo verificado de la cuenta OAuth es `bigboynautica@gmail.com`. Google entrega un token temporal al navegador al preparar el envío.
5. Abre la versión de prueba de Gestión en el origen autorizado. En **Alumnos**, añade personalmente una ficha ficticia con la dirección de prueba y marca la autorización de correo promocional.
6. En **Publicidad**, abre el formulario del curso que quieres anunciar, rellena las fechas y pulsa **Añadir alumnos**. En **Alumnos**, entra en el curso que quieras, marca la ficha de prueba y pulsa **Revisar envío de publicidad** para volver a la campaña. Revisa la vista previa y confirma en **Envío de prueba**. Autoriza Gmail con la cuenta del remitente. El mensaje debe llegar con el prefijo **[PRUEBA]**.
7. Si la fila dice **Pendiente de verificar**, comprueba Gmail Enviados antes de actuar. El historial conserva ese estado para impedir un reenvío automático cuando la respuesta de Gmail o la confirmación en Supabase se interrumpen.

Las solicitudes de baja que lleguen como respuesta al correo se registran en **Bajas publicitarias**. El gestor vuelve a consultar la lista antes de cada envío y aplica la baja a la dirección de correo, aunque aparezca en más de una ficha.
