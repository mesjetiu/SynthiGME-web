// Las manos de sala_tocando.mjs: qué toca cada uno y a qué hora (con semilla: la misma, siempre lo mismo), y cómo se hace dentro de la página.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

export const BARATOS = { girar: 45, pin: 20, tecla: 25, joystick: 10 };
export const CAROS = ['ventana', 'secuencia', 'sonido'];

/** Una lista de { t (ms), quien, que, azar }. `quien` 0 es el que suena; los demás, los que tocan. */
export function plan({ semilla = 1, manos, minutos, porMinuto = 20, cadaCaro = 40, cuales }) {
  let s = semilla * 7919 + 13; const azar = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const baratos = Object.entries(BARATOS).filter(([k]) => cuales.includes(k)), caros = CAROS.filter(k => cuales.includes(k));
  const total = baratos.reduce((n, [, p]) => n + p, 0), fin = minutos * 60000, cada = 60000 / porMinuto, lista = [];
  const cual = () => { let x = azar() * total; for (const [k, p] of baratos) if ((x -= p) < 0) return k; return baratos.at(-1)[0]; };
  if (total) for (const [i, quien] of manos.entries()) for (let t = 1000 + cada * i / manos.length; t < fin - 4000; t += cada * (0.6 + 0.8 * azar())) lista.push({ t, quien, que: cual(), azar: [azar(), azar(), azar(), azar()] });
  // Lo caro, a su hora fija y por turno: así cada minuto lleva lo mismo
  if (caros.length && manos.length) for (let k = 0, t = cadaCaro * 500; t < fin - 10000; t += cadaCaro * 1000, k++) lista.push({ t, quien: manos[k % manos.length], que: caros[k % caros.length], azar: [azar(), azar(), azar(), azar()] });
  return lista.sort((a, b) => a.t - b.t);
}

/** Lo que se mete en la página. Cada gesto apunta en `gestos` [qué, empieza, acaba, detalle], a la hora de su ordenador. */
function MANOS({ base, otros, prisa = 1 }) {
  const app = window._synthApp, mandos = window.__sala_mandos.mandosDe(app), espera = (ms) => new Promise(r => setTimeout(r, ms / prisa));   // `prisa`: para repetir mucho sin medir tiempos (crece.mjs)
  const M = window.__manos = { gestos: [], fallos: [], mandos };
  const apunta = async (que, detalle, fn) => { const g = [que, Date.now(), 0, detalle]; M.gestos.push(g); try { await fn(g); } catch (e) { M.fallos.push(`${que} ${detalle}: ${e.message}`); } g[2] = Date.now(); };
  const giran = [...mandos].filter(([k, m]) => /^(osc\/\d+\/(pulse|sine|triangle|sawtooth|frequency)|(lp|hp)\/\d\/|salida\/\d\/(level|filter|pan))/.test(k) && typeof m.leer() === 'number').map(([k]) => k);
  // Por reloj y no por pasos: si la página va cargada, un dedo da menos pasos, no tarda más
  const recorre = async (ms, fn) => { const t0 = performance.now(); let x = 0; while (x < 1) { x = Math.min(1, (performance.now() - t0) * prisa / ms); fn(x); await espera(33); } };
  // Un dedo que no existe no se puede capturar: que no lance
  for (const f of ['setPointerCapture', 'releasePointerCapture']) { const real = Element.prototype[f]; Element.prototype[f] = function (id) { if (id < 9000) return real.call(this, id); }; }
  let dedo = 9000;
  M.leer = () => {
    const r = {}; for (const [k, m] of mandos) r[k] = m.leer();
    for (const n of ['largeMatrixAudio', 'largeMatrixControl']) for (const [f, c, color] of app[n].pinesPuestos()) r[`${n}/${f}/${c}`] = color;
    return r;
  };
  M.hacer = {
    // Arrastra en 0,7 s, espera, y lo devuelve: el sonido no se va yendo y todos los minutos se parecen
    girar: (a) => { const k = giran[Math.floor(a[0] * giran.length)], m = mandos.get(k); return apunta('girar', k, async (g) => {
      const de = m.leer(), el = m.el(), id = ++dedo, r = el?.getBoundingClientRect(), x = r && r.x + r.width / 2, y = r && r.y + r.height / 2, alto = (a[1] < 0.5 ? -1 : 1) * (30 + 90 * a[2]);
      const mueve = (tipo, dy) => el.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'mouse', isPrimary: true, button: tipo === 'pointermove' ? -1 : 0, buttons: tipo === 'pointerup' ? 0 : 1, clientX: x, clientY: y + dy }));
      let max = 0;
      if (el) {
        mueve('pointerdown', 0);
        await recorre(700, (x) => { mueve('pointermove', alto * x); max = Math.max(max, Math.abs(m.leer() - de)); });
        await espera(250);
        await recorre(700, (x) => mueve('pointermove', alto * (1 - x)));
        mueve('pointerup', 0);
      }
      if (!max) { // Los deslizadores no se arrastran así: el valor, a pasitos
        g[3] += ' (a pasitos)';
        const hasta = /frequency|level|Level/.test(k) ? Math.max(0, Math.min(10, de + (de > 5 ? -1 : 1) * (1 + 3 * a[2]))) : de * 0.5 + 0.1;
        await recorre(700, (x) => m.poner(de + (hasta - de) * x));
        await espera(250);
      }
      if (m.leer() !== de) m.poner(de);
    }); },
    pin: async (a) => {
      const n = a[0] < 0.7 ? 'largeMatrixAudio' : 'largeMatrixControl', mx = app[n], hay = (f, c) => mx.pinesPuestos().some(([x, y]) => x === f && y === c);
      let f, c, b; for (let i = 0; i < 40 && !b; i++) { f = Math.floor(a[1] * 60 + i * 7) % 60; c = Math.floor(a[2] * 60 + i * 11) % 60; b = hay(f, c) ? null : mx.getPinElement(f, c); if (b?.disabled || b?.classList.contains('hidden')) b = null; }
      if (!b) return M.fallos.push('pin: no encuentro sitio');
      await apunta('pin', `${n.slice(11)} ${f}/${c}`, async () => { b.click(); await espera(50); if (!hay(f, c)) throw new Error('no se ha puesto'); });
      await espera(2000 + 4000 * a[3]);
      if (hay(f, c)) await apunta('pin', `quita ${n.slice(11)} ${f}/${c}`, () => mx.getPinElement(f, c).click());   // si entretanto se abrió otro sonido, ya no está
    },
    tecla: (a) => { const note = 48 + Math.floor(a[0] * 25), keyboardId = a[1] < 0.6 ? 'keyboard-upper' : 'keyboard-lower'; return apunta('tecla', `${keyboardId.slice(9)} ${note}`, async () => {
      const da = (type, n) => document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId, type, note: n, velocity: type === 'noteon' ? 90 : 0 } }));
      for (const paso of [0, 2, 4]) { da('noteon', note + paso); await espera(180 + 250 * a[2]); da('noteoff', note + paso); await espera(40); }
    }); },
    joystick: (a) => { const lado = a[0] < 0.5 ? 'left' : 'right'; return apunta('joystick', lado, async () => {
      const x = mandos.get(`joystick/${lado}/x`), y = mandos.get(`joystick/${lado}/y`), dx = x.leer(), dy = y.leer();
      await recorre(1500, (v) => { const w = 2 * Math.PI * v, r = 0.8 * Math.sin(w / 2); x.poner(r * Math.cos(w)); y.poner(r * Math.sin(w)); });
      x.poner(dx); y.poner(dy);
    }); },
    ventana: async (a) => {
      const id = ['panel-3', 'panel-5', 'panel-2'][Math.floor(a[0] * 3)], item = document.querySelector(`.pip-menu__item[data-panel-id="${id}"]`);
      await apunta('ventana', `abre y maximiza ${id}`, async () => { item.click(); for (let i = 0; i < 40 && !document.querySelector('.pip-maximize'); i++) await espera(50); await espera(400); const b = document.querySelector('.pip-maximize'); if (!b) throw new Error('no se ha abierto'); b.click(); await espera(300); });
      await espera(4000);
      await apunta('ventana', `cierra ${id}`, async () => { item.click(); await espera(300); });
    },
    secuencia: async () => {
      const pulsa = (n) => document.querySelector(`[data-button-name=${n}]`).click(), corre = () => app._sequencerModule.marcha.transporte !== 0, iba = corre();
      await apunta('secuencia', iba ? 'para' : 'arranca', async () => { pulsa(iba ? 'stop' : 'runForward'); await espera(400); });
      await espera(iba ? 1500 : 6000);
      await apunta('secuencia', iba ? 'arranca' : 'para', async () => { pulsa(iba ? 'runForward' : 'stop'); await espera(400); });
    },
    sonido: async (a) => {
      const abre = (id) => apunta('sonido', id, async () => { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); await espera(1500); });
      await abre(otros[Math.floor(a[0] * otros.length)]); await espera(9000); await abre(base);
    }
  };
}

let fuente;
export async function darManos(page, opciones) {
  fuente ??= (await build({ entryPoints: [fileURLToPath(new URL('../../src/assets/js/sala/mandos.js', import.meta.url))], bundle: true, write: false, format: 'iife', globalName: '__sala_mandos', logLevel: 'error' })).outputFiles[0].text;
  await page.evaluate(`${fuente};window.__sala_mandos=__sala_mandos;`);
  await page.evaluate(MANOS, opciones);
}
