// En Firefox con ventana, y con el ratón del servidor X (no el del guion): arrastrar un mando hasta fuera de la página, soltarlo allí, y ver si el siguiente se mueve.
//   NAVEGADOR=firefox PULSE_SERVER=unix:<socket> xvfb-run -a -s "-screen 0 1400x1000x24" node design/mono/raton_fuera.mjs
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import * as pw from 'playwright';
const launch = pw.firefox.launch.bind(pw.firefox); pw.firefox.launch = (o) => launch({ ...o, headless: false });
const { abrir } = await import('../tutoriales/servir.mjs');
const s = await abrir({ ancho: 1000, alto: 600, almacen: { 'synthigme-efectos-forzados': 'performance', 'synthigme-ask-before-restore': 'false' } }), { page } = s;
const r = spawn('python3', [fileURLToPath(new URL('raton_x.py', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
const da = async (l) => { r.stdin.write(l + '\n'); await once(r.stdout, 'data'); await s.espera(12); };
await page.evaluate(() => { window.__synthAnimateToPanel('panel-1', 100); }); await s.espera(2500);
const dibujo = await page.evaluate(() => {
  window.__t = []; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'mousedown', 'mouseup']) addEventListener(t, (e) => window.__t.push(`${t} ${e.clientX},${e.clientY} b${e.buttons}`), true);
  const ks = [...document.querySelectorAll('#panel-1 .knob')].map(el => ({ el, r: el.getBoundingClientRect() })).filter(({ el, r }) => r.y > 5 && r.bottom < 595 && r.x > 5 && r.right < 995 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)));
  window.__ks = ks.map(k => k.el); return { ox: mozInnerScreenX, oy: mozInnerScreenY, w: innerWidth, h: innerHeight, ks: ks.map(({ r }) => [r.x + r.width / 2, r.y + r.height / 2]) };
});
console.log(JSON.stringify({ ...dibujo, ks: dibujo.ks.length }));
const { ox, oy, ks } = dibujo, lee = () => page.evaluate(() => window.__ks.map(k => k.style.transform + (k.querySelector('[style*=rotate]')?.style.transform ?? '') + k.getAttribute('aria-valuenow')));
// Los que un arrastre corriente mueve: ni selectores ni contra el tope
const sube = {}; const vale = [];
for (const [k, [x, y]] of ks.entries()) { if (y < 80) continue; const antes = (await lee())[k]; await da(`m ${ox + x} ${oy + y}`); await da('d'); for (let j = 1; j <= 4; j++) await da(`m ${ox + x} ${oy + y - j * 12}`); await da('u'); await s.espera(60); if ((await lee())[k] !== antes) { vale.push(k); sube[k] = -48; } if (vale.length > 12) break; }
console.log('valen', vale.join());
let bien = 0, mal = 0;
for (const fuera of ['arriba', 'abajo']) for (let v = 0; v < 6; v++) {
  const a = vale[v], b = vale[v + 6], res = [];
  for (const [i, k] of [a, b].entries()) {
    const antes = await lee(), [x, y] = ks[k], a0 = i === 0 ? (fuera === 'arriba' ? -oy + 2 : 997 - oy) : y + sube[k];
    await page.evaluate(() => { window.__t.length = 0; });
    await da(`m ${ox + x} ${oy + y}`); await da('d'); 
    for (let j = 1; j <= 8; j++) await da(`m ${ox + x} ${oy + y + (a0 - y) * j / 8}`);
    await da('u'); await s.espera(120);
    const des = await lee(), t = await page.evaluate(() => window.__t.slice()), mov = antes.map((z, n) => (z !== des[n] ? n : -1)).filter(n => n >= 0);
    res.push(`${i ? 'dentro' : 'fuera'} mando ${k}: cambian [${mov}], ${t.filter(z => /pointerup/.test(z)).join() || 'SIN SOLTAR'}`);
    if (i) (mov.includes(k) ? bien++ : mal++);
  }
  console.log(fuera, v, res.join(' · '));
}
console.log(`tras soltar fuera, el siguiente mando se mueve en ${bien} de ${bien + mal}`);
r.stdin.end(); await s.cerrar(); process.exit(mal ? 1 : 0);
