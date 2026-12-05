import { courses, designCss, formatDate, renderMail, sender } from './supabase/functions/_shared/publicidad.mjs';

const element = (id) => document.getElementById('publicidad' + id);
const model = element('Modelo').attachShadow({ mode: 'open' });
const style = document.createElement('style');
style.textContent = designCss.replace('body{', ':host{display:block;');
model.append(style, element('Plantilla').content.cloneNode(true));
const modelElement = (id) => model.getElementById('publicidad' + id);
const form = modelElement('Ajustes');
const fields = form.elements;
const course = fields.curso;
const search = element('Buscar');
const test = element('Prueba');
const list = element('Alumnos');
const send = element('Enviar');
const status = element('Estado');
const baja = element('Baja');
const selected = new Set();
const reviewSelection = element('RevisarSeleccion');
const studentSelectionCount = element('SeleccionAlumnos');
const studentRows = document.querySelector('#studentTable tbody');
const publicityTab = document.querySelector('[data-page="publicidad"]');
const drafts = new Map();
const localKey = 'bbn-publicidad-edicion';
let localDrafts = {};
try { localDrafts = JSON.parse(localStorage.getItem(localKey) || '{}') || {}; } catch { }
let activeCourse = course.value;
function storeDrafts() {
  try { localStorage.setItem(localKey, JSON.stringify(localDrafts)); } catch { }
}
let deliveries = [];
let unsubscribed = new Set();
let busy = false;
let ready = false;
let googleClientId = '';
function loadGoogle() {
  if (document.getElementById('publicidadGoogle')) return;
  const gis = document.createElement('script');
  gis.id = 'publicidadGoogle';
  gis.src = 'https://accounts.google.com/gsi/client';
  gis.async = true;
  gis.onerror = () => gis.remove();
  document.head.append(gis);
}

function readForm() {
  return {
    convocatoria: fields.convocatoria.value.trim().replace(/\s+/g, ' '),
    examen: fields.examen.value || null,
    inicio: fields.inicio.value || null,
    horario: fields.horario.value.trim(),
  };
}

function showForm() {
  const values = localDrafts[course.value] || drafts.get(course.value) || {};
  fields.convocatoria.value = values.convocatoria ?? 'Abril 2027';
  fields.examen.value = values.examen ?? '';
  fields.inicio.value = values.inicio ?? '';
  fields.horario.value = values.horario ?? courses[course.value].hours;
  preview();
}

function preview() {
  const previewSettings = {
    ...readForm(), convocatoria: fields.convocatoria.value, horario: fields.horario.value,
  };
  const { subject, article } = renderMail(course.value, previewSettings);
  modelElement('Asunto').textContent = subject;
  const view = modelElement('Vista');
  if (!view.firstChild) {
    view.innerHTML = article;
    for (const link of view.querySelectorAll('a')) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    return;
  }
  const courseCopy = courses[course.value];
  for (const [id, value] of Object.entries({
    name: courseCopy.name, intro: courseCopy.intro, benefits: courseCopy.benefits,
    extra: courseCopy.extra, date: previewSettings.convocatoria, hoursOut: previewSettings.horario,
    startOut: formatDate(previewSettings.inicio), examOut: formatDate(previewSettings.examen),
  })) model.getElementById(id).textContent = value;
  model.getElementById('extra').hidden = !courseCopy.extra;
}

function studentEmail(student) {
  return (student.email || '').trim().toLowerCase();
}

function canReceive(student) {
  return student.emailPromo && studentEmail(student) && !unsubscribed.has(studentEmail(student));
}

function toggleStudent(student, checked) {
  if (checked && test.checked) selected.clear();
  if (checked) selected.add(String(student.id));
  else selected.delete(String(student.id));
  renderRecipients();
}

function syncStudentSelection() {
  const count = selected.size;
  studentSelectionCount.textContent = count + ' seleccionados para publicidad';
  reviewSelection.disabled = busy || !count;
  for (const cell of studentRows.querySelectorAll('[data-publicidad-alumno]')) {
    const student = students[Number(cell.dataset.publicidadAlumno)];
    if (!student) continue;
    let input = cell.querySelector('input');
    if (!input) {
      input = document.createElement('input');
      input.type = 'checkbox';
      input.addEventListener('change', () => toggleStudent(student, input.checked));
      cell.append(input);
    }
    input.setAttribute('aria-label', 'Seleccionar a ' + student.name + ' para publicidad');
    input.checked = selected.has(String(student.id));
    const eligible = canReceive(student);
    input.disabled = busy || !eligible;
    cell.title = eligible ? '' : 'Necesita correo promocional autorizado y sin baja.';
  }
}

function recipients() {
  const term = search.value.trim().toLowerCase();
  const matches = students.filter((student) => student.emailPromo && studentEmail(student) &&
    (selected.has(String(student.id)) || (student.name + ' ' + student.email).toLowerCase().includes(term)));
  return matches.sort((a, b) => Number(selected.has(String(b.id))) - Number(selected.has(String(a.id))));
}

function renderRecipients() {
  const eligibleIds = new Set(students.filter(canReceive).map((student) => String(student.id)));
  for (const id of selected) if (!eligibleIds.has(id)) selected.delete(id);
  const key = readForm().convocatoria.normalize('NFKC').toLowerCase();
  const states = new Map(deliveries.filter((row) =>
    row.curso === course.value && row.convocatoria_clave === key && row.prueba === test.checked
  ).map((row) => [row.correo, row.estado]));
  list.replaceChildren();
  for (const student of recipients()) {
    const email = studentEmail(student);
    const state = unsubscribed.has(email) ? 'baja' : states.get(email);
    const label = document.createElement('label');
    label.style.display = 'block';
    const input = document.createElement('input');
    const id = String(student.id);
    input.type = 'checkbox';
    input.checked = selected.has(id);
    input.disabled = busy || Boolean(state && !input.checked);
    input.addEventListener('change', () => toggleStudent(student, input.checked));
    const suffix = { baja: ' · Baja', enviado: ' · Enviado', pendiente: ' · Pendiente de verificar' }[state] || '';
    if (state === 'enviado') label.style.color = 'var(--g)';
    label.append(input, ' ' + student.name + ' · ' + student.email + suffix);
    list.append(label);
  }
  if (!list.childElementCount) list.textContent = 'No hay alumnos con correo autorizado que coincidan.';
  element('Seleccion').textContent = selected.size + ' seleccionados';
  send.disabled = busy || !ready || !selected.size || !googleClientId;
  syncStudentSelection();
}

async function refreshHistory() {
  const [rows, bajas] = await Promise.all([
    api('/rest/v1/publicidad_envios?order=fecha.desc&limit=100'),
    api('/rest/v1/publicidad_bajas?select=correo'),
  ]);
  deliveries = rows || [];
  unsubscribed = new Set((bajas || []).map((row) => row.correo));
  const history = element('Historial');
  history.replaceChildren();
  for (const row of deliveries) {
    const tr = history.insertRow();
    const label = row.estado === 'enviado' ? 'Enviado' : 'Pendiente de verificar en Gmail';
    for (const value of [new Date(row.fecha).toLocaleString('es-ES'), row.asunto, row.correo, label]) {
      tr.insertCell().textContent = value;
    }
  }
  renderRecipients();
}

async function openEditor() {
  if (!accessToken || busy) return;
  const session = accessToken;
  try {
    const [allowed, rows, config] = await Promise.all([
      api('/rest/v1/rpc/futuros_alumnos_acceso', 'POST', {}),
      api('/rest/v1/publicidad_ajustes'),
      api('/functions/v1/publicidad/config'),
    ]);
    if (accessToken !== session) return;
    if (allowed !== true) throw new Error('La sesión no tiene acceso a publicidad.');
    drafts.clear();
    for (const row of rows || []) drafts.set(row.curso, row);
    googleClientId = config?.clientId || '';
    if (googleClientId) loadGoogle();
    if (!config?.live) test.checked = true;
    test.disabled = !config?.live;
    ready = true;
    showForm();
    await refreshHistory();
    status.textContent = googleClientId ? '' : 'Falta configurar la autorización de Gmail.';
  } catch {
    ready = false;
    status.textContent = 'Publicidad pendiente de habilitar en Supabase o sin acceso para esta cuenta.';
    renderRecipients();
  }
}

async function saveSettings(settings = { curso: course.value, ...readForm() }) {
  if (!settings.convocatoria) throw new Error('Escribe la convocatoria.');
  await api('/rest/v1/publicidad_ajustes?on_conflict=curso', 'POST', settings, 'resolution=merge-duplicates');
  drafts.set(settings.curso, settings);
  delete localDrafts[settings.curso];
  storeDrafts();
}

function authorizeGmail() {
  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) {
      loadGoogle();
      reject(new Error('Google aún no está disponible. Recarga la página y vuelve a intentarlo.'));
      return;
    }
    google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: 'openid email https://www.googleapis.com/auth/gmail.send',
      hint: sender,
      callback: (response) => response.access_token
        ? resolve(response.access_token)
        : reject(new Error('Gmail no concedió el permiso de envío.')),
      error_callback: () => reject(new Error('Se cerró o bloqueó la ventana de autorización de Google.')),
    }).requestAccessToken();
  });
}

function updateMode() {
  send.classList.remove('publicidad-confirmado');
  send.textContent = 'Preparar envío';
  preview();
  renderRecipients();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    if (!ready) throw new Error('Publicidad aún no está disponible.');
    await saveSettings();
    modelElement('Guardado').textContent = 'Fechas y horario guardados.';
  } catch (error) {
    modelElement('Guardado').textContent = error.message;
  }
});
course.addEventListener('change', () => {
  activeCourse = course.value;
  modelElement('Guardado').textContent = '';
  showForm();
  updateMode();
});
form.addEventListener('input', (event) => {
  if (event.target === course) return;
  localDrafts[activeCourse] = {
    ...readForm(), convocatoria: fields.convocatoria.value, horario: fields.horario.value,
  };
  storeDrafts();
  modelElement('Guardado').textContent = '';
  preview();
  renderRecipients();
});
search.addEventListener('input', renderRecipients);
test.addEventListener('change', () => {
  if (test.checked && selected.size > 1) selected.clear();
  updateMode();
});
element('Actualizar').addEventListener('click', () => refreshHistory().catch(() => {
  status.textContent = 'No se pudo actualizar el historial.';
}));
baja.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!ready || busy) return;
  const email = baja.elements.correo.value.trim().toLowerCase();
  try {
    await api('/rest/v1/publicidad_bajas?on_conflict=correo', 'POST', { correo: email }, 'resolution=ignore-duplicates');
    for (const student of students) if (student.email.trim().toLowerCase() === email) selected.delete(String(student.id));
    baja.reset();
    await refreshHistory();
    status.textContent = 'Baja registrada para ' + email + '.';
  } catch {
    status.textContent = 'No se pudo registrar o verificar la baja.';
  }
});

send.addEventListener('click', async () => {
  if (!form.reportValidity() || busy || !selected.size) return;
  const isTest = test.checked;
  const settings = { curso: course.value, ...readForm() };
  const targets = students.filter((student) => selected.has(String(student.id)) && canReceive(student));
  if (!targets.length || (isTest && targets.length !== 1)) return;
  const confirmation = isTest
    ? '¿Enviar un correo de prueba a ' + targets[0].email + '?'
    : '¿Enviar la campaña a los ' + targets.length + ' alumnos seleccionados?';
  if (!window.confirm(confirmation)) return;

  const liveDisabled = test.disabled;
  busy = true;
  for (const field of fields) field.disabled = true;
  test.disabled = true;
  renderRecipients();
  send.classList.remove('publicidad-confirmado');
  send.textContent = 'Enviando…';
  let confirmed = 0;
  let problems = 0;
  let lastProblem = '';
  try {
    const session = accessToken;
    const googleToken = await authorizeGmail();
    if (accessToken !== session) throw new Error('La sesión del gestor cambió.');
    await saveSettings(settings);
    for (const student of targets) {
      if (accessToken !== session) throw new Error('La sesión del gestor cambió.');
      try {
        const result = await api('/functions/v1/publicidad', 'POST', {
          course: settings.curso, studentId: String(student.id), test: isTest, googleToken,
          email: student.email.trim().toLowerCase(), settings,
        });
        if (result.state !== 'enviado') throw new Error(result.message || 'Envío sin confirmar.');
        selected.delete(String(student.id));
        confirmed++;
      } catch (error) {
        problems++;
        try { lastProblem = JSON.parse(error.message).message || error.message; }
        catch { lastProblem = error.message; }
      }
      status.textContent = confirmed + ' confirmados · ' + problems + ' sin confirmar.';
    }
    if (lastProblem) status.textContent += ' ' + lastProblem;
    await refreshHistory().catch(() => { status.textContent += ' Actualiza el historial para ver los últimos cambios.'; });
    if (confirmed && !problems) send.classList.add('publicidad-confirmado');
  } catch (error) {
    status.textContent = error.message;
  } finally {
    busy = false;
    for (const field of fields) field.disabled = false;
    test.disabled = liveDisabled;
    send.textContent = confirmed && !problems ? 'Envío confirmado' : 'Preparar envío';
    renderRecipients();
  }
});

publicityTab.addEventListener('click', openEditor);
new MutationObserver(syncStudentSelection).observe(studentRows, { childList: true });
reviewSelection.addEventListener('click', () => {
  publicityTab.click();
  element('').scrollIntoView();
});
document.addEventListener('publicidad:alumnos', () => {
  if (element('').classList.contains('active')) renderRecipients();
});
document.addEventListener('future:logout', () => {
  ready = false;
  drafts.clear();
  deliveries = [];
  unsubscribed.clear();
  selected.clear();
  element('Historial').replaceChildren();
  list.replaceChildren();
  status.textContent = '';
  send.disabled = true;
  syncStudentSelection();
});
showForm();
syncStudentSelection();
