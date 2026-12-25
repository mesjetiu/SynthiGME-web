// Los selectores, tocados de verdad en cada rótulo (src/assets/js/ui/zonasDeRotulo.js):
//   node design/selectores/probar.mjs pc|movil|pie
// Con el ratón (pc) o con el dedo, en la vista general sin bloquear, con «Sin desplazar» y en una ventana.
import { abrir } from '../tutoriales/servir.mjs';
import { probar } from './comun.mjs';

const [QUE = 'pc'] = process.argv.slice(2);
const [ancho, alto] = { movil: [764, 324], pie: [390, 780], pc: [1440, 810] }[QUE];
const { page, ctx, espera, parada, errores, cerrar } = await abrir({ ancho, alto, tactil: QUE !== 'pc', dpr: QUE === 'pc' ? 1 : 2 });
const cdp = QUE === 'pc' ? null : await ctx.newCDPSession(page);
const toca = async ([x, y]) => {
  if (!cdp) return page.mouse.click(x, y);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x, y }] });
  await espera(50);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const mal = await probar({ page, espera, parada, errores, toca, conDedo: !!cdp });
await cerrar();
process.exit(mal ? 1 : 0);
