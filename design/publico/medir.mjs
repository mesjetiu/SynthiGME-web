// Cuánto se ve de lejos lo que se toca: a 1920×1080 y con el Synthi entero, los cuatro gestos (un pin que se pone y se
// quita, una perilla, un deslizador, un interruptor) por las tres vías: la mano, la sala y una demo. De cada uno, la zona
// que cambia alrededor del mando (px de la ventana) y cuánto dura cambiada.
// Uso: WEB=http://127.0.0.1:9751/src/ node design/publico/medir.mjs <carpeta> [nombre] [--brillo audience] [--vias sala,demo] [--vista plana] [--navegador firefox|webkit]
import { mkdirSync, writeFileSync } from 'fs';
import { abrir, dormir } from './abrir.mjs';

const dato = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const [carpeta, nombre = 'medida'] = process.argv.slice(2).filter((a, i, t) => !a.startsWith('--') && !['--brillo', '--navegador', '--vias', '--vista'].includes(t[i - 1]));
const cual = dato('navegador', 'chromium');
const brillo = dato('brillo', null);
const vias = dato('vias', 'mano,sala,demo').split(',');
const AREA = 170;
mkdirSync(carpeta, { recursive: true });
const { navegador, p } = await abrir({ brillo, navegador: cual, vista: dato('vista') });
// La ventana de la sesión sale con la demo y no es la luz
await p.addStyleTag({ content: '.ventana--sesion { opacity: 0 !important }' });

await p.evaluate(async () => {
  const raiz = new URL('./assets/js/', location.href).href;
  const { PuenteSynthi } = await import(`${raiz}sala/puenteSynthi.js`);
  const { proyeccionDe } = await import(`${raiz}ui/proyeccionPanel.js`);
  const { cajaEnPanel, cajaDe } = await import(`${raiz}tutoriales/sitio.js`);
  const app = window._synthApp;
  class DeFuera extends PuenteSynthi { _valor(c) { return this.valores?.[c]; } poner(v) { this.valores = v; this.aplicar(Object.keys(v)); } }
  const elDe = (clave) => {
    const pin = /^(audio|control)\/(\d+)\/(\d+)$/.exec(clave);
    if (pin) return (pin[1] === 'audio' ? app.largeMatrixAudio : app.largeMatrixControl).getPinElement(+pin[2], +pin[3]);
    return window.__puente._mandos.get(clave).el();
  };
  window.__puente = new DeFuera(app);
  window.__sitio = (clave) => {
    const el = elDe(clave), panel = el.closest('.panel');
    const c = cajaDe(proyeccionDe(panel.id).objeto(cajaEnPanel(panel, el)));
    return { ...c, panel: panel.id, enLienzo: panel.classList.contains('en-lienzo') };
  };
});

const GESTOS = [
  { que: 'pin que se pone', clave: 'audio/20/20', va: ['WHITE'] },
  { que: 'pin que se quita', clave: 'audio/20/20', va: [null] },
  { que: 'perilla', clave: 'osc/3/frequency', va: [0.2, 0.35, 0.5, 0.65].map(v => v * 10) },
  { que: 'deslizador', clave: 'salida/3/level', va: [2, 4, 6, 8] },
  { que: 'interruptor', clave: 'salida/5/power', va: [false] }
];
const VUELTA = { 'osc/3/frequency': 5, 'salida/3/level': 0, 'salida/5/power': true, 'audio/20/20': null };
const demo = (clave, va) => ({
  formato: 'synthigme-sesion', version: 1, nombre: 'prueba', fecha: '2027-01-01T12:00:00.000Z', programa: 'x', duracion: 3000, inicio: null,
  claves: [clave], eventos: va.map((v, i) => [100 + i * 120, 0, v])
});

async function gesto({ via, clave, va }) {
  const s = await p.evaluate(c => window.__sitio(c), clave);
  const [x, y] = [s.x + s.w / 2, s.y + s.h / 2];
  if (via === 'sala') for (const v of va) { await p.evaluate(([c, v]) => window.__puente.poner({ [c]: v }), [clave, v]); await dormir(100); }
  else if (via === 'demo') await p.evaluate((d) => { window._synthApp.sesiones.ponerDemo(d); }, demo(clave, va));
  else {
    await p.mouse.move(x, y);
    await p.mouse.down();
    if (va.length > 1) for (let i = 1; i <= 8; i++) { await p.mouse.move(x, y - i * 4); await dormir(50); }
    await p.mouse.up();
    await p.mouse.move(5, 1075);
  }
}

/** Fotos seguidas de la zona del mando, con su momento. */
async function mirar(s, ms, mientras) {
  const clip = { x: Math.max(0, s.x + s.w / 2 - AREA), y: Math.max(0, s.y + s.h / 2 - AREA), width: 2 * AREA, height: 2 * AREA };
  clip.width = Math.min(clip.width, 1920 - clip.x); clip.height = Math.min(clip.height, 1080 - clip.y);
  const foto = () => p.screenshot({ clip, animations: 'allow' });
  const antes = await foto();
  const t0 = performance.now();
  const hecho = mientras();
  const fotos = [];
  while (performance.now() - t0 < ms) { const t = performance.now() - t0; fotos.push([t, await foto()]); }
  await hecho;
  return { antes, fotos };
}

/** Lo que cambia entre dos fotos: cuántos píxeles y el lado de la zona seguida más ancha (la mediana de lo lleno, no un píxel suelto). */
const comparar = (a, b) => p.evaluate(async ([a, b]) => {
  const px = async (s) => {
    const m = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
    const c = new OffscreenCanvas(m.width, m.height).getContext('2d');
    c.drawImage(m, 0, 0);
    return c.getImageData(0, 0, m.width, m.height);
  };
  const [x, y] = [await px(a), await px(b)];
  const filas = new Array(x.height).fill(0), columnas = new Array(x.width).fill(0);
  let n = 0;
  for (let i = 0; i < x.data.length; i += 4) {
    const d = Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2]));
    if (d < 25) continue;
    n++; filas[(i / 4 / x.width) | 0]++; columnas[(i / 4) % x.width]++;
  }
  const lado = (v) => v.filter(k => k >= 3).length;
  return { n, ancho: lado(columnas), alto: lado(filas) };
}, [a.toString('base64'), b.toString('base64')]);

const tabla = [];
for (const via of vias) for (const g of GESTOS) {
  const s = await p.evaluate(c => window.__sitio(c), g.clave);
  const id = `${nombre}-${via}-${g.que.replace(/ /g, '-')}`;
  const { antes, fotos } = await mirar(s, 4200, () => gesto({ via, ...g }));
  const final = fotos.at(-1)[1];
  let mejor = { n: 0, ancho: 0, alto: 0 }, cual = null, desde = null, hasta = null;
  for (const [t, f] of fotos) {
    // Contra cómo queda al final: lo que se apaga, y no el mando que ya está en otro sitio
    const c = await comparar(f, final);
    if (c.n > mejor.n && t > 0) { mejor = c; cual = f; }
    if (Math.min(c.ancho, c.alto) >= 40) { desde ??= t; hasta = t; }
  }
  writeFileSync(`${carpeta}/${id}-antes.png`, antes);
  if (cual) writeFileSync(`${carpeta}/${id}.png`, cual);
  const queda = await comparar(antes, final);
  const leido = await p.evaluate(c => String(window.__puente.leer().get(c)), g.clave);
  tabla.push({ via, gesto: g.que, mando: `${s.w.toFixed(0)}x${s.h.toFixed(0)}`, lienzo: s.enLienzo, pixeles: mejor.n, zona: `${mejor.ancho}x${mejor.alto}`, 'ms con 40 px': desde === null ? 0 : Math.round(hasta - desde), 'queda cambiado': queda.n, fotos: fotos.length, valor: leido });
  if (g.que !== 'pin que se pone') {
    await p.evaluate(([c, v]) => { window._synthApp.sesiones.parar?.(); window.__puente.poner({ [c]: v }); }, [g.clave, VUELTA[g.clave]]);
    await dormir(3500);
  }
}
await p.screenshot({ path: `${carpeta}/${nombre}-entero.png` });
console.table(tabla);
writeFileSync(`${carpeta}/${nombre}.json`, JSON.stringify(tabla, null, 1));
await navegador.close();
