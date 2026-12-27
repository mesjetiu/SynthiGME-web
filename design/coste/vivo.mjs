#!/usr/bin/env node
// ¿Sigue viva la pantalla con un sonido puesto? Qué cambia en cuatro segundos: textos, luces y lienzos (el visor del secuenciador, los pilotos, el trazo).
//   node design/coste/vivo.mjs <web|escritorio> [sonido]     NAVEGADOR=firefox|webkit; para el escritorio, antes: node scripts/build.mjs --outdir=dist-app
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';

const [web = '../../src', sonido = 'ritmo'] = process.argv.slice(2);
async function escritorio() {
  const datos = mkdtempSync(join(tmpdir(), 'synthi-vivo-'));
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', ...(process.env.SIN_SANDBOX ? ['--no-sandbox'] : [])] });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const page = await app.firstWindow(), errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.waitForLoadState('load');
  await page.evaluate(() => { for (const k of ['synthigme-encender-al-abrir', 'synthigme-invitacion-vista']) localStorage.setItem(k, 'true'); });
  await page.reload();
  return { page, errores, cerrar: async () => { await app.close(); rmSync(datos, { recursive: true, force: true }); } };
}
const { page, errores, cerrar } = web === 'escritorio' ? await escritorio() : await abrir({ web });
try {
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 11, null, { timeout: 60000 });
  await page.waitForTimeout(8000);
  const r = await page.evaluate(async (id) => {
    const espera = (ms) => new Promise(f => setTimeout(f, ms)), cambios = {}, suma = (k) => { cambios[k] = (cambios[k] ?? 0) + 1; };
    document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
    await espera(6000);
    const mira = new MutationObserver(l => l.forEach(m => { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (e) suma(`${m.type === 'attributes' ? m.attributeName : 'texto'} ${e.id && !/\d{3}/.test(e.id) ? `#${e.id}` : `.${String(e.getAttribute('class')).split(' ')[0]}`}`); }));
    mira.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style'] });
    const huella = new Map();
    for (let k = 0; k < 20; k++) {
      for (const c of document.querySelectorAll('canvas')) { let d; try { d = c.toDataURL(); } catch { continue; } if (huella.has(c) && huella.get(c) !== d) suma(`lienzo .${String(c.className).split(' ')[0]}${c.id ? `#${c.id}` : ''}`); huella.set(c, d); }
      await espera(200);
    }
    return cambios;
  }, sonido);
  console.log(`${process.env.NAVEGADOR ?? (web === 'escritorio' ? 'escritorio' : 'chromium')}, ${sonido}: errores ${errores.length}`, errores.slice(0, 2).join(' ').slice(0, 200));
  for (const [k, n] of Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ${String(n).padStart(5)}  ${k}`);
} finally { await cerrar(); }
process.exit(0);
