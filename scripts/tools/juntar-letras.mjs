/**
 * Las letras de un fondo (un <use> por letra hacia su glifo de <defs>), en un solo trazado.
 *
 * El navegador dibuja un <use> detrás de otro, y en los fondos de las matrices hay más de 1400:
 * era casi todo lo que le costaba a la tarjeta gráfica pintar el panel tras un zoom (medido,
 * design/zoom-general/ESTUDIO.md, «Quinta vuelta»). En un solo trazado es un solo dibujo. El
 * fuente de design/ no cambia: sigue con sus rótulos sueltos.
 *
 * Las coordenadas van en centésimas de la unidad del dibujo, enteras y relativas, para que pese poco.
 */

const CENTESIMAS = 100;
const AQUI = '<!--letras-->';
const ROTULO = /<g transform="translate\(([-\d.]+)[ ,]([-\d.]+)\) ?scale\(([\d.]+)\)">((?:<use [^>]*\/>)+)<\/g>/g;
const GLIFO = /<path id="(p\d+g\d+)" d="([^"]*)"\/>/g;

/** Un glifo (órdenes absolutas M L H V Q C Z) puesto en su sitio, en relativo y en enteros. */
function colocar(d, k, tx, ty, desde) {
  const X = (v) => Math.round((tx + k * v) * CENTESIMAS);
  const Y = (v) => Math.round((ty + k * v) * CENTESIMAS);
  let [x, y] = desde;
  let inicio = desde;
  let out = '';
  const poner = (letra, nums) => {
    out += letra + nums.map((n, i) => (i && n >= 0 ? ` ${n}` : `${n}`)).join('');
  };
  for (const [, orden, resto] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (resto.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
    if (orden === 'Z') { out += 'z'; [x, y] = inicio; continue; }
    const porVez = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6 }[orden];
    if (!porVez || !n.length || n.length % porVez) throw new Error(`orden de trazado sin prever: ${orden}${resto}`);
    for (let i = 0; i < n.length; i += porVez) {
      if (orden === 'H') { const a = X(n[i]); poner('h', [a - x]); x = a; continue; }
      if (orden === 'V') { const a = Y(n[i]); poner('v', [a - y]); y = a; continue; }
      const p = n.slice(i, i + porVez).map((v, j) => (j % 2 ? Y(v) - y : X(v) - x));
      poner(orden === 'M' && i ? 'l' : orden.toLowerCase(), p);
      x += p[porVez - 2];
      y += p[porVez - 1];
      if (orden === 'M' && !i) inicio = [x, y];
    }
  }
  return { d: out, hasta: [x, y] };
}

/** @returns {{svg: string, letras: number}} el mismo dibujo; sin letras sueltas, tal cual */
export function juntarLetras(svg) {
  const glifos = new Map([...svg.matchAll(GLIFO)].map(m => [m[1], m[2]]));
  let letras = 0;
  let sitio = 0;
  let trazado = '';
  let punto = [0, 0];
  const usado = new Set();
  let salida = svg.replace(ROTULO, (todo, tx, ty, k, usos) => {
    for (const [, atributos] of usos.matchAll(/<use ([^>]*)\/>/g)) {
      const a = Object.fromEntries([...atributos.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
      const id = a.href?.slice(1);
      if (!glifos.has(id) || Object.keys(a).some(n => !['href', 'x', 'y'].includes(n))) throw new Error(`letra sin prever: ${atributos}`);
      const r = colocar(glifos.get(id), +k, +tx + k * (a.x || 0), +ty + k * (a.y || 0), punto);
      trazado += r.d;
      punto = r.hasta;
      usado.add(id);
      letras++;
    }
    return sitio++ ? '' : AQUI;
  });
  if (!letras) return { svg, letras };
  // Todas van seguidas en su grupo, que es quien da el color: el trazado, donde la primera
  salida = salida.replace(AQUI, () => `<path transform="scale(${1 / CENTESIMAS})" d="${trazado}"/>`)
    .replace(GLIFO, (todo, id) => (usado.has(id) ? '' : todo)).replace(/<defs>\s*<\/defs>/g, '');
  return { svg: salida, letras };
}
