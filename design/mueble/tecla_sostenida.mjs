// Un dedo puesto un rato en una tecla: la nota sigue, no se corta y no sale ningún menú, ni el nuestro ni el del
// navegador; en la madera y el cuero, sí. En la ventana del teclado y bajo la mesa, con dedos que da el navegador
// (design/sesion/conDedo.mjs), en el móvil tumbado y de pie.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] node design/mueble/tecla_sostenida.mjs <carpeta>
import { abrirConDedo } from '../sesion/conDedo.mjs';

const carpeta = process.argv[2];
const cual = process.env.NAVEGADOR ?? 'chromium';
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const fallos = [];

for (const [nombre, ancho, alto] of [['tumbado', 764, 324], ['pie', 390, 780]]) {
  const { js, dedo, foto, cerrar } = await abrirConDedo(cual, ancho, alto, fallos);
  try {
    for (let i = 0; i < 90 && !await js(`!!window._synthApp?.sesiones && !!document.querySelector('#tecladoEnMueble svg, #keyboardWindow svg') && !document.querySelector('#splash:not(.hidden)')`); i++) await dormir(1000);
    await dormir(4000);
    await js(`document.querySelector('.confirm-dialog__btn--cancel')?.click()`);
    // Lo que pasa: las notas, los toques cortados y los menús que pide el dedo, con si alguien se lo ha impedido al navegador
    await js(`(() => {
      window.__pasa = [];
      document.addEventListener('synth:keyboardMIDI', (e) => window.__pasa.push(e.detail.type + ' ' + e.detail.keyboardId.slice(9) + ' ' + e.detail.note));
      window.addEventListener('pointercancel', () => window.__pasa.push('cortado'), true);
      window.addEventListener('contextmenu', (e) => setTimeout(() => window.__pasa.push(e.defaultPrevented ? 'pide menú' : 'menú del navegador')), true);
    })()`);
    const pasa = () => js(`window.__pasa.splice(0)`);
    const menu = () => js(`!!document.querySelector('.keyboard-context-menu, .pip-context-menu, .context-menu')`);
    // Con su pointerup: si no, la vista cree que sigue el ratón apretado y no se aplana
    const quitarMenu = () => js(`['pointerdown', 'pointerup'].forEach(x => document.body.dispatchEvent(new PointerEvent(x, { bubbles: true, pointerType: 'mouse' })))`);
    // Lo que manda Android al medio segundo de tener el dedo quieto; los navegadores de prueba no lo dan
    const pedirMenu = (x, y) => js(`document.elementFromPoint(${x}, ${y}).dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, clientX: ${x}, clientY: ${y}, pointerType: 'touch' }))`);
    const caja = (s) => js(`(() => { const r = document.querySelector('${s}').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    let raiz = '';
    const enTecla = async (id) => { const c = await caja(`${raiz} #${id}`); return [c.x + c.w / 2, c.y + c.h * (/s\d/.test(id) ? 0.5 : 0.85)]; };

    for (const donde of ['ventana', 'mueble']) {
      const bien = (que, ok, detalle = '') => {
        if (!ok) fallos.push(`${nombre}, ${donde}: ${que}`);
        console.log(`${ok ? 'BIEN' : 'MAL '} ${cual} ${nombre} ${donde}: ${que} ${Array.isArray(detalle) ? detalle.join(', ') : detalle}`);
      };
      const abierta = () => js(`!!document.querySelector('#keyboardWindow svg')`);
      if (await abierta() !== (donde === 'ventana')) await js(`document.getElementById('btnKeyboard').click()`);
      await dormir(1500);
      if (donde === 'mueble') { await js(`window.__synthAnimateToPanel('tecladoEnMueble')`); 
        // Hasta que la vista llega: cerca, dentro de la pantalla y quieta dos segundos seguidos
        for (let i = 0, antes = '', quieta = 0; i < 40 && quieta < 2; i++) { await dormir(1000); const c = await caja('#tecladoEnMueble'); const es = JSON.stringify(c); quieta = es === antes && c.w >= 300 && c.y >= 0 ? quieta + 1 : 0; antes = es; }
      }
      bien('el teclado está donde se prueba', await abierta() === (donde === 'ventana'));
      await foto(`${carpeta}/${cual}-${nombre}-${donde}.png`);
      raiz = donde === 'ventana' ? '#keyboardWindow' : '#tecladoEnMueble';

      // Dónde cabe el dedo fuera de las teclas: lo que mide cada trozo, en px de pantalla
      const trozos = await js(`['leather-strip', 'cheeks-and-step', 'keyboard-upper', 'keyboard-lower', 'front-panel', 'rail-left', 'rail-right'].map(id => { const r = document.querySelector('${raiz} #' + id).getBoundingClientRect(); return id + ' ' + [r.x, r.y, r.width, r.height].map(Math.round).join(' '); })`);
      console.log(`     (${await js(`document.querySelectorAll('#upper-C4').length + ' en ' + [...document.querySelectorAll('#upper-C4')].map(k => k.closest('svg').parentElement.className || k.closest('svg').parentElement.id)`)}) ${trozos.join(' | ')}`);

      await pasa();
      const enDo = await enTecla('upper-C4');
      await dedo('touchStart', ...enDo);
      await dormir(600);
      await pedirMenu(...enDo);
      await dormir(2400);
      let que = await pasa();
      bien('tres segundos en una tecla: la nota sigue', que.includes('noteon upper 60') && !que.includes('noteoff upper 60') && !que.includes('cortado'), que);
      bien('y no sale ningún menú', !await menu() && !que.includes('menú del navegador'));
      await foto(`${carpeta}/${cual}-${nombre}-${donde}-tecla.png`);
      await dedo('touchEnd');
      await dormir(200);
      que = await pasa();
      bien('al soltar, calla', que.includes('noteoff upper 60'), que);
      await quitarMenu();

      // Dos dedos, uno en cada teclado
      await dedo('touchStart', ...await enTecla('upper-E4'), 0);
      await dormir(100);
      await dedo('touchStart', ...await enTecla('lower-Fs3'), 1);
      await dormir(2000);
      que = await pasa();
      bien('dos dedos dos segundos: las dos notas siguen, sin menú', new Set(que.filter(x => x.startsWith('noteon'))).size === 2 && !que.some(x => /noteoff|cortado|navegador/.test(x)) && !await menu(), que);
      await dedo('touchEnd', 0, 0, 0);
      await dedo('touchEnd', 0, 0, 1);
      await dormir(200);
      bien('y se sueltan', (await pasa()).filter(x => x.startsWith('noteoff')).length === 2 && await js(`!document.querySelector('.key-pressed')`));
      await quitarMenu();

      // Quieto un rato, y luego a la tecla de al lado
      const [de, a] = [await enTecla('upper-C4'), await enTecla('upper-D4')];
      await dedo('touchStart', ...de);
      await dormir(1200);
      for (let i = 1; i <= 6; i++) { await dedo('touchMove', de[0] + (a[0] - de[0]) * i / 6, de[1]); await dormir(30); }
      await dormir(1000);
      que = await pasa();
      bien('tras mantenerla, se desliza a la de al lado', que.includes('noteon upper 62') && !que.includes('noteoff upper 62') && !await menu(), que);
      await dedo('touchEnd');
      await dormir(200);
      await pasa();
      await quitarMenu();

      // Fuera de las teclas: en el cuero, y en la madera de los lados
      for (const [trozo, x, y] of [['front-panel', 0.5, 0.5], ['leather-strip', 0.5, 0.5], ['rail-left', 0.5, 0.5]]) {
        // En la ventana, la madera de los lados es el borde de cambiarla de tamaño: ahí el dedo es suyo
        if (trozo === 'rail-left' && donde === 'ventana') continue;
        const c = await caja(`${raiz} #${trozo}`);
        await dedo('touchStart', c.x + c.w * x, c.y + c.h * y);
        await dormir(1200);
        const hay = await menu();     // sin que lo mande el navegador: como en un iPhone
        await pedirMenu(c.x + c.w * x, c.y + c.h * y);
        if (trozo === 'front-panel') await foto(`${carpeta}/${cual}-${nombre}-${donde}-madera.png`);
        await dedo('touchEnd');
        await dormir(300);
        que = await pasa();
        bien(`en ${trozo}, el menú sale y se queda, sin tocar nada`, hay && await menu() && !que.some(x => x.startsWith('noteon')), que);
        await quitarMenu();
        await dormir(800);
      }
    }
  } catch (e) { fallos.push(`${nombre}: ${e.stack}`); }
  await cerrar();
}
for (const f of fallos) console.error('✗', cual, f);
console.log(cual, fallos.length ? 'MAL' : 'bien');
process.exit(fallos.length ? 1 : 0);
