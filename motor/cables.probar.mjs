#!/usr/bin/env node
// A dónde van las dieciséis tomas del motor, con un PipeWire de verdad y sin Electron: lo mismo que lleva la aplicación (electron/motor.cjs, multicanal.cjs y
// patchbay.cjs), con el programa puesto y quitado como lo hace la ventana.
//   node motor/cables.probar.mjs <synthigme-sonido>
// Con las dieciséis recién puestas, lo que el programa une él solo no queda apuntado; lo elegido sigue igual tras ponerlas y quitarlas; y en estéreo no corre
// nada. Hacen falta pw-cli, pw-dump, pw-link, pw-metadata y pw-record, y que no sea el PipeWire con el que se trabaja: crea tarjetas y cambia la que está por defecto.
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const require = createRequire(import.meta.url), { Motor } = require('../electron/motor.cjs'), { Multicanal } = require('../electron/multicanal.cjs');
const [, , programa] = process.argv; if (!programa) { console.error('node motor/cables.probar.mjs <synthigme-sonido>'); process.exit(2); }
const dormir = (ms) => new Promise(r => setTimeout(r, ms)), corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' });
const nula = (nombre, n) => corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${nombre} node.description=${nombre} media.class=Audio/Sink object.linger=true audio.position=[ ${Array.from({ length: n }, (_, i) => `AUX${i}`).join(' ')} ] }`);
const porDefecto = (nombre) => corre('pw-metadata', '0', 'default.configured.audio.sink', JSON.stringify({ name: nombre }), 'Spa:String:JSON');
/** Los cables de las dieciséis, según pw-link: «Out 3 > Cuatro:playback_AUX4» */
const hay = () => { const l = []; let de = ''; for (const x of corre('pw-link', '-o', '-l').split('\n')) if (/^\S/.test(x)) de = x.trim(); else if (/\|->/.test(x) && /^SynthiGME:(Pan|Out|Send)/.test(de)) l.push(`${de.slice(10)} > ${x.split('|->')[1].trim()}`); return l.sort(); };
const TOMAS = ['Pan 1-4 L', 'Pan 1-4 R', 'Pan 5-8 L', 'Pan 5-8 R', ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => `Out ${n}`), ...[1, 2, 3, 4].map(n => `Send ${n}`)];
const enOrden = (tarjeta, n) => TOMAS.slice(0, n).map((t, i) => `${t} > ${tarjeta}:playback_AUX${i}`).sort();

const carpeta = mkdtempSync(path.join(tmpdir(), 'synthi-cables-')), fichero = path.join(carpeta, 'multicanal.json');
const apuntado = () => { try { return JSON.parse(readFileSync(fichero, 'utf8')).cables ?? null; } catch { return null; } };
let mal = 0, estado = { vivo: false }, graba; const faltas = [], mira = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${que}`); };
const multicanal = new Multicanal({ fichero, alCambiarCables: (e) => { estado = e; }, alFaltar: (m) => faltas.push(m), esNuestro: () => false });
const pwDumps = () => { try { return corre('pgrep', '-P', String(process.pid), '-x', 'pw-dump').trim().split('\n').length; } catch { return 0; } };
const suena = (tarjeta) => new Motor({ env: { ...process.env, SYNTHIGME_SONIDO: path.resolve(programa), SYNTHIGME_SONIDO_OPCIONES: `--salida jack --tarjeta ${tarjeta}` }, alTomas: (si) => multicanal.tomasDelMotor(si), alCaer: (m) => console.log('      el programa:', m) });
const poner = async (motor) => { motor.ordenes('! tomas si\n! ya\n'); await dormir(1500); }, quitar = async (motor) => { motor.ordenes('! tomas no\n! ya\n'); await dormir(700); };
try {
  nula('Cuatro', 4); nula('Dieciseis', 16); porDefecto('Cuatro');
  graba = spawn('pw-record', ['--target', '0', '-P', '{ node.name=Grabadora }', '--channels', '2', path.join(carpeta, 'nada.wav')], { stdio: 'inherit' }); await dormir(1500);

  let motor = suena('Cuatro'); { const { error } = await motor.paraLaPagina(); if (error) throw new Error(error); } mira(pwDumps() === 0 && !multicanal.cables, 'en estéreo no corre nada');
  await poner(motor);
  mira(estado.vivo && isDeepStrictEqual(hay(), enOrden('Cuatro', 4)), `puestas, y las cuatro primeras a la tarjeta, por orden: ${hay().join(', ')}`);
  mira(apuntado() === null, 'y no queda apuntado como elegido');
  mira(estado.entradas?.length === 0 && !estado.salidas?.some(g => g.id.startsWith('SynthiGME')) && ['Cuatro', 'Dieciseis', 'Grabadora'].every(n => estado.salidas?.some(g => g.id === n)), `se ofrecen: ${estado.salidas?.map(g => `${g.nombre} (${g.clase}, ${g.sitios.length})`).join(', ')}`);

  const suyo = { Out_3: [estado.salidas?.find(g => g.id === 'Grabadora')?.sitios[0].id], 'Pan_1-4_L': [], Out_1: ['Dieciseis:playback_AUX9'] };
  for (const [toma, lista] of Object.entries(suyo)) await multicanal.cables.poner(toma, lista);
  await dormir(700); const van = hay(), espero = [...enOrden('Cuatro', 4).slice(1), `Out 3 > ${suyo.Out_3[0]}`, 'Out 1 > Dieciseis:playback_AUX9'].sort();
  mira(isDeepStrictEqual(van, espero), `se une a un programa, a otra tarjeta y a nada: ${van.join(', ')}`); mira(isDeepStrictEqual(apuntado(), suyo), 'y queda apuntado');
  for (let i = 1; i <= 3; i++) {
    await quitar(motor); const quietas = pwDumps() === 0 && !estado.vivo && !hay().length; await poner(motor);
    mira(quietas && isDeepStrictEqual(hay(), espero) && isDeepStrictEqual(apuntado(), suyo), `quitadas y puestas, ${i}.ª vez: en medio no corre nada, vuelven a su sitio y lo elegido sigue igual`);
  }
  porDefecto('Dieciseis'); const otra = [...enOrden('Dieciseis', 16).filter(x => !/^(Pan 1-4 L|Out 1|Out 3) /.test(x)), ...espero.filter(x => /^Out/.test(x))].sort();
  let ms = 0; do { await dormir(2000); ms += 2000; } while (ms < 8000 && !isDeepStrictEqual(hay(), otra));   // sin prisa: preguntar también es un cambio en el sistema, y se espera a que se quede quieto
  mira(isDeepStrictEqual(hay(), otra) && isDeepStrictEqual(apuntado(), suyo), `otra tarjeta por defecto, y lo no elegido se va con ella: ${hay().length} cables, a los ${ms} ms; el sistema dice ${corre('pw-metadata', '0', 'default.audio.sink').match(/value:'([^']*)'/)?.[1]}, y aquí se sabe ${multicanal.cables?.foto.defecto.salidas?.id}`);
  await quitar(motor); await poner(motor); mira(isDeepStrictEqual(hay(), otra) && isDeepStrictEqual(apuntado(), suyo), 'y si el programa las une a la de antes, acaban en la de ahora');
  motor.actual.proceso.kill('SIGKILL'); await dormir(1000); mira(pwDumps() === 0 && !estado.vivo && isDeepStrictEqual(apuntado(), suyo), 'se cae el programa: se suelta todo, y lo elegido sigue igual');

  rmSync(fichero); motor = suena('Dieciseis'); await motor.paraLaPagina(); await poner(motor);
  mira(isDeepStrictEqual(hay(), enOrden('Dieciseis', 16)) && apuntado() === null, 'con una tarjeta de dieciséis, las dieciséis por orden y nada apuntado'); motor.parar(); await dormir(500);
  mira(!faltas.length, `sin avisos${faltas.length ? `: ${faltas.join('; ')}` : ''}`);
} finally { graba?.kill(); multicanal.parar(); for (const t of ['Cuatro', 'Dieciseis']) try { corre('pw-cli', 'destroy', t); } catch { /* no llegó a estar */ } rmSync(carpeta, { recursive: true, force: true }); }
console.log(mal ? `\n${mal} mal` : '\nTodo bien'); process.exit(mal ? 1 : 0);
