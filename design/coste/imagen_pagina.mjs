// Lo que usa imagen.mjs: las capas que se apagan desde fuera, cómo se toca el trozo, y la cuenta de la traza. Sin tocar src/.

/** Cada capa de la imagen, y qué se le quita. `todo`, todas a la vez: lo que queda es el suelo. */
export const CAPAS = {
  luz: 'las luces de lo que se toca: no se componen (se siguen creando)',
  trozos: 'las fotos de los mandos que cambian: no se hacen',
  girar: 'los mandos que giran, pintados aparte: se quita, y van en la foto como antes de IMG2',
  vivo: 'agujas, cifras y pilotos: no piden fotograma',
  tubo: 'el osciloscopio: ni se dibuja ni se sube',
  escena: 'el mueble entero en WebGL: se prepara y no se pinta',
  ventana: 'la ventana de la sesión, con su barra y su texto'
};

/** Antes que nada de la web. Va entero a la página: no puede usar nada de fuera. */
export const GANCHOS = (trozo) => {
  const sin = window.__sin = new Set(), VIVO = '.voltmeter__needle, .freq-meter-display, .seq-7seg, .envelope-shaper__led, .regleta-piloto, .gould-screen';
  const hechos = window.__hechos = { escenas: 0, fotos: 0, prendidas: 0, tubo: 0 };
  // La demo, solo el trozo: lo pide la propia web, con su ventana y todo
  const pide = window.fetch;
  window.fetch = function (u, ...x) { return String(u?.url ?? u).includes(`/demos/${trozo.id}.sesion.json`) ? Promise.resolve(new Response(JSON.stringify(trozo.sesion), { headers: { 'content-type': 'application/json' } })) : pide.call(this, u, ...x); };
  // Quien mira los paneles: lo que se mueve solo por un lado, y los mandos por otro
  const Mira = window.MutationObserver;
  window.MutationObserver = class extends Mira {
    constructor(f) {
      super((cambios, o) => {
        const v = this.__panel && (sin.has('vivo') || sin.has('trozos'))
          ? cambios.filter(c => { const e = c.target.nodeType === 1 ? c.target : c.target.parentElement; return !sin.has(e?.closest(VIVO) ? 'vivo' : 'trozos'); }) : cambios;
        if (v.length) f.call(this, v, o);
      });
    }
    observe(el, o) { if (el.classList?.contains('panel')) this.__panel = true; return super.observe(el, o); }
  };
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) for (const m of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear']) {
    const era = C?.prototype[m]; if (!era) continue;
    C.prototype[m] = function (...a) { if (m === 'clear') hechos.escenas++; if (!sin.has('escena')) return era.apply(this, a); };
  }
  for (const m of ['texSubImage2D']) for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    const era = C?.prototype[m]; if (era) C.prototype[m] = function (...a) { if (!a.at(-1)?.matches?.('.gould-screen, .gould-screen *')) hechos.fotos++; return era.apply(this, a); };
  }
  const dibuja = CanvasRenderingContext2D.prototype, delTubo = new WeakMap();
  const esTubo = (c) => { if (!delTubo.has(c)) { if (!c.isConnected) return false; delTubo.set(c, !!c.closest('.gould-screen')); } return delTubo.get(c); };
  for (const m of ['stroke', 'fill', 'fillRect', 'clearRect', 'drawImage']) { const era = dibuja[m]; dibuja[m] = function (...a) { if (sin.has('tubo') && esTubo(this.canvas)) return; return era.apply(this, a); }; }
  window.addEventListener('dibujado', (e) => { hechos.tubo++; if (sin.has('tubo')) e.stopImmediatePropagation(); }, true);
  const anima = Element.prototype.animate;
  Element.prototype.animate = function (...a) { if (this.className?.startsWith?.('luz-escenario')) hechos.prendidas++; return anima.apply(this, a); };
  addEventListener('DOMContentLoaded', () => document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.sin-luz .luces-escenario, .sin-ventana .ventana--sesion { display: none !important; }' })));
};

/** Abre la demo como quien la elige, y espera a que acabe la primera pasada. */
export const ABRE = async (id) => {
  const r = window._synthApp.sesiones.reproductor, quieto = (ms) => new Promise(s => setTimeout(s, ms)), fin = performance.now() + 60000;
  document.dispatchEvent(new CustomEvent('synth:demos', { detail: { id } }));
  while (r.estado !== 'sonando') { if (performance.now() > fin) throw new Error('la demo no empieza'); await quieto(50); }
  while (r.estado !== 'parado') { if (performance.now() > fin) throw new Error('la demo no acaba'); await quieto(50); }
};

/** Una pasada del trozo con esas capas quitadas. */
export const PASADA = async ({ quita, entrada, dura }) => {
  const { sesiones: { reproductor: r }, engine: { audioCtx: c } } = window._synthApp, quieto = (ms) => new Promise(s => setTimeout(s, ms));
  const sin = window.__sin; sin.clear(); for (const q of quita) sin.add(q);
  for (const q of ['luz', 'ventana']) document.documentElement.classList.toggle(`sin-${q}`, sin.has(q));
  // Sin su marca, ui/mandosQueGiran.js no los conoce. Antes, que los de la pasada anterior hayan vuelto a la foto
  const marcados = window.__marcados ??= [...document.querySelectorAll('[data-gira]')], girando = window.__synthVistaHibrida?.girando;
  for (let i = 0; i < 400 && girando?.cuantos().sueltos; i++) await quieto(25);
  for (const el of marcados) el.toggleAttribute('data-gira', !sin.has('girar'));
  const cuenta = () => ({ huecos: c.playbackStats?.underrunEvents ?? null, mudo: c.playbackStats?.underrunDuration ?? null, ...window.__hechos });
  const tope = performance.now() + 45000, hasta = async (f) => { while (!f()) { if (performance.now() > tope) throw new Error('el trozo no avanza'); await quieto(25); } };
  await r.tocar();
  await hasta(() => r.posicion >= entrada);
  const a = cuenta(), t = []; let sigue = true, luces = 0;
  requestAnimationFrame(function mira(x) { t.push(x); if (sigue) requestAnimationFrame(mira); });
  const ve = setInterval(() => { luces = Math.max(luces, document.querySelectorAll('.luz-escenario:not([hidden])').length); }, 100);
  performance.mark('imagen-'); const t0 = performance.now();
  await hasta(() => r.posicion >= entrada + dura || r.estado === 'parado');
  performance.mark('imagen+'); const ms = performance.now() - t0, b = cuenta();
  sigue = false; clearInterval(ve);
  await hasta(() => r.estado === 'parado');
  sin.clear();
  return { t, ms, luces, tapada: !!window.__tapada || document.hidden, audio: c.state, ...Object.fromEntries(Object.keys(a).map(k => [k, a[k] === null ? null : b[k] - a[k]])) };
};

/** De una demo, el trozo: lo de antes, de una vez al empezar. */
export function trozoDe(id, s, desde, dura, entrada) {
  const antes = new Map(), eventos = [], pulsa = (k) => /^(tecla|gate|boton)\//.test(s.claves[k]);
  for (const [t, k, v] of s.eventos) {
    if (t < desde - entrada) { if (s.claves[k] === 'patch') throw new Error('hay un patch antes del trozo'); if (!pulsa(k)) { antes.delete(k); antes.set(k, v); } }
    else if (t < desde + dura) eventos.push([t - desde + entrada, k, v]);
  }
  return { id, sesion: { ...s, duracion: entrada + dura + 400, eventos: [...[...antes].map(([k, v]) => [0, k, v]), ...eventos] } };
}

// ── La traza ────────────────────────────────────────────────────────────────

export const CATEGORIAS = ['devtools.timeline', 'blink.user_timing', 'disabled-by-default-devtools.timeline', 'v8'];
const QUE = [
  ['código', /^(FunctionCall|EvaluateScript|RunMicrotasks|TimerFire|FireAnimationFrame|FireIdleCallback|EventDispatch|MajorGC|MinorGC|V8\..*|v8\..*)$/],
  ['estilo', /^(UpdateLayoutTree|RecalculateStyles|ParseAuthorStyleSheet)$/],
  ['colocar', /^(Layout|IntersectionObserverController::computeIntersections)$/],
  ['pintar', /^(PrePaint|Paint|PaintImage|Decode Image|ImageDecodeTask)$/],
  ['componer', /^(Layerize|Commit|UpdateLayer|UpdateLayerTree|CompositeLayers)$/]
];
const clase = (n) => QUE.find(([, r]) => r.test(n))?.[0];
/** Dos tareas con menos de esto en medio (µs) son el mismo rato ocupado: ahí no cabe una nota. */
const PEGADAS = 1000;

/** En ms por segundo de la medida: lo de la página, por clases y sin contar dos veces; los hilos que pintan, y la tarjeta. Y los ratos seguidos que la página no atiende. */
export function reparto(traza) {
  const marca = (n) => traza.find(e => e.name === n), a = marca('imagen-'), z = marca('imagen+');
  if (!a || !z) throw new Error('la traza no lleva las marcas');
  const de = a.ts, hasta = z.ts, s = (hasta - de) / 1e6, sale = { código: 0, estilo: 0, colocar: 0, pintar: 0, componer: 0, otro: 0, trozos: 0, tarjeta: 0 };
  const dentro = traza.filter(e => e.ph === 'X' && e.dur > 0 && e.ts < hasta && e.ts + e.dur > de).map(e => ({ n: e.name, pid: e.pid, tid: e.tid, x: Math.max(de, e.ts), y: Math.min(hasta, e.ts + e.dur) }));
  const suma = (l) => { let hay = -Infinity, t = 0; for (const e of l.sort((p, q) => p.x - q.x)) { t += Math.max(0, e.y - Math.max(e.x, hay)); hay = Math.max(hay, e.y); } return t; };
  const porHilo = Map.groupBy(dentro.filter(e => e.n === 'RasterTask' && e.pid === a.pid), e => e.tid);
  for (const l of porHilo.values()) sale.trozos += suma(l);
  sale.tarjeta = suma(dentro.filter(e => e.n === 'GPUTask'));
  // La página: cada trozo de tiempo, de lo más de dentro que se conozca
  const pagina = dentro.filter(e => e.pid === a.pid && e.tid === a.tid).sort((p, q) => p.x - q.x || q.y - p.y), pila = [], ratos = [];
  const cierra = (x) => { while (pila.length && pila.at(-1).y <= x) { const e = pila.pop(); sale[e.c] += e.y - e.va; if (pila.length) pila.at(-1).va = Math.max(pila.at(-1).va, e.y); } };
  for (const e of pagina) {
    cierra(e.x);
    const p = pila.at(-1);
    if (p) { sale[p.c] += Math.max(0, e.x - p.va); p.va = Math.max(p.va, e.x); } else {
      const r = ratos.at(-1);
      if (r && e.x - r.y < PEGADAS) r.y = Math.max(r.y, e.y); else ratos.push({ x: e.x, y: e.y });
    }
    pila.push({ ...e, y: p ? Math.min(e.y, p.y) : e.y, c: clase(e.n) ?? p?.c ?? 'otro', va: e.x });
  }
  cierra(Infinity);
  for (const k of Object.keys(sale)) sale[k] /= 1000 * s;
  const r = ratos.map(({ x, y }) => (y - x) / 1000).sort((p, q) => p - q);
  return { ...sale, página: sale.código + sale.estilo + sale.colocar + sale.pintar + sale.componer + sale.otro, rato95: r[Math.floor(0.95 * r.length)] ?? 0, ratoPeor: r.at(-1) ?? 0, largos: r.filter(x => x > 50).length / s };
}

/** De los instantes de los fotogramas: cuántos por segundo, el peor, y los que pasan de 50 ms, por segundo. */
export function fotogramas(t, ms) {
  const d = t.slice(1).map((x, i) => x - t[i]);
  return { fps: 1000 * d.length / (t.at(-1) - t[0]), peor: Math.max(...d), saltos: d.filter(x => x > 50).length / (ms / 1000) };
}

export const mediana = (v) => { const o = [...v].sort((a, b) => a - b), n = o.length; return n ? (o[(n - 1) >> 1] + o[n >> 1]) / 2 : NaN; };
/** Lo que cambia al quitar una capa: cada pasada contra la entera de su misma vuelta. [mediana, la menor, la mayor] */
export const frente = (con, sin) => { const d = sin.map((x, i) => x - con[i]); return [mediana(d), Math.min(...d), Math.max(...d)]; };

// ── De cerca ────────────────────────────────────────────────────────────────

/** Acerca la vista a un panel (null, el pupitre entero) y espera a que se quede quieta y nítida. Dice cómo ha quedado; falla si no llega. */
export const ACERCARSE = async (id) => {
  const quieto = (ms) => new Promise(s => setTimeout(s, ms)), fin = performance.now() + 30000;
  await quieto(window.__synthAnimateToPanel(id) + 100);
  const falta = () => {
    const e = window.__synthVistaHibrida?.estado(), fuera = document.getElementById('viewportOuter');
    if (e?.activa && (e.moviendo || e.enseñando || e.borradores || e.porPintar.length)) return 'la vista no para';
    if (fuera.classList.contains('con-telon')) return 'sigue el telón';
    if (id && /en-lienzo|en-pausa/.test(document.getElementById(id).className)) return 'el panel sigue en el lienzo';
    return '';
  };
  let bien = 0;
  while (bien < 5) { bien = falta() ? 0 : bien + 1; if (performance.now() > fin) throw new Error(`de cerca: ${falta()}`); await quieto(100); }
  const c = id && document.getElementById(id).getBoundingClientRect();
  return { escala: window.__synthViewTransform.scale, ancho: c ? Math.round(c.width) : null, vivos: [...document.querySelectorAll('.panel:not(.en-lienzo):not(.en-pausa)')].map(p => p.id).join(' ') };
};
