#!/usr/bin/env node
// Pinta los fondos de los paneles 5 y 6 a 1520 px (el doble del panel, 760)
// para medir a ojo dónde caen las franjas de rótulos de las matrices.
// Uso: node design/cabeceras-matrices/ver_fondos.mjs <carpetaSalida>
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SALIDA = path.resolve(process.argv[2] || '.');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1520, height: 1520 } });
for (const n of [5, 6]) {
  await p.goto(`file://${RAIZ}/src/assets/panels/panel${n}_bg.svg`);
  await p.evaluate(() => { const s = document.documentElement; s.setAttribute('width', 1520); s.setAttribute('height', 1520); });
  await p.screenshot({ path: path.join(SALIDA, `p${n}.png`) });
}
await b.close();
