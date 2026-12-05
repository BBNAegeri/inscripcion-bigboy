import { courses, designCss, formatDate, professionalHeading, renderMail, sender } from './supabase/functions/_shared/publicidad.mjs?v=20261205-4';

const element = (id) => document.getElementById('publicidad' + id);
const model = element('Modelo').attachShadow({ mode: 'open' });
const style = document.createElement('style');
style.textContent = designCss.replace('body{', ':host{display:block;');
model.append(style, element('Plantilla').content.cloneNode(true));
const modelElement = (id) => model.getElementById('publicidad' + id);
const forms = new Map();
const selections = new Map();
const courseNames = { PER: 'PER', PY: courses.PY.name, CY: courses.CY.name };
const revision = element('Revision');
for (const [code, title] of Object.entries(courseNames)) {
  const fragment = element('Formulario').content.cloneNode(true);
  const form = fragment.querySelector('form');
  form.dataset.campana = code;
  form.querySelector('h2').textContent = title;
  form.querySelector('[data-publicidad-lema]').textContent = professionalHeading;
  form.querySelector('[data-publicidad-salida]').textContent = courses[code].professional;
  element('Formularios').append(fragment);
  forms.set(code, form);
  selections.set(code, new Set());
}
const test = element('Prueba');
const list = element('Alumnos');
const send = element('Enviar');
const status = element('Estado');
const baja = element('Baja');

const reviewSelection = element('RevisarSeleccion');
const studentSelectionCount = element('SeleccionAlumnos');
const studentRows = document.querySelector('#studentTable tbody');
const publicityTab = document.querySelector('[data-page="publicidad"]');
const drafts = new Map();
const localKey = 'bbn-publicidad-edicion';
let localDrafts = {};
try { localDrafts = JSON.parse(localStorage.getItem(localKey) || '{}') || {}; } catch { }
let activeCourse = 'PER';
const currentSelection = () => selections.get(activeCourse);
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

function readForm(code = activeCourse) {
  const fields = forms.get(code).elements;
  return {
    convocatoria: fields.convocatoria.value.trim().replace(/\s+/g, ' '),
    examen: fields.examen.value || null,
    inicio: fields.inicio.value || null,
    horario: fields.horario.value.trim(),
  };
}

function showForm(code) {
  const fields = forms.get(code).elements;
  const values = localDrafts[code] || drafts.get(code) || {};
  fields.convocatoria.value = values.convocatoria ?? 'Abril 2027';
  fields.examen.value = values.examen ?? '';
  fields.inicio.value = values.inicio ?? '';
  fields.horario.value = values.horario ?? courses[code].hours;
}

function preview() {
  const fields = forms.get(activeCourse).elements;
  const previewSettings = {
    ...readForm(), convocatoria: fields.convocatoria.value, horario: fields.horario.value,
  };
  const { subject, article } = renderMail(activeCourse, previewSettings);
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
  const courseCopy = courses[activeCourse];
  for (const [id, value] of Object.entries({
    name: courseCopy.name, intro: courseCopy.intro, benefits: courseCopy.benefits,
    extra: courseCopy.extra, professional: courseCopy.professional, date: previewSettings.convocatoria, hoursOut: previewSettings.horario,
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
  const selected = currentSelection();
  if (checked && test.checked) selected.clear();
  if (checked) selected.add(String(student.id));
  else selected.delete(String(student.id));
  renderRecipients();
}

function syncStudentSelection() {
  const selected = currentSelection();
  const count = selected.size;
  studentSelectionCount.textContent = courseNames[activeCourse] + ' · ' + count + ' seleccionados para publicidad';
  for (const [code, form] of forms) {
    form.querySelector('[data-publicidad-cuenta]').textContent = selections.get(code).size + ' alumnos seleccionados';
  }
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

function renderRecipients() {
  const eligibleIds = new Set(students.filter(canReceive).map((student) => String(student.id)));
  for (const selection of selections.values()) {
    for (const id of selection) if (!eligibleIds.has(id)) selection.delete(id);
  }
  const selected = currentSelection();
  const key = readForm().convocatoria.normalize('NFKC').toLowerCase();
  const states = new Map(deliveries.filter((row) =>
    row.curso === activeCourse && row.convocatoria_clave === key && row.prueba === test.checked
  ).map((row) => [row.correo, row.estado]));
  list.replaceChildren();
  for (const student of students.filter((entry) => selected.has(String(entry.id)))) {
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
  if (!list.childElementCount) list.textContent = 'Usa Añadir alumnos para elegir los destinatarios de esta campaña.';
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
    for (const code of forms.keys()) showForm(code);
    trimTestSelections();
    preview();
    await refreshHistory();
    status.textContent = googleClientId ? '' : 'Falta configurar la autorización de Gmail.';
  } catch {
    ready = false;
    status.textContent = 'Publicidad pendiente de habilitar en Supabase o sin acceso para esta cuenta.';
    renderRecipients();
  }
}

async function saveSettings(settings) {
  if (!settings.convocatoria) throw new Error('Escribe la convocatoria.');
  const version = localDrafts[settings.curso];
  await api('/rest/v1/publicidad_ajustes?on_conflict=curso', 'POST', settings, 'resolution=merge-duplicates');
  drafts.set(settings.curso, settings);
  if (localDrafts[settings.curso] === version) delete localDrafts[settings.curso];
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

function trimTestSelections() {
  if (!test.checked) return;
  for (const selection of selections.values()) {
    if (selection.size > 1) selection.clear();
  }
}

function openCampaign(code) {
  if (busy) return;
  activeCourse = code;
  element('TituloRevision').textContent = 'Revisar campaña · ' + courseNames[code];
  revision.hidden = false;
  updateMode();
  revision.scrollIntoView();
}

for (const [code, form] of forms) {
  const saved = form.querySelector('[data-publicidad-guardado]');
  showForm(code);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      if (!ready || busy) throw new Error('Publicidad aún no está disponible.');
      await saveSettings({ curso: code, ...readForm(code) });
      saved.textContent = 'Fechas y horario guardados.';
    } catch (error) {
      saved.textContent = error.message;
    }
  });
  form.addEventListener('input', () => {
    localDrafts[code] = {
      ...readForm(code), convocatoria: form.elements.convocatoria.value, horario: form.elements.horario.value,
    };
    storeDrafts();
    saved.textContent = '';
    if (code === activeCourse && !revision.hidden) updateMode();
  });
  form.querySelector('[data-publicidad-revisar]').addEventListener('click', () => openCampaign(code));
  form.querySelector('[data-publicidad-anadir]').addEventListener('click', () => {
    if (busy) return;
    activeCourse = code;
    revision.hidden = true;
    document.querySelector('[data-page="alumnos"]').click();
    syncStudentSelection();
    document.getElementById('alumnos').scrollIntoView();
  });
}

test.addEventListener('change', () => {
  trimTestSelections();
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
    baja.reset();
    await refreshHistory();
    status.textContent = 'Baja registrada para ' + email + '.';
  } catch {
    status.textContent = 'No se pudo registrar o verificar la baja.';
  }
});

send.addEventListener('click', async () => {
  const selected = currentSelection();
  const form = forms.get(activeCourse);
  const fields = form.elements;
  if (!form.reportValidity() || busy || !selected.size) return;
  const isTest = test.checked;
  const settings = { curso: activeCourse, ...readForm() };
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
  openCampaign(activeCourse);
});
document.addEventListener('publicidad:alumnos', () => {
  if (element('').classList.contains('active')) renderRecipients();
});
document.addEventListener('future:logout', () => {
  ready = false;
  drafts.clear();
  deliveries = [];
  unsubscribed.clear();
  for (const selection of selections.values()) selection.clear();
  activeCourse = 'PER';
  revision.hidden = true;
  element('Historial').replaceChildren();
  list.replaceChildren();
  status.textContent = '';
  send.disabled = true;
  syncStudentSelection();
});
preview();
syncStudentSelection();
