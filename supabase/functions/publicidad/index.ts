import { logoBase64 } from '../_shared/publicidad-logo.mjs';
import { courses, renderMail, sender } from '../_shared/publicidad.mjs';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// Public OAuth client for the published Bigboy Náutica manager.
const googleClientId = Deno.env.get('PUBLICIDAD_GOOGLE_CLIENT_ID') ||
  '106164852294-6urhn97b5vlimaud9752gs2ddi1ldplp.apps.googleusercontent.com';
const emailPattern = /^[^\s<>,;:"\\@]+@[^\s<>,;:"\\@]+\.[^\s<>,;:"\\@]+$/;
const normalizeEmail = (email: string) => email.trim().toLowerCase();
const testEmail = normalizeEmail(Deno.env.get('PUBLICIDAD_CORREO_PRUEBA') || sender);
const encode = (value: string) =>
  btoa(Array.from(new TextEncoder().encode(value), (byte) => String.fromCharCode(byte)).join(''));
const timeout = () => AbortSignal.timeout(12000);
const request = (path: string, key: string, token: string, init: RequestInit = {}) =>
  fetch(supabaseUrl + path, {
    ...init,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...init.headers,
    },
    signal: timeout(),
  });
const service = (path: string, init?: RequestInit) => request(path, serviceKey, serviceKey, init);

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  const allowedOrigins = (Deno.env.get('PUBLICIDAD_ORIGENES') || 'https://bbnaegeri.github.io').split(',').map((item) => item.trim());
  const headers = {
    'Access-Control-Allow-Origin': origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json',
    'Vary': 'Origin',
  };
  const reply = (status: number, message: string, state?: string) =>
    new Response(JSON.stringify({ message, state }), { status, headers });

  if (origin && !allowedOrigins.includes(origin)) return reply(403, 'Origen no autorizado.');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const config = req.method === 'GET' && new URL(req.url).pathname.endsWith('/config');
  if (req.method !== 'POST' && !config) return reply(405, 'Método no permitido.');
  const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply(401, 'Inicia sesión en el gestor.');

  try {
    const access = await request('/rest/v1/rpc/futuros_alumnos_acceso', anonKey, token, { method: 'POST', body: '{}' });
    if (!access.ok || await access.json() !== true) return reply(403, 'La sesión no tiene acceso a publicidad.');

    if (config) {
      return new Response(JSON.stringify({
        clientId: googleClientId,
        live: Deno.env.get('PUBLICIDAD_ENVIO_REAL') === 'true',
      }), { headers });
    }

    const body = await req.json().catch(() => null);
    if (!body) return reply(400, 'Solicitud no válida.');
    const { course, studentId, test, googleToken } = body;
    if (typeof course !== 'string' || !Object.hasOwn(courses, course) || typeof studentId !== 'string' ||
        !/^[a-zA-Z0-9-]{1,80}$/.test(studentId) || typeof test !== 'boolean' ||
        typeof googleToken !== 'string' || !/^[\w.~-]{1,4096}$/.test(googleToken)) {
      return reply(400, 'Solicitud no válida.');
    }

    const read = (path: string) => request(path, anonKey, token);
    const [studentResult, settingsResult] = await Promise.all([
      read('/rest/v1/alumnos?' + new URLSearchParams({
        select: 'email,autorizacion_email,activo', id: 'eq.' + studentId, activo: 'eq.true',
      })),
      read('/rest/v1/publicidad_ajustes?' + new URLSearchParams({
        select: 'convocatoria,inicio,examen,horario', curso: 'eq.' + course,
      })),
    ]);
    if (!studentResult.ok || !settingsResult.ok) return reply(503, 'No se pudieron consultar los datos.');
    const [student] = await studentResult.json();
    const [settings] = await settingsResult.json();
    if (!settings?.convocatoria.trim()) return reply(400, 'Guarda primero la convocatoria.');
    if (['convocatoria', 'examen', 'inicio', 'horario'].some((field) => settings[field] !== body.settings?.[field])) {
      return reply(409, 'Las fechas o el horario han cambiado. Vuelve a abrir Publicidad y revisa la campaña.');
    }
    const email = normalizeEmail(student?.email || '');
    if (email !== body.email) return reply(409, 'El correo cambió. Actualiza el alumno y vuelve a comprobarlo.');
    if (!student?.autorizacion_email || email.length > 254 || !emailPattern.test(email)) {
      return reply(400, 'El alumno necesita un correo válido y autorización de email promocional.');
    }
    if (test && email !== testEmail) {
      return reply(403, 'El alumno debe tener el correo de prueba configurado en Supabase.');
    }
    if (!test && Deno.env.get('PUBLICIDAD_ENVIO_REAL') !== 'true') {
      return reply(403, 'El envío real está desactivado.');
    }

    const googleHeaders = { Authorization: 'Bearer ' + googleToken };
    const identity = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: googleHeaders, signal: timeout(),
    });
    const account = identity.ok ? await identity.json() : null;
    if (!account?.email_verified || normalizeEmail(account.email || '') !== sender) {
      return reply(403, 'Autoriza Gmail con la cuenta ' + sender + '.');
    }

    const suppressed = await service('/rest/v1/publicidad_bajas?' + new URLSearchParams({
      select: 'correo', correo: 'eq.' + email,
    }));
    if (!suppressed.ok) return reply(503, 'No se pudieron comprobar las bajas.');
    if ((await suppressed.json()).length) return reply(409, 'El correo está dado de baja.', 'baja');

    const convocatoria = settings.convocatoria.trim().replace(/\s+/g, ' ');
    const key = convocatoria.normalize('NFKC').toLowerCase();
    const { subject, html } = renderMail(course, { ...settings, convocatoria }, true);
    const actualSubject = (test ? '[PRUEBA] ' : '') + subject;
    const boundary = 'bigboy-publicidad-' + crypto.randomUUID();
    const wrap = (base64: string) => base64.match(/.{1,76}/g)!.join('\r\n');
    const mime = [
      'From: Bigboy Nautica <' + sender + '>',
      'Reply-To: ' + sender,
      'To: ' + email,
      'Subject: ' + (actualSubject.match(/.{1,9}/gu) || []).map((part) => '=?UTF-8?B?' + encode(part) + '?=').join('\r\n '),
      'MIME-Version: 1.0',
      'Content-Type: multipart/related; boundary="' + boundary + '"',
      '',
      '--' + boundary,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      wrap(encode(html)),
      '--' + boundary,
      'Content-Type: image/png',
      'Content-Transfer-Encoding: base64',
      'Content-ID: <bigboy-nautica-logo>',
      'Content-Disposition: inline; filename="bigboy-nautica.png"',
      '',
      wrap(logoBase64),
      '--' + boundary + '--',
      '',
    ].join('\r\n');
    const raw = encode(mime).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    const ledger = '/rest/v1/publicidad_envios';
    const entry = ledger + '?' + new URLSearchParams({
      curso: 'eq.' + course, convocatoria_clave: 'eq.' + key,
      correo: 'eq.' + email, prueba: 'eq.' + test,
    });
    const claim = await service(ledger, {
      method: 'POST',
      body: JSON.stringify({
        curso: course, convocatoria_clave: key, correo: email, prueba: test,
        alumno_id: studentId, asunto: actualSubject, ajustes: settings,
      }),
    });
    if (claim.status === 409) {
      const previous = await service(entry + '&select=estado');
      const [delivery] = previous.ok ? await previous.json() : [];
      return delivery?.estado === 'enviado'
        ? reply(200, 'Ya enviado para esta convocatoria.', 'enviado')
        : reply(409, 'Hay un envío pendiente de verificar.', 'pendiente');
    }
    if (!claim.ok) return reply(503, 'No se pudo registrar el envío.');

    try {
      const gmail = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST', headers: { ...googleHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw }), signal: timeout(),
      });
      if ([400, 401, 403, 429].includes(gmail.status)) {
        const released = await service(entry, { method: 'DELETE' });
        if (released.ok) return reply(422, 'Gmail rechazó el envío. Revisa la autorización o la cuota.');
      }
      if (!gmail.ok) return reply(502, 'Comprueba el correo en Gmail Enviados.', 'pendiente');
      const { id } = await gmail.json();
      if (!id) return reply(502, 'Comprueba el correo en Gmail Enviados.', 'pendiente');
      const done = await service(entry, {
        method: 'PATCH', body: JSON.stringify({ estado: 'enviado', gmail_id: id }),
      });
      if (done.ok) return reply(200, 'Enviado.', 'enviado');
    } catch {
      return reply(502, 'Comprueba el correo en Gmail Enviados.', 'pendiente');
    }
    return reply(502, 'Gmail aceptó el mensaje. Falta confirmar el historial.', 'pendiente');
  } catch {
    return reply(503, 'No se pudo completar la operación. Actualiza el historial antes de reintentar.');
  }
});
