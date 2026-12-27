// El peor de los primeros catorce colchones, por condición y sonido, con su media; de lo que saca abriendo.mjs, con «== <condición> · …» delante de cada página.
//   node design/coste/peores.mjs <fichero>     (*) con más de 40 de compañía: con el PC ocupado
import { readFileSync } from 'node:fs';
const de = {}; let q = '?', carga = '';
for (const l of readFileSync(process.argv[2], 'utf8').split('\n')) {
  const c = l.match(/^== (\S+ · colchón \d+).*carga (\S+)/); if (c) { [, q, carga] = c; continue; }
  const m = l.match(/^(\w+) +(\d+) huecos .*en %: ([\d .]+) … normal (\d+).*compañía (-?\d+)/); if (!m) continue;
  const x = (de[`${m[1].padEnd(10)} ${q}`] ??= []), n = m[3].trim().split(/\s+/).map(Number);
  x.push({ peor: Math.max(...n), h: +m[2], normal: +m[4], comp: +m[5], carga });
}
const media = (v) => (v.reduce((a, b) => a + b, 0) / v.length).toFixed(0);
for (const [k, x] of Object.entries(de).sort()) console.log(`${k.padEnd(36)} ${x.map(y => y.peor + (y.comp > 40 ? '*' : '')).join(' · ')} → media ${media(x.map(y => y.peor))}; ya puesto ${media(x.map(y => y.normal))}; huecos ${x.map(y => y.h).join(' ')}; compañía ${x.map(y => y.comp).join(' ')}; carga ${x.map(y => y.carga).join(' ')}`);
