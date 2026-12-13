const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const url = pathToFileURL(path.resolve(process.argv[2] || 'index_supabase.html')).href;
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true});
    await context.addInitScript(() => {
      window.sentRows=[];
      window.fetch = async (url, opts) => {
        if (!String(url).endsWith('/rest/v1/alumnos') || opts?.method !== 'POST') throw Error('Unexpected non-mocked fetch');
        window.sentRows.push(JSON.parse(opts.body));
        return new Response(null,{status:201});
      };
    });
    const page=await context.newPage();
    const errors=[];
    await page.clock.install({time:new Date('2026-12-13T10:00:00Z')});
    page.on('pageerror', e=>errors.push(String(e)));
    page.on('dialog', d=>d.accept());
    const sel=page.locator('#convsel'), summary=page.locator('#sumconvrow');
    async function setup(course,mode) {
      await page.goto(url);
      await page.locator('#surname1').fill('Prueba');
      await page.locator('#firstname').fill('Matrícula');
      await page.locator('#doc').fill('00000000T');
      await page.locator('#phone').fill('600000000');
      await page.locator('#email').fill('prueba@example.invalid');
      await page.locator('#privacy').check();
      await page.locator('.choice[data-title="'+course+'"]').click();
      if(mode)await page.locator('#modtype').selectOption(mode);
    }
    const choose = name => page.locator('#options .card').filter({has:page.getByText(name,{exact:true})}).click();
    async function submit(course, month) {
      await page.locator('#sendBtn').click();
      await page.getByText('INSCRIPCIÓN ENVIADA ✓',{exact:true}).waitFor();
      const [row] = await page.evaluate(()=>window.sentRows);
      assert.equal(row.curso,course);
      assert.equal(row.anio,2027);
      assert.equal(row.convocatoria,month);
      assert.equal(await page.locator('#sumyear').textContent(),'2027');
    }
    await setup('PER','desglose');
    await choose('Teoría PER');
    assert(await sel.isVisible());
    assert.deepEqual(await sel.locator('option').allTextContents(),['Selecciona un mes','Abril','Junio','Septiembre','Diciembre']);
    await page.locator('#sendBtn').click();
    await page.locator('#formErrors').getByText(/Selecciona la convocatoria de examen/).waitFor();
    assert.equal(await page.evaluate(()=>window.sentRows.length),0);
    await sel.selectOption('Abril');
    assert.equal(await summary.locator('#sumconv').textContent(),'Abril 2027');
    await submit('PER','Abril');
    await setup('PY','paquetes');
    await choose('PY completo'); await sel.selectOption('Junio'); await submit('PY','Junio');
    await setup('CY','paquetes');
    await choose('CY completo'); await sel.selectOption('Septiembre'); await submit('CY','Septiembre');
    await setup('PER','paquetes');
    await choose('Motor + teoría + radio'); await sel.selectOption('Diciembre'); await submit('PER','Diciembre');
    await setup('PER','desglose');
    await choose('Teoría PER'); await sel.selectOption('Abril');
    await choose('Prácticas motor'); await choose('Teoría PER');
    assert(!(await sel.isVisible())); assert(!(await summary.isVisible()));
    await submit('PER',null);
    for(const [course,mode,option] of [
       ['PER','paquetes','Motor + vela + radio'],
       ['PY','desglose','Prácticas PY'],
       ['CY','desglose','Prácticas CY'],
       ['PNB','desglose','Teoría PNB'],
       ['LN',null,null]
    ]){
      await setup(course,mode);
      if(option) await choose(option);
      assert(!(await sel.isVisible()),course);
      await submit(course,null);
    }
    assert.deepEqual(errors,[]);
    console.log('10 browser journeys passed. Offline mobile browser and mocked writes only.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
