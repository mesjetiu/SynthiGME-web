// Lo que gasta el hilo del sonido en el escritorio con los 16 canales y un sonido puesto (SONIDO=ritmo). Para comparar dos versiones, por turnos.
import { readdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
const hilosDe = (pid) => { try { return readdirSync(`/proc/${pid}/task`).map(t => [`${pid}/${t}`, readFileSync(`/proc/${pid}/task/${t}/comm`, 'utf8').trim(), Number(readFileSync(`/proc/${pid}/task/${t}/schedstat`, 'utf8').split(' ')[0])]); } catch { return []; } };
const hijos = (pid) => { const de = new Map(); for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { const p = readFileSync(`/proc/${d}/stat`, 'utf8').split(') ')[1].split(' ')[1]; de.set(p, [...(de.get(p) ?? []), d]); } catch { /* ya no está */ } const r = [String(pid)]; for (const p of r) r.push(...(de.get(p) ?? [])); return r; };
export default async ({ app, p }) => {
  const marcha = spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' }), pid = app.process().pid, SONIDO = process.env.SONIDO ?? 'ritmo';
  await p.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })), SONIDO);
  await p.waitForTimeout(7000);
  const suma = () => new Map(hijos(pid).flatMap(hilosDe).filter(([, n]) => /Realtime Audio|AudioWorklet|AudioOutputDevi/.test(n)).map(([k, , ns]) => [k, ns])), r = [];
  for (let i = 0; i < 5; i++) { const a = suma(), t = process.hrtime.bigint(); await p.waitForTimeout(4000); const b = suma(), pasa = Number(process.hrtime.bigint() - t); r.push(Math.max(...[...b].map(([k, ns]) => 100 * (ns - (a.get(k) ?? 0)) / pasa))); }
  marcha.kill();
  const m = [...r].sort((a, b) => a - b)[2];
  console.log(`GASTO ${SONIDO}: ${m.toFixed(2)} (${r.map(x => x.toFixed(2)).join(' ')}) con ${await p.evaluate(() => `${window._synthApp.engine.physicalChannels} canales, a ${window._synthApp.engine.audioCtx.currentTime.toFixed(0)} s`)}`);
};
