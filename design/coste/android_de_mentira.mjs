#!/usr/bin/env node
// Un Android de mentira para probar android.mjs y demo_en_movil.mjs sin aparato: hace de `adb` y, por dentro, de las órdenes de Android, sobre un Chromium de aquí con el
// depurador abierto. Las órdenes de `adb shell` las ejecuta el sh de verdad, así que el guardián y el volver a lo de antes se prueban tal cual.
//   . <(node design/coste/android_de_mentira.mjs --monta <carpeta>)      deja ADB y ALLI puestos; el Chromium se cierra con kill $CHROMIUM_PID
//   node design/coste/android.mjs mentira <carpeta>/salida.jsonl
// La página empieza 56 px por debajo del borde, como con la barra de Chrome. Con <carpeta>/cortado, ni adb ni el depurador contestan: la conexión caída.
// En estado.json: `terco`, no deja bajar el volumen; `redir`, las redirecciones puestas.
// Lo que suena, los huecos y las cifras son los de este PC: no valen para nada.
import { spawn, spawnSync } from 'node:child_process';
import { connect, createServer } from 'node:net';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const soy = path.basename(process.argv[1]), a = process.argv.slice(2), D = process.env.MENTIRA, BARRA = 56;
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const estado = (d = D) => JSON.parse(readFileSync(`${d}/estado.json`)), poner = (x, d = D) => writeFileSync(`${d}/estado.json`, JSON.stringify({ ...estado(d), ...x }));
const puerto = () => readFileSync(`${D}/perfil/DevToolsActivePort`, 'utf8').split('\n')[0];

if (a[0] === '--monta') {
  const dir = path.resolve(a[1]), cache = `${homedir()}/.cache/ms-playwright`; mkdirSync(`${dir}/bin`, { recursive: true }); mkdirSync(`${dir}/tmp`, { recursive: true });
  cpSync(process.argv[1], `${dir}/bin/nucleo.mjs`); chmodSync(`${dir}/bin/nucleo.mjs`, 0o755);
  for (const n of ['adb', 'cmd', 'am', 'input', 'dumpsys', 'getprop', 'settings', 'wm']) if (!existsSync(`${dir}/bin/${n}`)) symlinkSync('nucleo.mjs', `${dir}/bin/${n}`);
  writeFileSync(`${dir}/estado.json`, JSON.stringify({ volumen: 7, delante: 'com.android.launcher/.Inicio', bloqueado: false, redir: [] }));
  const chrome = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((x, y) => y.split('-')[1] - x.split('-')[1]).map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
  const c = spawn(chrome, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${dir}/perfil`, '--window-size=1480,924', '--force-device-scale-factor=2', '--no-first-run', '--enable-blink-features=AudioContextPlaybackStats', 'about:blank'], { stdio: 'ignore', detached: true });
  c.unref(); poner({ chromium: c.pid }, dir);
  for (let i = 0; i < 60 && !existsSync(`${dir}/perfil/DevToolsActivePort`); i++) await espera(250);
  console.log(`export MENTIRA='${dir}' ADB='${dir}/bin/adb' ALLI='${dir}/tmp' CHROMIUM_PID=${c.pid}`);
  process.exit(0);
}

/** El reenvío del depurador, como el de adb: se corta con la conexión, y con él lo que hubiera abierto. */
function reenvio(pide) {
  const abiertos = new Set(), vivo = () => { try { process.kill(estado().chromium, 0); return true; } catch { return false; } };
  const s = createServer(de => {
    const a = connect(puerto(), '127.0.0.1'); abiertos.add(de);
    for (const [x, y] of [[de, a], [a, de]]) { x.pipe(y); x.on('error', () => {}); x.on('close', () => { y.destroy(); abiertos.delete(x); }); }
  }).listen(pide, '127.0.0.1', () => writeFileSync(`${D}/reenvio-${process.pid}`, `${s.address().port}`));
  setInterval(() => { if (existsSync(`${D}/cortado`) || !vivo()) { for (const x of abiertos) x.destroy(); process.exit(0); } }, 300);
}

const ordenes = {
  async adb() {
    if (existsSync(`${D}/cortado`)) { console.error('error: device offline'); process.exit(1); }
    if (a[0] === 'connect') return;
    if (a[0] === 'reenvio') return reenvio(+a[1]);
    const o = a.slice(2).filter(x => x !== '--no-rebind'), { redir } = estado(), sin = (x) => { if (!redir.some(r => r[0] === x)) { console.error(`adb: error: listener '${x}' not found`); process.exit(1); } poner({ redir: redir.filter(r => r[0] !== x) }); };
    if (o[0] === 'push') return cpSync(o[1], o[2]);
    if (o[0] === 'reverse') return o[1] === '--remove' ? sin(`reverse ${o[2]}`) : poner({ redir: [...redir, [`reverse ${o[1]}`]] });
    if (o[0] === 'forward') {
      if (o[1] === '--remove') { const r = redir.find(r => r[0] === o[2]); sin(o[2]); try { process.kill(r[1]); } catch {} return; }
      const h = spawn(process.execPath, [`${D}/bin/adb`, 'reenvio', o[1].slice(4)], { stdio: 'ignore', detached: true, env: process.env }), f = `${D}/reenvio-${h.pid}`; h.unref();
      for (let i = 0; i < 50 && !existsSync(f); i++) await espera(100);
      const p = readFileSync(f, 'utf8'); poner({ redir: [...redir, [`tcp:${p}`, h.pid]] }); return console.log(p);
    }
    if (o[0] === 'shell') process.exit(spawnSync('sh', ['-c', o.slice(1).join(' ')], { stdio: 'inherit', env: { ...process.env, PATH: `${D}/bin:${process.env.PATH}` } }).status);
    throw new Error(`adb de mentira: no sé ${o[0]}`);
  },
  cmd() { if (a.includes('--set')) estado().terco || poner({ volumen: +a.at(-1) }); else console.log(`[V] will get volume\n[V] volume is ${estado().volumen} in range [0..15]`); },
  async am() {
    if (a.includes('-p')) return poner({ delante: `${a[a.indexOf('-p') + 1]}/.Principal` });
    poner({ delante: 'com.android.chrome/.Main' });
    await fetch(`http://127.0.0.1:${puerto()}/json/new?${encodeURIComponent(a[a.indexOf('-d') + 1])}`, { method: 'PUT' });
  },
  async input() {
    if (a[0] === 'keyevent') return;
    const [x, y] = [+a[1] / 2, +a[2] / 2 - BARRA], p = (await (await fetch(`http://127.0.0.1:${puerto()}/json/list`)).json()).find(t => t.url.includes('medida-android'));
    const ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
    let n = 0; const manda = (type, touchPoints) => new Promise(r => { ws.onmessage = r; ws.send(JSON.stringify({ id: ++n, method: 'Input.dispatchTouchEvent', params: { type, touchPoints } })); });
    await manda('touchStart', [{ x, y }]); await espera(a[0] === 'swipe' ? +a[5] : 30); await manda('touchEnd', []);
    ws.close();
  },
  dumpsys() {
    const e = estado();
    console.log({ battery: '  AC powered: false\n  USB powered: false\n  level: 81\n  temperature: 250', thermalservice: 'Thermal Status: 0', audio: '- STREAM_MUSIC:\n   Muted: false\n   Devices: speaker(2)\n', power: 'mWakefulness=Awake',
      window: `  isKeyguardShowing=${e.bloqueado}\n  mCurrentFocus=Window{1 u0 ${e.delante}}`, package: '    versionName=156.0.0.0' }[a[0]]);
  },
  getprop() { console.log({ 'ro.product.model': 'De mentira', 'ro.build.version.release': '16' }[a[0]]); },
  settings() { console.log({ low_power: 0, accelerometer_rotation: 1, user_rotation: 0, screen_brightness: 120, screen_brightness_mode: 1 }[a.at(-1)]); },
  wm() { console.log('Physical size: 1848x2960'); }
};
await ordenes[soy]();
