import { abrir } from './abrir.mjs';
const { page, cerrar } = await abrir();
const r = await page.evaluate(() => {
  const p = document.getElementById('panel-output');
  const out = [];
  // ¿Los transformados son offsetParent?
  for (const el of p.querySelectorAll('.knob-inner, .toggle-svg-container, .output-channel__knob-wrap, .panel7-joystick-knobs')) {
    const k = el.firstElementChild; if (!k) continue;
    out.push(`${el.className.slice(0,30)} pos=${getComputedStyle(el).position} tf=${getComputedStyle(el).transform.slice(0,30)} hijo.offsetParent=${k.offsetParent?.className?.slice(0,30)}`);
    if (out.length > 6) break;
  }
  const t0 = performance.now();
  let n = 0; for (const el of p.querySelectorAll('*')) { if (el.offsetParent !== undefined) { n += el.offsetLeft; } }
  const t1 = performance.now();
  p.style.contentVisibility = 'hidden';
  const t2 = performance.now();
  const muestras = [];
  for (const el of [...p.querySelectorAll('.knob-center, .output-channel__slider, img')].slice(0, 5)) muestras.push(`${el.className.slice(0,20)} ${el.offsetLeft},${el.offsetTop},${el.offsetWidth}x${el.offsetHeight}`);
  const t3 = performance.now();
  let m = 0; for (const el of p.querySelectorAll('*')) { m += getComputedStyle(el).transform.length + el.offsetLeft; }
  const t4 = performance.now();
  let m2 = 0; for (const el of p.querySelectorAll('*')) { m2 += getComputedStyle(el).transform.length + el.offsetLeft; }
  const t5 = performance.now();
  return { out, tVisible: t1 - t0, primera: t3 - t2, todo: t4 - t3, segunda: t5 - t4, muestras, pw: p.offsetWidth, ph: p.offsetHeight, panelBg: getComputedStyle(p).backgroundColor + ' ' + getComputedStyle(p).backgroundImage.slice(0,40) + ' border ' + getComputedStyle(p).border };
});
console.log(JSON.stringify(r, null, 1));
await cerrar();
