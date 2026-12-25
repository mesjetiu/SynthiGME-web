// Una sesión larga en un navegador de verdad: se toca sin parar mientras se graba, se guarda, se vuelve a abrir en otra
// página y se reproduce. Quién ha hecho qué y cuándo lo apunta el guion por su lado, con el reloj de la página, y al
// reproducir mira cuándo llega cada cosa al Synthi: la diferencia es lo que se desvía.
// Uso: WEB=http://127.0.0.1:8123/ node design/sesion/diez_minutos.mjs <carpeta> [minutos: 10] [minutos sin grabar: 1]
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const [carpeta, minutos = 10, sinGrabar = 1] = process.argv.slice(2);
const DURA = minutos * 60000;
const navegador = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES', acceptDownloads: true, serviceWorkers: 'block' });
await contexto.addInitScript(() => { try { localStorage.setItem('synthigme-encender-al-abrir', 'true'); } catch { /* sin almacén */ } });
const fallos = [];
const dormir = (ms) => new Promise(r => setTimeout(r, ms));

async function abrir() {
  const p = await contexto.newPage();
  p.on('pageerror', e => fallos.push(`error en la página: ${e.message}`));
  p.on('crash', () => fallos.push('la página se ha caído'));
  await p.goto(process.env.WEB, { waitUntil: 'load' });
  await p.waitForFunction(() => window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)'), null, { timeout: 90000 }).catch(() => {});
  await dormir(3000);
  const no = p.locator('.confirm-dialog__btn--cancel');
  if (await no.isVisible().catch(() => false)) await no.click();
  const cdp = await contexto.newCDPSession(p);
  /** Memoria de JavaScript después de limpiar (MB), y nodos del documento. */
  const memoria = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    const { nodes } = await cdp.send('Memory.getDOMCounters');
    return { mb: +(usedSize / 1048576).toFixed(2), nodos: nodes };
  };
  await p.evaluate(() => {
    const app = window._synthApp;
    const uis = app._oscillatorUIs;
    window.__marca = uis['panel3-osc-4'].knobs[2];
    /** Toca durante `ms`: dos mandos arrastrándose sin parar, teclas, pines y, cada cinco segundos, una marca que no se repite. */
    window.__toca = (ms) => new Promise((acabar) => {
      const knobs = uis['panel3-osc-3'].knobs;
      const hecho = [];
      const cero = performance.now();
      const ctx = app.engine.audioCtx;
      const a = (tipo, valor) => hecho.push([performance.now(), tipo, valor, ctx?.currentTime ?? 0]);
      let tecla = -1; let marca = 0; let pin = 0; let baja = null;
      const reloj = setInterval(() => {
        const va = performance.now() - cero;
        if (va >= ms) { clearInterval(reloj); if (baja !== null) suelta(); acabar(hecho); return; }
        knobs[2].setValue(0.5 + 0.4 * Math.sin(va / 700));
        knobs[6].setValue(5 + 2 * Math.sin(va / 1100));
        const k = Math.floor(va / 2000);
        if (k > tecla) { tecla = k; baja = 48 + (k % 24); a('tecla', baja); manda('noteon', baja, 90); }
        else if (baja !== null && va - tecla * 2000 > 300) suelta();
        const m = Math.floor(va / 5000);
        if (m > marca) { marca = m; const v = (m % 1000) / 1000; a('marca', v); window.__marca.setValue(v); }
        const q = Math.floor(va / 7000);
        if (q > pin) { pin = q; app.largeMatrixAudio.ponerPin(91, 36, q % 2 ? 'RED' : null); }
      }, 16);
      const manda = (type, note, velocity) => document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'upper', type, note, velocity, mano: 'midi/x/1' } }));
      function suelta() { const n = baja; baja = null; a('suelta', n); manda('noteoff', n, 0); }
    });
    window.__mira = () => {
      const visto = [];
      const ctx = app.engine.audioCtx;
      const a = (tipo, valor) => visto.push([performance.now(), tipo, valor, ctx?.currentTime ?? 0]);
      app.sesiones.grabadora._pulsados.alSonar((clave, valor) => {
        const n = Number(clave.split('/')[2]);
        if (clave.startsWith('tecla/')) a(valor === null ? 'suelta' : 'tecla', n);
      });
      let antes = window.__marca.getValue();
      setInterval(() => { const v = window.__marca.getValue(); if (v !== antes) { antes = v; a('marca', v); } }, 4);
      window.__visto = visto;
    };
  });
  return { p, memoria };
}
const como = (p) => p.evaluate(() => {
  const app = window._synthApp;
  return JSON.stringify([app._oscillatorUIs['panel3-osc-3'].knobs.map(k => Math.round(k.getValue() * 1e4) / 1e4), app.largeMatrixAudio.pinesPuestos()]);
});
/** Mide la memoria cada minuto mientras `que` no acabe. */
async function midiendo(memoria, que) {
  const medidas = [await memoria()];
  let sigue = true;
  const fin = que.finally(() => { sigue = false; });
  const t = Date.now();
  while (sigue) {
    await Promise.race([fin, dormir(medidas.length * 60000 - (Date.now() - t))]);
    if (sigue) medidas.push(await memoria());
  }
  medidas.push(await memoria());
  return [await fin, medidas];
}

const r = { minutos: +minutos };
let { p, memoria } = await abrir();
[, r.memoriaSinGrabar] = await midiendo(memoria, p.evaluate((ms) => window.__toca(ms).then(() => null), sinGrabar * 60000));
await p.evaluate(() => { document.dispatchEvent(new CustomEvent('sesion:grabar')); });
await p.waitForFunction(() => window._synthApp.sesiones.grabadora.grabando);
const cero = await p.evaluate(() => window._synthApp.sesiones.grabadora._cero);
let hecho;
[hecho, r.memoriaGrabando] = await midiendo(memoria, p.evaluate((ms) => window.__toca(ms), DURA));
await p.evaluate(() => { document.dispatchEvent(new CustomEvent('sesion:grabar')); });
await dormir(500);
const antes = await como(p);
const [descarga] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { document.dispatchEvent(new CustomEvent('sesion:guardar')); })]);
const fichero = `${carpeta}/larga.sesion.json`;
await descarga.saveAs(fichero);
await p.close();
const { eventos, duracion, claves } = JSON.parse(readFileSync(fichero, 'utf8'));
Object.assign(r, { eventos: eventos.length, claves: claves.length, duracion, bytes: readFileSync(fichero).length });
console.log(JSON.stringify(r));

({ p, memoria } = await abrir());
const [elegir] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { document.dispatchEvent(new CustomEvent('sesion:abrir')); })]);
r.memoriaAntesDeAbrir = await memoria();
await elegir.setFiles(fichero);
await p.waitForFunction(() => window._synthApp.sesiones.estado.hay);
await p.evaluate(() => { window.__mira(); document.dispatchEvent(new CustomEvent('sesion:tocar')); });
const t0 = await p.waitForFunction(() => { const x = window._synthApp.sesiones.reproductor; return x.estado === 'sonando' && !x.poniendo && x._i > 0 ? x._cero : 0; }).then(h => h.jsonValue());
[, r.memoriaReproduciendo] = await midiendo(memoria, p.waitForFunction(() => window._synthApp.sesiones.estado.estado === 'parado', null, { timeout: DURA + 60000, polling: 500 }));
if (await como(p) !== antes) fallos.push(`no queda igual: ${antes} / ${await como(p)}`);
const visto = await p.evaluate(() => window.__visto);
writeFileSync(`${carpeta}/larga-medidas.json`, JSON.stringify({ r, cero, t0, hecho, visto }));

for (const tipo of ['tecla', 'suelta', 'marca']) {
  const h = hecho.filter(x => x[1] === tipo);
  const v = visto.filter(x => x[1] === tipo && !(tipo === 'marca' && x[2] !== h[0]?.[2] && x[0] < t0 + 1000));
  if (h.length !== v.length || h.some((x, i) => Math.abs(x[2] - v[i][2]) > 1e-3)) { fallos.push(`${tipo}: ${h.length} hechas y ${v.length} vistas`); continue; }
  const tarde = h.map((x, i) => (v[i][0] - t0) - (x[0] - cero));
  const orden = [...tarde].sort((a, b) => a - b);
  const medio = (l) => +(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1);
  const quinto = Math.max(1, Math.floor(h.length / 5));
  // La recta que mejor pasa por todas: cuánto se separa por minuto
  const x = h.map(e => (e[0] - cero) / 60000); const mx = medio(x); const my = medio(tarde);
  const porMinuto = x.reduce((s, e, i) => s + (e - mx) * (tarde[i] - my), 0) / x.reduce((s, e) => s + (e - mx) ** 2, 0);
  r[tipo] = { cuantas: h.length, medio: medio(tarde), mediana: +orden[h.length >> 1].toFixed(1), p95: +orden[Math.floor(h.length * 0.95)].toFixed(1), peor: +orden.at(-1).toFixed(1), menor: +orden[0].toFixed(1),
    primerQuinto: medio(tarde.slice(0, quinto)), ultimoQuinto: medio(tarde.slice(-quinto)), msPorMinuto: +porMinuto.toFixed(2),
    // Lo que se separa el reloj del sonido del de la página, de la primera a la última
    sonido: [h, v].map(l => +(((l.at(-1)[3] - l[0][3]) * 1000) - (l.at(-1)[0] - l[0][0])).toFixed(1)) };
  // Un desvío que se acumula sube también lo que menos tarda; los picos de una máquina ocupada mueven la recta y la media, y eso no.
  // Las marcas no cuentan: se graban con la muestra, hasta 33 ms después
  const suelo = [...Array(Math.ceil(minutos))].map((_, m) => Math.min(...tarde.filter((_, i) => Math.floor(x[i]) === m)));
  r[tipo].sueloPorMinuto = suelo.map(s => +s.toFixed(1));
  if (tipo !== 'marca' && suelo.some(s => Math.abs(s) > 5)) fallos.push(`${tipo}: se va desviando: ${suelo.map(s => s.toFixed(1)).join(' ')}`);
}
console.log(JSON.stringify(r, null, 1));
for (const f of fallos) console.error('✗', f);
console.log(fallos.length ? 'MAL' : 'bien');
await navegador.close();
process.exit(fallos.length ? 1 : 0);
