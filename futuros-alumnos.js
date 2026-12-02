(() => {
  const section = document.getElementById('futurosAlumnos');
  const tab = document.querySelector('[data-page="futurosAlumnos"]');
  const dialog = document.getElementById('futureDialog');
  const form = document.getElementById('futureForm');
  const fields = form.elements;
  const submit = form.querySelector('[type="submit"]');
  const cancel = document.getElementById('futureCancel');
  const error = document.getElementById('futureError');
  const status = document.getElementById('futureStatus');
  const list = document.getElementById('futureList');
  const more = document.getElementById('futureMore');
  const retry = document.getElementById('futureRetry');
  const endpoint = '/rest/v1/futuros_alumnos';
  const pageSize = 30;
  let editingId = null;
  let draftId = null;
  let listRequest = 0;
  let pageCursor = null;
  let saving = false;

  const year = new Date().getFullYear();
  for (let value = year - 2; value <= year + 5; value++) {
    fields.anio.add(new Option(value, value));
  }
  for (const [source, target] of [['course', fields.curso], ['call', fields.convocatoria]]) {
    for (const option of document.getElementById(source).options) {
      if (option.value) target.add(new Option(option.text, option.value));
    }
  }

  function showForm(row) {
    if (!accessToken) {
      if (!loginDialog.open) loginDialog.showModal();
      return;
    }
    form.reset();
    error.hidden = true;
    editingId = row?.id ?? null;
    draftId = editingId ?? crypto.randomUUID();
    document.getElementById('futureTitle').textContent = editingId ? 'Editar futuro alumno' : 'Futuro alumno';
    if (row) {
      for (const field of ['telefono', 'nombre', 'curso', 'convocatoria', 'anio', 'estado', 'observaciones']) {
        const input = fields[field];
        if (input instanceof HTMLSelectElement && row[field] != null &&
            !Array.from(input.options).some(option => option.value === String(row[field]))) {
          input.add(new Option(row[field], row[field]));
        }
        input.value = row[field] ?? '';
      }
    }
    dialog.showModal();
  }

  function renderContact(row) {
    const card = document.createElement('article');
    const title = document.createElement('strong');
    title.textContent = row.nombre || 'Sin nombre';
    const details = document.createElement('p');
    details.textContent = [
      row.curso,
      row.convocatoria,
      row.anio,
      fields.estado.querySelector(`option[value="${CSS.escape(row.estado)}"]`)?.text ?? row.estado,
      new Date(row.created_at).toLocaleDateString('es-ES')
    ].filter(Boolean).join(' · ');
    const call = document.createElement('a');
    call.href = 'tel:' + row.telefono.replace(/[^+0-9]/g, '');
    call.textContent = row.telefono;
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn secondary';
    edit.textContent = 'Editar';
    edit.addEventListener('click', () => showForm(row));
    card.append(title, details);
    if (row.observaciones) {
      const notes = document.createElement('p');
      notes.textContent = row.observaciones;
      card.append(notes);
    }
    card.append(call, edit);
    return card;
  }

  async function loadContacts(append = false) {
    const request = ++listRequest;
    const session = accessToken;
    if (!append) {
      list.replaceChildren();
      pageCursor = null;
    }
    more.hidden = true;
    retry.hidden = true;
    if (!session) {
      status.textContent = 'Inicia sesión para ver los futuros alumnos.';
      return;
    }
    status.textContent = 'Cargando contactos…';
    const params = new URLSearchParams({
      select: 'id,telefono,nombre,curso,convocatoria,anio,estado,observaciones,created_at',
      order: 'created_at.desc,id.desc',
      limit: pageSize + 1
    });
    if (append && pageCursor) {
      const { created_at, id } = pageCursor;
      params.set('or', `(created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id}))`);
    }
    try {
      const contacts = await api(endpoint + '?' + params);
      if (request !== listRequest || session !== accessToken) return;
      const page = contacts.slice(0, pageSize);
      list.append(...page.map(renderContact));
      pageCursor = page.at(-1) ?? pageCursor;
      more.hidden = contacts.length <= pageSize;
      status.textContent = list.childElementCount ? '' : 'Todavía no hay futuros alumnos.';
    } catch {
      if (request !== listRequest || session !== accessToken) return;
      status.textContent = 'No se pudieron cargar los contactos.';
      retry.hidden = false;
    }
  }

  document.getElementById('futureQuick').addEventListener('click', () => showForm());
  tab.addEventListener('click', () => loadContacts());
  retry.addEventListener('click', () => loadContacts());
  more.addEventListener('click', () => loadContacts(true));
  cancel.addEventListener('click', () => dialog.close());
  fields.telefono.addEventListener('input', () => fields.telefono.setCustomValidity(''));
  dialog.addEventListener('close', () => {
    fields.telefono.setCustomValidity('');
    form.reset();
  });
  dialog.addEventListener('cancel', event => {
    if (saving) event.preventDefault();
  });
  document.addEventListener('future:login', () => {
    if (section.classList.contains('active')) loadContacts();
  });
  document.addEventListener('future:logout', () => {
    ++listRequest;
    list.replaceChildren();
    pageCursor = null;
    status.textContent = 'Inicia sesión para ver los futuros alumnos.';
    more.hidden = true;
    retry.hidden = true;
    if (dialog.open) dialog.close();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || !accessToken) return;
    const values = new FormData(form);
    const phone = values.get('telefono').trim();
    if (!/^\+?[\d\s().\-]+$/.test(phone) || !/^[0-9]{6,15}$/.test(phone.replace(/[^0-9]/g, ''))) {
      fields.telefono.setCustomValidity('Introduce un número de teléfono válido.');
      fields.telefono.reportValidity();
      return;
    }

    const record = {
      telefono: phone,
      nombre: values.get('nombre').trim() || null,
      curso: values.get('curso') || null,
      convocatoria: values.get('convocatoria') || null,
      anio: values.get('anio') ? Number(values.get('anio')) : null,
      estado: values.get('estado'),
      observaciones: values.get('observaciones').trim() || null
    };
    const session = accessToken;
    error.hidden = true;
    saving = submit.disabled = cancel.disabled = true;
    try {
      if (editingId) {
        const updated = await api(endpoint + '?id=eq.' + editingId, 'PATCH', record, 'return=representation');
        if (updated?.length !== 1) throw new Error('Contact unavailable');
      } else {
        await api(endpoint + '?on_conflict=id', 'POST', { id: draftId, ...record }, 'resolution=ignore-duplicates,return=minimal');
      }
      if (session === accessToken && dialog.open) {
        dialog.close();
        if (section.classList.contains('active')) await loadContacts();
        else tab.click();
      }
    } catch {
      if (session === accessToken && dialog.open) {
        error.textContent = 'No se pudo guardar. Comprueba la conexión e inténtalo de nuevo.';
        error.hidden = false;
      }
    } finally {
      saving = submit.disabled = cancel.disabled = false;
    }
  });
})();
