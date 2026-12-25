// La caja de conexiones en un móvil tumbado, donde no cabe entera: que se desplace con el dedo desde cualquier parte de la
// lista, hasta el final; que no se desplace de lado, y que no se salga de la ventana.
//
//   node design/regleta/probar_caja_baja.mjs [captura.png]     WEB=docs, para lo compilado
import { abrirSynthi, acercar, servir } from './servir.mjs';

let mal = 0;
const ok = (bien, que, detalle = '') => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${que} ${detalle}`); };
const s = await servir();
for (const [width, height] of [[802, 325], [764, 312], [568, 270], [390, 780]]) {
  const { navegador, ctx, p, errores } = await abrirSynthi({ contexto: { viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, url: s.url });
  const cdp = await ctx.newCDPSession(p);
  for (const nombre of ['mic-1', 'out-1']) {
    await acercar(p, nombre === 'mic-1' ? 'panel-c' : 'panel-a');
    await p.evaluate((id) => {
      const { caja, clavijas, conexiones } = window._synthApp.regleta;
      // Como la primera vez, con la fila que pide el micrófono
      Object.defineProperty(conexiones.modal, 'faltaElMicrofono', { configurable: true, get: () => true });
      caja.cerrar(); caja.abrir(clavijas.enchufes.get(id).enchufe);
    }, nombre);
    await p.waitForTimeout(500);
    const mide = () => p.evaluate(() => {
      const [l, c] = ['lista', ''].map(q => document.querySelector(`.conexiones-caja${q && `__${q}`}`));
      const [r, m] = [l.getBoundingClientRect(), c.getBoundingClientRect()];
      return { arriba: l.scrollTop, sobra: l.scrollHeight - l.clientHeight, delado: l.scrollWidth - l.clientWidth, lista: Math.round(r.height), alto: l.scrollHeight,
        hueco: { x: r.right - 24, y: r.top + r.height * 0.75 }, dentro: m.top >= 0 && m.left >= 0 && m.right <= innerWidth && m.bottom <= innerHeight };
    });
    const antes = await mide();
    const donde = `${width}×${height}, ${nombre}:`;
    if (process.argv[2]) await p.screenshot({ path: process.argv[2].replace('.png', `-${width}-${nombre}.png`) });
    ok(antes.dentro, `${donde} la caja, dentro de la ventana`, `lista de ${antes.lista} px para ${antes.alto}`);
    ok(antes.delado <= 0, `${donde} no se sale de lado`, antes.delado);
    // En un móvil corriente, sin tener que desplazarla
    if (width > 780) ok(antes.sobra <= 0, `${donde} cabe entera`, antes.sobra);
    if (antes.sobra <= 0) continue;
    const { x, y } = antes.hueco;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 20; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - (antes.sobra + 40) * i / 20 }] }); await p.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(400);
    const luego = await mide();
    ok(luego.arriba >= antes.sobra - 1, `${donde} se desplaza con el dedo hasta el final`, `${luego.arriba} de ${antes.sobra}`);
    await p.evaluate(() => { const l = document.querySelector('.conexiones-caja__lista'); l.scrollTop = 1e4; window._synthApp.regleta.caja.pintar(); });
    ok((await mide()).arriba >= antes.sobra - 1, `${donde} al cambiar algo no vuelve arriba`);
  }
  ok(!errores.length, 'sin errores', errores.join(' | '));
  await navegador.close();
}
s.cerrar();
console.log(mal ? `${mal} mal` : 'todo bien');
process.exit(mal ? 1 : 0);
