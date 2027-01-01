// Lo que gasta el sonido de una demo, entera y parte por parte: el hilo de audio, segundo a segundo, y si llega a tiempo.
// Con FRENO=4, ese hilo tiene la cuarta parte de su núcleo, como en un móvil; lo que cuenta entonces es si el reloj del audio sigue al 100 %.
// Uso: [FRENO=4] [CHROMIUM=ruta de uno que diga los cortes] node design/demos/freno.mjs <carpeta de la web compilada> <id…>
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos } from '../coste/aplicacion.mjs';

const [carpeta, ...ids] = process.argv.slice(2);
const web = resolve(carpeta);
const { FRENO, DENTRO, CHROMIUM } = process.env;
if (FRENO && !DENTRO) {
  // El freno pide un grupo de procesos propio donde se pueda mandar
  execFileSync('systemd-run', ['--user', '--scope', '-q', '-p', 'Delegate=yes', '--', process.execPath, ...process.argv.slice(1)],
    { stdio: 'inherit', env: { XDG_RUNTIME_DIR: `/run/user/${process.getuid()}`, ...process.env, DENTRO: '1' } });
  process.exit(0);
}
// Ocioso, el procesador baja de marcha y todo parece gastar el triple
const marcha = spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' });
process.on('exit', () => marcha.kill());
const grupo = FRENO && `/sys/fs/cgroup${readFileSync('/proc/self/cgroup', 'utf8').trim().split('::')[1]}`;
if (FRENO) {
  mkdirSync(`${grupo}/audio`);
  writeFileSync(`${grupo}/audio/cgroup.type`, 'threaded');
  writeFileSync(`${grupo}/cgroup.subtree_control`, '+cpu');
  writeFileSync(`${grupo}/audio/cpu.max`, `1000 ${Math.round(1000 * FRENO)}`);
}
if (CHROMIUM) {
  const lanzar = chromium.launch.bind(chromium);
  chromium.launch = (o = {}) => lanzar({ ...o, executablePath: CHROMIUM, args: [...(o.args ?? []), '--headless=new', '--autoplay-policy=no-user-gesture-required', '--enable-blink-features=AudioContextPlaybackStats'] });
}
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const delAudio = () => [...hilos()].filter(([, h]) => /Realtime Audio|AudioWorklet/.test(h.nombre));

for (const id of ids) {
  const { page, errores, cerrar } = await abrir({ web });
  await page.mouse.click(5, 715);
  await page.evaluate(() => window._synthApp.ensureAudio().then(() => window._synthApp.engine.audioCtx.resume()));
  await dormir(9000);
  if (FRENO) for (const [k] of delAudio()) writeFileSync(`${grupo}/audio/cgroup.threads`, k.split('/')[1]);
  const mirar = async () => {
    const e = await page.evaluate(() => {
      const { engine: { audioCtx: c }, sesiones: s } = window._synthApp, p = c.playbackStats ?? c.playoutStats;
      return { reloj: c.currentTime, t: performance.now() / 1000, huecos: p?.underrunEvents ?? p?.fallbackFramesEvents ?? null, mudo: p?.underrunDuration ?? p?.fallbackFramesDuration ?? null, parte: s.estado.parte, estado: s.estado.estado, va: s.momento.va / 1000 };
    });
    return { ...e, ns: delAudio().reduce((a, [, h]) => a + h.ns, 0), ahora: process.hrtime.bigint() };
  };
  const nada = await mirar();
  await dormir(6000);
  let antes = await mirar();
  const paso = (a, b) => ({ parte: a.parte, va: a.va, pct: 100 * (b.ns - a.ns) / Number(b.ahora - a.ahora), reloj: 100 * (b.reloj - a.reloj) / (b.t - a.t), huecos: b.huecos - a.huecos, mudo: b.mudo - a.mudo, dura: b.t - a.t });
  const reposo = paso(nada, antes);
  console.log(`\n${id}${FRENO ? `, el hilo de audio ${FRENO} veces más despacio` : ''} (huecos: ${nada.huecos === null ? 'este navegador no los dice' : 'sí los dice'})\n  en reposo   hilo ${reposo.pct.toFixed(1)} % · reloj ${reposo.reloj.toFixed(1)} %`);
  await page.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:demos', { detail: { id } })), id);
  await page.waitForFunction(() => window._synthApp.sesiones.estado.estado === 'sonando' && window._synthApp.sesiones.estado.parte >= 1, null, { timeout: 60000 });
  const pasos = [];
  antes = await mirar();
  while (antes.estado === 'sonando') { await dormir(1000); const b = await mirar(); pasos.push(paso(antes, b)); antes = b; }
  for (const parte of new Set(pasos.map(p => p.parte))) {
    const l = pasos.filter(p => p.parte === parte), peor = l.reduce((m, p) => (p.pct > m.pct ? p : m)), dura = l.reduce((a, p) => a + p.dura, 0);
    console.log(`  parte ${parte}     hilo ${(l.reduce((a, p) => a + p.pct * p.dura, 0) / dura).toFixed(1)} %, el peor segundo ${peor.pct.toFixed(1)} % (en ${peor.va.toFixed(0)} s) · reloj ${(l.reduce((a, p) => a + p.reloj * p.dura, 0) / dura).toFixed(1)} %, el peor ${Math.min(...l.map(p => p.reloj)).toFixed(0)} % · huecos ${l.reduce((a, p) => a + p.huecos, 0)}, ${(1000 * l.reduce((a, p) => a + p.mudo, 0)).toFixed(0)} ms`);
  }
  if (errores.length) console.log('  errores:', [...new Set(errores)].slice(0, 4).join(' | ').slice(0, 400));
  await cerrar();
}
process.exit(0);
