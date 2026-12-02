(() => {
  const panel = document.getElementById('contabilidadAnual');
  const get = id => panel.querySelector('#' + id);
  const year = get('movYear');
  const form = get('movForm');
  const type = get('movTipo');
  const category = get('movCategoria');
  const status = get('movStatus');
  const body = get('movRows');
  const summary = get('movSummary');
  const submit = get('movSave');
  const download = get('movExport');
  const endpoint = '/rest/v1/contabilidad_movimientos';
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
  const reference = document.createElement('div');
  summary.after(reference);
  let rows = [];
  let generation = 0;
  let movementId;
  let writing = false;

  const currentYear = Number(today().slice(0, 4));
  for (let value = Math.min(2100, currentYear + 1); value >= 2020; value--) {
    year.add(new Option(String(value), String(value)));
  }
  year.value = String(currentYear);

  function setCategories() {
    const choices = type.value === 'Gasto'
      ? ['Local', 'Amarre', 'Combustible', 'Mantenimiento', 'Seguros', 'Suministros', 'Otros']
      : ['Matrículas', 'Licencias de Navegación', 'Prácticas', 'Otros'];
    category.replaceChildren(...choices.map(choice => new Option(choice)));
  }

  function totals(entries) {
    let income = 0;
    let expenses = 0;
    for (const entry of entries.filter(row => !row.anulado)) {
      const cents = Math.round(Number(entry.importe) * 100);
      if (entry.tipo === 'Ingreso') income += cents;
      else expenses += cents;
    }
    return { income, expenses, balance: income - expenses };
  }

  function render() {
    const { income, expenses, balance } = totals(rows);
    summary.innerHTML = `<div class="cards">
      <div class="card">Ingresos cobrados<b>${eur(income / 100)}</b></div>
      <div class="card">Gastos pagados<b>${eur(expenses / 100)}</b></div>
      <div class="card">Resultado de caja<b>${eur(balance / 100)}</b></div>
    </div>`;
    body.innerHTML = rows.map((row, index) => `<tr>
      <td>${escapeHtml(row.fecha)}</td><td>${escapeHtml(row.tipo)}</td>
      <td>${escapeHtml(row.categoria)}</td><td>${escapeHtml(row.concepto)}</td>
      <td>${escapeHtml(row.referencia)}</td><td>${eur(row.importe)}</td>
      <td>${row.anulado ? 'Anulado' : `<button type="button" class="btn secondary" data-void="${index}">Anular</button>`}</td>
    </tr>`).join('') || '<tr><td colspan="7">No hay movimientos registrados para este ejercicio.</td></tr>';
    download.disabled = !rows.length;
  }

  async function loadReference(selected, request) {
    try {
      const result = await api('/rest/v1/contabilidad_referencias?ejercicio=eq.' + selected);
      if (request !== generation || !result?.length) return;
      const { partidas, criterio } = result[0];
      const total = partidas.reduce((sum, item) => sum + Math.round(item.importe * 100), 0);
      reference.innerHTML = `<details>
        <summary>Estimación de gastos de la academia · ${selected} · ${eur(total / 100)}</summary>
        <p class="note">${escapeHtml(criterio)}</p>
        <ul>${partidas.map(item => `<li>${escapeHtml(item.concepto)} · ${eur(item.importe)}</li>`).join('')}</ul>
        <p class="note">Importes de referencia para el cierre. Los movimientos de caja se registran con sus justificantes y fechas de pago.</p>
      </details>`;
    } catch (error) {
      console.warn('No se pudo consultar la estimación de gastos', error);
    }
  }

  async function load() {
    const request = ++generation;
    const token = accessToken;
    const selected = Number(year.value);
    rows = [];
    body.replaceChildren();
    summary.replaceChildren();
    reference.replaceChildren();
    download.disabled = true;
    form.hidden = true;
    if (!token) {
      status.textContent = 'Inicia sesión para consultar la contabilidad anual.';
      return;
    }
    status.textContent = 'Cargando movimientos…';
    void loadReference(selected, request);
    try {
      const result = [];
      let cursor = '';
      for (;;) {
        const batch = await api(endpoint + '?select=*&fecha=gte.' + selected +
          '-01-01&fecha=lt.' + (selected + 1) + '-01-01&order=id.asc&limit=250' + cursor);
        if (request !== generation || token !== accessToken) return;
        if (!batch.length) break;
        result.push(...batch);
        cursor = '&id=gt.' + encodeURIComponent(batch.at(-1).id);
      }
      rows = result.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado_en.localeCompare(a.creado_en));
      status.textContent = '';
      form.hidden = false;
      render();
    } catch (error) {
      if (request === generation) {
        const unavailable = /PGRST205|42P01/.test(error.message);
        status.textContent = unavailable
          ? 'El registro anual está pendiente de activación en Supabase.'
          : 'No se pudieron cargar los movimientos. Pulsa Actualizar para reintentar.';
      }
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (writing || !accessToken) return;
    const data = Object.fromEntries(new FormData(form));
    data.concepto = data.concepto.trim();
    data.referencia = data.referencia.trim();
    if (!data.concepto) return alert('Introduce el concepto del movimiento.');
    const token = accessToken;
    movementId ||= crypto.randomUUID();
    data.id = movementId;
    writing = submit.disabled = true;
    try {
      await api(endpoint + '?on_conflict=id', 'POST', data, 'resolution=ignore-duplicates,return=minimal');
      if (token !== accessToken) return;
      movementId = undefined;
      year.value = data.fecha.slice(0, 4);
      form.reset();
      get('movFecha').value = today();
      setCategories();
      await load();
    } catch {
      if (token === accessToken) status.textContent = 'No se pudo guardar el movimiento. Reintenta el guardado.';
    } finally {
      writing = submit.disabled = false;
    }
  });

  body.addEventListener('click', async event => {
    const button = event.target.closest('[data-void]');
    const row = button && rows[Number(button.dataset.void)];
    if (!row || writing || !confirm('¿Anular este movimiento? Quedará visible en el registro.')) return;
    const token = accessToken;
    writing = button.disabled = true;
    try {
      const updated = await api(endpoint + '?id=eq.' + encodeURIComponent(row.id) + '&anulado=eq.false',
        'PATCH', { anulado: true }, 'return=representation');
      if (!updated?.length) throw new Error();
      if (token === accessToken) await load();
    } catch {
      if (token === accessToken) status.textContent = 'No se pudo anular el movimiento. Actualiza el registro y vuelve a intentarlo.';
    } finally {
      writing = button.disabled = false;
    }
  });

  function csvCell(value) {
    const clean = String(value ?? '');
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(clean) ? "'" + clean : clean;
    return '"' + safe.replaceAll('"', '""') + '"';
  }

  download.addEventListener('click', () => {
    const headers = ['Fecha', 'Tipo', 'Categoría', 'Concepto', 'Referencia', 'Importe EUR', 'Estado'];
    const values = rows.map(r => [r.fecha, r.tipo, r.categoria, r.concepto, r.referencia,
      Number(r.importe).toFixed(2).replace('.', ','), r.anulado ? 'Anulado' : 'Vigente']);
    const csv = [headers, ...values].map(line => line.map(csvCell).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Bigboy-contabilidad-' + year.value + '.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  });

  form.addEventListener('input', () => { if (!writing) movementId = undefined; });
  type.addEventListener('change', setCategories);
  year.addEventListener('change', load);
  get('movRefresh').addEventListener('click', load);
  document.querySelector('[data-page="contabilidad"]').addEventListener('click', load);
  document.addEventListener('future:logout', () => {
    ++generation;
    rows = [];
    movementId = undefined;
    form.reset();
    setCategories();
    get('movFecha').value = today();
    form.hidden = true;
    body.replaceChildren();
    summary.replaceChildren();
    reference.replaceChildren();
    download.disabled = true;
    status.textContent = 'Inicia sesión para consultar la contabilidad anual.';
  });
  get('movFecha').value = today();
  get('movFecha').max = today();
  setCategories();
})();
