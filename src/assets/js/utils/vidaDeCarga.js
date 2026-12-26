/**
 * Lo que se mueve en la pantalla de carga (ui/pantallaCarga.js). La idea es una sola: cargar el Synthi es
 * montar un patch. Cada panel, cuando está hecho de verdad, se enciende con lo que él es (los osciladores,
 * sus ondas; el osciloscopio, una figura; los voltímetros, sus agujas; las matrices, sus pines…) y manda su
 * señal a la línea de debajo, que empieza plana y va sumando un armónico por panel: la barra es la onda que
 * sale. Los pines, las ondas, la figura y las fases cambian cada vez.
 *
 * Los paneles llegan cuando llegan, en un móvil casi todos seguidos y al final; así que desde el primer fotograma el
 * aparato se calienta: a media luz, uno tras otro y a lo largo de lo que se espera que dure la carga, cada panel se va
 * dibujando. A media luz no está listo; lo está cuando prende, que es cuando ha llegado.
 *
 * Se dibuja en un lienzo desde un worker (workers/cargaViva.worker.js): la página está cargando, y con animaciones
 * de CSS, aunque se muevan sin ella, recalculaba todo lo que estaba en marcha en cada fotograma suyo (un 2-3 % más
 * de espera). Quieta (sin worker, o con «reducir movimiento») es el mismo dibujo, ya acabado, y lo pinta la página.
 *
 * Módulo puro: sin DOM; el lienzo se lo dan. Las medidas, en px del mueble; los grosores, en px de la pantalla.
 */

import { puntoDelPanel, detallesDelPanel } from './dibujoCarga.js';
import { esquinasProyectadas, PANELES_REGLETA } from './muebleGeometry.js';

const TAU = 2 * Math.PI;
const GRADO = Math.PI / 180;
/** Lo que tarda un panel en acabar de encenderse, y su señal en bajar a la línea, en segundos. */
export const ENCENDERSE = 1.2;
const BAJAR = 0.78;
/** Lo que tarda la línea en cerrarse al irse; con el fundido de main.css (.splash). */
const CERRARSE = 0.25;
const LUZ = '#ffe9a3';
/** Dos paneles que llegan juntos prenden, por lo menos, con esto entre uno y otro (en segundos). */
export const ENTRE_DOS = 0.14;
/** La parte de la espera en que se calientan todos, y la que tarda cada uno; que en una larga, no pase de estos segundos. */
const TODOS = 0.9;
const CALENTARSE = 0.35;
const CALENTARSE_MAX = 2.4;
/** La luz de un panel que se calienta: al empezar y ya caliente. */
const TIBIO = [0.45, 0.8];
const BRASA = '#ff7a3c';

/** Los colores de los pines del Synthi, tal como se ven encendidos. */
export const PINES = ['#f4f1e6', '#ff6a55', '#7be07b', '#ffd84f', '#6db4ff', '#c78bff', '#69e0dc', '#a8b0b8'];

/** De cada panel, el armónico que pone en la línea y el color con que se enciende. */
export const VOCES = {
  'panel-3': [1, '#ffc65c'], 'panel-1': [2, '#ff8a5c'], 'panel-2': [3, '#7dffa0'], 'panel-4': [4, '#7cc4ff'],
  'panel-5': [5, '#ffe9a3'], 'panel-6': [6, '#d2a6ff'], 'panel-output': [7, '#fff3cf'],
  'panel-a': [8, '#ffb35c'], 'panel-b': [9, '#ffb35c'], 'panel-c': [10, '#ffb35c'], 'panel-d': [11, '#ffb35c']
};

/** Una vuelta de cada forma de onda, de -1 a 1, con sus puntos: las rectas, solo por las esquinas. */
const FORMAS = [
  Array.from({ length: 17 }, (_, i) => [i / 16, Math.sin(TAU * i / 16)]),
  [[0, 0], [0.25, 1], [0.75, -1], [1, 0]],
  [[0, -1], [1, 1], [1, -1]],
  [[0, 1], [0.5, 1], [0.5, -1], [1, -1], [1, 1]]
];
/** Los intervalos de la figura del osciloscopio: octava, quinta, cuarta, tercera y sexta mayores. */
const INTERVALOS = [[1, 2], [2, 3], [3, 4], [4, 5], [3, 5]];
/** La envolvente de los generadores: subir, caer, sostener y soltar, de 0 a 1 en los dos sentidos. */
const ENVOLVENTE = [[0, 0.95], [0.14, 0.075], [0.34, 0.425], [0.68, 0.425], [1, 0.95]];

const entre = (v) => Math.max(0, Math.min(1, v));
/** Entra deprisa y se posa. */
const posarse = (v) => 1 - (1 - entre(v)) ** 3;
/** Lo mismo, pasándose un poco y volviendo. */
const pasarse = (v) => { const x = entre(v) - 1; return 1 + 2.7 * x ** 3 + 1.7 * x ** 2; };
/** El turno de cada cosa: la primera empieza ya, y la última acaba con el panel. */
const turno = (t, i, cuantas, dura = 0.45) => (t - (ENCENDERSE - dura) * i / Math.max(1, cuantas)) / dura;

function trazar(ctx, puntos) {
  ctx.beginPath();
  puntos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}
function redondo(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/**
 * Lo propio de cada panel, como una función que lo pinta a los `t` segundos de llegar (Infinity: quieto);
 * `px` es lo que mide en el mueble un px de la pantalla.
 */
function firma(id, en, azar) {
  const uno = (lo, hi) => lo + (hi - lo) * azar();
  const alguno = (lista) => lista[Math.floor(azar() * lista.length)];
  const [mandos, cajas] = detallesDelPanel(id);
  const caja = (u, v, w, h) => { const p = en(u, v); const q = en(u + w, v + h); return { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y }; };
  const vivo = (t) => (t === Infinity ? 0 : t);

  const rayas = mandos.map(([u, v]) => ({ ...en(u, v), a: uno(-140, 140) * GRADO }));
  // Los mandos, solo la raya: uno tras otro, se ponen girando
  const girar = (ctx, t, px) => {
    ctx.lineWidth = 1.5 * px;
    ctx.beginPath();
    rayas.forEach(({ x, y, a }, i) => {
      const k = turno(t, i, rayas.length);
      if (k <= 0) return;
      const giro = a - 150 * GRADO * (1 - pasarse(k));
      ctx.moveTo(x, y);
      ctx.lineTo(x + 36 * Math.sin(giro), y - 36 * Math.cos(giro));
    });
    ctx.stroke();
  };

  switch (id) {
    // Los doce osciladores, cada uno con su onda a su paso
    case 'panel-3': {
      const ondas = [0.03, 0.53].map(u => ({ ...caja(u, 0.07, 0.44, 0.81),
        filas: Array.from({ length: 6 }, () => ({ forma: alguno(FORMAS), vueltas: 2 + Math.floor(azar() * 4), paso: uno(0.8, 1.9) })) }));
      return (ctx, t, px) => {
        ctx.lineWidth = 1.4 * px;
        ondas.forEach(({ x, y, w, h, filas }, columna) => {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, w, h);
          ctx.clip();
          filas.forEach(({ forma, vueltas, paso }, i) => {
            const alto = 0.25 * (h / 6) * posarse(turno(t, 2 * i + columna, 12));
            const ancho = w / vueltas;
            const desde = x - ancho * ((vivo(t) * paso) % 1);
            const puntos = [];
            for (let v = 0; v <= vueltas; v++) for (const [f, n] of forma) puntos.push([desde + ancho * (v + f), y + (h / 6) * (i + 0.33) - alto * n]);
            trazar(ctx, puntos);
            ctx.stroke();
          });
          ctx.restore();
        });
      };
    }
    // Los mandos de los filtros, y tres envolventes con el punto que las recorre
    case 'panel-1': {
      rayas.length = Math.min(rayas.length, 24);
      const tres = [0, 1, 2].map(i => ({ ...caja(0.05, 0.475 + 0.135 * i, 0.66, 0.1), dura: uno(1.8, 3) }));
      return (ctx, t, px) => {
        girar(ctx, t, px);
        ctx.lineWidth = 1.4 * px;
        for (const { x, y, w, h, dura } of tres) {
          const base = ctx.globalAlpha;
          ctx.globalAlpha = base * 0.55 * entre(t / 0.4);
          trazar(ctx, ENVOLVENTE.map(([f, n]) => [x + w * f, y + h * n]));
          ctx.stroke();
          ctx.globalAlpha = base;
          if (t === Infinity) continue;
          const f = (t / dura) % 1;
          const k = ENVOLVENTE.findIndex(([hasta]) => hasta > f);
          const [[f0, n0], [f1, n1]] = [ENVOLVENTE[k - 1], ENVOLVENTE[k]];
          ctx.save();
          ctx.fillStyle = '#fff';
          redondo(ctx, x + w * f, y + h * (n0 + (n1 - n0) * (f - f0) / (f1 - f0)), 2 * px);
          ctx.restore();
        }
      };
    }
    // El osciloscopio: una figura de Lissajous que gira
    case 'panel-2': {
      const tubo = caja(...cajas[1]);
      const [a, b] = alguno(INTERVALOS);
      const fase0 = azar();
      return (ctx, t, px) => {
        const { x, y, w, h } = tubo;
        ctx.save();
        ctx.fillStyle = '#04140a';
        ctx.fillRect(x, y, w, h);
        ctx.restore();
        const abre = 0.42 * posarse(t / 0.6);
        const fase = fase0 + vivo(t) / 2.4;
        trazar(ctx, Array.from({ length: 97 }, (_, i) => [
          x + w * (0.5 + abre * Math.sin(TAU * (a * i / 96 + fase))), y + h * (0.5 - abre * Math.sin(TAU * b * i / 96))]));
        ctx.lineWidth = 1.4 * px;
        ctx.stroke();
        girar(ctx, t, px);
      };
    }
    // Los voltímetros, que saltan y se asientan; y la luz del secuenciador, de paso en paso
    case 'panel-4': {
      const agujas = cajas.slice(1).map(([u, v, w, h]) => ({ x: en(u + w / 2, v).x, y: en(u, v + h * 0.95).y, a: uno(-30, 38), ritmo: uno(9, 12) }));
      const pasos = Array.from({ length: 7 }, (_, i) => en(0.11 + 0.124 * i, 0.57));
      return (ctx, t, px) => {
        ctx.lineWidth = 1.4 * px;
        ctx.beginPath();
        for (const { x, y, a, ritmo } of agujas) {
          const giro = (t === Infinity ? a : a - (48 + a) * Math.exp(-4 * t) * Math.cos(ritmo * t)) * GRADO;
          ctx.moveTo(x, y);
          ctx.lineTo(x + 78 * Math.sin(giro), y - 78 * Math.cos(giro));
        }
        ctx.stroke();
        const { x, y } = pasos[Math.floor(vivo(t) * 5) % 7];
        redondo(ctx, x, y, Math.max(1.5 * px, 17));
      };
    }
    // Las matrices: los pines caen en su sitio, uno a uno
    case 'panel-5':
    case 'panel-6': {
      const puestos = new Set();
      while (puestos.size < 26) puestos.add(Math.floor(azar() * 144));
      const pines = [...puestos].map(k => ({ ...en(0.125 + 0.07 * (k % 12), 0.115 + 0.07 * Math.floor(k / 12)), color: alguno(PINES) }));
      return (ctx, t, px) => {
        ctx.save();
        const base = ctx.globalAlpha;
        pines.forEach(({ x, y, color }, i) => {
          const k = entre(turno(t, i, pines.length, 0.35));
          if (k === 0) return;
          ctx.globalAlpha = base * Math.min(1, 2 * k);
          ctx.fillStyle = color;
          redondo(ctx, x, y - 170 * (1 - k * k), Math.max(1.25 * px, 12));
        });
        ctx.restore();
      };
    }
    // Las salidas: sus correderas, subiendo y bajando
    case 'panel-output': {
      const correderas = Array.from({ length: 8 }, (_, i) => ({ arriba: en(0.12 + 0.11 * i, 0.58), abajo: en(0.12 + 0.11 * i, 0.86), ritmo: uno(1.3, 2.6), fase: azar() * TAU }));
      return (ctx, t, px) => {
        girar(ctx, t, px);
        const alto = Math.max(2 * px, 20);
        for (const { arriba, abajo, ritmo, fase } of correderas) {
          // Salen de abajo, que es donde están al encender el Synthi
          const k = 1 - posarse(t / 0.7) * (0.5 + 0.5 * Math.sin(fase + ritmo * vivo(t)));
          ctx.fillRect(arriba.x + (abajo.x - arriba.x) * k - 22, arriba.y + (abajo.y - arriba.y) * k - alto / 2, 44, alto);
        }
      };
    }
    // La regleta: sus pilotos
    default: {
      const pilotos = Array.from({ length: 8 }, (_, i) => en(0.12 + 0.11 * i, 0.5));
      return (ctx, t, px) => pilotos.forEach(({ x, y }, i) => { if (turno(t, i, 8) > 0) redondo(ctx, x, y, Math.max(1.5 * px, 17)); });
    }
  }
}

/**
 * @param {ReturnType<import('./muebleGeometry.js').calcularMueble>} g
 * @param {Object} [o]
 * @param {boolean} [o.quieta] todo ya en su sitio, sin moverse
 * @param {() => number} [o.azar]
 */
export function crearVida(g, { quieta = false, azar = Math.random } = {}) {
  const paneles = [];
  let medidas = null;
  let parte = 0;
  let vista = 0;
  let antes = null;
  let cierre = null;
  let ultimo = -Infinity;

  function crear(id) {
    const esquinas = esquinasProyectadas(g, g.huecos[id]).map(p => [p.x, p.y]);
    const [xs, ys] = [0, 1].map(k => esquinas.map(p => p[k]));
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const [k, color] = VOCES[id];
    // empieza y tramo: cuándo se empieza a calentar y lo que tarda; llego: cuándo prende
    const panel = { id, color, voz: [k, azar()], esquinas, caja: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, pintar: firma(id, puntoDelPanel(g, id), azar), empieza: Infinity, tramo: 1, llego: Infinity };
    paneles.push(panel);
    return panel;
  }

  /** Por dónde va lo suyo mientras se calienta: despacio hasta estar entero, y luego a su paso. */
  function tibio({ empieza, tramo }, ahora) {
    const t = ahora - empieza;
    if (!(t > 0)) return 0;
    return t < tramo ? ENCENDERSE * t / tramo : ENCENDERSE + t - tramo;
  }

  /** Un panel que aún no está: a media luz, con el calor de las válvulas detrás. */
  function pintarTibio(ctx, panel, ahora, px) {
    const t = tibio(panel, ahora);
    if (t === 0) return;
    const { id, color, caja: { x, y, w, h }, esquinas } = panel;
    const calor = Math.min(1, t / ENCENDERSE);
    ctx.save();
    if (!PANELES_REGLETA.includes(id)) {
      ctx.save();
      trazar(ctx, esquinas);
      ctx.clip();
      ctx.globalAlpha = 0.34 * calor;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(w * 0.75, h * 0.75);
      const brasa = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      brasa.addColorStop(0, BRASA);
      brasa.addColorStop(1, `${BRASA}00`);
      ctx.fillStyle = brasa;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    ctx.globalAlpha = TIBIO[0] + (TIBIO[1] - TIBIO[0]) * calor;
    ctx.strokeStyle = ctx.fillStyle = color;
    panel.pintar(ctx, t, px);
    ctx.restore();
  }

  /** Un panel que se enciende: el golpe de luz, lo suyo y la señal que baja a la línea. */
  function pintarPanel(ctx, panel, ahora, px) {
    const { id, color, esquinas, caja, pintar, llego } = panel;
    if (!quieta && ahora < llego) return pintarTibio(ctx, panel, ahora, px);
    const t = quieta ? Infinity : ahora - llego;
    const luz = t / ENCENDERSE;
    ctx.strokeStyle = ctx.fillStyle = color;
    if (luz < 0.6) {
      // Prende en el centro y se abre hasta los bordes
      ctx.save();
      trazar(ctx, esquinas);
      ctx.clip();
      ctx.globalAlpha = luz < 0.3 ? 0.95 - 1.5 * luz : 0.5 * (0.6 - luz) / 0.3;
      ctx.translate(caja.x + caja.w / 2, caja.y + caja.h / 2);
      const abierta = 0.15 + 0.85 * posarse(luz / 0.6);
      ctx.scale(caja.w * abierta, caja.h * abierta);
      const brillo = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      brillo.addColorStop(0, '#fff');
      brillo.addColorStop(0.3, color);
      brillo.addColorStop(1, `${color}00`);
      ctx.fillStyle = brillo;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    // Sigue por donde iba
    pintar(ctx, quieta ? t : tibio(panel, llego) + t, px);
    if (t < BAJAR && !PANELES_REGLETA.includes(id)) {
      // De lado va frenando y hacia abajo cayendo, y sale una curva
      const k = t / BAJAR;
      const x = caja.x + caja.w / 2 + (g.anchoTotal / 2 - caja.x - caja.w / 2) * posarse(k);
      const y = caja.y + caja.h / 2 + (medidas.linea.y + medidas.linea.h / 2 - caja.y - caja.h / 2) * k ** 2.4;
      const r = Math.max(2.5 * px, 26);
      ctx.globalAlpha = 0.25;
      redondo(ctx, x, y, 2.2 * r);
      ctx.globalAlpha = 1;
      redondo(ctx, x, y, r);
    }
    return undefined;
  }

  /** Lo que sale de los paneles ya hechos, sumado, hasta donde va la carga. */
  function pintarLinea(ctx, ahora, px) {
    const { x, y, w, h } = medidas.linea;
    const voces = paneles.map(p => [...p.voz, quieta ? 1 : posarse((ahora - p.llego - (PANELES_REGLETA.includes(p.id) ? 0 : BAJAR)) / 0.4)]).filter(v => v[2] > 0);
    // Crece con cada uno: el primero ya se ve, y con los siete llena
    const llenas = voces.reduce((s, v) => s + v[2], 0);
    const alto = 0.46 * h * Math.min(1, 0.35 * Math.min(1, llenas) + 0.65 * llenas / 7);
    const tabla = Array.from({ length: 64 }, (_, i) => voces.reduce((s, [k, fase, cuanto]) => s + cuanto * Math.sin(TAU * (k * i / 64 + fase)) / k ** 0.75, 0));
    const pico = Math.max(1, ...tabla.map(Math.abs));
    // Cuatro vueltas a lo ancho, y corre una cada 1,6 s
    const corrida = quieta ? 0 : 64 * ahora / 1.6;
    const altura = (n) => {
      const i = Math.floor(n + corrida); const f = n + corrida - i;
      return alto * (tabla[i % 64] * (1 - f) + tabla[(i + 1) % 64] * f) / pico;
    };
    vista = quieta ? parte : vista + (parte - vista) * (1 - Math.exp(-(ahora - (antes ?? ahora)) / 0.07));
    const k = cierre === null || quieta ? 0 : entre((ahora - cierre) / CERRARSE) ** 2;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    // Al irse, se cierra como un tubo que se apaga, y detrás queda el Synthi
    ctx.scale(1 + 0.6 * k, 1 - 0.98 * k);
    ctx.translate(-w / 2, 0);
    const hasta = 256 * vista;
    if (hasta > 0) {
      const puntos = [];
      for (let n = 0; n < hasta; n++) puntos.push([w * n / 256, -altura(n)]);
      puntos.push([w * vista, -altura(hasta)]);
      trazar(ctx, puntos);
      ctx.strokeStyle = LUZ;
      ctx.lineWidth = 1.4 * px;
      ctx.stroke();
    }
    if (!quieta) {
      // El punto del osciloscopio, que va por donde vaya la señal
      const f = (ahora / 1.8) % 1;
      const alturaDelPunto = f < vista ? -altura(256 * f) : 0;
      ctx.fillStyle = `${LUZ}66`;
      redondo(ctx, w * f, alturaDelPunto, 4 * px);
      ctx.fillStyle = '#fff';
      redondo(ctx, w * f, alturaDelPunto, 1.8 * px);
    }
    ctx.restore();
  }

  return {
    /** Dónde cae el mueble en el lienzo: {u, x, y, escala, linea: {x, y, w, h}}, en px de la página. */
    medir(m) {
      const { u, x, y, escala, linea } = m;
      medidas = { u, x, y, escala, linea: { x: (linea.x - x) / u, y: (linea.y - y) / u, w: linea.w / u, h: linea.h / u } };
    },
    /**
     * Empieza a calentarse, sin que haya llegado nada. En otro orden cada vez.
     * @param {number} ahora
     * @param {number} dura lo que se espera que quede de carga, en segundos
     */
    calentar(ahora, dura) {
      if (quieta) return;
      const cola = Object.keys(VOCES).filter(id => g.huecos[id]).map(id => [azar(), id]).sort(([a], [b]) => a - b);
      const tramo = Math.min(CALENTARSE_MAX, dura * CALENTARSE);
      cola.forEach(([, id], i) => {
        const panel = paneles.find(p => p.id === id) || crear(id);
        panel.empieza = ahora + (dura * TODOS - tramo) * i / cola.length;
        panel.tramo = tramo;
      });
    },
    /** @returns {boolean} si es un panel, y nuevo */
    llegar(id, ahora = 0) {
      if (!VOCES[id]) return false;
      const panel = paneles.find(p => p.id === id) || crear(id);
      if (panel.llego !== Infinity) return false;
      // Los que llegan juntos, de uno en uno; los de la regleta son cuatro pilotos, y no hacen cola
      panel.llego = PANELES_REGLETA.includes(id) ? ahora : Math.max(ahora, ultimo + ENTRE_DOS);
      if (panel.llego > ultimo) ultimo = panel.llego;
      return true;
    },
    /** @param {number} hasta de 0 a 1 */
    avanzar(hasta) { parte = hasta; },
    cerrar(ahora = 0) {
      cierre ??= ahora;
      // Los que aún esperaban turno: ya están, y no hay más tiempo
      for (const p of paneles) if (p.llego !== Infinity) p.llego = Math.min(p.llego, ahora);
    },
    /** Un fotograma entero. @param {number} [ahora] en segundos */
    pintar(ctx, ahora = 0) {
      if (!medidas) return;
      const { u, x, y, escala } = medidas;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.setTransform(u * escala, 0, 0, u * escala, x * escala, y * escala);
      ctx.lineJoin = 'round';
      for (const p of paneles) pintarPanel(ctx, p, ahora, 1 / u);
      pintarLinea(ctx, ahora, 1 / u);
      antes = ahora;
    }
  };
}
