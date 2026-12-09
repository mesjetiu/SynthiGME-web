// node cajas_texto.mjs entrada.svg salida.json: texto, x, y, transform, clase, caja (getBBox) y matriz de cada <text>,
// con el Chromium de Playwright (la sans-serif es la de esta máquina: para centros, mejor medir con la fuente del dibujo)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path'; import os from 'node:os';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const { chromium } = createRequire(R + '/package.json')('playwright');
const [,, ent, sal] = process.argv;
const svg = readFileSync(ent, 'utf8');

const cache = path.join(os.homedir(), '.cache/ms-playwright');
const d = readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse()[0];
const b = await chromium.launch({ executablePath: path.join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell') });
const p = await b.newPage();
await p.setContent(`<html><body style="margin:0">${svg}</body></html>`);
const r = await p.evaluate(() => [...document.querySelectorAll('text')].map(t => {
  const bb = t.getBBox(); const m = t.getCTM(); const s = t.ownerSVGElement.getScreenCTM().inverse().multiply(t.getScreenCTM());
  return { s: t.textContent, x: +t.getAttribute('x'), y: +t.getAttribute('y'), tr: t.getAttribute('transform'), cls: t.getAttribute('class'),
           bb: [bb.x, bb.y, bb.width, bb.height], m: [s.a, s.b, s.c, s.d, s.e, s.f] };
}));
writeFileSync(sal, JSON.stringify(r));
await b.close();
console.log(r.length);
