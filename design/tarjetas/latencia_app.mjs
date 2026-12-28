#!/usr/bin/env node
// La latencia de la aplicación de escritorio, en un Linux con PipeWire y una tarjeta, en otro ordenador. La aplicación, como en `aplicacion.mjs`, por sus dos puertos.
//   ALLI=… TARJETA=… ABRE=… node latencia_app.mjs <paso> …        los pasos, en orden, separados por espacios:
//     modo:stereo                     por el desplegable de Ajustes
//     abrir[:0.1]                     cerrar, y volver a abrir con ese colchón, elegido en el desplegable de Ajustes
//     tomas                           con los 16: las salidas y las doce entradas, cada una en lo suyo, y las faltas del cruce
//     cerrar                          y dejarla cerrada
//     desfase                         con los 16: las muestras que se llevan las dos tarjetas
//     tarda                           lo que tarda de verdad, y lo que dice
//     prueba[:menu]                   «Buscar la mejor para este aparato»: por Ajustes, o por el menú de la aplicación
//     ritmo[:60]                      un sonido de ejemplo sonando, y los huecos de cada contexto
//     caida                           la prueba, con los 16 y su servidor de sonido muerto a los cinco segundos
//   RELOJ=<reloj.py en aquel ordenador>
import { execFile, execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import WebSocket from 'ws';

const { ALLI, TARJETA, ABRE, RELOJ = '/tmp/f2c2/reloj.py' } = process.env;
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const alli = (orden, opciones) => execFileSync('/bin/sh', ['-c', `${ALLI} "$0"`, orden], { maxBuffer: 1 << 28, ...opciones });
const pw = (orden) => { try { return alli(orden, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return `ERR ${e.stderr}`.trim(); } };
const alliMientras = (orden) => new Promise((si, no) => execFile('/bin/sh', ['-c', `${ALLI} "$0"`, orden], { maxBuffer: 1 << 28 }, (e, o, err) => e ? no(new Error(err)) : si(o.trim())));
let mal = 0, p, app;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };

/** Algo en el proceso principal, por su inspector (`e`: electron). */
async function principal(expresion) {
  const [{ webSocketDebuggerUrl }] = await (await fetch('http://127.0.0.1:9229/json/list', { signal: AbortSignal.timeout(3000) })).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r, m) => { ws.on('open', r); ws.on('error', m); });
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(async () => { const e = process.mainModule.require('electron'); return JSON.stringify([await (${expresion})]); })()`, awaitPromise: true } }));
  const r = await new Promise(f => ws.on('message', m => { const x = JSON.parse(m); if (x.id === 1) f(x.result); }));
  ws.close();
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
  return JSON.parse(r.result.value)[0];
}
const estado = () => p.evaluate(async () => {
  const a = window._synthApp, c = a._multicanal, ctx = a.engine.audioCtx;
  const pide = (n) => new Promise(f => { n.port.onmessage = x => f(x.data); n.port.postMessage('estado'); });
  const de = (x) => x && { frecuencia: x.sampleRate, base: +(x.baseLatency * 1000).toFixed(1), sale: +(x.outputLatency * 1000).toFixed(1), huecos: x.playbackStats?.underrunEvents ?? null, perdido: +(1000 * (x.playbackStats?.underrunDuration ?? 0)).toFixed(1), va: x.state, t: x.currentTime };
  return { guardada: localStorage.getItem('synthigme-latency-mode'), modo: a.audioSettingsModal.outputMode, canales: a.engine.physicalChannels, entradas: !!a._multichannelInputActive, synthi: de(ctx), otro: de(c?.otro),
    cruce: c && await pide(c.entra), leen: c && await Promise.all(c.entradas.map(pide)), avisos: [...document.querySelectorAll('.toast')].map(t => t.textContent.slice(0, 120)) };
});
const errores = [];
async function conecta() {
  for (let i = 0; ; i++) { try { app = await chromium.connectOverCDP('http://127.0.0.1:9222'); p = app.contexts()[0].pages()[0]; if (p) break; } catch (e) { if (i > 40) throw e; } await espera(1000); }
  p.setDefaultTimeout(60000);
  p.on('console', m => m.type() === 'error' && errores.push(m.text().slice(0, 200)));
  p.on('pageerror', e => errores.push(e.message));
  await p.waitForFunction(() => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash'), null, { timeout: 90000 });
  await principal('(e.dialog.showMessageBox = async () => ({ response: 0 }), 1)');
  await espera(3000);
  // Con la llave ya girada, y sin la nota de la primera visita ni la pregunta por la última sesión
  if (await p.evaluate(() => { const g = { 'telemetry-enabled': 'false', 'encender-al-abrir': 'true', 'invitacion-vista': 'true', 'restore-on-start': 'false' }, falta = Object.keys(g).some(k => localStorage.getItem(`synthigme-${k}`) !== g[k]); for (const k in g) localStorage.setItem(`synthigme-${k}`, g[k]); return falta; })) {
    await p.reload();
    await p.waitForFunction(() => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash'), null, { timeout: 90000 });
    await espera(3000);
  }
  await p.mouse.click(720, 3);
  await p.evaluate(() => { window._synthApp.ensureAudio(); });
  await p.waitForFunction(() => window._synthApp.engine.audioCtx?.state === 'running' && window._synthApp.engine.workletReady);
  await espera(5000);
}
const cerrar = async () => { if (!p) return; p = null; await principal('(setTimeout(() => e.app.quit(), 300), 1)').catch(() => {}); await app.close().catch(() => {}); await espera(5000); };
const abrir = async () => { execFileSync('/bin/sh', ['-c', ABRE]); await espera(6000); await conecta(); };
const ajustes = async () => { await p.evaluate(() => document.dispatchEvent(new CustomEvent('synth:toggleSettings', { detail: { tabId: 'audio', control: 'latencyTestButton' } }))); await espera(1000); };
const salidas = () => pw('pw-link -o').split('\n').filter(l => /^SynthiGME-(Out|Pan)/.test(l));
const entradas = () => pw('pw-link -i').split('\n').filter(l => /^SynthiGME-(Input|Return)/.test(l));

/** Una nota por salida, en el orden en que entran a las tarjetas: Pan 1-4 y 5-8, Out 1 a 8 y Send 1 a 4. */
const NOTAS = Array.from({ length: 16 }, (_, i) => 300 + 100 * i);
// Con un nombre nuevo cada vez: la regleta de la aplicación recuerda los cables y los vuelve a poner en cuanto ve una toma que ya conoce
function graba(tomas) {
  const n = tomas.length, yo = `grabadora${Date.now()}`;
  const b = alli([`pw-cat --record --raw --target 0 --channels ${n} --channel-map ${tomas.map((_, i) => `AUX${i}`).join()} --format f32 --rate 48000 -P '{ node.name=${yo} node.autoconnect=false }' /tmp/f2c2/oye.raw >/dev/null 2>&1 &`,
    'g=$!; sleep 0.6;', ...tomas.map((t, i) => `pw-link '${t}' ${yo}:input_AUX${i};`), 'sleep 1.9; kill -INT $g; wait $g; cat /tmp/f2c2/oye.raw; rm /tmp/f2c2/oye.raw'].join(' '));
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + Math.floor(b.length / 4 / n) * 4 * n));
}
function oye(tomas) {
  const x = graba(tomas), n = tomas.length, largo = 48000, ini = x.length / n - largo - 4800;
  return tomas.map((_, c) => NOTAS.filter(hz => { let s = 0, q = 0; for (let k = 0; k < largo; k++) { const v = x[(ini + k) * n + c], w = 2 * Math.PI * hz * k / 48000; s += v * Math.sin(w); q += v * Math.cos(w); } return 2 * Math.hypot(s, q) / largo > 0.004; }));
}

const PASOS = {
  /** A multicanal se va con `aplicacion.mjs`, que se cierra y se vuelve a abrir; a estéreo no hace falta. */
  async modo(cual) { await ajustes(); await p.selectOption('#output-mode', cual); await espera(3000); await p.evaluate(() => { window._synthApp.settingsModal.close(); }); },
  async abrir(colchon) {
    if (!p) await abrir();
    if (colchon) { await ajustes(); await p.locator('#webAudioLatencySelect').selectOption(colchon); await espera(500); }
    await cerrar();
    const queda = pw('pw-link -o; ls $XDG_RUNTIME_DIR; pgrep -a -f "[-]-inspect=9229"').split('\n').filter(l => /ynthi/i.test(l));
    comprobar('al cerrar no queda nada', !queda.length, queda.join(' | ').slice(0, 300));
    await abrir();
    const e = await estado();
    comprobar(`abierta con «${e.guardada}», ${e.modo}`, !colchon || e.guardada === colchon, JSON.stringify(e));
    if (e.modo === 'multichannel') comprobar('16 salidas y 12 entradas', e.canales === 16 && e.entradas && e.otro?.va === 'running' && Math.abs(e.otro.base - e.synthi.base) < 1 && salidas().length === 16 && entradas().length === 12);
  },
  async tomas() {
    const sal = salidas(), ent = entradas();
    await p.evaluate(() => {
      // Donde se juntan, y no en los canales de salida: sin ningún pin, esos están desenchufados y un tono suelto no los despierta
      const e = window._synthApp.engine, c = e.audioCtx;
      for (let i = 0; i < 16; i++) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 300 + 100 * i; g.gain.value = 0.03; o.connect(g).connect(e.merger, 0, i); o.start(); }
    });
    await espera(1000);
    const cada = oye(sal), debe = (t) => { const m = t.match(/Out_(\d)|Send_(\d)|Pan_(\d)-\d_([LR])/); return [NOTAS[m[1] ? 3 + +m[1] : m[2] ? 11 + +m[2] : (m[3] === '1' ? 0 : 2) + (m[4] === 'R')]]; };
    const malas = sal.map((t, i) => [t, cada[i]]).filter(([t, c]) => String(c) !== String(debe(t)));
    comprobar('cada salida suena en su toma, y nada más en ella', sal.length === 16 && !malas.length, malas.length ? JSON.stringify(malas) : '16/16');
    console.log('  por la tarjeta salen:', JSON.stringify(oye([0, 1, 2, 3].map(i => `${TARJETA}:monitor_AUX${i}`))));
    let toma = '';
    const micros = [];
    for (const l of pw('pw-link -l').split('\n')) { if (/^\S/.test(l)) toma = l; else if (/\|<-/.test(l) && /^SynthiGME-(Input|Return)/.test(toma)) micros.push([l.replace(/.*\|<- /, ''), toma]); }
    const cables = ent.map(t => { const m = t.match(/amp_(\d)|Return_(\d)/); return [sal.find(s => s.endsWith(m[1] ? `Out_${m[1]}` : `Send_${m[2]}`)), t]; });
    pw([...micros.map(([d, a]) => `pw-link -d '${d}' '${a}'`), ...cables.map(([d, a]) => `pw-link '${d}' '${a}'`)].join('; '));
    await espera(1500);
    const llega = await p.evaluate(async () => {
      const a = window._synthApp, c = a.engine.audioCtx;
      const x = [...Array.from({ length: 8 }, (_, i) => a.inputAmplifiers.getInputNode(i)), ...a._treatmentReturnModules.map(r => r.getInputNode())].map(n => { n.gain.value = 1; const y = c.createAnalyser(); y.fftSize = 16384; n.connect(y); return y; });
      await new Promise(q => setTimeout(q, 1500));
      return x.map(n => { const f = new Float32Array(n.frequencyBinCount); n.getFloatFrequencyData(f); const m = f.reduce((q, v, k) => v > f[q] ? k : q, 1); return f[m] > -70 ? Math.round(m * c.sampleRate / n.fftSize) : 0; });
    });
    comprobar('las doce entradas, cada una con lo suyo', llega.every((f, i) => Math.abs(f - NOTAS[4 + i]) < 5), JSON.stringify(llega));
    await espera(5000);
    const a = await estado(); await espera(20000); const z = await estado();
    comprobar('sin faltas en veinte segundos', a.cruce.faltas === z.cruce.faltas && String(a.leen.map(x => x.faltas)) === String(z.leen.map(x => x.faltas)) && a.synthi.huecos === z.synthi.huecos && a.otro.huecos === z.otro.huecos, JSON.stringify([a.cruce, z.cruce, a.leen.map(x => x.faltas), z.leen, a.synthi.huecos, z.synthi.huecos, a.otro.huecos, z.otro.huecos]));
    pw([...cables.map(([d, t]) => `pw-link -d '${d}' '${t}'`), ...micros.map(([d, t]) => `pw-link '${d}' '${t}'`)].join('; '));
  },
  /** Lo de Out 1 y lo de Pan 1-4, que van por tarjetas distintas, ¿a la vez? El mismo chasquido por las dos. */
  // Con el modo elegido ya, sin pasar por Ajustes: vale para la siguiente apertura
  async guardar(par) { const [k, v] = par.split('='); await p.evaluate(([k, v]) => localStorage.setItem(`synthigme-${k}`, v), [k, v]); },
  async cerrar() { await cerrar(); },
  async desfase() {
    await p.evaluate(() => { const e = window._synthApp.engine, c = e.audioCtx, s = window.__chasquido = c.createBufferSource(); s.buffer = c.createBuffer(1, 48000, 48000); s.buffer.getChannelData(0)[0] = 0.5; s.loop = true; s.connect(e.merger, 0, 0); s.connect(e.merger, 0, 4); s.start(); });
    await espera(2000);
    const x = graba(['SynthiGME-Pan-Send:monitor_Pan_1-4_L', 'SynthiGME-Out-1-8:monitor_Out_1']), n = x.length / 2;
    const pico = (c, de, a) => { let m = de; for (let k = de; k < a; k++) if (Math.abs(x[2 * k + c]) > Math.abs(x[2 * m + c])) m = k; return [m, Math.abs(x[2 * m + c])]; };
    const [uno, alto] = pico(0, 12000, n - 12000), [otro, alto2] = pico(1, uno - 8000, uno + 8000);
    comprobar('las dos tarjetas, clavadas', alto > 0.1 && alto2 > 0.1 && uno === otro, `${otro - uno} muestras (${alto.toFixed(3)} y ${alto2.toFixed(3)})`);
    await p.evaluate(() => window.__chasquido.stop());
  },
  async tarda() {
    const varios = (await estado()).modo === 'multichannel';
    const suya = varios ? 'SynthiGME-Out-1-8:monitor_Out_1' : (pw('pw-link -l').match(/^(alsa_output\S*Line1__sink):playback_FL/m)?.[1] ?? '') + ':monitor_FL';
    if (varios) pw(`pw-link '${suya}' "$(pw-link -i | grep '^SynthiGME-.*input_amp_1$')"`);
    // En la tarjeta, Out 1 no sale sola: se enlaza mientras dura
    const linea = pw('pw-link -i').match(/^alsa_output\S*Line1__sink:playback_FL$/m)[0];
    if (varios) pw(`pw-link '${suya}' ${linea}`);
    // Un chasquido cada 0,7 s y pico, «como al pulsar una tecla»: se apunta a qué hora se pide y para qué instante del contexto. Y un oído en input_amp_1
    const oir = alliMientras(`python3 ${RELOJ} 48 '${suya}' '${TARJETA}:monitor_AUX0'`);
    await espera(3500);
    const dados = await p.evaluate(async (varios) => {
      const a = window._synthApp, e = a.engine, c = e.audioCtx, pausa = (ms) => new Promise(r => setTimeout(r, ms));
      const buf = c.createBuffer(1, 480, c.sampleRate); buf.getChannelData(0).fill(0.4, 0, 48);
      const cod = `registerProcessor('oido',class extends AudioWorkletProcessor{constructor(){super();this.u=0;}process([i]){const x=i[0];if(x)for(let k=0;k<x.length;k++)if(Math.abs(x[k])>.1&&currentFrame+k>this.u){this.u=currentFrame+k+14400;this.port.postMessage((currentFrame+k)/sampleRate);}return true;}});`;
      const vuelve = [];
      if (varios) {
        await c.audioWorklet.addModule(URL.createObjectURL(new Blob([cod], { type: 'text/javascript' })));
        const o = new AudioWorkletNode(c, 'oido', { channelCount: 1, channelCountMode: 'explicit' }), z = c.createGain(); z.gain.value = 0;
        o.port.onmessage = m => vuelve.push(m.data); a.inputAmplifiers.gainNodes[0].gain.value = 1; a.inputAmplifiers.getInputNode(0).connect(o).connect(z).connect(e.merger, 0, 0);
      }
      const dados = [];
      for (let i = 0; i < 26; i++) {
        const s = c.createBufferSource(); s.buffer = buf; s.connect(e.merger, 0, varios ? 4 : 0);
        const g = c.getOutputTimestamp(), ahora = performance.now(), pide = Date.now(), t = c.currentTime;
        s.start(t + 0.02);   // con algo de sitio: el instante exacto lo pone el contexto
        dados.push({ pide, t, sera: t + 0.02, sale: c.outputLatency, base: c.baseLatency, sello: performance.timeOrigin + g.performanceTime + 1000 * (t + 0.02 - g.contextTime), desvio: performance.timeOrigin + ahora - pide });
        await pausa((c.baseLatency > 0.15 ? 1500 : 700) + 60 * Math.random());
      }
      return { dados, vuelve };
    }, varios);
    if (varios) pw(`pw-link -d '${suya}' ${linea}`);
    const [sale, tarjeta] = (await oir).split('\n').map(l => JSON.parse(l));
    const media = (x) => { const y = [...x].sort((a, b) => a - b); return y.length ? `${y[y.length >> 1].toFixed(1)} (de ${y[0].toFixed(1)} a ${y.at(-1).toFixed(1)}, ${y.length})` : 'nada'; };
    const hueco = dados.dados[0].base > 0.15 ? 560 : 270;
    // De cuándo toca en el reloj del contexto a cuándo llega: el que pide, a la hora `pide`, lee `t`
    const llega = (horas, de) => dados.dados.flatMap(d => { const z = horas.map(h => 1000 * h - d.pide - 20).find(x => x > -20 && x < 2.5 * hueco); return z === undefined ? [] : [de ? 1000 * 0 + z + d.pide + 20 - d.sello : z]; });
    console.log(`  bloque del sistema ${sale.trozo} · picos ${sale.pico} y ${tarjeta.pico} · dice: base ${media(dados.dados.map(d => 1000 * d.base))}, outputLatency ${media(dados.dados.map(d => 1000 * d.sale))}`);
    console.log(`  de verdad, desde que se pide hasta su toma: ${media(llega(sale.horas))} ms · hasta la tarjeta: ${media(llega(tarjeta.horas))} ms · frente a la hora que anuncia getOutputTimestamp: ${media(llega(tarjeta.horas, 1))}`);
    if (varios) {
      const v = dados.dados.flatMap(d => { const z = dados.vuelve.map(x => 1000 * (x - d.sera)).find(x => x > 0 && x < 2.5 * hueco); return z === undefined ? [] : [z]; });
      console.log(`  Out 1 → input_amp_1, en el reloj del Synthi: ${media(v)} ms`);
      pw(`pw-link -d '${suya}' "$(pw-link -i | grep '^SynthiGME-.*input_amp_1$')"`);
    }
    console.log('  la tarjeta:', pw('for f in /proc/asound/card*/pcm*p/sub0; do grep -q RUNNING $f/status 2>/dev/null && { grep -E "period_size|buffer_size|rate" $f/hw_params; for i in 1 2 3 4 5 6 7 8; do grep delay $f/status; sleep 0.013; done; }; done; true').replace(/\s+/g, ' '));
    console.log('  ', JSON.stringify(await estado()));
  },
  async prueba(como) {
    const antes = await estado(), t = Date.now();
    if (como === 'menu') await principal("(e.Menu.getApplicationMenu().getMenuItemById('latenciaProbar').click(), 1)"); else await ajustes();
    await espera(1200);
    await p.locator('#latencyTestButton').click();
    await espera(4500);
    // A dónde va el sonido de la prueba: los flujos de la aplicación y la tarjeta de cada uno
    let nodo = ''; const van = {};
    for (const l of pw('pw-link -l').split('\n')) { if (/^\S/.test(l)) nodo = l; else if (/\|->/.test(l) && /chrom|synthi|electron/i.test(nodo) && !/monitor/.test(nodo)) (van[l.replace(/.*\|-> /, '').split(':')[0]] ??= []).push(nodo); }
    console.log('  mientras, los flujos van a:', JSON.stringify(Object.fromEntries(Object.entries(van).map(([k, v]) => [k, v.length]))));
    await p.waitForFunction(() => !window._synthApp.audioSettingsModal._prueba, null, { timeout: 900000 });
    const r = await p.evaluate(() => ({ r: window._synthApp.audioSettingsModal._resultado, dice: document.querySelector('.settings-row--result [role=status]')?.textContent })), z = await estado();
    comprobar(`la prueba${como ? ', desde el menú,' : ''} dice algo`, !!r.dice, `${((Date.now() - t) / 1000).toFixed(0)} s · ${r.r?.estado} ${r.r?.motivo ?? ''} ${r.r?.valor ?? ''} · «${r.dice}» · huecos del Synthi: ${z.synthi.huecos - antes.synthi.huecos}`);
    for (const m of r.r?.medidas ?? []) console.log(`     ${m.valor} · ${m.ms.toFixed(1)} ms, sale a los ${m.salida.toFixed(1)}: ${m.huecos} huecos (${m.perdido.toFixed(1)} ms) en ${m.segundos} s${m.seCae ? ', se cae' : ''}`);
    await p.evaluate(() => { window._synthApp.settingsModal.close(); });
  },
  async ritmo(segundos = 60) {
    await p.evaluate(() => { const e = window._synthApp.engine; e.masterBaseGain = 0.0005; for (const g of e.masterGains) g.gain.value = 0.0005; document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id: 'ritmo' } })); });
    await espera(8000);
    const pines = await p.evaluate(() => Object.keys(window._synthApp._panel3Routing.connections).length + Object.keys(window._synthApp._panel6Routing.connections).length);
    const a = await estado(), r = Date.now(); await espera(1000 * segundos); const z = await estado(), s = (Date.now() - r) / 1000;
    const de = (x, y) => y ? `${y.huecos - x.huecos} huecos (${(y.perdido - x.perdido).toFixed(1)} ms), reloj ${(100 * (y.t - x.t) / s).toFixed(2)} %` : '';
    comprobar(`ritmo, ${s.toFixed(0)} s con «${z.guardada}», ${pines} pines`, pines && z.synthi.huecos === a.synthi.huecos && (!z.otro || z.otro.huecos === a.otro.huecos && z.cruce.faltas === a.cruce.faltas),
      `Synthi ${z.synthi.base}/${z.synthi.sale}: ${de(a.synthi, z.synthi)}${z.otro ? ` · la segunda tarjeta: ${de(a.otro, z.otro)} · cruce ${JSON.stringify(a.cruce)} → ${JSON.stringify(z.cruce)}, entradas ${a.leen.map(x => x.faltas)} → ${z.leen.map(x => x.faltas)}` : ''}`);
  },
  async caida() {
    await ajustes();
    await p.locator('#latencyTestButton').click();
    await espera(5000);
    // En la aplicación el sonido no va en un proceso aparte: con los 16, lo que se puede caer es su servidor de sonido propio
    const suyo = pw('ps -eo pid,args | grep "pipewire-pulse" | grep -i synthi | grep -v "grep\\|/bin/sh"');
    console.log('  se para:', suyo.slice(0, 160)); if (parseInt(suyo)) pw(`kill -9 ${parseInt(suyo)}`);
    await p.waitForFunction(() => !window._synthApp.audioSettingsModal._prueba, null, { timeout: 900000 });
    console.log('  con el sonido caído:', JSON.stringify(await p.evaluate(() => { const r = window._synthApp.audioSettingsModal._resultado; return { ...r, medidas: r?.medidas?.map(m => [m.valor, m.huecos, m.seCae ?? false]) }; })), await p.evaluate(() => document.querySelector('.settings-row--result [role=status]')?.textContent));
    console.log('  ', JSON.stringify(await estado()));
  }
};

if (!process.argv[2]?.startsWith('abrir')) await conecta();
for (const paso of process.argv.slice(2)) {
  const [que, con] = paso.split(':');
  console.log(`— ${paso}`);
  await PASOS[que](con).catch(e => comprobar(paso, false, e.message.split('\n').slice(0, 3).join(' ')));
  if (errores.length) console.log('  errores:', JSON.stringify([...new Set(errores.splice(0))].slice(0, 5)));
}
console.log(mal ? `${mal} mal` : 'todo bien');
process.exit(mal ? 1 : 0);
