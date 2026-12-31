// Filma la felicitación. De momento, solo el modo de mirar: cada plano parado, con lo que se toca puesto hasta ahí.
//   node design/felicitacion/filmar.mjs mirar <carpeta> [planos: 0,5,12 o todos]
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';
import * as P from './partitura.mjs';
import { CAMARA } from './guion.mjs';
import { preparar } from './tocar.mjs';
import { ESTILO, PARCHES, ponerCamara } from './camara.mjs';

const [, , modo, carpeta, cuales = 'todos'] = process.argv;
if (modo !== 'mirar') throw new Error('modo: mirar');
await mkdir(carpeta, { recursive: true });
const { page, errores, cerrar } = await abrir({ ancho: 1920, alto: 1080, almacen: P.AJUSTES, parches: PARCHES });
await preparar(page);
await page.addStyleTag({ content: ESTILO });
await ponerCamara(page, CAMARA.map(p => ({ ...p, t: P.segundos(p.b) })));
console.log(JSON.stringify(await page.evaluate(() => C.medir())));
const lista = cuales === 'todos' ? CAMARA.map((_, k) => k) : cuales.split(',').map(Number);
for (const k of lista) {
  const [desde, hasta] = [CAMARA[k].b - 1, (CAMARA[k + 1]?.b ?? 189) - 1];
  await page.evaluate(async ({ k, gestos, teclas }) => { for (const s of teclas) S.on(s.lado, s.n); await C.ir(k); [...gestos, ...teclas].forEach(C.gesto); C.seguir(); await S.espera(900); C.seguir(); }, { k, teclas: P.SUCESOS.filter(s => s.que === 'nota' && s.b <= desde + 1 && s.b + s.d > desde + 1), gestos: P.SUCESOS.filter(s => s.b >= desde && s.b < hasta && s.que !== 'nota' && s.que !== 'boton').slice(0, 3) });
  await page.screenshot({ path: path.join(carpeta, `p${String(k).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 80 });
  await page.evaluate(() => { for (let n = 36; n < 97; n++) { S.off('upper', n); S.off('lower', n); } });
}
console.log('errores', errores.length, errores.slice(0, 2).join(' | ').slice(0, 300));
await cerrar();
