(() => {
  const courses = {
    LN: 'Licencia', PNB: 'PNB', PER: 'PER', PY: 'PY', CY: 'CY', PRACTICAS: 'Prácticas'
  };
  const practices = {
    radio: 'Radio', pnb: 'PNB', per_motor: 'PER motor', per_vela: 'PER vela',
    per_vela_motor: 'PER vela y motor', ampliacion_per: 'Ampliación PER', py: 'PY', cy: 'CY'
  };
  const calls = { abril: 'Abril', julio: 'Julio', septiembre: 'Septiembre', diciembre: 'Diciembre' };
  const states = {
    pendiente: 'Pendiente', contactado: 'Contactado', confirmado: 'Confirmado',
    formulario_enviado: 'Formulario enviado', matriculado: 'Matriculado', descartado: 'Descartado'
  };
  const endpoint = '/rest/v1/futuros_alumnos';
  const registrationUrl = 'https://bbnaegeri.github.io/inscripcion-bigboy/index_supabase.html';
  const columns = 'id,telefono,nombre,curso,practica,convocatoria,anio,fecha_independiente,estado,observaciones,created_at,updated_at';
  const pageSize = 30;
  const byId = id => document.getElementById(id);
  const section = byId('futurosAlumnos');
  const tab = document.querySelector('[data-page="futurosAlumnos"]');
  const dialog = byId('futureDialog');
  const form = byId('futureForm');
  const fields = form.elements;
  const submit = form.querySelector('[type="submit"]');
  const cancel = byId('futureCancel');
  const error = byId('futureError');
  const duplicate = byId('futureDuplicate');
  const status = byId('futureStatus');
  const counts = byId('futureCounts');
  const list = byId('futureList');
  const listTitle = byId('futureListTitle');
  const panelYear = byId('futurePanelYear');
  const more = byId('futureMore');
  const clear = byId('futureClear');
  const denied = 'Esta cuenta no tiene acceso a Futuros alumnos.';
  let contacts = [];
  let filter = null;
  let visible = pageSize;
  let editing = null;
  let draftId = null;
  let duplicateApproval = null;
  let listRequest = 0;
  let saving = false;

  function addOptions(select, options) {
    for (const [value, label] of Object.entries(options)) select.add(new Option(label, value));
  }
  addOptions(fields.curso, courses);
  addOptions(fields.practica, practices);
  addOptions(fields.convocatoria, calls);
  addOptions(fields.estado, states);
  const currentYear = Math.max(2020, Math.min(2100, new Date().getFullYear()));
  for (let year = 2020; year <= 2100; year++) {
    fields.anio.add(new Option(year, year));
    panelYear.add(new Option(year, year));
  }
  panelYear.value = currentYear;

  function updateSchedule() {
    const practice = fields.curso.value === 'PRACTICAS';
    const dateAllowed = practice || fields.curso.value === 'LN';
    if (!practice) fields.practica.value = '';
    if (!dateAllowed) fields.fecha_independiente.value = '';
    fields.practica.required = practice;
    byId('futurePracticeField').hidden = !practice;
    byId('futureDateField').hidden = !dateAllowed;
    const independent = Boolean(fields.fecha_independiente.value);
    fields.convocatoria.disabled = fields.anio.disabled = independent;
    fields.anio.required = !independent && Boolean(fields.convocatoria.value);
  }

  function showForm(row = null) {
    if (!accessToken) {
      if (!loginDialog.open) loginDialog.showModal();
      return;
    }
    form.reset();
    error.hidden = duplicate.hidden = true;
    duplicateApproval = null;
    editing = row;
    draftId = row?.id ?? crypto.randomUUID();
    byId('futureTitle').textContent = row ? 'Editar futuro alumno' : 'Futuro alumno';
    if (row) {
      for (const name of ['telefono', 'nombre', 'curso', 'practica', 'convocatoria', 'anio',
        'fecha_independiente', 'estado', 'observaciones']) fields[name].value = row[name] ?? '';
    }
    updateSchedule();
    dialog.showModal();
  }

  function phoneDigits(phone) {
    const digits = phone.replace(/[^0-9]/g, '');
    if (phone.startsWith('+')) return digits;
    if (digits.startsWith('00')) return digits.slice(2);
    return digits.length === 9 ? '34' + digits : digits;
  }

  function formatDate(date) {
    return new Date(date + 'T12:00:00').toLocaleDateString('es-ES');
  }

  function button(label, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'btn secondary';
    element.textContent = label;
    element.addEventListener('click', action);
    return element;
  }

  function link(label, href) {
    const element = document.createElement('a');
    element.className = 'btn secondary';
    element.textContent = label;
    element.href = href;
    if (href.startsWith('https:')) {
      element.target = '_blank';
      element.rel = 'noopener noreferrer';
    }
    return element;
  }

  function renderContact(row) {
    const card = document.createElement('article');
    const title = document.createElement('strong');
    title.textContent = row.nombre ? row.nombre + ' · ' + row.telefono : row.telefono;
    const details = document.createElement('p');
    const schedule = row.fecha_independiente
      ? formatDate(row.fecha_independiente) : [calls[row.convocatoria], row.anio].filter(Boolean).join(' ');
    details.textContent = [courses[row.curso], practices[row.practica], schedule, states[row.estado],
      'Alta: ' + new Date(row.created_at).toLocaleDateString('es-ES')].filter(Boolean).join(' · ');
    card.append(title, details);
    if (row.observaciones) {
      const notes = document.createElement('p');
      notes.textContent = row.observaciones;
      card.append(notes);
    }
    const actions = document.createElement('div');
    actions.className = 'future-contact-actions';
    const phone = phoneDigits(row.telefono);
    const whatsapp = 'https://wa.me/' + phone;
    const message = 'Hola, te enviamos el formulario de matrícula de Bigboy Náutica: ' + registrationUrl;
    const remove = button('Borrar alumno', event => deleteContact(row, event.currentTarget));
    remove.classList.add('danger');
    actions.append(
      link('Llamar', 'tel:+' + phone),
      link('WhatsApp', whatsapp),
      link('Enviar formulario', whatsapp + '?text=' + encodeURIComponent(message)),
      button('Editar', () => showForm(row)),
      remove
    );
    card.append(actions);
    return card;
  }

  function groupOf(row) {
    return row.fecha_independiente || row.convocatoria || 'sin_convocatoria';
  }

  function inYear(row, year) {
    return row.fecha_independiente ? row.fecha_independiente.slice(0, 4) === year
      : row.anio == null ? year === String(currentYear) : String(row.anio) === year;
  }

  function renderCounts() {
    const year = panelYear.value;
    const groups = new Map(Object.entries(calls).map(([key, label]) => [key, { label, rows: [] }]));
    const other = { label: 'Sin convocatoria', rows: [] };
    const dates = new Map();
    for (const row of contacts) {
      if (!inYear(row, year)) continue;
      const key = groupOf(row);
      if (row.fecha_independiente) {
        if (!dates.has(key)) dates.set(key, { label: formatDate(key), rows: [] });
        dates.get(key).rows.push(row);
      } else {
        (groups.get(key) ?? other).rows.push(row);
      }
    }
    const blocks = [...groups, ...Array.from(dates).sort(([a], [b]) => a.localeCompare(b)),
      ['sin_convocatoria', other]];
    const renderGroup = ([key, { label, rows }]) => {
      const block = document.createElement('div');
      block.className = 'future-group';
      const totals = document.createElement('div');
      totals.className = 'future-course-counts';
      function counter(course, text, count) {
        const node = button(text + ' · ' + count, () => {
          filter = { year, key, course, label: course === undefined ? label : label + ' · ' + text };
          visible = pageSize;
          for (const control of counts.querySelectorAll('button')) control.setAttribute('aria-pressed', 'false');
          node.setAttribute('aria-pressed', 'true');
          renderList();
          listTitle.focus();
        });
        node.setAttribute('aria-pressed', String(filter?.year === year && filter?.key === key && filter?.course === course));
        node.setAttribute('aria-label', course === undefined ? text + ': ' + count : label + ', ' + text + ': ' + count);
        return node;
      }
      const courseCounts = new Map();
      for (const row of rows) courseCounts.set(row.curso, (courseCounts.get(row.curso) ?? 0) + 1);
      block.append(counter(undefined, label, rows.length));
      for (const [course, name] of Object.entries(courses)) {
        totals.append(counter(course, name, courseCounts.get(course) ?? 0));
      }
      if (courseCounts.has(null)) totals.append(counter(null, 'Sin curso', courseCounts.get(null)));
      block.append(totals);
      return block;
    };
    counts.replaceChildren(...blocks.map(renderGroup));
  }

  function renderList() {
    listTitle.textContent = filter ? filter.label + ' · ' + filter.year : 'Todos los contactos';
    clear.hidden = !filter;
    const rows = filter ? contacts.filter(row => inYear(row, filter.year) && groupOf(row) === filter.key
      && (filter.course === undefined || row.curso === filter.course)) : contacts;
    list.replaceChildren(...rows.slice(0, visible).map(renderContact));
    if (!rows.length) list.textContent = 'No hay contactos para mostrar.';
    more.hidden = rows.length <= visible;
  }

  function resetFilter() {
    filter = null;
    visible = pageSize;
    renderCounts();
    renderList();
  }

  async function checkAccess() {
    return (await api('/rest/v1/rpc/futuros_alumnos_acceso')) === true;
  }

  async function loadContacts({ quiet = false } = {}) {
    const request = ++listRequest;
    const session = accessToken;
    const isCurrent = () => request === listRequest && session === accessToken;
    if (!session) return;
    if (!quiet) status.textContent = 'Cargando contactos…';
    try {
      if (!await checkAccess()) {
        if (!isCurrent()) return;
        clearContacts(denied);
        return;
      }
      const rows = [];
      const batchSize = 200;
      const params = new URLSearchParams({ select: columns, order: 'created_at.desc,id.desc', limit: String(batchSize) });
      while (isCurrent()) {
        const batch = await api(endpoint + '?' + params);
        rows.push(...batch);
        if (batch.length < batchSize) break;
        const { created_at, id } = batch.at(-1);
        params.set('or', `(created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id}))`);
      }
      if (!isCurrent()) return;
      status.textContent = '';
      if (quiet && JSON.stringify(contacts) === JSON.stringify(rows)) return;
      contacts = rows;
      renderCounts();
      renderList();
    } catch {
      if (isCurrent()) status.textContent = 'No se pudieron actualizar los contactos. Pulsa Actualizar para reintentar.';
    }
  }

  function clearContacts(message) {
    ++listRequest;
    contacts = [];
    filter = null;
    status.textContent = message;
    counts.replaceChildren();
    list.replaceChildren();
    listTitle.textContent = 'Todos los contactos';
    more.hidden = clear.hidden = true;
  }

  async function deleteContact(row, control) {
    if (!accessToken || !confirm('¿Borrar definitivamente el contacto ' + (row.nombre || row.telefono) + '?')) return;
    const session = accessToken;
    control.disabled = true;
    try {
      const deleted = await api(endpoint + '?id=eq.' + row.id, 'DELETE', null, 'return=representation');
      if (deleted?.length !== 1) throw new Error('Contact unavailable');
      if (session === accessToken) {
        ++listRequest;
        contacts = contacts.filter(contact => contact.id !== row.id);
        renderCounts();
        renderList();
        await loadContacts({ quiet: true });
        if (session === accessToken && !status.textContent) status.textContent = 'Contacto borrado.';
      }
    } catch {
      if (session === accessToken) {
        await loadContacts({ quiet: true });
        if (session === accessToken && !status.textContent) status.textContent = 'No se pudo confirmar el borrado.';
      }
    } finally {
      control.disabled = false;
    }
  }

  byId('futureQuick').addEventListener('click', () => showForm());
  tab.addEventListener('click', () => loadContacts());
  byId('futureRefresh').addEventListener('click', () => loadContacts());
  panelYear.addEventListener('change', resetFilter);
  clear.addEventListener('click', resetFilter);
  more.addEventListener('click', () => { visible += pageSize; renderList(); });
  cancel.addEventListener('click', () => dialog.close());
  function syncVisible() {
    if (accessToken && !document.hidden && section.classList.contains('active')) loadContacts({ quiet: true });
  }
  document.addEventListener('visibilitychange', syncVisible);
  window.addEventListener('focus', syncVisible);
  setInterval(syncVisible, 15000);
  document.addEventListener('future:login', syncVisible);
  document.addEventListener('future:logout', () => {
    clearContacts('Inicia sesión para ver los futuros alumnos.');
    if (dialog.open) dialog.close();
  });
  form.addEventListener('input', () => {
    fields.telefono.setCustomValidity('');
    error.hidden = duplicate.hidden = true;
    duplicateApproval = null;
    updateSchedule();
  });
  dialog.addEventListener('close', () => {
    fields.telefono.setCustomValidity('');
    form.reset();
  });
  dialog.addEventListener('cancel', event => {
    if (saving) event.preventDefault();
  });

  async function hasDuplicate(record, phone, currentId) {
    const params = new URLSearchParams({
      select: 'curso,practica,convocatoria,anio,fecha_independiente', telefono_normalizado: 'eq.' + phone,
      id: 'neq.' + currentId, limit: '1'
    });
    const exact = new URLSearchParams(params);
    for (const key of ['curso', 'practica', 'convocatoria', 'anio', 'fecha_independiente']) {
      exact.set(key, record[key] == null ? 'is.null' : 'eq.' + record[key]);
    }
    if ((await api(endpoint + '?' + exact)).length) return 'El teléfono ya figura con el mismo curso y convocatoria.';
    if ((await api(endpoint + '?' + params)).length) return 'El teléfono ya figura en otra ficha. Puedes guardarlo para un interés distinto.';
    return '';
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || !accessToken) return;
    const values = new FormData(form);
    const telefono = values.get('telefono').trim().replace(/\s/g, ' ');
    const phone = phoneDigits(telefono);
    if (!/^\+?[\d\s().\-]+$/.test(telefono) || !/^[0-9]{6,15}$/.test(phone)) {
      fields.telefono.setCustomValidity('Introduce un número de teléfono válido.');
      fields.telefono.reportValidity();
      return;
    }

    const record = {
      telefono,
      nombre: values.get('nombre').trim() || null,
      curso: values.get('curso') || null,
      practica: values.get('practica') || null,
      convocatoria: values.get('convocatoria') || null,
      anio: values.get('anio') ? Number(values.get('anio')) : null,
      fecha_independiente: values.get('fecha_independiente') || null,
      estado: values.get('estado'),
      observaciones: values.get('observaciones').trim() || null
    };
    const session = accessToken;
    const currentId = draftId;
    const editingId = editing?.id;
    const duplicateKeys = ['telefono', 'curso', 'practica', 'convocatoria', 'anio', 'fecha_independiente'];
    const signature = JSON.stringify(record);
    error.hidden = duplicate.hidden = true;
    saving = submit.disabled = cancel.disabled = true;
    for (const input of [...fields]) {
      if (input.matches('input, select, textarea')) input.disabled = true;
    }
    try {
      if (!await checkAccess()) {
        if (session === accessToken && dialog.open) {
          error.textContent = denied;
          error.hidden = false;
        }
        return;
      }
      const changed = !editingId || duplicateKeys.some(key => record[key] !== editing[key]);
      if (changed && duplicateApproval !== signature) {
        const warning = await hasDuplicate(record, phone, currentId);
        if (session !== accessToken || !dialog.open) return;
        if (warning) {
          duplicateApproval = signature;
          duplicate.textContent = warning + ' Pulsa Guardar otra vez para continuar.';
          duplicate.hidden = false;
          return;
        }
      }
      if (session !== accessToken || !dialog.open) return;
      if (editingId) {
        const params = new URLSearchParams({ id: 'eq.' + editingId, updated_at: 'eq.' + editing.updated_at });
        const updated = await api(endpoint + '?' + params, 'PATCH', record, 'return=representation');
        if (updated?.length !== 1) {
          if (session === accessToken && dialog.open) {
            error.textContent = 'Este contacto cambió o fue borrado. Cierra la ficha y pulsa Actualizar antes de editar de nuevo.';
            error.hidden = false;
          }
          return;
        }
      } else {
        await api(endpoint + '?on_conflict=id', 'POST', { id: currentId, ...record }, 'resolution=ignore-duplicates,return=minimal');
      }
      if (session === accessToken && dialog.open) {
        dialog.close();
        if (!editingId) {
          filter = null;
          visible = pageSize;
        }
        if (section.classList.contains('active')) loadContacts();
        else tab.click();
      }
    } catch {
      if (session === accessToken && dialog.open) {
        error.textContent = 'No se pudo guardar. Comprueba la conexión e inténtalo de nuevo.';
        error.hidden = false;
      }
    } finally {
      saving = submit.disabled = cancel.disabled = false;
      for (const input of [...fields]) {
        if (input.matches('input, select, textarea')) input.disabled = false;
      }
      updateSchedule();
    }
  });
})();
