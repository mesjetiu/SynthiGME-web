// La ventana de la sesión con el dedo: se arrastra por donde no hay botón, los botones no la arrastran, no se sale, y la
// vista de detrás no se mueve. Los toques los da el navegador, no la página: en Chromium y WebKit por su protocolo, y en
// Firefox por WebDriver BiDi, que Playwright no sabe arrastrar el dedo allí.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] node design/sesion/dedo.mjs <carpeta>
import { abrirConDedo } from './conDedo.mjs';

const carpeta = process.argv[2];
const cual = process.env.NAVEGADOR ?? 'chromium';
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const fallos = [];

for (const [nombre, ancho, alto] of [['tumbado', 764, 324], ['pie', 390, 780]]) {
  const { js, dedo, foto, cerrar } = await abrirConDedo(cual, ancho, alto, fallos);
  const bien = (que, ok, detalle = '') => { if (!ok) fallos.push(`${nombre}: ${que}`); console.log(`${ok ? 'BIEN' : 'MAL '} ${cual} ${nombre}: ${que} ${detalle}`); };
  // El WebKit de Playwright para Linux no hace un clic de un toque, ni en un botón corriente de una página vacía: lo que
  // pida un clic no se puede probar así, y se dice
  const conClic = (que, ok, detalle) => (cual === 'webkit' ? console.log(`SIN PROBAR ${cual} ${nombre}: ${que}`) : bien(que, ok, detalle));
  try {
    for (let i = 0; i < 90 && !await js(`!!window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)')`); i++) await dormir(1000);
    await dormir(4000);
    await js(`document.querySelector('.confirm-dialog__btn--cancel')?.click()`);
    await dormir(500);
    // Lo que oye la ventana, para saber que ha sido un dedo; y si tras él llega un clic
    await js(`(() => { window.__oye = []; for (const t of ['pointerdown', 'pointercancel', 'click']) document.addEventListener(t, (e) => { if (e.target.closest?.('.ventana--sesion')) window.__oye.push(t === 'click' ? t : t + ' ' + e.pointerType); }, true); document.dispatchEvent(new CustomEvent('sesion:ventana')); })()`);
    await dormir(400);
    const caja = (s = '') => js(`(() => { const r = document.querySelector('.ventana--sesion ${s}').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    // Dónde está lo de detrás: el primer panel, y el desplazamiento de la página
    const detras = () => js(`(() => { const r = document.querySelector('#panel-1').getBoundingClientRect(); return [r.x, r.y, r.width, scrollX, scrollY, visualViewport.scale, visualViewport.offsetLeft, visualViewport.offsetTop].map(v => Math.round(v * 10) / 10).join(' '); })()`);
    const oye = () => js(`window.__oye.splice(0).join(', ')`);
    const arrastra = async (de, a) => {
      await dedo('touchStart', ...de);
      for (let i = 1; i <= 10; i++) { await dedo('touchMove', de[0] + (a[0] - de[0]) * i / 10, de[1] + (a[1] - de[1]) * i / 10); await dormir(25); }
      await dedo('touchEnd');
      await dormir(400);
    };
    const cerca = (a, b) => Math.abs(a - b) <= 2;
    const igual = (a, b) => cerca(a.x, b.x) && cerca(a.y, b.y);
    /** Un punto de la ventana en el que manda ella y no un botón: por dónde la cogería alguien, buscando desde un trozo suyo. */
    const asa = (s) => js(`(() => { const r = document.querySelector('.ventana--sesion ${s}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);

    // Acercarse antes, con un doble toque: con el Synthi entero a la vista, de pie, no hay nada que mover y no probaría nada
    const panel = await js(`(() => { const r = document.querySelector('#panel-3').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    for (let i = 0; i < 2; i++) { await dedo('touchStart', ...panel); await dormir(40); await dedo('touchEnd'); await dormir(90); }
    await dormir(3000);
    const fondo = await detras();
    let c = await caja();
    await foto(`${carpeta}/${cual}-${nombre}-1.png`);
    bien('es una tira solo tumbado', (c.h < 80) === (nombre === 'tumbado'), JSON.stringify(c));
    // Por cada sitio por donde se puede coger: hacia arriba y de vuelta
    for (const s of ['.sesion-avance', '.sesion-espera > span', ...(nombre === 'pie' ? ['.ventana__titulo'] : [])]) {
      const de = await asa(s);
      const antes = await caja();
      const dy = antes.y > 100 ? -90 : 90;
      await arrastra(de, [de[0], de[1] + dy]);
      c = await caja();
      const que = await oye();
      bien(`se arrastra por ${s}`, cerca(c.y - antes.y, dy) && cerca(c.x, antes.x), `${(c.x - antes.x).toFixed(1)}, ${(c.y - antes.y).toFixed(1)} px desde ${de.map(Math.round)} (${que})`);
      bien('ha sido un dedo, y nadie se lo ha quitado', que.startsWith('pointerdown touch') && !que.includes('cancel'));
      bien('la vista de detrás no se mueve', await detras() === fondo, await detras());
    }
    // Hasta fuera de la pantalla: se queda en la esquina, y ahí se guarda
    const de = await asa('.sesion-avance');
    await arrastra(de, [ancho - 3, 3]);
    c = await caja();
    bien('no se sale', cerca(c.x + c.w, ancho) && cerca(c.y, 0) || c.x >= 0 && c.y >= 0 && c.x + c.w <= ancho + 0.5, JSON.stringify(c));
    bien('se guarda donde se ve', await js(`(() => { const s = JSON.parse(localStorage.getItem('synthigme-ventana-sesion')); const r = document.querySelector('.ventana--sesion').getBoundingClientRect(); return Math.abs(s.x - r.x) <= 1 && Math.abs(s.y - r.y) <= 1; })()`));
    await foto(`${carpeta}/${cual}-${nombre}-2.png`);
    await oye();
    // Los botones: arrastrar desde uno no la mueve, y tocarlo lo pulsa
    const quieta = await caja();
    const grabar = await asa('[data-pide=grabar]');
    const grabando = () => js('window._synthApp.sesiones.grabadora.grabando');
    await arrastra(grabar, [grabar[0] - 60, grabar[1] + 60]);
    bien('desde un botón no se arrastra', igual(quieta, await caja()), `(${await oye()})`);
    if (await grabando()) { await js(`document.dispatchEvent(new CustomEvent('sesion:grabar'))`); await dormir(400); }
    await dedo('touchStart', ...grabar); await dormir(60); await dedo('touchEnd'); await dormir(700);
    conClic('tocar el botón graba', await grabando(), `(${await oye()})`);
    await dedo('touchStart', ...grabar); await dormir(60); await dedo('touchEnd'); await dormir(700);
    conClic('y otra vez para', !await grabando(), `(${await oye()})`);
    bien('tocarlos no la mueve', igual(quieta, await caja()), JSON.stringify(await caja()));
    bien('ni la vista de detrás', await detras() === fondo, await detras());
    // El control: el mismo gesto fuera de la ventana sí mueve lo de detrás, o lo de antes no probaría nada
    let movido = fondo;
    for (const libre of [[0.5, 0.8], [0.2, 0.6], [0.8, 0.7], [0.35, 0.5]].map(([x, y]) => [Math.round(ancho * x), Math.round(alto * y)])) {
      if (movido !== fondo || await js(`!!document.elementFromPoint(${libre}).closest('.ventana')`)) continue;
      await dedo('touchStart', ...libre);
      for (let i = 1; i <= 10; i++) { await dedo('touchMove', libre[0] - i * 6, libre[1] - i * 6); await dormir(25); }
      movido = await detras();
      await dedo('touchEnd');
      await dormir(300);
    }
    bien('fuera de la ventana el mismo gesto sí la mueve', movido !== fondo, `${fondo} → ${movido}`);
    await dormir(600);
    // Cerrarla, que en la tira está en una punta
    const cerrarla = await asa('.ventana__cerrar');
    await dedo('touchStart', ...cerrarla); await dormir(60); await dedo('touchEnd'); await dormir(400);
    conClic('la × la cierra', await js(`document.querySelector('.ventana--sesion').hidden`));
  } catch (e) { fallos.push(`${nombre}: ${e.stack}`); }
  await cerrar();
}
for (const f of fallos) console.error('✗', cual, f);
console.log(cual, fallos.length ? 'MAL' : 'bien');
process.exit(fallos.length ? 1 : 0);
