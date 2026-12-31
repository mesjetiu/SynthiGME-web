/**
 * Con los rótulos puestos y con el general quitado: una perilla movida por MIDI (apagada y encendida), y el modo concierto con el dedo.
 * Todo ha de encenderse, girar y apagarse igual; lo único que cambia es que salga o no el rótulo.
 *
 *   node design/rotulos/midi_y_concierto.mjs      (Chromium, con dedos de verdad; sirve src/)
 */
import { abrir } from '../tutoriales/servir.mjs';

let mal = 0;
const comprobar = (si, que) => { if (!si) mal++; console.log(si ? '  ✓' : '  ✗', que); };

async function recorrer(tooltips) {
  const { page, ctx, espera, parada, errores, cerrar } = await abrir({ ancho: 900, alto: 420, tactil: true, almacen: { 'synthigme-tooltips': tooltips } });
  const cdp = await ctx.newCDPSession(page);
  const hecho = [];
  let rotulos = 0;
  const mirar = async (que, sel, atributo) => {
    const [valor, brillo, clase, n] = await page.evaluate(([s, a]) => {
      const el = document.querySelector(s);
      return [el.getAttribute(a), document.querySelectorAll('.is-tooltip-active, .is-tooltip-target').length, el.classList.contains('is-tooltip-active'), document.querySelectorAll('.knob-tooltip.is-visible, .matrix-tooltip.is-visible').length];
    }, [sel, atributo]);
    hecho.push(`${que}: ${valor} · encendidos ${brillo}${clase ? ' (este)' : ''}`);
    rotulos += n;
  };
  const tocar = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y }] });
  const centro = (sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const dedo = async ([x, y], sube = 0) => {
    await tocar('touchStart', x, y); await espera(50);
    for (let i = 1; i <= 8 && sube; i++) { await tocar('touchMove', x, y - sube * i / 8); await espera(25); }
    await tocar('touchEnd'); await espera(200);
  };
  const ir = async (id) => { await page.evaluate(p => window.__synthAnimateToPanel(p, 300), id); await espera(1200); await parada(); await espera(300); };
  const bloquear = (si) => page.evaluate(async (c) => (await import('/assets/js/navigation/bloqueoVista.js')).bloquearVista(c), { panLocked: si, zoomLocked: si });

  // MIDI: el mensaje entra por donde entran los de verdad, con la perilla ya aprendida
  await ir('panel-3');
  const PERILLA = '#panel-3 .knob[role="slider"]';
  await page.evaluate(async (sel) => {
    const { midiLearnManager: m } = await import('/assets/js/midi/midiLearnManager.js');
    if (!m._app) m.init(window._synthApp);
    m._enabled = true;
    const el = document.querySelector(sel);
    const destino = window.__destino = { moduleId: 'panel3-osc-1', controlType: 'knob', knobIndex: 0 };
    for (let i = 0; i < 9 && m._resolveControlElement(destino) !== el; i++) destino.knobIndex = i;
    if (m._resolveControl(destino)?.control?.rootEl !== el) throw new Error('la perilla de MIDI no es la que se mira');
    window.__cc = (value) => m._onMIDIMessage({ type: 'cc', deviceId: 'prueba', deviceName: 'prueba', channel: 0, cc: 20, value });
    m._learnTarget = destino;
    window.__cc(0);
  }, PERILLA);
  const cc = async (v) => { await page.evaluate(x => window.__cc(x), v); await espera(120); };
  await cc(40); await mirar('MIDI, con la perilla apagada', PERILLA, 'aria-valuenow');
  await dedo(await centro(PERILLA)); await mirar('un toque la enciende', PERILLA, 'aria-valuenow');
  await cc(90); await mirar('MIDI, encendida', PERILLA, 'aria-valuenow');
  await cc(127); await mirar('MIDI, al máximo', PERILLA, 'aria-valuenow');
  await espera(5600); await mirar('y se apaga sola', PERILLA, 'aria-valuenow');
  await cc(64); await mirar('MIDI, otra vez apagada', PERILLA, 'aria-valuenow');

  // Concierto: la vista bloqueada, y todo obedece al primer toque
  await bloquear(true);
  await dedo(await centro(PERILLA), 50); await mirar('concierto, girada al primer toque', PERILLA, 'aria-valuenow');
  await espera(5600); await mirar('concierto, sola', PERILLA, 'aria-valuenow');
  const RANGO = '#panel-3 .output-channel__switch';
  await dedo(await centro(RANGO)); await mirar('concierto, rango', RANGO, 'aria-label');
  await bloquear(false); await ir('panel-output'); await bloquear(true);
  const NIVEL = '#panel-output .output-channel__slider';
  await page.evaluate(s => new MutationObserver(() => {}).observe(document.querySelector(s), { attributes: true }), NIVEL);
  const nivel = async (que) => { await mirar(que, NIVEL, 'class'); hecho.push(`  nivel ${await page.evaluate(s => Number(document.querySelector(s).value).toFixed(2), NIVEL)}`); };
  await dedo(await centro(NIVEL), 40); await nivel('concierto, deslizador');
  await espera(5600); await nivel('concierto, deslizador solo');
  await bloquear(false); await ir('panel-5'); await bloquear(true);
  const pin = await page.evaluate(() => { const t = document.querySelector('#panel-5 table'), r = t.getBoundingClientRect(), m = Object.values(window._synthApp).find(o => o?.table === t); return [r.x + r.width * 20.5 / m.cols, r.y + r.height * 20.5 / m.rows]; });
  const pines = () => page.evaluate(() => JSON.stringify(window._synthApp.largeMatrixAudio.serialize()));
  for (const que of ['concierto, pin puesto', 'concierto, pin quitado']) {
    await dedo(pin); await mirar(que, '#panel-5', 'id'); hecho.push(`  ${await pines()}`);
  }
  // El service worker va bloqueado en estas pruebas, y src/ servida a secas da algún 404
  const suyos = errores.filter(e => !/ServiceWorker|status of 404/.test(e));
  comprobar(!suyos.length, `sin errores en la página ${suyos.slice(0, 3).join(' | ')}`);
  await cerrar();
  return { hecho, rotulos };
}

const con = await recorrer('true');
const sin = await recorrer('false');
console.log(con.hecho.map(h => `    ${h}`).join('\n'));
comprobar(con.rotulos >= 4 && sin.rotulos === 0, `rótulos a la vista: ${con.rotulos} puestos, ${sin.rotulos} quitados`);
const distintos = con.hecho.map((h, i) => [h, sin.hecho[i]]).filter(([a, b]) => a !== b);
comprobar(!distintos.length, `se enciende, gira y se apaga igual con ellos y sin ellos ${distintos.map(d => d.join(' ≠ ')).join('; ')}`);
console.log(mal ? `${mal} mal` : 'bien');
process.exit(mal ? 1 : 0);
