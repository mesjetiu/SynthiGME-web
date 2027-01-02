// La tarjeta que se va sonando y vuelve, con un PipeWire de verdad y una tarjeta nula:  node nativo/seVa.mjs <programa> <carpeta> <nombre de la tarjeta nula>
// En estéreo, el programa tiene que seguir callado, decirlo, y volver a unirse. Con las dieciséis, seguir: lo que sale por «Out 1» va a otro programa y no puede notarse. Al volver la tarjeta, también.
// Hacen falta pw-cli, pw-link y pw-record, y que no sea el PipeWire con el que se trabaja: quita la tarjeta y la vuelve a poner.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTEXTO } from '../motor/contexto.js';

const [programa, carpeta, tarjeta] = process.argv.slice(2), ms = (x) => new Promise(r => setTimeout(r, x)), SUBE = 20;
const corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' });
const quita = () => corre('pw-cli', 'destroy', tarjeta);
const pon = () => corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${tarjeta} node.description=${tarjeta} media.class=Audio/Sink object.linger=true audio.position=[ FL FR ] monitor.channel-volumes=false }`);
/** Los cables que salen del programa: « salida > destino » */
const cables = () => { const r = []; let de = ''; for (const l of corre('pw-link', '-l').split('\n')) { const a = /^\s+\|-> (.*)/.exec(l); if (a) { if (de.startsWith('SynthiGME:')) r.push(`${de.slice(10)} > ${a[1]}`); } else if (l && !/^\s/.test(l)) de = l.trim(); } return r; };
let mal = 0; const mira = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${que}`); };

function abrir() {
  const p = spawn(programa, ['--grafo', '--salida', 'jack', '--bloque', '256', '--tarjeta', tarjeta], { stdio: ['pipe', 'pipe', 'inherit'] }), dice = []; let resto = '';
  p.stdin.on('error', () => {}); p.stdout.on('data', (x) => { const t = (resto + x).split('\n'); resto = t.pop(); dice.push(...t.map(JSON.parse)); });
  const v = { p, dice, acaba: new Promise(r => { p.on('close', (c) => { v.codigo = c; r(c); }); }) };
  v.llega = async (f, desde = 0) => { for (let i = 0; i < 300; i++) { const x = dice.slice(desde).find(f); if (x) return x; await ms(10); } throw new Error(`no llega: ${JSON.stringify(dice.filter(x => x.hora === undefined))}`); };
  v.cuentas = async () => { const n = dice.length; p.stdin.write('! cuentas\n'); return (await v.llega(x => x.cuentas, n)).cuentas; };
  return v;
}
/** Una continua que sube poco a poco, hacia 1 con 20 s de constante, por las dos de siempre o por «Out 1» (y por las dos primeras tomas): si falta o se repite una sola muestra, se ve */
async function suena(v, tomas) {
  const { hz } = (await v.llega(x => x.listo)).listo; let l = []; const c = CONTEXTO({ frecuencia: hz, hora: () => 0, mandar: (x) => l.push(...x) }), ctx = new c.clases.AudioContext(), o = ctx.createConstantSource(), g = ctx.createGain();
  g.gain.value = 0; g.gain.setTargetAtTime(1, 0, SUBE); o.connect(g); o.start();
  v.manda = (hacer, ...antes) => { hacer(); c.vaciar(); v.p.stdin.write(`${[...antes, ...l].join('\n')}\n! ya\n`); l = []; }; v.hz = hz; v.ctx = ctx; v.g = g;
  if (!tomas) v.manda(() => g.connect(ctx.destination));
  else { v.manda(() => { ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete'; v.j = ctx.createChannelMerger(16); v.j.connect(ctx.destination); for (const k of [0, 1, 4]) g.connect(v.j, 0, k); }, '! tomas si'); await v.llega(x => x.tomas === true); }
  await ms(300);
}

{ // en estéreo
  const v = abrir(); await suena(v, false); const t = Date.now(); quita(); const falta = await v.llega(x => x.tarjeta), tarda = Date.now() - t; await ms(3500); mira(v.codigo === undefined && falta.tarjeta.callado, `en estéreo, sigue sin ella, y lo dice a los ${tarda} ms: ${JSON.stringify(falta)}`);
  pon(); await ms(700); mira(cables().filter(x => x.includes(tarjeta)).length === 2 && v.dice.findLast(x => x.tarjeta).tarjeta.esta, `y al volver, por ella: ${cables().join(', ')}`); v.p.stdin.write('! fin\n'); mira(await v.acaba === 0, `sale con ${v.codigo}`);
}
{ // con las dieciséis
  const v = abrir(); await suena(v, true); const f = join(carpeta, 'seva.wav'); console.log('antes:', cables().join(', '));
  const graba = spawn('pw-record', ['--target', '0', '--channels', '1', '--format', 'f32', '--rate', String(v.hz), f], { stdio: 'inherit' }); let suyo;
  for (let i = 0; i < 200 && !suyo; i++) { suyo = corre('pw-link', '-i').split('\n').find(x => /^pw-record:/.test(x)); await ms(10); } corre('pw-link', 'SynthiGME:Out 1', suyo); await ms(1000);
  const a = await v.cuentas(), t = Date.now(); quita(); await ms(1500); mira(v.codigo === undefined, 'con las dieciséis, sigue sin la tarjeta'); console.log('sin ella:', cables().join(', '));
  const b = await v.cuentas(), seg = (Date.now() - t) / 1000; pon(); await ms(1500); mira(v.codigo === undefined, 'y al volver');
  console.log('con ella otra vez:', cables().join(', '), '(las tomas no se vuelven a unir solas: los cables son de la ventana, electron/patchbay.cjs)');
  const d = await v.cuentas(); console.log(`sin la tarjeta, ${((b.bloques - a.bloques) * b.bloque / v.hz).toFixed(2)} s de sonido en ${seg.toFixed(2)}; otro_reloj ${a.otro_reloj} → ${b.otro_reloj} → ${d.otro_reloj}; saltos ${a.saltos} → ${d.saltos}; huecos avisados ${a.huecos_avisados} → ${d.huecos_avisados}`);
  graba.kill('SIGINT'); await new Promise(r => { graba.on('close', r); });
  const w = readFileSync(f), i0 = w.indexOf('data') + 8, x = new Float32Array((w.length - i0) >> 2); for (let i = 0; i < x.length; i++) x[i] = w.readFloatLE(i0 + i * 4);
  // sin el primer medio segundo, que pw-record empieza a tirones
  const nace = x.findIndex(y => y !== 0) + (v.hz >> 1), paso = 1 / SUBE / v.hz; let cortes = 0; const donde = [];
  for (let i = nace + 1; i < x.length; i++) { const s = (x[i] - x[i - 1]) / paso / (1 - x[i]) - 1; if (Math.abs(s) > 0.5) { cortes++; if (donde.length < 8) donde.push(`${((i - nace) / v.hz).toFixed(3)} s: ${s.toFixed(1)}`); } }
  mira(nace > 0 && cortes === 0, `grabados ${((x.length - nace) / v.hz).toFixed(2)} s de «Out 1»: ${cortes} saltos${cortes ? `, en muestras de más (${donde.join('; ')})` : ''}`);
  v.manda(() => { v.j.disconnect(); v.g.disconnect(); v.ctx.destination.channelCount = 2; v.ctx.destination.channelInterpretation = 'speakers'; v.g.connect(v.ctx.destination); }, '! tomas no'); await v.llega(x => x.tomas === false); await ms(300);
  mira(v.codigo === undefined && cables().filter(x => x.includes(tarjeta)).length === 2, `de vuelta a estéreo, por la que ha vuelto: ${cables().join(', ')}`);
  v.p.stdin.write('! fin\n'); mira(await v.acaba === 0, `sale con ${v.codigo} ${JSON.stringify(v.dice.filter(x => x.aviso || x.error))}`);
}
process.exitCode = mal ? 1 : 0;
