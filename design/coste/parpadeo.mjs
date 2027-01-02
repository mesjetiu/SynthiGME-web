// Al empezar a girar y al parar, ¿parpadea un mando? (ui/mandosQueGiran.js, y los del panel 7). Cada fotograma tiene que ser
// uno de los que se conocen de ese mando: quieto en la foto, o pintado aparte, en cada postura. Uno sin mando, con dos o con otro
// brillo no se parece a ninguno. Se lee de dos maneras:
// - el lienzo, nada más pintarse (una microtarea detrás de `clear`, antes de que el navegador se lo lleve);
// - la pantalla, con la película que graba el propio Chromium.
// Y de paso, cuántas veces lo encuentra vacío quien lo lee en un requestAnimationFrame cualquiera.
//   QUE=giran|siete GUARDA=carpeta [VUELTAS=3] [DPR=2] [WEB=../../src] [PUERTO=] node design/coste/parpadeo.mjs ; python3 design/coste/parpadeo.py <carpeta>
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';

const E = process.env, QUE = E.QUE ?? 'giran', K = +(E.DPR ?? 2), C = path.resolve(E.GUARDA), SIETE = QUE === 'siete';
// Los del 7: perillas en grados, faders de 0 a 1
const POSTURAS = [0.1, 0.35, 0.5, 0.8], grados = (p) => Math.round(p * 300 - 150) + 0.5;
rmSync(C, { recursive: true, force: true }); mkdirSync(path.join(C, 'pelicula'), { recursive: true });

const mirilla = () => {
  const M = window.__mira = { cajas: [], pinturas: [], lecturas: 0, vacias: 0, pide: [], grabando: false };
  const limpiar = WebGL2RenderingContext.prototype.clear;
  let pendiente = false;
  M.leer = (gl) => {
    const r = gl.canvas.getBoundingClientRect(), e = gl.canvas.width / r.width;
    return M.cajas.map(({ x, y, width, height }) => {
      const [w, h] = [width, height].map(v => Math.round(v * e)), d = new Uint8Array(w * h * 4);
      gl.readPixels(Math.round((x - r.left) * e), gl.canvas.height - Math.round((y - r.top) * e) - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
      return { w, h, d };
    });
  };
  WebGL2RenderingContext.prototype.clear = function (...a) {
    limpiar.apply(this, a);
    if (this.canvas.width < innerWidth * 0.9 || this.getParameter(this.FRAMEBUFFER_BINDING)) return;
    M.gl = this;
    if (!M.grabando || pendiente) return;
    pendiente = true;
    queueMicrotask(() => { pendiente = false; M.pinturas.push({ t: performance.timeOrigin + performance.now(), sueltos: window.__synthVistaHibrida?.girando?.cuantos().sueltos, v: M.leer(this) }); });
  };
  const paso = () => {
    if (M.grabando && M.gl) {
      const [x] = M.leer(M.gl);
      M.lecturas++;
      if (x.d.every((v, i) => v === (i % 4 === 3 ? 255 : 0))) { M.vacias++; M.vacio ??= x; }
    }
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
};
const parches = { 'instantaneasPaneles.js': (t) => t.replace('if (suyos.length) {', `if (suyos.length) { if (id === 'panel-7') window.__mira?.pide.push(...suyos.map(c => [c.type, c.attributeName, c.oldValue, c.target.nodeType === 1 ? c.target.getAttribute(c.attributeName) : c.target.data, (c.target.nodeType === 1 ? c.target : c.target.parentElement).className].map(v => String(v).slice(0, 90)).join(' | ')));`) };
const { page, ctx, cerrar, errores, parada, espera } = await abrir({ web: E.WEB ?? '../../src', ancho: 1480, alto: 924, dpr: K, antes: mirilla, parches });
try {
  await page.waitForFunction(() => window.__synthVistaHibrida?.girando?.cuantos().lamina, null, { timeout: 90000 }).catch((e) => { if (!SIETE) throw e; });
  // Y las chapas de debajo de cada mando: con ellas es como empiezan a girar
  await page.waitForFunction(() => { const c = window.__synthVistaHibrida.girando?.cuantos(); return !c || c.chapas === undefined || c.chapas === c.mandos; }, null, { timeout: 60000 }).catch(() => console.log('OJO: faltan chapas'));
  await page.addStyleTag({ content: '.luces-escenario, .knob-tooltip, .toast { visibility: hidden !important }' });
  const sitios = await page.evaluate((siete) => {
    const lista = [], van = {};
    const pon = (el, clase, c = el.getBoundingClientRect(), m = 3) => { el.dataset.prueba = lista.length; lista.push({ clase, x: c.left - m, y: c.top - m, width: c.width + 2 * m, height: c.height + 2 * m }); };
    if (siete) {
      const se = (q) => [...document.querySelectorAll(`#panel-7 ${q}`)].filter(e => { const c = e.getBoundingClientRect(); return c.width && c.left > 0 && c.right < innerWidth && c.bottom < innerHeight; });
      const tres = (l) => [l[0], l[l.length >> 1], l.at(-1)];
      tres(se('.output-channel__slider')).forEach((e, i) => pon(e, `fader ${i + 1}`, undefined, 6));
      tres(se('.output-channel-module .knob')).forEach((e, i) => pon(e, `perilla ${i + 1}`, undefined, 5));
    } else for (const el of document.querySelectorAll('[data-gira]')) {
      const clase = `${el.closest('.panel').id} ${[...el.classList].filter(c => !/^(knob|is-|en-)$/.test(c)).join('.')} ${el.offsetWidth}`, c = el.getBoundingClientRect();
      if (van[clase] || c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight) continue;
      van[clase] = 1;
      pon(el, clase);
    }
    window.__mira.cajas = lista;
    window.__ponA = (p, g) => {
      for (const el of document.querySelectorAll('[data-prueba]')) {
        if (el.matches('input')) { el.value = +el.min + (el.max - el.min) * p; el.dispatchEvent(new Event('input', { bubbles: true })); }
        else el.querySelector('.knob-inner, .vernier-rotor').style.transform = `rotate(${g}deg)`;
      }
    };
    return lista;
  }, SIETE);
  writeFileSync(path.join(C, 'sitios.json'), JSON.stringify(sitios));
  const ids = SIETE ? ['panel-7'] : ['panel-1', 'panel-2', 'panel-3', 'panel-4'];
  const poner = (p) => page.evaluate(([a, g]) => window.__ponA(a, g), [p, grados(p)]);
  const sueltos = (n) => SIETE ? espera(300) : page.waitForFunction((k) => { const n = window.__synthVistaHibrida.girando.cuantos().sueltos; return k ? n >= k : !n; }, n, { timeout: 60000 });
  const rehacer = async () => { await page.evaluate((v) => v.forEach(id => window.__synthVistaHibrida.inst.rehacerEsos(id)), ids); await espera(300); await parada(); await espera(300); };
  const pintar = () => page.evaluate(async (v) => { for (const id of v) { document.dispatchEvent(new CustomEvent('synth:luzDeMatriz', { detail: { panel: id } })); await new Promise(r => setTimeout(r, 120)); } }, ids);
  const empezar = () => page.evaluate(() => Object.assign(window.__mira, { pinturas: [], lecturas: 0, vacias: 0, pide: [], grabando: true }));
  const acabar = async (nombre) => {
    const n = await page.evaluate(() => { const M = window.__mira; M.grabando = false; return { n: M.pinturas.length, lecturas: M.lecturas, vacias: M.vacias, pide: M.pide, t: M.pinturas.map(p => [p.t, p.sueltos]) }; });
    // Seguidas e iguales, una sola vez
    for (let i = 0; i < sitios.length; i++) {
      const b = await page.evaluate((i) => {
        const v = window.__mira.pinturas.map(p => p.v[i]), cual = [], van = [];
        for (const { d } of v) { const o = van.at(-1); if (!o || d.some((x, j) => x !== o[j])) van.push(d); cual.push(van.length - 1); }
        const s = new Uint8Array(van.reduce((a, d) => a + d.length, 0));
        van.reduce((a, d) => (s.set(d, a), a + d.length), 0);
        let t = ''; for (let j = 0; j < s.length; j += 32768) t += String.fromCharCode(...s.subarray(j, j + 32768));
        return { w: v[0]?.w, h: v[0]?.h, cual, t: btoa(t) };
      }, i);
      writeFileSync(path.join(C, `${nombre}-${i}.rgba`), Buffer.from(b.t, 'base64'));
      (n.mandos ??= []).push({ w: b.w, h: b.h, cual: b.cual });
    }
    writeFileSync(path.join(C, `${nombre}.json`), JSON.stringify(n));
    return n;
  };

  // Lo conocido: cada postura, aparte y en la foto
  await rehacer();
  for (const p of POSTURAS) {
    for (const d of [0.02, 0.01, 0]) { await poner(p + d); await espera(40); }
    // Quietos 1,5 s vuelven a la foto: se siguen moviendo hasta que han salido todos
    const fuera = () => page.evaluate(() => window.__synthVistaHibrida.girando.cuantos().sueltos);
    for (let i = 0; !SIETE && await fuera() < sitios.length; i++) {
      if (i > 150) throw new Error(`solo ${await fuera()} de ${sitios.length} mandos aparte`);
      await poner(p + 0.01); await espera(150); await poner(p); await espera(150);
    }
    await espera(200);
    await empezar(); await pintar(); await acabar(`sabido-aparte-${p}`);
    writeFileSync(path.join(C, `sabido-aparte-${p}.png`), await page.screenshot());
    await sueltos(0);
    if (SIETE) await rehacer(); else { await parada(); await espera(300); }
    await empezar(); await pintar(); await acabar(`sabido-foto-${p}`);
    writeFileSync(path.join(C, `sabido-foto-${p}.png`), await page.screenshot());
  }

  // La prueba: girar a trompicones por esas posturas, y parar
  const cdp = await ctx.newCDPSession(page);
  let cuadro = 0, vuelta = 0;
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    writeFileSync(path.join(C, 'pelicula', `${vuelta}-${String(cuadro++).padStart(4, '0')}-${Math.round(metadata.timestamp * 1000)}.png`), Buffer.from(data, 'base64'));
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  for (vuelta = 1; vuelta <= +(E.VUELTAS ?? 3); vuelta++) {
    await pintar();
    await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
    await empezar(); await pintar();
    await page.evaluate(async ([ps, gs, v]) => {
      const t0 = performance.now();
      for (let i = 0; performance.now() - t0 < 2500; i++) { const k = (i * v + 1) % ps.length; window.__ponA(ps[k], gs[k]); await new Promise(r => setTimeout(r, 30 + 23 * ((i * 7) % 4))); }
      const k = v % ps.length; window.__ponA(ps[k], gs[k]);
    }, [POSTURAS, POSTURAS.map(grados), vuelta === 2 ? 3 : vuelta]);
    // Unos vuelven a la foto antes de que otros hayan salido: no hay un momento en que vayan todos aparte
    await espera(2500);
    if (SIETE) await rehacer(); else { await sueltos(0); await parada(); }
    await pintar(); await espera(300);
    const n = await acabar(`vuelta-${vuelta}`);
    await cdp.send('Page.stopScreencast');
    console.log(`vuelta ${vuelta}: ${n.n} pinturas; leído en un fotograma cualquiera, vacío ${n.vacias} de ${n.lecturas}; pide foto del 7: ${n.pide.length}`);
    for (const q of new Set(n.pide)) console.log(`   ${q}`);
  }
  const vacio = await page.evaluate(() => { const v = window.__mira.vacio; return v && { w: v.w, h: v.h, suma: v.d.reduce((a, b) => a + b, 0), alfa: v.d[3] }; });
  console.log('el lienzo vacío se lee:', JSON.stringify(vacio));
  for (const e of new Set(errores)) console.log('error:', e.slice(0, 200));
} finally { await cerrar(); }
