#!/usr/bin/env node
// Lo que cuesta «lo que hacen los cables» (ui/rotuloConCables.js), y a qué hilo: la misma página con cada mitad puesta y quitada, por turnos, con «Viento» sonando.
//   node design/rotulos/cables_variantes.mjs [vueltas=6] [segundos=6]      en Chromium: CPU de cada hilo y fotogramas
//        WEB=<carpeta con otra versión, para alternarla>   FRENO=<veces, el hilo de la página>   NUCLEOS=<los que se le dejan, «0,1»>   CASOS='sin worklet pagina todo'
// Los casos (las funciones de la página se exportan, para medir lo mismo en otro sitio):
//   sin      el rótulo con su dibujo, y lo de los cables apagado en Ajustes
//   worklet  eso mismo, pero el worklet cuenta y avisa; nadie lo pinta
//   pagina   se pinta lo que el worklet contó un rato antes, a su mismo ritmo; el worklet no cuenta nada
//   todo     como sale de fábrica
// Aquí el procesador no es el de un móvil: dice a qué hilo mirar, no si se corta; y el Chromium de Playwright puede no dar la cuenta de huecos.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// ── En la página ────────────────────────────────────────────────────────────

/** «Viento», delante de los filtros, y apuntado lo que cuenta el worklet en 10 s. */
export const PREPARAR = async () => {
  const quieto = (ms) => new Promise(r => setTimeout(r, ms)), app = window._synthApp;
  const { abrir } = await import(new URL('assets/js/sonidos/index.js', location.href).href);
  await abrir(app, 'viento'); document.querySelector('.invitacion__cerrar')?.click();
  await app.ensureAudio?.(); await app.engine.audioCtx.resume();
  window.__synthAnimateToPanel('panel-1'); await quieto(5000);
  const m = app._panel1FilterUIs['flp1-module'].knobs.frequency, { mirilla } = m.cables, apuntado = [];
  const de = performance.now();
  mirilla.mirar(() => apuntado.push({ a: performance.now() - de, lo: mirilla.lo })); await quieto(10000); mirilla.dejar();
  // El mismo ritmo y los mismos valores, sin nadie en el hilo del sonido
  const falsa = { lo: null, mirar(avisa) { let i = 0, t0 = performance.now(); clearInterval(this.va); this.va = setInterval(() => {
    const t = performance.now() - t0; let hay = false;
    while (i < apuntado.length && apuntado[i].a <= t) { this.lo = apuntado[i++].lo; hay = true; avisa(); }
    if (!hay && i >= apuntado.length) { i = 0; t0 = performance.now(); }
  }, 8); }, dejar() { clearInterval(this.va); this.lo = null; } };
  window.__cables = { m, suyos: m.cables, falsa, de0: m.getValue() };
  const pedir = window.requestAnimationFrame.bind(window); window.__f = { n: 0, ms: new Map() };
  window.requestAnimationFrame = (f) => pedir((t) => { const a = performance.now(); f(t); __f.ms.set(t, (__f.ms.get(t) ?? 0) + performance.now() - a); });
  const k = m.rootEl.getBoundingClientRect();
  return { avisos: apuntado.length / 10, mando: Math.round(k.width), ve: k.top > 0 && k.bottom < innerHeight && k.left > 0 && k.right < innerWidth };
};
/** Se pone el caso y se deja asentar. */
export const PONER = async (caso) => {
  const { m, suyos, falsa } = window.__cables;
  m._hideTooltip(); suyos.mirilla.dejar(); falsa.dejar();
  localStorage.setItem('synthigme-tooltip-cables', String(caso === 'pagina' || caso === 'todo'));
  m.cables = caso === 'pagina' ? { ...suyos, mirilla: falsa } : suyos;
  await new Promise(r => setTimeout(r, 400));
  m._showTooltip();
  if (caso === 'worklet') suyos.mirilla.mirar(() => {});
  await new Promise(r => setTimeout(r, 800));
};
/** Un rato quieto o girando el mando en cada fotograma. Quieto no pide fotogramas: cuenta los que haya. `cadencia`, los fotogramas por segundo al paso más corriente, sin los tropiezos. */
export const RATO = async (gira, ms) => {
  const { m } = window.__cables, c = window._synthApp.engine.audioCtx, p = c.playbackStats;
  const cuenta = () => ({ h: p?.underrunEvents ?? null, d: p?.underrunDuration ?? null, r: c.currentTime, t: performance.now() });
  const o = (l) => l.sort((x, y) => x - y), a = cuenta(), dib = new Set(), cada = []; window.__f.ms.clear();
  const mira = () => { const g = document.querySelector('.knob-tooltip.is-visible .de-verdad'); if (g) dib.add(g.innerHTML); };
  if (gira) for (let i = 0, antes = 0; performance.now() < a.t + ms; i++) {
    const t = await new Promise(requestAnimationFrame); if (antes) cada.push(t - antes); antes = t;
    m.value = m.min + (m.max - m.min) * (0.5 + 0.2 * Math.sin(i / 20)); m._updateVisualFast(); m._updateTooltip(); mira();
  } else { const ojo = setInterval(mira, 50); await new Promise(r => setTimeout(r, ms)); clearInterval(ojo); }
  const b = cuenta(), f = o([...window.__f.ms.values()]); o(cada);
  const s = (b.t - a.t) / 1000;
  return { huecos: b.h === null ? null : b.h - a.h, mudo: b.d === null ? null : Math.round(1000 * (b.d - a.d)), reloj: +(100 * (b.r - a.r) / s).toFixed(1), fps: +((gira ? cada.length : f.length) / s).toFixed(1), cadencia: gira ? +(1000 / cada[cada.length >> 1]).toFixed(1) : null,
    fotograma: +(f[f.length >> 1] ?? 0).toFixed(2), p95: +(f[Math.floor(f.length * .95)] ?? 0).toFixed(2), dibujos: dib.size, tapada: !!window.__tapada || document.hidden };
};
export const SOLTAR = () => { const { m, suyos, falsa, de0 } = window.__cables; m._hideTooltip(); falsa.dejar(); m.cables = suyos; m.setValue(de0); };

// ── Aquí ────────────────────────────────────────────────────────────────────

export const mediana = (l) => { const o = [...l].sort((a, b) => a - b), n = o.length; return n ? (o[(n - 1) >> 1] + o[n >> 1]) / 2 : NaN; };

/** Los ms de procesador que lleva gastados cada hilo del navegador, hijos de este guion. */
function hilos() {
  const padre = new Map(), leer = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
  for (const p of readdirSync('/proc')) if (/^\d+$/.test(p)) padre.set(+p, +leer(`/proc/${p}/stat`).split(') ').at(-1).split(' ')[1]);
  const mio = (p) => { for (; p > 1; p = padre.get(p)) if (p === process.pid) return true; return false; };
  const gasto = {};
  for (const p of padre.keys()) {
    if (p === process.pid || !mio(p)) continue;
    const tipo = /--type=([\w-]+)/.exec(leer(`/proc/${p}/cmdline`))?.[1] ?? 'navegador';
    let ts = []; try { ts = readdirSync(`/proc/${p}/task`); } catch {}
    for (const t of ts) {
      const nombre = leer(`/proc/${p}/task/${t}/comm`).trim(), ms = +leer(`/proc/${p}/task/${t}/schedstat`).split(' ')[0] / 1e6;
      const de = tipo === 'renderer' ? (+t === p ? 'página' : /AudioW/.test(nombre) ? 'sonido' : /Compositor/.test(nombre) ? 'compositor' : 'resto de la página') : tipo === 'gpu-process' ? 'pintar (GPU)' : 'resto';
      gasto[de] = (gasto[de] ?? 0) + (ms || 0);
    }
  }
  return gasto;
}

async function principal([vueltas = 6, segundos = 6]) {
  const { abrir } = await import('../tutoriales/servir.mjs');
  const { WEB, FRENO = 1, NUCLEOS, CASOS = 'sin worklet pagina todo' } = process.env;
  const { page, ctx, errores, cerrar } = await abrir({ web: WEB ?? '../../src', ancho: 360, alto: 708, tactil: true, dpr: 3, args: ['--enable-blink-features=AudioContextPlaybackStats'] });
  const antes = await page.evaluate(PREPARAR); console.log(JSON.stringify(antes));
  if (+FRENO > 1) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +FRENO });
  if (NUCLEOS) for (const p of execFileSync('pgrep', ['-P', String(process.pid)], { encoding: 'utf8' }).trim().split('\n')) atar(p, NUCLEOS);
  const casos = CASOS.split(' '), todo = new Map(casos.flatMap(c => [`${c} quieto`, `${c} girando`].map(k => [k, []])));
  for (let v = 0; v < +vueltas; v++) for (const c of v % 2 ? [...casos].reverse() : casos) {
    await page.evaluate(PONER, c);
    for (const gira of [false, true]) {
      const a = hilos(), t = performance.now(), r = await page.evaluate(`(${RATO})(${gira}, ${1000 * segundos})`), s = (performance.now() - t) / 1000, b = hilos();
      r.hilos = Object.fromEntries(Object.keys(b).map(k => [k, (b[k] - (a[k] ?? 0)) / s]));
      todo.get(`${c} ${gira ? 'girando' : 'quieto'}`).push(r);
    }
  }
  const claves = ['página', 'sonido', 'compositor', 'resto de la página', 'pintar (GPU)', 'resto'];
  console.log(`\nms de procesador por segundo, mediana de ${vueltas} (entre la menor y la mayor)\n${['caso', ...claves, 'fps', 'fotograma', 'huecos', 'dibujos'].join(' | ')}`);
  for (const gira of ['quieto', 'girando']) for (const c of casos) {
    const l = todo.get(`${c} ${gira}`), de = (f) => l.map(f), dicho = (x) => `${mediana(x).toFixed(1)} (${Math.min(...x).toFixed(0)}–${Math.max(...x).toFixed(0)})`;
    console.log([`${c} ${gira}`, ...claves.map(k => dicho(de(r => r.hilos[k] ?? 0))), mediana(de(r => r.fps)), mediana(de(r => r.fotograma)), de(r => r.huecos).join(','), mediana(de(r => r.dibujos))].join(' | '));
  }
  if (errores.length) console.log('errores:', [...new Set(errores)].slice(0, 4).join(' | ').slice(0, 500));
  await cerrar();
}
/** Con todos sus hijos: los hilos que ya están en marcha también. */
function atar(p, nucleos) {
  execFileSync('taskset', ['-acp', nucleos, p], { stdio: 'ignore' });
  let hijos = ''; try { hijos = execFileSync('pgrep', ['-P', p], { encoding: 'utf8' }); } catch {}
  for (const h of hijos.trim().split('\n').filter(Boolean)) atar(h, nucleos);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await principal(process.argv.slice(2));
