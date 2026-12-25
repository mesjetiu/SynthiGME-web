// Lo que se mira en cualquier navegador (probar.mjs y otros.mjs)
export async function probar({ page, espera, parada, errores, toca, conDedo }) {
  let mal = 0;
  const bien = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${ok ? '' : detalle}`); };
  /** Los selectores de un sitio, con el punto de cada posición: el centro de su rótulo o, en los que no llevan, su cifra. */
  const selectores = (raiz) => page.evaluate((raiz) => [...document.querySelectorAll(`${raiz} .knob, ${raiz} .rotary-switch`)].flatMap((el, i) => {
    const zonas = [...el.querySelectorAll('.zona-de-rotulo')];
    const cifras = { voltsCh1: [195, 12], voltsCh2: [195, 12], timebase: [232.5, 18] }[el.closest('[data-knob]')?.dataset.knob];
    if ((!zonas.length && !cifras) || el.closest('.pip-panel-preview')) return [];
    const r = el.getBoundingClientRect(), c = [r.x + r.width / 2, r.y + r.height / 2], e = r.width / el.offsetWidth;
    el.dataset.prueba = `${raiz}${i}`;
    const puntos = cifras
      ? Array.from({ length: cifras[1] }, (_, k) => { const a = (cifras[0] + k * 15 * (cifras[1] === 12 ? 2 : 1)) * Math.PI / 180; return [k, c[0] + 26 * e * Math.sin(a), c[1] - 26 * e * Math.cos(a)]; })
      : zonas.map(z => { const b = z.getBoundingClientRect(); return [z.dataset.posicion, b.x + b.width / 2, b.y + b.height / 2]; });
    // En una ventana pequeña, el borde de cambiarla de tamaño se queda con lo que tiene debajo
    const tocables = puntos.filter(([, x, y]) => !document.elementFromPoint(x, y)?.closest('.pip-resize-edge'));
    return [{ marca: el.dataset.prueba, nombre: el.getAttribute('aria-label') || el.closest('[data-knob]')?.dataset.knob, puntos: tocables }];
  }), raiz);
  const valor = (marca) => page.evaluate((m) => { const el = document.querySelector(`[data-prueba="${m}"]`); return el.dataset.state ?? el.getAttribute('aria-valuenow'); }, marca);

  async function recorrer(donde, raiz, { aLaPrimera }) {
    const lista = await selectores(raiz);
    bien(`${donde}: hay selectores`, lista.length > 0);
    for (const { marca, nombre, puntos } of lista) {
      const vistos = puntos.filter(([, x, y]) => x > 2 && y > 2 && x < page.viewportSize().width - 2 && y < page.viewportSize().height - 2);
      const fallos = [];
      if (!aLaPrimera && vistos.length) {
        const antes = await valor(marca);
        const otro = vistos.find(([p]) => String(p) !== antes);
        await toca(otro.slice(1)); await espera(120);
        // El Retrigger no se enciende: obedece ya al primero
        if (!isNaN(antes) && await valor(marca) !== antes) fallos.push('el primer toque ya gira');
      }
      for (const [p, x, y] of [...vistos].reverse()) {
        await toca([x, y]); await espera(!conDedo ? 30 : 120);
        const v = await valor(marca);
        if (String(Number(p) || p) !== String(Number(v) || v)) fallos.push(`${p}→${v}`);
      }
      bien(`${donde}: ${nombre} (${vistos.length} de ${puntos.length})`, vistos.length === puntos.length && !fallos.length, fallos.join(' '));
      if (conDedo) await espera(900);   // que dos toques seguidos no sean uno doble
    }
  }
  /** Los demás mandos del panel siguen tocándose enteros: su centro y su borde. */
  const tapados = (raiz) => page.evaluate((raiz) => {
    const malos = [];
    for (const el of document.querySelectorAll(`${raiz} .knob, ${raiz} button, ${raiz} [role="button"], ${raiz} .gould-slider`)) {
      const r = el.getBoundingClientRect();
      for (const [dx, dy] of [[0, 0], [.46, 0], [-.46, 0], [0, .46], [0, -.46]]) {
        const z = document.elementFromPoint(r.x + r.width * (.5 + dx), r.y + r.height * (.5 + dy))?.closest('.zona-de-rotulo');
        if (z && !el.contains(z)) malos.push(el.getAttribute('aria-label') || el.className);
      }
    }
    return malos;
  }, raiz);
  const bloquear = (panLocked) => page.evaluate(async (c) => {
    // En la web compilada no hay módulos sueltos
    try { (await import('/assets/js/navigation/bloqueoVista.js')).bloquearVista(c); } catch { window.__synthNavLocks.panLocked = c.panLocked; }
  }, { panLocked, zoomLocked: false });
  const irA = async (id) => { await page.evaluate((id) => window.__synthAnimateToPanel(id, 300), id); await espera(1200); await parada(); await espera(300); };

  for (const id of ['panel-1', 'panel-2', 'panel-4']) {
    await bloquear(false); await irA(id);
    await recorrer(`vista, ${id}`, `#${id}`, { aLaPrimera: !conDedo });
    const t = await tapados(`#${id}`); bien(`${id}: ningún rótulo tapa a otro mando`, !t.length, t.join(', '));
    if (conDedo) { await espera(5200); await bloquear(true); await recorrer(`sin desplazar, ${id}`, `#${id}`, { aLaPrimera: true }); }
  }
  await bloquear(false);
  if (!conDedo) {
    await irA('panel-1');
    const [{ marca, puntos }] = await selectores('#panel-1');
    const [a, b] = [puntos[0], puntos.at(-1)];
    await toca(a.slice(1)); await page.mouse.click(b[1], b[2], { button: 'right' }); await espera(300);
    bien('el botón derecho en un rótulo no gira', await valor(marca) === String(a[0]), await valor(marca));
    bien('y abre el menú del mando', await page.evaluate(() => [...document.querySelectorAll('[class*="context-menu"]')].some(m => m.getBoundingClientRect().width)));
    await page.keyboard.press('Escape'); await espera(200);
    const c = await page.evaluate((m) => { const r = document.querySelector(`[data-prueba="${m}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * .3]; }, marca);
    await page.mouse.click(...c, { button: 'right' }); await espera(300);
    bien('ni en el disco', await valor(marca) === String(a[0]), await valor(marca));
    await page.keyboard.press('Escape'); await page.mouse.click(5, 5); await espera(300);
  }
  const conVentana = await page.evaluate(async () => { try { (await import('/assets/js/ui/pipManager.js')).openPip('panel-1'); return true; } catch { return false; } });
  await espera(1500);
  if (conVentana) await recorrer('ventana, panel-1', '.pip-container', { aLaPrimera: true });
  else console.log('---- compilada: sin mirar la ventana');
  const suyos = errores.filter(e => !/404|ServiceWorker/.test(e));
  bien('sin errores', !suyos.length, suyos.slice(0, 3).join('\n').slice(0, 500));
  console.log(mal ? `${mal} MAL` : 'TODO BIEN');
  return mal;
}
