/**
 * El apartado de rótulos de Ajustes, en un navegador de verdad: con todo puesto, qué dice cada rótulo del instrumento (para comparar dos
 * versiones); y con el general quitado, que no sale ninguno y que todo se enciende y obedece igual, con el ratón y con el dedo.
 *
 *   node design/rotulos/apartado.mjs <url> <carpeta> [<url de antes>]      NAVEGADOR=firefox | NAVEGADOR=webkit WEBKIT=<pw_run.sh>
 */
import { chromium, firefox, webkit } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const [url, carpeta, antes] = process.argv.slice(2);
const { NAVEGADOR = 'chromium', WEBKIT } = process.env;
const navegador = await { chromium, firefox, webkit }[NAVEGADOR].launch({
  executablePath: WEBKIT, args: NAVEGADOR === 'chromium' ? ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] : []
});
mkdirSync(carpeta, { recursive: true });
let mal = 0;
const comprobar = (si, que) => { if (!si) mal++; console.log(si ? '  ✓' : '  ✗', que); };

async function abrir(donde, ajustes = {}, pantalla = { viewport: { width: 1440, height: 900 } }) {
  const page = await (await navegador.newContext(pantalla)).newPage();
  page.on('pageerror', e => { if (!/setPointerCapture|object can not be found/i.test(e.message)) comprobar(false, `error en la página: ${e.message}`); });
  await page.addInitScript((a) => {
    const puestos = { language: 'es', 'telemetry-enabled': 'false', 'invitacion-vista': 'true', 'encender-al-abrir': 'true', 'vista-general': 'plana', ...a };
    for (const [k, v] of Object.entries(puestos)) localStorage.setItem(`synthigme-${k}`, v);
  }, ajustes);
  await page.goto(donde);
  await page.waitForFunction(() => window._synthApp?._panel1FilterUIs && document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
  await page.waitForTimeout(5000);
  return page;
}

/** Pasa por encima de cada mando y apunta lo que sale: { mando: rótulo }. */
const recorrer = (page) => page.evaluate(() => {
  const dice = {};
  const SEL = '.knob, .output-channel__slider, .panel7-joystick-pad, .synth-toggle, .rotary-switch, .output-channel__switch, [data-switch-name], .panel7-seq-button, .gould-button, .gould-slider, .voltmeter';
  [...document.querySelectorAll(SEL)].forEach((el, i) => {
    const manda = (tipo, burbujea) => el.dispatchEvent(new PointerEvent(tipo, { pointerType: 'mouse', pointerId: 1, isPrimary: true, bubbles: burbujea }));
    document.querySelectorAll('.knob-tooltip').forEach(r => r.remove());
    manda('pointerover', true); manda('pointerenter', false); el.dispatchEvent(new MouseEvent('mouseenter'));
    const r = document.querySelector('.knob-tooltip.is-visible');
    dice[`${i} ${el.className.split(' ')[0]}`] = r ? r.innerHTML : null;
    manda('pointerleave', false); el.dispatchEvent(new MouseEvent('mouseleave'));
  });
  return dice;
});

/** Una de cada clase, con el dedo: qué se enciende, qué cambia y qué se apaga. Los rótulos van aparte. */
async function conElDedo(page) {
  const hecho = [];
  let rotulos = 0;
  const mirar = async (que, sel, estado) => {
    const v = await page.evaluate(([s, e]) => {
      const el = document.querySelector(s);
      return [e && el.getAttribute(e), !!document.querySelector('.is-tooltip-active, .is-tooltip-target'), document.querySelectorAll('.knob-tooltip.is-visible, .matrix-tooltip.is-visible').length, document.querySelectorAll('.knob-tooltip, .matrix-tooltip').length];
    }, [sel, estado]);
    hecho.push([que, v[0], v[1]]);
    rotulos += v[3];
  };
  // El dedo, en el centro de lo que se toca; con `sube`, además lo arrastra
  const dedo = (sel, sube = 0) => page.evaluate(async ([s, arriba]) => {
    const el = document.querySelector(s);
    const r = el.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const espera = ms => new Promise(f => setTimeout(f, ms));
    const p = (tipo, yy, burbujea = true) => el.dispatchEvent(new PointerEvent(tipo, { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: burbujea, cancelable: true, clientX: x, clientY: yy, buttons: tipo === 'pointerup' ? 0 : 1 }));
    const t = (tipo, yy) => {
      const ev = new Event(tipo, { bubbles: true, cancelable: true });
      const toques = [{ clientX: x, clientY: yy, identifier: 7, target: el }];
      Object.defineProperties(ev, { touches: { value: tipo === 'touchend' ? [] : toques }, changedTouches: { value: toques } });
      return el.dispatchEvent(ev);
    };
    p('pointerover', y); p('pointerenter', y, false); p('pointerdown', y); t('touchstart', y);
    for (let i = 1; i <= arriba; i++) { p('pointermove', y - i * 4); t('touchmove', y - i * 4); await espera(20); }
    await espera(arriba ? 100 : 40);
    p('pointerup', y - arriba * 4); const sigue = t('touchend', y - arriba * 4); p('pointerleave', y, false);
    if (!arriba && sigue) el.click();
    await espera(60);
  }, [sel, sube]);
  const ir = async (panel) => { await page.evaluate(p => window.__synthAnimateToPanel(p), panel); await page.waitForTimeout(1500); };
  await ir('panel-3');
  const PERILLA = '#panel-3 .knob[role="slider"]';
  await dedo(PERILLA); await mirar('perilla, un toque', PERILLA, 'aria-valuenow');
  await dedo(PERILLA, 12); await mirar('perilla, girada', PERILLA, 'aria-valuenow');
  await page.waitForTimeout(5600); await mirar('perilla, sola', PERILLA, 'aria-valuenow');
  const RANGO = '#panel-3 .output-channel__switch';
  await dedo(RANGO); await mirar('rango', RANGO, 'aria-label');
  await ir('panel-output');
  await dedo('.output-channel__slider'); await mirar('deslizador, un toque', '.output-channel__slider', 'class');
  await dedo('#panel-output .output-channel__switch'); await mirar('interruptor', '#panel-output .output-channel__switch', 'aria-label');
  await dedo('.panel7-joystick-pad'); await mirar('joystick, un toque', '.panel7-joystick-pad', 'aria-valuetext');
  await dedo('[data-switch-name="runClock"]'); await mirar('secuenciador', '[data-switch-name="runClock"]', 'aria-label');
  await ir('panel-4');
  await dedo('.voltmeter'); await mirar('voltímetro', '.voltmeter', 'class');
  // Un pin, con el dedo del navegador: el primer toque lo elige y el segundo lo pone
  await ir('panel-5');
  const [x, y] = await page.evaluate(() => { const r = document.querySelector('#panel-5 table').getBoundingClientRect(); return [r.left + r.width * 0.3, r.top + r.height * 0.3]; });
  for (const que of ['pin, un toque', 'pin, otro']) {
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(500);
    await mirar(que, '#panel-5 table', 'class');
    hecho.at(-1)[1] = await page.evaluate(() => { const p = document.querySelector('#panel-5 .is-tooltip-target'); return p && `${p.dataset.row},${p.dataset.col} ${p.classList.contains('active')}`; });
  }
  return { hecho, rotulos };
}

const con = await abrir(url);
const ahora = await recorrer(con);
const llenos = Object.values(ahora).filter(Boolean).length;
writeFileSync(`${carpeta}/${NAVEGADOR}.json`, JSON.stringify(ahora, null, 1));
comprobar(llenos > 100, `con todo puesto, ${llenos} rótulos de ${Object.keys(ahora).length} mandos`);
if (antes) {
  const viejos = await recorrer(await abrir(antes));
  const distintos = Object.keys({ ...viejos, ...ahora }).filter(k => viejos[k] !== ahora[k]);
  comprobar(distintos.length === 0, `iguales que antes: ${distintos.length} distintos ${distintos.slice(0, 3).map(k => `${k}: ${viejos[k]} → ${ahora[k]}`).join('; ')}`);
}
const sin = await abrir(url, { tooltips: 'false' });
const callados = Object.values(await recorrer(sin)).filter(Boolean).length;
comprobar(callados === 0, `con el general quitado, ${callados} rótulos con el ratón`);

const MOVIL = { viewport: { width: 800, height: 360 }, hasTouch: true };
// El tacto de la de antes, para saber si algo raro es de ahora o ya estaba
if (antes) {
  const [v, h] = [await conElDedo(await abrir(antes, {}, MOVIL)), await conElDedo(await abrir(url, {}, MOVIL))];
  comprobar(JSON.stringify(v.hecho) === JSON.stringify(h.hecho), `con el dedo, igual que antes\n    ${v.hecho.map(x => x.join(' ')).join('\n    ')}`);
  if (JSON.stringify(v.hecho) !== JSON.stringify(h.hecho)) console.log('   ahora:', h.hecho.map(x => x.join(' ')).join('\n    '));
}
const [a, b] = [await conElDedo(await abrir(url, {}, MOVIL)), await conElDedo(await abrir(url, { tooltips: 'false' }, MOVIL))];
comprobar(a.rotulos > 4 && b.rotulos === 0, `con el dedo: ${a.rotulos} rótulos puestos, ${b.rotulos} quitados`);
comprobar(JSON.stringify(a.hecho) === JSON.stringify(b.hecho), `y todo se enciende, obedece y se apaga igual\n    ${a.hecho.map(h => h.join(' ')).join('\n    ')}`);
if (JSON.stringify(a.hecho) !== JSON.stringify(b.hecho)) console.log('   sin rótulos:', b.hecho.map(h => h.join(' ')).join('\n    '));

await navegador.close();
console.log(mal ? `${mal} mal` : 'bien', NAVEGADOR);
process.exit(mal ? 1 : 0);
