// Real browser against the isolated QA API; no mocked endpoints.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
(async()=>{
 const token=execFileSync('php',['tools/contract/modulo03a_token.php'],{cwd:path.join(root,'api'),encoding:'utf8'}).trim();
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM}: {})});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 await context.addInitScript(({token})=>localStorage.setItem('auth-storage',JSON.stringify({state:{user:{id:1,username:'qa',nombre_completo:'QA Administrativo'},roles:[{id:1,nombre:'ADMINISTRADOR'}],currentRole:{id:1,nombre:'ADMINISTRADOR'},token},version:0})),{token});
 const page=await context.newPage();const errors=[];const requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 const screenshots=path.join(root,'docs/evidencias/modulo03a');fs.mkdirSync(screenshots,{recursive:true});
 try {
 if(process.env.MODE_QUANTITY==='1') {
    await page.goto('http://127.0.0.1:5134/ingresos/nuevo');
    await page.getByRole('button',{name:'Menos llaves',exact:true}).click();
    await page.keyboard.press('F4');
    assert.equal(await page.getByLabel('Cantidad de candados',{exact:true}).inputValue(),'0');
    assert.equal(await page.getByLabel('Cantidad de candados',{exact:true}).evaluate(el=>document.activeElement===el),true);
    assert.equal(await page.getByLabel('Buscar código de llave',{exact:true}).count(),0);
    await page.getByRole('heading',{name:/Personas.*Entradas/}).click();await page.keyboard.press('3');
    const saved=page.waitForResponse(r=>r.url()==='http://127.0.0.1:8034/ingresos'&&r.request().method()==='POST');
    await page.getByRole('button',{name:/Abrir cuenta/}).click();
    assert.equal((await saved).status(),201);
    await page.waitForURL('**/ingresos');
    await page.screenshot({path:path.join(screenshots,'cantidad-sin-llaves.png'),fullPage:true});
    assert.equal(requests.filter(u=>u.includes('/llaves/catalogo')).length,0);
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(screenshots,'cantidad.json'),JSON.stringify({result:'PASS',zeroKeys:true,F4:true,catalogHttpRequests:0,consoleErrors:errors},null,2));
    console.log('PASS: cantidad, cero candados, F4 y cero peticiones al catálogo');return;
 }
 await page.goto('http://127.0.0.1:5133/admin/configuracion');
 await page.getByRole('heading',{name:'Control de llaves y candados',exact:true}).waitFor();
 await page.getByLabel('Buscar código',{exact:true}).fill('VIP');
 await page.getByText('VIP-01',{exact:true}).waitFor();
 await page.screenshot({path:path.join(screenshots,'ajustes-escritorio.png'),fullPage:true});
 await page.goto('http://127.0.0.1:5133/ingresos/nuevo');
 await page.getByLabel('Buscar código de llave',{exact:true}).waitFor();
 await page.keyboard.press('F4');assert.equal(await page.locator('#nueva-llave').evaluate(el=>document.activeElement===el),true);
 await page.getByLabel('Buscar código de llave',{exact:true}).fill('VIP');
 await page.getByRole('checkbox',{name:/VIP-01/}).check();
 await page.getByText('Seleccionadas: VIP-01',{exact:true}).waitFor();
 await page.screenshot({path:path.join(screenshots,'ingreso-escritorio.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:path.join(screenshots,'ingreso-movil.png'),fullPage:true});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
 assert.equal(overflow,false,'Desborde horizontal móvil');
 // Keyboard remains within the search; space toggles a physical key selection.
 await page.getByLabel('Buscar código de llave',{exact:true}).fill('A-01');
 await page.getByRole('checkbox',{name:/A-01/}).focus();await page.keyboard.press('Space');
 await page.getByText(/Seleccionadas:.*A-01/).waitFor();
 await page.goto('http://127.0.0.1:5133/ingresos');
 await page.getByRole('heading',{name:/Cuentas/i}).first().waitFor();
 await page.screenshot({path:path.join(screenshots,'cuentas-movil.png'),fullPage:true});
 // Complete a real numbered visit through the UI, including payment with a pending key.
 await page.setViewportSize({width:1440,height:1000});
 const unique='UI-'+Date.now();
 const authHeaders={'Authorization':'Bearer '+token,'Content-Type':'application/json'};
 const setup=await context.request.post('http://127.0.0.1:8033/llaves/catalogo',{headers:authHeaders,data:{codigo:unique}});assert.equal(setup.status(),201);
 await page.goto('http://127.0.0.1:5133/ingresos/nuevo');
 const customer='QA Navegador '+unique;
 await page.getByPlaceholder(/Nombre o raz/).fill(customer);
 await page.getByLabel('Buscar código de llave',{exact:true}).fill(unique);
 await page.getByRole('checkbox',{name:new RegExp(unique)}).check();
 await page.getByRole('heading',{name:/Personas.*Entradas/}).click();
 await page.keyboard.press('3');
 const created=page.waitForResponse(r=>r.url()==='http://127.0.0.1:8033/ingresos'&&r.request().method()==='POST');
 await page.getByRole('button',{name:/Abrir cuenta/}).click();
 const createdResponse=await created;assert.equal(createdResponse.status(),201);const ingresoId=(await createdResponse.json()).data.id;
 await page.waitForURL('**/ingresos');
 await page.getByPlaceholder('Buscar cliente, llave o código...').fill(unique);
 const card=page.getByRole('article').filter({hasText:customer});await card.waitFor();
 await card.getByRole('button',{name:/Cobrar/}).click();
 const dialog=page.getByRole('dialog',{name:'Cobro y salida'});await dialog.waitFor();
 // Efectivo has a dedicated inputmode; select by its controlled value and nearby label.
 await dialog.getByRole('textbox',{name:'Importe en efectivo',exact:true}).fill('12');
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('[role=dialog]')).some(el=>getComputedStyle(el).opacity==='1'));
 await page.screenshot({path:path.join(screenshots,'checkout-llave-pendiente.png'),fullPage:true,animations:"disabled"});
 const paid=page.waitForResponse(r=>r.url().endsWith('/checkout')&&r.request().method()==='POST');
 await dialog.getByRole('button',{name:/Finalizar y Emitir Boleta/}).click();
 const payment=await paid;assert.equal(payment.status(),201);const receipt=(await payment.json()).data.boleta_id;
 await page.goto('http://127.0.0.1:5133/ingresos');
 await page.getByPlaceholder('Buscar cliente, llave o código...').fill(unique);
 const paidCard=page.getByRole('article').filter({hasText:customer});
 await paidCard.getByRole('button',{name:'Dar Salida',exact:true}).click();
 const paidDialog=page.getByRole('dialog',{name:'Cobro y salida'});
 await paidDialog.getByRole('checkbox',{name:unique,exact:true}).check();
 const returned=page.waitForResponse(r=>r.url().endsWith('/llaves/devolver')&&r.request().method()==='POST');
 await paidDialog.getByRole('button',{name:'Devolver seleccionadas',exact:true}).click();
 assert.equal((await returned).status(),200);
 await paidDialog.waitFor({state:'hidden'});
 const assignments=await context.request.get('http://127.0.0.1:8033/llaves/asignaciones?ingreso_id='+ingresoId,{headers:authHeaders});
 assert.equal((await assignments.json()).data[0].resolucion,'DEVUELTA');
 assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(screenshots,'navegacion.json'),JSON.stringify({result:'PASS',viewports:['1440x1000','390x844'],keyboard:['F4','Space'],fullFlow:{ingresoId,receipt,paymentWithPendingKey:true,physicalReturn:true},consoleErrors:errors,requests:requests.filter(u=>u.includes('/llaves/'))},null,2));
 console.log('PASS: ajustes, búsqueda, selección, F4, teclado y adaptación móvil; sin errores JS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
