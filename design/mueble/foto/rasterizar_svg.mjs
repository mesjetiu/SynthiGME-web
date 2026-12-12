#!/usr/bin/env node
// Pasa un SVG a PNG a escala 1 con Chromium (Playwright), para superponer las
// piezas del mueble (src/assets/panels/mueble_*.svg) con las fotos
// enderezadas (superponer_mueble.py). Python no tiene aquí con qué pintar SVG.
//
// Uso: node design/mueble/foto/rasterizar_svg.mjs entrada.svg salida.png
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

function chromiumDeCache() {
  if (process.env.PW_EXE) return process.env.PW_EXE;
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  if (!existsSync(cache)) return undefined;
  for (const d of readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
    const exe = path.join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

const [entrada, salida] = process.argv.slice(2);
if (!entrada || !salida) {
  console.error('Uso: rasterizar_svg.mjs entrada.svg salida.png');
  process.exit(2);
}
const svg = await readFile(entrada, 'utf8');
const m = svg.match(/<svg[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/);
if (!m) { console.error(`${entrada}: sin width/height en <svg>`); process.exit(1); }
const [w, h] = [Math.ceil(Number(m[1])), Math.ceil(Number(m[2]))];
const navegador = await chromium.launch({ executablePath: chromiumDeCache() });
const page = await navegador.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
await page.screenshot({ path: salida, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
await navegador.close();
console.log(`${salida}: ${w} × ${h}`);
