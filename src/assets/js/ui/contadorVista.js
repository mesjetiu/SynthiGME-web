/**
 * Contador de fotogramas de la vista general, para medir en un móvil de verdad
 * (design/zoom-general/ESTUDIO.md). Se pone con `?contador=1` y se quita con
 * `?contador=0`; se recuerda. Sin él no se carga nada ni corre nada.
 *
 * Da los mismos números que las páginas de prueba de techo (pruebas/techo/):
 * una línea por gesto con los fotogramas por segundo, el peor (y cuál es, desde
 * el principio del gesto) y los largos. «Copiar» dice además en qué se fueron y, si es un
 * dedo, dónde empezó y, con uno o con dos, cuánto tardó la vista en salir. Y cuánto tarda en aparecer lo vivo
 * al parar. Es una herramienta de desarrollo: solo en español, sin pasar por las traducciones.
 */

import { crearMedidor, crearSalida, juntarTramos, lineaDeLargos, lineaDeLoVivo, lineaDelTrozo, lineaDeResumen, lineaDeSalida, lineaDeVivosEnMarcha, repartoDeLargo } from '../utils/fotogramas.js';
import { isPerformanceMode } from '../utils/gpuDetect.js';
import { mandoDe } from '../utils/mandosAlTacto.js';
import { getVistaHibrida, hibridaActiva } from './vistaHibrida.js';

const CLAVE = 'synthigme-contador';
const CLAVE_HISTORIA = 'synthigme-contador-gestos';
const CLAVE_PLEGADO = 'synthigme-contador-plegado';
const HISTORIA = 5;
const VERSION = typeof __BUILD_VERSION__ !== 'undefined' ? __BUILD_VERSION__ : 'sin compilar';
/** El recorrido de la prueba automática: [qué, panel (null, todo), ms]. */
export const RECORRIDO = Object.freeze([
  ['acercar al panel 3', 'panel-3', 2000],
  ['recorrer hasta el panel 1', 'panel-1', 2000],
  ['alejar', null, 2000],
  ['acercar a la matriz 5', 'panel-5', 1600],
  ['recorrer hasta el panel 7', 'panel-output', 1600],
  ['alejar', null, 1600]
]);

/** ¿Pedido? `?contador=1` lo pone y `?contador=0` lo quita; se recuerda. */
export function contadorPedido({ busqueda = globalThis.location?.search || '', almacen = globalThis.localStorage } = {}) {
  const pedido = new URLSearchParams(busqueda).get('contador');
  try {
    if (pedido === '0') almacen.removeItem(CLAVE);
    else if (pedido !== null) almacen.setItem(CLAVE, '1');
    return almacen.getItem(CLAVE) === '1';
  } catch {
    return pedido !== null && pedido !== '0';
  }
}

const guardar = (clave, valor) => { try { localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ } };
const leer = (clave) => { try { return localStorage.getItem(clave); } catch { return null; } };
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const ESTILO = {
  caja: 'position:fixed;left:4px;top:4px;z-index:2147483000;max-width:calc(100vw - 12px);box-sizing:border-box;'
    + 'padding:5px 7px;border-radius:6px;background:rgba(0,0,0,.72);border:1px solid rgba(255,255,255,.18);color:#ddd;'
    + 'font:10px/1.3 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;pointer-events:none;'
    // Su propia capa: escribir en él no repinta la vista
    + 'will-change:transform;contain:content;user-select:none;-webkit-user-select:none',
  botones: 'display:flex;gap:5px;margin-top:4px',
  boton: 'font:inherit;color:#eee;background:#2b2b2b;border:1px solid #555;border-radius:4px;padding:5px 9px;pointer-events:auto;touch-action:manipulation'
};

export function iniciarContadorVista() {
  const caja = document.createElement('div');
  caja.id = 'contadorVista';
  caja.style.cssText = ESTILO.caja;
  const texto = document.createElement('div');
  const botones = document.createElement('div');
  botones.style.cssText = ESTILO.botones;
  caja.append(texto, botones);

  const medidor = crearMedidor();
  const dedos = new Set();
  const salida = crearSalida();
  let firmaAntes = '';
  let historia = [];
  try { historia = JSON.parse(leer(CLAVE_HISTORIA)) || []; } catch { /* lo guardado no vale: se empieza de cero */ }
  let plegado = leer(CLAVE_PLEGADO) === '1';
  let auto = null;                     // los tramos de la prueba automática en marcha
  let fps = 0;
  let antes = 0;
  let vivo = '';
  let trozo = '';
  let textoAntes = '';
  let escritoA = 0;

  const veces = () => {
    const n = window.__synthNavState;
    return n ? n.scale / (n.escalaDeEncaje?.() || n.getMinScale()) : 1;
  };
  /**
   * El encuadre en las medidas del mueble (las de muebleGeometry: el armario empieza arriba en 0 y el
   * pie apoya en `pie`), para poder dictarlo desde el móvil: lo que se ve de arriba a abajo y el centro.
   */
  const encuadre = () => {
    const v = window.__synthViewTransform;
    const o = document.getElementById('viewportOuter');
    if (!v || !o || !v.scale) return '';
    const n = (x) => Math.round(x);
    const enMueble = (px, desde) => (px - desde) / v.scale;
    const pie = window.__synthNavState?.altoDeAbrir?.();
    return `encuadre: arriba ${n(enMueble(0, v.offsetY))} · abajo ${n(enMueble(o.clientHeight, v.offsetY))} · centro ${n(enMueble(o.clientWidth / 2, v.offsetX))}` +
      ` · ancho ${n(o.clientWidth / v.scale)}${pie ? ` (pie en ${n(pie)})` : ''}`;
  };
  const firma = () => {
    const v = window.__synthViewTransform;
    return v ? `${v.scale} ${v.offsetX} ${v.offsetY}` : '';
  };

  // Lo que el navegador cuenta de sus fotogramas de más de 50 ms (solo Chrome). Llega
  // después de que acaben: al apuntar un gesto, el último puede faltar.
  let largosDelNavegador = [];
  let mirando = null;
  if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes('long-animation-frame')) {
    mirando = new PerformanceObserver((lista) => { largosDelNavegador = [...largosDelNavegador, ...lista.getEntries()].slice(-60); });
    mirando.observe({ type: 'long-animation-frame' });
  }

  function apuntar(r) {
    for (const c of r.cuales || []) c.reparto = repartoDeLargo(c, largosDelNavegador);
    r.salida = salida.recoger();
    r.vivos = [...enVivo];
    historia = [r, ...historia].slice(0, HISTORIA);
    guardar(CLAVE_HISTORIA, JSON.stringify(historia));
    escribir(true);
  }

  // Siempre en marcha: así el primer fotograma de un gesto, el de empezar, también cuenta
  let raf = 0;
  const enVivo = new Set();            // los paneles que en este gesto no van en su textura
  function fotograma(t) {
    raf = requestAnimationFrame(fotograma);
    if (antes) fps = 1000 / (t - antes);
    antes = t;
    const f = firma();
    if (f !== firmaAntes) salida.vista(t);
    firmaAntes = f;
    if (!medidor.enGesto()) enVivo.clear();
    for (const id of getVistaHibrida()?.vivosEnMarcha() || []) enVivo.add(id);
    const r = medidor.fotograma(t, {
      firma: f, veces: veces(), dedos: dedos.size > 0,
      tipo: auto ? 'auto' : dedos.size ? 'dedos' : 'solo'
    });
    if (r && auto) auto.push(r);
    else if (r) apuntar(r);
    escribir();
  }

  const cabecera = () => {
    const p = medidor.periodo();
    const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
    return `Zoom ${hibridaActiva() ? 'WebGL' : 'sin WebGL'} · ${window.innerWidth}×${window.innerHeight} @${dpr} · ${p ? `${Math.round(1000 / p)} Hz` : '… Hz'} · ${isPerformanceMode() ? 'rendimiento' : 'calidad'}`;
  };
  const tarjeta = () => (hibridaActiva() ? getVistaHibrida().info() : 'lienzos 2D y paneles vivos (lo de antes)');

  /** Escribir en la página también cuesta: cuatro veces por segundo en los gestos y una parado. */
  function escribir(ya = false) {
    const ahora = performance.now();
    const gesto = medidor.enGesto();
    if (!ya && ahora - escritoA < (gesto ? 250 : 1000)) return;
    escritoA = ahora;
    const deAhora = `×${veces().toFixed(2).replace('.', ',')}${gesto ? ` · ${Math.round(fps)} fps` : ''}${auto ? ' · prueba en marcha…' : ''}`;
    const lineas = plegado ? [deAhora, encuadre()] : [cabecera(), tarjeta(), deAhora, encuadre()];
    if (!plegado) lineas.push(...[vivo, trozo].filter(Boolean));
    historia.slice(0, plegado ? 1 : HISTORIA).forEach((r, i) => lineas.push(`${i === 0 ? '▶' : ' '} ${lineaDeResumen(r)}`));
    const nuevo = lineas.join('\n');
    if (nuevo === textoAntes) return;
    textoAntes = nuevo;
    texto.textContent = nuevo;
  }

  const paraCopiar = () => {
    // Una versión nueva no entra con solo recargar: sin esto no se sabe cuál se ha probado
    const lineas = [cabecera(), `versión ${VERSION}`, tarjeta(), navigator.userAgent];
    lineas.push(encuadre(), ...[vivo, trozo].filter(Boolean), '');
    for (const r of historia) {
      lineas.push(lineaDeResumen(r));
      const largos = lineaDeLargos(r);
      if (largos) lineas.push(`   ${largos}`);
      const deSalida = lineaDeSalida(r);
      if (deSalida) lineas.push(`   ${deSalida}`);
      const enMarcha = lineaDeVivosEnMarcha(r);
      if (enMarcha) lineas.push(`   ${enMarcha}`);
      for (const t of r.tramos || []) lineas.push(`   ${t}`);
    }
    return lineas.join('\n');
  };

  /** Espera a que la vista pare y lo vivo esté puesto (como mucho, 5 s). */
  async function enReposo() {
    const fin = performance.now() + 5000;
    await pausa(300);
    while (performance.now() < fin) {
      const e = hibridaActiva() ? getVistaHibrida().estado() : null;
      if (!medidor.enGesto() && !e?.moviendo && !e?.enseñando) break;
      await pausa(50);
    }
    await pausa(350);
  }

  async function pruebaAutomatica() {
    const ir = window.__synthAnimateToPanel;
    if (auto || medidor.enGesto() || !ir) return;
    auto = [];
    try {
      if (veces() > 1.001) { ir(null, 400); await pausa(400); }
      await enReposo();
      auto.length = 0;
      const dichos = [];
      for (const [que, panel, ms] of RECORRIDO) {
        const habia = auto.length;
        ir(panel, ms);
        await pausa(ms);
        await enReposo();
        const r = auto[habia];
        if (r) dichos.push(`${que}: ${lineaDeResumen(r)}${panel && vivo ? ` · ${vivo}` : ''}`);
      }
      const total = juntarTramos(auto);
      if (total) apuntar({ ...total, tramos: dichos });
    } finally {
      auto = null;
      escribir(true);
    }
  }

  const boton = (rotulo, accion) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = rotulo;
    b.style.cssText = ESTILO.boton;
    b.addEventListener('click', () => accion(b));
    botones.appendChild(b);
    return b;
  };
  boton('Auto', () => pruebaAutomatica());
  boton('Copiar', async (b) => {
    try {
      await navigator.clipboard.writeText(paraCopiar());
      b.textContent = 'Copiado';
    } catch {
      b.textContent = 'No se pudo';
    }
    setTimeout(() => { b.textContent = 'Copiar'; }, 1500);
  });
  boton('Borrar', () => {
    historia = [];
    vivo = '';
    trozo = '';
    guardar(CLAVE_HISTORIA, '[]');
    escribir(true);
  });
  boton(plegado ? 'Más' : 'Menos', (b) => {
    plegado = !plegado;
    b.textContent = plegado ? 'Más' : 'Menos';
    guardar(CLAVE_PLEGADO, plegado ? '1' : '0');
    escribir(true);
  });

  const sitio = (el) => (mandoDe(el) ? 'un mando' : el.closest?.('button, .pin-btn') ? 'un botón o un pin'
    : el.closest?.('#panel-5, #panel-6') ? 'una matriz' : 'otro sitio');
  const abajo = (ev) => {
    if (caja.contains(ev.target)) return;
    salida.posar({ id: ev.pointerId, t: ev.timeStamp, x: ev.clientX, y: ev.clientY, en: sitio(ev.target), primero: dedos.size === 0 });
    dedos.add(ev.pointerId);
  };
  const mueve = (ev) => { if (dedos.has(ev.pointerId)) salida.mover({ id: ev.pointerId, t: ev.timeStamp, x: ev.clientX, y: ev.clientY }); };
  const arriba = (ev) => { dedos.delete(ev.pointerId); salida.levantar(ev.pointerId); };
  window.addEventListener('pointerdown', abajo, true);
  window.addEventListener('pointermove', mueve, { capture: true, passive: true });
  window.addEventListener('pointerup', arriba, true);
  window.addEventListener('pointercancel', arriba, true);
  document.addEventListener('visibilitychange', () => { dedos.clear(); medidor.cortar(); antes = 0; });
  getVistaHibrida()?.escuchar('vivo', (dato) => {
    vivo = lineaDeLoVivo(dato);
    escribir(true);
  });
  getVistaHibrida()?.escuchar('trozo', (dato) => {
    trozo = lineaDelTrozo(dato);
    escribir(true);
  });

  document.body.appendChild(caja);
  raf = requestAnimationFrame(fotograma);

  // Para las pruebas desde fuera (design/zoom-general/probar_contador.mjs)
  window.__synthContador = {
    auto: pruebaAutomatica, texto: paraCopiar, medidor,
    get historia() { return historia; },
    get enMarcha() { return !!auto; },
    parar() { cancelAnimationFrame(raf); mirando?.disconnect(); caja.remove(); }
  };
  return window.__synthContador;
}
