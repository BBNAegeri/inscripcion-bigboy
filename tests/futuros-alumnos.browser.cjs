const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const entry = '/Bigboy_Nautica_Gestion_v4.12_SUPABASE.html';
const leadPath = '/rest/v1/futuros_alumnos';
const assets = new Set([entry, '/futuros-alumnos.js', '/futuros-alumnos.css']);
const rows = new Map();
const writes = [];
const errors = [];
let revision = 0;
const timestamp = () => new Date(Date.UTC(2026, 11, 2, 12, 0, revision++)).toISOString();
const registration = 'https://bbnaegeri.github.io/inscripcion-bigboy/index_supabase.html';

async function openPage(browser, user) {
  const page = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  await page.clock.install({ time: new Date('2026-12-02T12:00:00Z') });
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(id => {
    const payload = btoa(JSON.stringify({ exp: 4102444800, sub: id }));
    localStorage.setItem('bb_supabase_token', 'mock.' + payload + '.test');
  }, user === 'tercero' ? 'otro-uuid' : 'uuid-compartido');
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname === 'preview.invalid' && assets.has(url.pathname)) {
      const file = path.join(__dirname, '..', url.pathname);
      assert.ok(fs.existsSync(file));
      return route.fulfill({ path: file });
    }
    if (!url.hostname.endsWith('.supabase.co')) return route.abort();
    const reply = json => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json });
    if (url.pathname === '/rest/v1/rpc/futuros_alumnos_acceso') return reply(user !== 'tercero');
    if (url.pathname !== leadPath) {
      assert.equal(req.method(), 'GET');
      return reply([]);
    }
    assert.notEqual(user, 'tercero');
    const params = url.searchParams;
    if (req.method() === 'GET') {
      const matches = [...rows.values()].reverse().filter(row => {
        for (const [field, condition] of params) {
          if (condition.startsWith('eq.') && String(row[field]) !== condition.slice(3)) return false;
          if (condition.startsWith('neq.') && String(row[field]) === condition.slice(4)) return false;
          if (condition === 'is.null' && row[field] != null) return false;
        }
        return true;
      });
      return reply(matches.slice(0, Number(params.get('limit'))));
    }
    const method = req.method();
    const id = params.get('id')?.slice(3);
    if (method === 'DELETE') {
      const row = rows.get(id);
      rows.delete(id);
      writes.push({ user, method, id });
      return reply(row ? [row] : []);
    }
    const data = req.postDataJSON();
    writes.push({ user, method, data });
    if (method === 'POST') {
      const normalized = data.telefono.replace(/[^0-9]/g, '');
      const phone = normalized.startsWith('00') ? normalized.slice(2)
        : !data.telefono.startsWith('+') && normalized.length === 9 ? '34' + normalized : normalized;
      rows.set(data.id, { ...data, telefono_normalizado: phone, created_at: timestamp(), updated_at: timestamp() });
      return route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' } });
    }
    assert.equal(method, 'PATCH');
    const previous = rows.get(id);
    if (params.get('updated_at') !== 'eq.' + previous.updated_at) return reply([]);
    const updated = { ...previous, ...data, updated_at: timestamp() };
    rows.set(id, updated);
    return reply([updated]);
  });
  await page.goto('https://preview.invalid' + entry);
  return page;
}

const tab = page => page.locator('nav [data-page=futurosAlumnos]');
const quick = page => page.getByRole('button', { name: '+ Futuro alumno' });
const save = page => page.getByRole('button', { name: 'Guardar', exact: true });
const select = (page, id, value) => page.locator('#future' + id).selectOption(value);
const count = (page, label) => page.getByRole('button', { name: label, exact: true });
const waitText = (page, locator, text) => page.locator(locator).getByText(text, { exact: false }).waitFor();

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true,
    args: ['--no-sandbox']
  });
  try {
    const rafael = await openPage(browser, 'rafael');
    const pilar = await openPage(browser, 'pilar');
    await tab(pilar).click();
    await count(pilar, 'Julio: 0').waitFor();
    await rafael.locator('nav [data-page=contabilidad]').click();
    const bounds = await quick(rafael).boundingBox();
    assert.ok(bounds.y + bounds.height <= 667 && bounds.height >= 44);
    const started = Date.now();
    await quick(rafael).click();
    const phone = rafael.locator('#futurePhone');
    assert.ok(await phone.evaluate(el => el === document.activeElement));
    await phone.fill('0000');
    await save(rafael).click();
    assert.equal(writes.length, 0);
    await phone.fill('600 123 456');
    await save(rafael).click();
    await count(rafael, 'Sin convocatoria: 1').waitFor();
    assert.ok(Date.now() - started < 15000);
    assert.equal(writes[0].data.estado, 'pendiente');
    assert.equal(writes[0].data.curso, null);
    await pilar.clock.fastForward(16000);
    await count(pilar, 'Sin convocatoria: 1').waitFor();
    console.log('PASS alta rápida, validación de teléfono y sincronización automática entre sesiones de la misma cuenta');

    await quick(rafael).click();
    await phone.fill('+34 600 123 456');
    await select(rafael, 'Course', 'PRACTICAS');
    const practiceOptions = await rafael.locator('#futurePractice option').evaluateAll(nodes => nodes.slice(1).map(node => node.text));
    assert.deepEqual(practiceOptions, ['Radio','PNB','PER motor','PER vela','PER vela y motor','Ampliación PER','PY','CY']);
    assert.deepEqual(await rafael.locator('#futureState option').allTextContents(),
      ['Pendiente','Contactado','Confirmado','Formulario enviado','Matriculado','Descartado']);
    assert.deepEqual(await rafael.locator('#futureCall option').evaluateAll(nodes => nodes.slice(1).map(node => node.value)),
      ['abril','julio','septiembre','diciembre']);
    await select(rafael, 'Practice', 'per_vela_motor');
    await select(rafael, 'Call', 'abril');
    assert.equal(await rafael.locator('#futureYear').evaluate(el => el.required), true);
    await select(rafael, 'Year', '2026');
    await rafael.locator('#futureDate').fill('2026-07-14');
    assert.ok(await rafael.locator('#futureCall').isDisabled());
    await save(rafael).click();
    await rafael.locator('#futureDuplicate').getByText(/otra ficha/).waitFor();
    assert.equal(writes.length, 1);
    await save(rafael).click();
    await count(rafael, '14/7/2026, Prácticas: 1').waitFor();
    await count(rafael, '14/7/2026, Prácticas: 1').click();
    assert.equal(await rafael.locator('#futureList article').count(), 1);
    const card = rafael.locator('#futureList article');
    assert.equal(await card.getByRole('link', {name:'Llamar'}).getAttribute('href'), 'tel:+34600123456');
    assert.equal(await card.getByRole('link', {name:'WhatsApp'}).getAttribute('href'), 'https://wa.me/34600123456');
    const message = new URL(await card.getByRole('link', {name:'Enviar formulario'}).getAttribute('href'));
    assert.ok(message.searchParams.get('text').includes(registration));
    assert.equal(writes[1].data.convocatoria, null);
    assert.equal(writes[1].data.anio, null);
    console.log('PASS tipos de prácticas, fecha independiente y acciones de contacto');

    await quick(rafael).click();
    await phone.fill('0034 600123456');
    await select(rafael, 'Course', 'PRACTICAS');
    await select(rafael, 'Practice', 'per_vela_motor');
    await rafael.locator('#futureDate').fill('2026-07-14');
    await save(rafael).click();
    await rafael.locator('#futureDuplicate').getByText(/mismo curso/).waitFor();
    await rafael.getByRole('button', {name:'Cancelar', exact:true}).click();
    assert.equal(writes.length, 2);
    await quick(rafael).click();
    await phone.fill('+33 612345678');
    await select(rafael, 'Course', 'PER');
    assert.equal(await rafael.locator('#futureDate').isVisible(), false);
    await select(rafael, 'Call', 'abril');
    await select(rafael, 'Year', '2027');
    await save(rafael).click();
    await rafael.locator('#futureDialog').waitFor({state:'hidden'});
    await rafael.locator('#futurePanelYear').selectOption('2027');
    await count(rafael, 'Abril, PER: 1').click();
    assert.equal(await rafael.locator('#futureList article').count(), 1);
    assert.match(await rafael.locator('#futureList article').innerText(), /Abril 2027/);
    console.log('PASS avisos de duplicados, varios intereses y contadores por curso, convocatoria y año');

    await pilar.getByRole('button', {name:'Actualizar'}).click();
    await count(pilar, '14/7/2026, Prácticas: 1').click();
    const pilarCard = pilar.locator('#futureList article');
    await pilarCard.getByRole('button', {name:'Editar'}).click();
    await select(pilar, 'State', 'formulario_enviado');
    await pilar.locator('#futureNotes').fill('<img src=x>');
    await save(pilar).click();
    await waitText(pilar, '#futureList', 'Formulario enviado');
    assert.equal(await pilarCard.locator('img').count(), 0);

    const remove = pilarCard.getByRole('button', {name:'Borrar alumno'});
    pilar.once('dialog', dialog => dialog.dismiss());
    await remove.click();
    assert.equal(writes.filter(write => write.method === 'DELETE').length, 0);
    pilar.once('dialog', dialog => dialog.accept());
    await remove.click();
    await waitText(pilar, '#futureStatus', 'Contacto borrado.');
    await count(pilar, 'Julio: 0').waitFor();
    assert.equal(await count(pilar, '14/7/2026, Prácticas: 1').count(), 0);
    assert.equal(await pilarCard.count(), 0);
    assert.equal(writes.filter(write => write.method === 'DELETE').length, 1);
    const third = await openPage(browser, 'tercero');
    await tab(third).click();
    await waitText(third, '#futureStatus', 'no tiene acceso');
    assert.equal(await third.locator('#futureList article').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS edición compartida, borrado confirmado, actualización de contadores y acceso denegado');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
