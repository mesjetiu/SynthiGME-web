#!/usr/bin/env node
// Junta capturas en hojas de contactos, cada una con su nombre debajo.
// Uso: node design/repaso/hojas.mjs <carpeta de capturas> <hoja.png> <ancho de cada una> [columnas] [filtro]
//      node design/repaso/hojas.mjs <antes>,<después> …   las mismas de dos carpetas, una al lado de otra
import { readdirSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [DE, HOJA, ancho = '420', columnas = '4', filtro = '.'] = process.argv.slice(2);
const carpetas = DE.split(',');
const nombres = readdirSync(carpetas.at(-1)).filter(f => f.endsWith('.png') && new RegExp(filtro).test(f)).sort();
const figuras = nombres.flatMap(n => carpetas.filter(c => existsSync(path.join(c, n))).map(c =>
  `<figure><img src="${pathToFileURL(path.resolve(c, n))}"><figcaption>${n.replace('.png', '')}${carpetas.length > 1 ? ` · ${path.basename(c)}` : ''}</figcaption></figure>`));
const navegador = await chromium.launch();
const p = await navegador.newPage({ viewport: { width: (Number(ancho) + 12) * Number(columnas) + 12, height: 800 } });
const pagina = `${path.resolve(HOJA)}.html`;
writeFileSync(pagina, `<meta charset="utf-8"><style>body{margin:12px;background:#777;display:grid;grid-template-columns:repeat(${columnas},${ancho}px);gap:12px;align-items:start}
figure{margin:0;background:#fff}img{display:block;width:100%}figcaption{font:14px sans-serif;padding:4px 8px}</style>${figuras.join('')}`);
await p.goto(pathToFileURL(pagina).href);
await p.screenshot({ path: HOJA, fullPage: true });
rmSync(pagina);
await navegador.close();
