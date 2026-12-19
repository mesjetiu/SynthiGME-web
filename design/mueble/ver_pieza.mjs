#!/usr/bin/env node
// Pasa una pieza del mueble (un SVG de src/assets/panels/) a PNG, para mirarla suelta.
// Uso:  node design/mueble/ver_pieza.mjs <svg> <png> [ancho en px] [color de fondo]
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const [, , svg, png, ancho = '1640', fondo = '#000'] = process.argv;
if (!svg || !png) { console.error('Uso: ver_pieza.mjs <svg> <png> [ancho] [fondo]'); process.exit(1); }
const datos = (await readFile(svg)).toString('base64');
const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: Number(ancho), height: 800 }, deviceScaleFactor: 1 });
await pagina.setContent(`<body style="margin:0;background:${fondo}"><img style="width:100%;display:block" src="data:image/svg+xml;base64,${datos}"></body>`);
await pagina.locator('img').evaluate(img => img.decode());
await pagina.locator('img').screenshot({ path: png });
await navegador.close();
