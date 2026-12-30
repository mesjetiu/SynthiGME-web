#!/usr/bin/env node
// Abre la web en Chromium con el apuntador puesto, la toca entera (los 14 sonidos y acciones al azar con semilla) y dice qué ha pedido al navegador.
//   node motor/apunta/lista.mjs <carpeta de salida> [acciones=200]
import { mkdirSync, writeFileSync } from 'node:fs';
import { abrir } from '../../design/tutoriales/servir.mjs';
import { DENTRO } from '../../design/mono/dentro.mjs';
import { APUNTAR } from './apuntar.js';
import { leer } from './formato.js';

const [, , carpeta, cuantas = 200] = process.argv;
if (!carpeta) { console.error('falta la carpeta de salida'); process.exit(2); }
mkdirSync(carpeta, { recursive: true });
let s = 12345; const azar = () => (s = (s * 48271) % 2147483647) / 2147483647;
const PESOS = 'mando mando mando mando pin pin pin quita quita color deshace rehace tecla tecla secuencia secuencia reinicia ventana'.split(' ');

const { page, errores, cerrar } = await abrir({ antes: APUNTAR, ancho: 1000, alto: 600, almacen: { 'synthigme-efectos-forzados': 'performance', 'synthigme-ask-before-restore': 'false' } });
page.setDefaultTimeout(120000);
page.on('dialog', d => d.accept().catch(() => {}));
await page.evaluate(() => { window.__vigila = { fallos: [], worklets: [], oidos: [] }; });
await page.evaluate(DENTRO);
const foto = (nombre) => page.evaluate((n) => { const a = window.__apunta; return { nombre: n, ordenes: a.ordenes.length, tandas: a.tandas, vivos: a.vivos() }; }, nombre);
const hacer = (que, a = [azar(), azar(), azar(), azar()]) => page.evaluate((x) => window.__mono.hacer(x).then(r => r.fallos), { que, a });
const fotos = [await foto('al abrir')], fallos = [];
await page.evaluate(() => window.__mono.empezar()); fotos.push(await foto('mandos de tope a tope'));
for (let i = 0; i < 14; i++) {
  fallos.push(...await hacer('sonido', [(i + 0.5) / 14, 0.5, 0, 0]));
  for (const que of ['tecla', 'tecla', 'mando', 'quita', 'deshace']) fallos.push(...await hacer(que));
  fotos.push(await foto(`sonido ${i + 1}`));
}
for (let i = 0; i < +cuantas; i++) fallos.push(...await hacer(PESOS[Math.floor(azar() * PESOS.length)]));
fotos.push(await foto('al azar'));
await page.evaluate(async () => { const m = await import('/assets/js/encendido.js'); await m.apagar(); await new Promise(r => setTimeout(r, 1500)); await m.encender(); await new Promise(r => setTimeout(r, 1500)); });
fotos.push(await foto('apagar y encender'));
const A = await page.evaluate(() => { const a = window.__apunta; return { ...a, bloques: a.bloque(), bloque: 0, plano: 0, vivos: 0 }; });
await cerrar();

const texto = [`motor 1 ${A.sampleRate} ${A.bloques}`, ...A.ordenes].join('\n');
writeFileSync(`${carpeta}/lista.txt`, texto);
let mal = null, g; try { g = leer(texto); } catch (e) { mal = e.message; }
const piezas = {}, params = {}, mensajes = {}, props = {}, nodo = new Map(); let mayor = 0;
for (const l of A.ordenes) {
  const [q, a, b, c, ...r] = l.split(' '), [id, par] = (a ?? '').split('.'), de = nodo.get(id) ?? 'salida', mas = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
  if (q === 'n') { const n = b === 'worklet' ? `${c} ${r[0]}>${r[1]} [${r[2]}]` : b; nodo.set(a, b === 'worklet' ? c : b); mas(piezas, n); }
  if (q === 'p') mas(params, `${de}.${par} =`); if (q === 'e') mas(params, `${de}.${par} ${b}`);
  if (q === '+' && c.includes('.')) mas(params, `${nodo.get(c.split('.')[0])}.${c.split('.')[1]} <- señal`);
  if (q === 'v') mas(props, `${de}.${b}${c[0] === '#' ? '' : `=${c}`}`);
  if (q === 'm') { const t = [b, c, ...r].filter(Boolean), tipo = t.find(x => /^(type|\.)=/.test(x)) ?? '?'; mas(mensajes, `${de} ${tipo} {${t.filter(x => x !== tipo).map(x => x.split('=')[0]).slice(0, 5)}}`); }
}
if (g) mayor = Math.max(...g.tandas.map(t => t.ordenes.length));
const { ordenes, ...resto } = A;
writeFileSync(`${carpeta}/lista.json`, JSON.stringify({ mal, mayor, fotos, piezas, props, params, mensajes, ...resto, fallos, errores }, null, 1));
console.log(JSON.stringify({ mal, mayor, ordenes: ordenes.length, fallos: fallos.length, errores: errores.length }));
