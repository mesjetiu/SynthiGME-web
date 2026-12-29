#!/usr/bin/env node
// Los huecos al abrir un sonido: cuánto tarda cada colchón de sonido en calcularse, desde que se pide el sonido hasta seis segundos después.
//   FRENO=3.6 node design/coste/abriendo.mjs <web> <sonido,sonido…> [colchón en ms=100] [veces=1]
//   Los abre seguidos en la misma página: el primero, con el Synthi recién encendido; los demás, con el anterior puesto. Repetir uno en la lista dice
//   si lo que cuesta es la primera vez o es siempre.    veces: páginas nuevas · PANTALLA=4 frena también lo que no es sonido
//   ANTES='<código>'   se ejecuta en la página ya encendida, antes del primero: para probar qué pasa si algo se prepara o se quita
//                      ANTES=@<fichero>, lo lee de ahí. Lo que deje en window.__antes, se dice
//   APAGADO=1          con el Synthi apagado, como se abre de fábrica: la llave la gira ANTES=@design/coste/girar.js, y calienta entonces. Sin esto se abre
//                      encendido, calienta solo al abrir (utils/calentar.js) y se espera a que acabe
//   SIN_CALENTAR=1     con APAGADO y girar.js: gira la llave y lo corta antes de que empiece, para medir en frío la misma web
//   CRONO=<fichero>    además, cronometra por dentro lo que tarda en crearse y en calcularse cada módulo (cronometro.mjs); se lee con primeras.mjs
//   JS='--always-sparkplug …'   le da esas banderas al motor de JavaScript del navegador
//   DESPEJA=1          los demás hilos del navegador, fuera del núcleo del sonido: sin esto, los que pintan le quitan el sitio (LEEME)
//   sonido:<s>         en la lista, además lo deja puesto esos segundos, sin tocar nada, y cuenta aparte sus huecos y el peor colchón (240 como mucho, o se llena la cuenta)
//                      Dice también cuántas veces más despacio va: el mismo FRENO aprieta menos con un colchón corto, y para comparar colchones hay que igualar eso
//   OYE=1              dice cuándo cae cada hueco, a cuánto está entonces el volumen general y si se pierde sonido (oye.mjs) · OYE=<fichero> lo guarda además
//   BLOQUES=1          además, los bloques más caros de cada apertura · CHROMIUM=<ruta> como en huecos.mjs
// Un sonido que va sobrado calcula cada colchón en la mitad de lo que dura (50 %). Pasado el 100 va tarde; hueco no siempre hay, que el
// navegador guarda algo más de un colchón: los que cuenta él van al principio de cada línea.
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos } from './aplicacion.mjs';
import { VIGIA, calentado } from './calor.mjs';
import { apartar, dentroDeUnGrupo, frenar, marchas } from './freno.mjs';
import { ANTES_DE_LA_PAGINA, CABECERAS, cronometrar } from './cronometro.mjs';
import { colchones, contar, escuchar } from './oye.mjs';

const { FRENO, APAGADO, PANTALLA, BLOQUES, CRONO, OYE, JS, SIN_CALENTAR, NUCLEO = '5' } = process.env;
const ANTES = process.env.ANTES?.replace(/^@(.+)$/, (_, f) => readFileSync(f, 'utf8'));
const [web = '../../src', cuales = 'ritmo,secuencia,viento,ritmo,secuencia,viento', ms = '100', veces = '1'] = process.argv.slice(2);
if (SIN_CALENTAR && !(APAGADO && /girar\.js/.test(process.env.ANTES))) { console.error('SIN_CALENTAR es para APAGADO=1 y ANTES=@design/coste/girar.js: encendido, calienta al abrir'); process.exit(2); }
const espera = (t) => new Promise(r => setTimeout(r, t)), grupo = FRENO && dentroDeUnGrupo();
const cache = `${homedir()}/.cache/ms-playwright`;
const ejecutable = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const lanzar = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath: ejecutable, ignoreDefaultArgs: ['--mute-audio'], args: [...(o.args ?? []), ...(JS ? [`--js-flags=${JS}`] : []), '--headless=new', '--enable-blink-features=AudioContextPlaybackStats'] });

/** Lo que trabajan los demás, en ns, como en huecos.mjs: con compañía la medida no vale. */
const otros = () => { const [, u, n, s, , , i, b] = readFileSync('/proc/stat', 'utf8').split('\n')[0].split(/\s+/).map(Number); return (u + n + s + i + b) * 1e7 - [...hilos().values()].reduce((s, h) => s + h.ns, 0); };

/** Un worklet que solo apunta a qué hora le toca cada bloque, y lo da cuando se le pide. */
const APUNTA = `registerProcessor('apunta', class extends AudioWorkletProcessor {
  constructor() { super(); this.d = new Float64Array(200000); this.n = 0; this.port.onmessage = () => { this.port.postMessage(this.d.slice(0, this.n)); this.n = 0; }; }
  process() { if (this.n < this.d.length) { this.d[this.n++] = currentFrame / 128; this.d[this.n++] = Date.now(); } return true; } })`;

for (let v = 0; v < +veces; v++) {
  const { page, cerrar } = await abrir({ web, almacen: { 'synthigme-latency-mode': String(ms / 1000), ...(APAGADO && { 'synthigme-encender-al-abrir': 'false' }) }, antes: { content: `${VIGIA}${CRONO ? ANTES_DE_LA_PAGINA : ''}` }, ...(CRONO && { cabeceras: CABECERAS }) });
  let quitar;
  try {
    console.log(APAGADO ? 'calor: abierto apagado, no calienta hasta que se gire la llave' : await calentado(page));
    const [porTanda, kHz] = await page.evaluate(async (apunta) => {
      const app = window._synthApp; await app.ensureAudio(); const c = app.engine.audioCtx; await c.resume(); await app.engine.ensureWorkletReady();
      await c.audioWorklet.addModule(URL.createObjectURL(new Blob([apunta], { type: 'text/javascript' })));
      const n = window.__apunta = new AudioWorkletNode(c, 'apunta', { numberOfInputs: 0 }); n.connect(c.destination);
      document.addEventListener('synth:patchPuesto', () => { window.__puesto = Date.now(); });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__larga = Math.max(window.__larga ?? 0, e.duration); }).observe({ type: 'longtask' });
      return [Math.round(c.baseLatency * c.sampleRate / 128), c.sampleRate / 1000];
    }, APUNTA);
    const oye = OYE && await escuchar(page);
    const crono = CRONO && await cronometrar(page);
    const hilo = [...hilos()].filter(([, h]) => /Realtime Audio/.test(h.nombre)).sort((a, b) => b[1].ns - a[1].ns)[0];
    if (process.env.DESPEJA) apartar([...hilos()].filter(([, h]) => h.nombre !== 'node').map(([k]) => k.split('/')[0]), +NUCLEO);
    if (grupo) quitar = frenar(grupo, [hilo[0].split('/')[1]], { ...marchas(FRENO), nucleo: +NUCLEO });
    if (PANTALLA) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +PANTALLA });
    await espera(3000);
    if (ANTES) { await page.evaluate(`(async () => { const app = window._synthApp, c = app.engine.audioCtx; globalThis.SIN_CALENTAR = ${!!SIN_CALENTAR}; ${ANTES} })()`); await espera(3000); console.log(await page.evaluate(() => window.__antes) ?? ''); }
    const recoge = () => page.evaluate(() => new Promise(r => { window.__apunta.port.onmessage = (e) => r([...e.data]); window.__apunta.port.postMessage(0); }));
    await recoge(); if (CRONO) writeFileSync(`${CRONO}-${v}-antes.json`, JSON.stringify({ pedido: 0, l: await crono() }));
    for (const [id, dejarlo = 0] of cuales.split(',').map(x => x.split(':'))) {
      const huecos = () => page.evaluate(() => { const s = window._synthApp.engine.audioCtx.playbackStats; return [s?.underrunEvents, s?.underrunDuration * 1000]; });
      await oye?.(); await espera(1000);
      const h = await huecos(), ajeno = otros(), desde = process.hrtime.bigint();
      const pedido = await page.evaluate((id) => { window.__larga = 0; const t = Date.now(); document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); return t; }, id);
      await espera(6000);
      const compañia = 100 * (otros() - ajeno) / Number(process.hrtime.bigint() - desde);
      const d = await recoge(), z = await huecos(), { puesto, larga } = await page.evaluate(() => ({ puesto: window.__puesto, larga: window.__larga }));
      const b = []; for (let i = 0; i < d.length; i += 2) b.push([d[i], d[i + 1]]);
      // Dónde empieza cada tanda: donde, casi siempre, el hilo ha estado esperando
      const esperas = new Array(porTanda).fill(0);
      for (let i = 1; i < b.length; i++) esperas[b[i][0] % porTanda] += b[i][1] - b[i - 1][1] > 0.15 * ms ? 1 : 0;
      const cero = esperas.indexOf(Math.max(...esperas)), tandas = [];
      for (let i = b.findIndex(x => x[0] % porTanda === cero); i + porTanda <= b.length; i += porTanda) {
        const q = b.slice(i, i + porTanda); tandas.push({ t: q[0][1] - pedido, dura: 100 * (q.at(-1)[1] - q[0][1]) * porTanda / (porTanda - 1) / (porTanda * 128 / kHz), q });
      }
      const tras = tandas.filter(x => x.t + 100 > 0), normal = tras.slice(-30).map(x => x.dura).sort((x, y) => x - y)[15];
      console.log(`${id.padEnd(10)} ${String(z[0] - h[0]).padStart(3)} huecos (${(z[1] - h[1]).toFixed(0)} ms) · tandas de ${(porTanda * 128 / kHz).toFixed(0)} ms, en %: ${tras.slice(0, 14).map(x => x.dura.toFixed(0).padStart(3)).join(' ')} … normal ${normal?.toFixed(0)}, de más de 100: ${tras.filter(x => x.dura > 100).map(x => `${x.t} ms`).slice(0, 8).join(', ') || 'ninguna'} · puesto a los ${puesto - pedido} ms, pantalla parada ${larga.toFixed(0)} · compañía ${compañia.toFixed(0)}`);
      if (oye) {
        const o = await oye(), t = colchones(o, { pedido, porTanda, cero, D: porTanda * 128 / kHz }); console.log(contar(t, z[0] - h[0]));
        if (OYE !== '1') appendFileSync(OYE, JSON.stringify({ id, pedido, contados: z[0] - h[0], ms, t: t.map(({ q, ...x }) => x) }) + '\n');
      }
      if (CRONO) { const l = await crono(); writeFileSync(`${CRONO}-${v}-${id}-${pedido}.json`, JSON.stringify({ pedido, porTanda, cero, ms, l })); }
      if (+dejarlo) {
        await recoge();
        const h = await huecos(), ajeno = otros(), { ns: g, cola } = hilos().get(hilo[0]), desde = process.hrtime.bigint();
        await espera(1000 * dejarlo);
        const fin = hilos().get(hilo[0]), gasta = 100 * (fin.ns - g) / Number(process.hrtime.bigint() - desde), enCola = 1 + (fin.cola - cola) / (fin.ns - g);
        const z = await huecos(), compañia = 100 * (otros() - ajeno) / Number(process.hrtime.bigint() - desde), d = await recoge(), t = [];
        // La misma cuenta que al abrir: del primer bloque de cada tanda al último
        while (d.length && d[0] % porTanda !== cero) d.splice(0, 2);
        for (let i = 0; i + 2 * porTanda <= d.length; i += 2 * porTanda) t.push(100 * (d[i + 2 * porTanda - 1] - d[i + 1]) * porTanda / (porTanda - 1) / (porTanda * 128 / kHz));
        t.sort((x, y) => x - y);
        console.log(`  puesto ${id.padEnd(10)} ${z[0] - h[0]} huecos (${(z[1] - h[1]).toFixed(0)} ms) en ${dejarlo} s · ${t.length} tandas: normal ${t[t.length >> 1].toFixed(0)} (gasta ${gasta.toFixed(1)}: ${(t[t.length >> 1] / gasta).toFixed(1)} veces más despacio; por la cola, ${enCola.toFixed(1)}), el 1 % pasa de ${t[Math.floor(t.length * 0.99)].toFixed(0)}, la peor ${t.at(-1).toFixed(0)}, de más de 100: ${t.filter(x => x > 100).length} · compañía ${compañia.toFixed(0)}`);
      }
      if (BLOQUES) { const caros = b.slice(1).map((x, i) => [x[1] - b[i][1], x[1] - pedido, x[0] % porTanda === cero]).filter(x => !x[2] && x[1] > 0).sort((x, y) => y[0] - x[0]).slice(0, 8); console.log('           bloques más caros: ' + caros.map(x => `${x[0]} ms (a los ${x[1]})`).join(', ')); }
    }
  } finally { quitar?.(); await cerrar(); }
  console.log('');
}
process.exit(0);
