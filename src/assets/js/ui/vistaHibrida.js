/**
 * La vista general híbrida del modo zoom (design/zoom-general/ESTUDIO.md,
 * «Estudio de la híbrida»): un lienzo WebGL con el mueble entero como texturas,
 * que es lo único que se ve de lejos y mientras la vista se mueve; y lo vivo
 * (los paneles en HTML) encima, al parar, de cerca y solo lo que se ve.
 *
 * La regla: durante el movimiento no se hace ningún trabajo gordo. Ni se hacen
 * instantáneas, ni se suben texturas, ni se pasa de imagen a vivo: todo eso
 * espera al reposo. Y nunca un fotograma en blanco ni un estado viejo:
 *
 * - El lienzo está siempre pintado debajo de lo vivo.
 * - Un panel que ha cambiado y aún no tiene su textura nueva se queda vivo
 *   durante el gesto, moviéndose con #viewportInner.
 *
 * Esconder un panel es ponerle `en-lienzo` (content-visibility: hidden): sigue
 * en su sitio y recibe los toques. Pero así se tira lo que la tarjeta tenía
 * pintado de él, y volver a pintarlo al parar la ocupa tanto que el dedo
 * siguiente no mueve la vista hasta que acaba. Mientras solo se desplaza, la
 * escala no cambia y lo pintado vale: entonces se esconde con `en-pausa`
 * (opacidad, en su propia capa) y al parar vuelve sin pintar nada.
 * Las piezas del mueble (SVG) se esconden igual, con `solo-lienzo` en
 * #viewportInner; taparían las texturas de los paneles, así
 * que vuelven las últimas, cuando todos los que se ven están vivos.
 *
 * Sin WebGL, o mientras esté perdido, `activa()` es false y ui/muebleView.js
 * sigue con los lienzos 2D de antes.
 */

import { getAplanado, getLuzEfectiva, geometriaVista, isAplanadoEnTransicion, isModoZoom, isMueblePlano, isVistaMueble } from '../utils/muebleState.js';
import { veloDeLuz, PANELES_ARMARIO } from '../utils/muebleGeometry.js';
import { PANELES, FONDOS, escenaMueble, panelesALaVista } from '../utils/escenaMueble.js';
import { crearPintorMueble } from './pintorMueble.js';
import { crearInstantaneas } from './instantaneasPaneles.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('VistaHibrida');

/** Sin que la vista cambie y sin dedos, cuánto se espera para darla por parada. */
export const REPOSO_MS = 220;
/**
 * Cuánto se espera tras lo último que se tocó o se movió para rehacer una textura (de cerca,
 * también tras lo último que cambió). A mano se encadenan gestos con menos de un segundo
 * entre uno y otro, y rehacerla cuesta cientos de ms en un móvil.
 */
export const QUIETO_MS = 1200;
/** Lo que se mueve solo (agujas, displays) rehace su textura como mucho cada tanto, y solo de lejos. */
export const LEVE_MS = 10000;
/** Lo que tiene que medir un panel en pantalla (px CSS) para enseñarlo vivo: más pequeño no hay quien lo maneje. */
export const VIVO_MIN_PX = 200;
/** Píxeles de la textura de un panel por px de la web. */
export const ESCALA_TEXTURA = 2;

/** Lo que se mueve solo dentro de un panel. */
const LEVES = '.voltmeter__needle, .freq-meter-display';
export const esCambioLeve = (m) => typeof m.target?.closest === 'function' && !!m.target.closest(LEVES);

/** ¿Desactivada a mano? `?hibrida=0` (y `?hibrida=1` la vuelve a poner); se recuerda. */
export function hibridaPermitida({ busqueda = globalThis.location?.search || '', almacen = globalThis.localStorage } = {}) {
  const CLAVE = 'synthigme-vista-hibrida';
  try {
    const pedida = new URLSearchParams(busqueda).get('hibrida');
    if (pedida === '0') almacen.setItem(CLAVE, '0');
    else if (pedida !== null) almacen.removeItem(CLAVE);
    return almacen.getItem(CLAVE) !== '0';
  } catch {
    return true;
  }
}

let actual = null;

/** ¿Está pintando el lienzo WebGL la vista general? */
export const hibridaActiva = () => !!actual?.activa();
/** ¿Se está moviendo la vista (con la híbrida puesta)? */
export const hibridaEnMovimiento = () => !!actual?.enMovimiento();
/** La vista en uso, para el contador y las pruebas. */
export const getVistaHibrida = () => actual;

/**
 * La navegación avisa cada vez que dibuja la vista general.
 * @param {{s:number, x:number, y:number, w:number, h:number}} vista escala, desplazamiento y ventana (px CSS)
 * @returns {boolean} si todo lo que se ve está en el lienzo (no hay nada vivo que recolocar)
 */
export const vistaPintada = (vista) => (actual ? actual.pintada(vista) : false);

/**
 * @param {Object} o
 * @param {HTMLElement} o.outer #viewportOuter
 * @param {HTMLElement} o.inner #viewportInner
 * @param {Record<string, string>} o.fondos por pieza del mueble (escenaMueble.FONDOS), su SVG
 * @param {() => void} [o.alParar] lo que quedó aplazado durante el movimiento (la hoja del mueble)
 * @param {() => void} [o.alCambiar] se puso o se quitó (contexto perdido o recuperado)
 * @param {Function} [o.crearPintor]
 * @param {{fotografiar: Function}} [o.fotografo]
 * @param {(url: string) => Promise<any>} [o.cargarFondo]
 * @param {number} [o.leveMs]
 * @returns {Object|null} null si no hay WebGL
 */
export function iniciarVistaHibrida({
  outer, inner, fondos, alParar = () => {}, alCambiar = () => {},
  crearPintor = crearPintorMueble, fotografo = null, cargarFondo = cargarImagen, leveMs = LEVE_MS, doc = document
}) {
  const lienzo = doc.createElement('canvas');
  lienzo.id = 'vistaHibrida';
  lienzo.setAttribute('aria-hidden', 'true');
  let pintor = null;
  try {
    pintor = crearPintor(lienzo, {
      alPerder: () => {
        log.warn('Se ha perdido el contexto WebGL: la vista general vuelve a lo de antes');
        soltar();
        alCambiar();
      },
      alRecuperar: () => {
        log.info('Contexto WebGL recuperado');
        cargarFondos();
        inst.rehacerTodas();
        alCambiar();
      }
    });
  } catch (err) {
    log.error(`La vista general no puede usar WebGL: ${err?.message || err}`);
  }
  if (!pintor) return null;
  outer.insertBefore(lienzo, outer.firstChild);

  let vista = null;
  let pintadaAntes = '';
  let aplanadoAntes = -1;
  let moviendo = false;
  let reposo = 0;
  let turno = 0;                       // cada gesto y cada parada: lo aplazado de otro turno ya no vale
  let fondosListos = false;
  let ultimaInteraccion = -Infinity;
  const vivos = new Set();             // paneles que se están pintando en HTML
  const enPausa = new Set();           // escondidos mientras se desplaza, con lo pintado guardado
  let escalaEnPausa = '';              // para qué escala (y aplanado) vale eso
  const porSubir = new Map();          // instantáneas hechas que esperan al reposo para ir a la tarjeta
  const punteros = new Set();
  const enEspera = [];                 // lo que está a medias (una instantánea, enseñar lo vivo), parado hasta el reposo
  const reanudarLoParado = () => { for (const seguir of enEspera.splice(0)) seguir(); };
  const oyentes = { empezar: new Set(), cambio: new Set(), parar: new Set(), vivo: new Set() };
  const avisar = (que, dato) => { for (const f of oyentes[que]) f(dato); };

  const activa = () => !pintor.perdido && isModoZoom() && isVistaMueble();
  const ahora = () => performance.now();
  const panel = (id) => doc.getElementById(id);

  const inst = crearInstantaneas({
    ids: PANELES, inner, activo: activa, escala: ESCALA_TEXTURA, fotografo, doc,
    paraTextura: true, esLeve: esCambioLeve,
    // Una que ya estaba empezada se para entre paso y paso (cada uno puede pasar de 100 ms en un móvil)
    esperar: () => (moviendo || punteros.size ? new Promise(r => enEspera.push(r)) : undefined),
    cuando: (id, e) => {
      if (moviendo || punteros.size) return Infinity;
      // Sin textura no hay nada que enseñar en el lienzo: cuanto antes
      if (!pintor.tiene(id)) return 0;
      const cerca = vivos.has(id);
      const quieto = Math.max(0, Math.max(ultimaInteraccion, cerca ? e.cambio : -Infinity) + QUIETO_MS - ahora());
      if (e.leve) return cerca ? Infinity : Math.max(quieto, e.ultima + leveMs - ahora());
      return quieto;
    },
    alPintar: () => {
      let hay = false;
      for (const [id, e] of inst.estado) {
        if (e.imagen) {
          if (e.imagen.enTarjeta) continue;
          porSubir.set(id, e.imagen);
          e.imagen = { enTarjeta: true };
          hay = true;
        } else if (pintor.tiene(id) || porSubir.has(id)) {
          porSubir.delete(id);
          pintor.borrar(id);
          if (moviendo && inst.enSitio(id)) poner(id, true);
          hay = true;
        }
      }
      // Se llama a menudo sin que haya nada nuevo (las agujas): entonces, nada
      const sitio = PANELES.filter(inst.enSitio).join();
      if (!hay && sitio === sitioAntes) return;
      sitioAntes = sitio;
      if (moviendo || !activa()) return;
      subir();
      pintar();
      // Con su textura al día, lo que estaba vivo por no tenerla vuelve al lienzo
      if (!enseñando) colocar();
    }
  });
  let sitioAntes = '';

  /** Las instantáneas nuevas, a la tarjeta. Solo en reposo. */
  function subir() {
    for (const [id, lienzoPanel] of porSubir) {
      try {
        pintor.subir(id, lienzoPanel);
      } catch (err) {
        // Sin textura se ve vivo: no se rompe nada, pero se dice
        pintor.borrar(id);
        log.error(`No se pudo subir la textura de ${id}: ${err?.message || err}`);
      }
      // El lienzo 2D ya no hace falta: fuera su memoria
      lienzoPanel.width = 0;
      lienzoPanel.height = 0;
    }
    porSubir.clear();
  }

  /** ¿La textura de este panel enseña su estado de ahora? (lo que se mueve solo no cuenta) */
  const alDia = (id) => {
    const e = inst.estado.get(id);
    if (!pintor.tiene(id) || (e.sucio && !e.leve)) return false;
    // La que se está haciendo o esperando a subir: si es solo por lo leve, la de la tarjeta vale
    return e.ultimaLeve || (!e.haciendose && !!e.imagen?.enTarjeta && !porSubir.has(id));
  };

  function pintar() {
    if (!vista || !activa()) return;
    const { g } = geometriaVista();
    pintor.pintar(escenaMueble(g, {
      aplanado: getAplanado(),
      velo: veloDeLuz(getLuzEfectiva()),
      hay: (id) => pintor.tiene(id) && (FONDOS.includes(id) || inst.enSitio(id))
    }), { ...vista, dpr: globalThis.devicePixelRatio || 1 });
  }

  function poner(id, vivo) {
    const p = panel(id);
    if (vivo) vivos.add(id); else vivos.delete(id);
    if (enPausa.delete(id)) p?.classList.remove('en-pausa');
    if (p?.classList.contains('en-lienzo') === vivo) p.classList.toggle('en-lienzo', !vivo);
  }

  /** Esconde un panel vivo sin tirar lo que la tarjeta tiene pintado de él. */
  function pausar(id) {
    vivos.delete(id);
    enPausa.add(id);
    panel(id)?.classList.add('en-pausa');
  }

  const escalaDe = (v) => `${v?.s} ${getAplanado()}`;

  /** ¿Toca enseñar lo vivo? Parado, plano y con los paneles de un tamaño que se pueda manejar. */
  const deCerca = () => !moviendo && isMueblePlano() && !!vista && vista.s * geometriaVista().g.panel >= VIVO_MIN_PX;

  /** Los paneles que hay que ver vivos ahora, por orden. */
  function tocanVivos() {
    const enSitio = PANELES.filter(inst.enSitio);
    const cerca = deCerca() ? panelesALaVista(geometriaVista().g, vista, enSitio) : [];
    // Los que no tienen textura, o la tienen vieja y ya estaban vivos
    const resto = enSitio.filter(id => !cerca.includes(id) && (!pintor.tiene(id) || (vivos.has(id) && !alDia(id))));
    return [...cerca, ...resto];
  }

  /** Las piezas del mueble en HTML: solo de cerca (nítidas) o mientras faltan sus texturas. */
  function ponerPiezas(enHtml) {
    inner.classList.toggle('solo-lienzo', !enHtml);
    // Sin el velo del armario (lo pinta el lienzo), un panel suyo que siga vivo lo lleva en su tapa
    const velo = enHtml ? '' : `rgba(0, 0, 0, ${veloDeLuz(getLuzEfectiva()).toFixed(4)})`;
    for (const id of PANELES_ARMARIO) {
      const tapa = panel(id)?.querySelector(':scope > .panel-solo-mirar');
      if (tapa && tapa.style.backgroundColor !== velo) tapa.style.backgroundColor = velo;
    }
  }

  let enseñando = false;
  /**
   * Coloca cada cosa en su sitio, en reposo: lo que sobra se esconde ya y lo que
   * falta se enseña de uno en uno, cada panel en su fotograma. Otro gesto lo corta.
   */
  function colocar({ seguir = false } = {}) {
    if (!activa() || moviendo) return;
    const mio = ++turno;
    const t0 = ahora();
    const quieren = tocanVivos();
    const cerca = deCerca();
    for (const id of PANELES) {
      if (!inst.enSitio(id) || quieren.includes(id)) continue;
      // El que se ha salido de la ventana se queda en pausa: al volver, ya está pintado
      if (enPausa.has(id)) continue;
      poner(id, false);
    }
    // Lo que solo estaba en pausa ya está pintado: todo a la vez
    for (const id of quieren) if (enPausa.has(id)) poner(id, true);
    const faltan = quieren.filter(id => !vivos.has(id) || panel(id)?.classList.contains('en-lienzo'));
    const alAcabar = () => {
      enseñando = false;
      ponerPiezas(cerca || !fondosListos);
      if (faltan.length) avisar('vivo', { paneles: faltan.length, ms: ahora() - t0 });
      if (seguir) inst.continuar();
    };
    // Con algún panel aún en el lienzo, las piezas lo taparían
    if (faltan.length && fondosListos) ponerPiezas(false);
    if (!faltan.length) { alAcabar(); return; }
    enseñando = true;
    const siguiente = () => {
      if (mio !== turno) return;
      // Un dedo apoyado: puede que empiece otro gesto. Lo que falta, al levantarlo
      if (punteros.size) { enEspera.push(siguiente); return; }
      poner(faltan[i++], true);
      fotograma(i < faltan.length ? siguiente : () => { if (mio === turno) alAcabar(); });
    };
    let i = 0;
    siguiente();
  }

  const fotograma = (f) => (doc.defaultView?.requestAnimationFrame
    ? doc.defaultView.requestAnimationFrame(f) : setTimeout(f, 16));

  /** @param {boolean} [soloDesplaza] la escala y el aplanado siguen siendo los de cuando estaba parada */
  function empezar(soloDesplaza = false) {
    if (moviendo) return;
    moviendo = true;
    enseñando = false;
    turno++;
    // Lo vivo, fuera: se queda solo lo que no tiene su textura al día
    for (const id of PANELES) {
      if (!inst.enSitio(id)) continue;
      const seQueda = !pintor.tiene(id) || (vivos.has(id) && !alDia(id));
      if (soloDesplaza && !seQueda && (vivos.has(id) || enPausa.has(id))) pausar(id);
      else poner(id, seQueda);
    }
    escalaEnPausa = escalaDe(vista);
    if (fondosListos) ponerPiezas(false);
    avisar('empezar');
  }

  function esperarReposo(ms = REPOSO_MS) {
    clearTimeout(reposo);
    reposo = setTimeout(() => {
      if (punteros.size || isAplanadoEnTransicion()) { esperarReposo(); return; }
      parar();
    }, ms);
  }

  function parar() {
    if (!moviendo) return;
    moviendo = false;
    avisar('parar');
    reanudarLoParado();
    if (!activa()) return;
    alParar();
    subir();
    pintar();
    colocar({ seguir: true });
  }

  /** Deja todo vivo, como si no hubiera lienzo (otro modo, o WebGL perdido). */
  function soltar() {
    clearTimeout(reposo);
    moviendo = false;
    enseñando = false;
    turno++;
    reanudarLoParado();
    porSubir.clear();
    for (const id of PANELES) if (inst.enSitio(id)) panel(id)?.classList.remove('en-lienzo');
    for (const id of [...enPausa]) panel(id)?.classList.remove('en-pausa');
    enPausa.clear();
    vivos.clear();
    ponerPiezas(true);
    outer.classList.remove('con-hibrida');
  }

  // ── Dedos y ratón: con alguno puesto no se da la vista por parada ──
  const abajo = (ev) => { punteros.add(ev.pointerId); ultimaInteraccion = ahora(); };
  const arriba = (ev) => {
    ultimaInteraccion = ahora();
    if (!punteros.delete(ev.pointerId) || punteros.size) return;
    if (moviendo) esperarReposo(); else { reanudarLoParado(); inst.continuar(); }
  };
  const ventana = doc.defaultView;
  ventana.addEventListener('pointerdown', abajo, true);
  ventana.addEventListener('pointerup', arriba, true);
  ventana.addEventListener('pointercancel', arriba, true);
  // Un dedo cuyo final se perdió (cambio de aplicación) no puede dejarla sin parar nunca
  const alOcultar = () => { if (doc.hidden) { punteros.clear(); if (moviendo) esperarReposo(); else reanudarLoParado(); } };
  doc.addEventListener('visibilitychange', alOcultar);

  /** Los SVG del mueble, a píxeles y a la tarjeta, una vez y de uno en uno. */
  async function cargarFondos() {
    fondosListos = false;
    try {
      for (const id of FONDOS) {
        while (moviendo) await new Promise(r => setTimeout(r, REPOSO_MS));
        const img = await cargarFondo(fondos[id]);
        const pieza = geometriaVista({ aplanado: 0 }).g.piezas[id === 'armario-plano' ? 'armario' : id];
        while (moviendo) await new Promise(r => setTimeout(r, REPOSO_MS));
        if (pintor.perdido) return;
        const k = Math.min(1, pintor.maxTextura / pieza.ancho);
        const c = doc.createElement('canvas');
        c.width = Math.max(1, Math.round(pieza.ancho * k));
        c.height = Math.max(1, Math.round(pieza.alto * k));
        const cx = c.getContext('2d');
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(img, 0, 0, c.width, c.height);
        pintor.subir(id, c);
        c.width = 0;
      }
      fondosListos = true;
    } catch (err) {
      // Sin sus texturas, las piezas se quedan en HTML: se ve igual, va peor
      log.error(`No se pudieron preparar las texturas del mueble: ${err?.message || err}`);
      return;
    }
    if (moviendo || !activa()) return;
    pintar();
    colocar({ seguir: true });
  }
  cargarFondos();

  actual = {
    lienzo,
    activa,
    enMovimiento: () => activa() && moviendo,
    /** Empieza el movimiento (la navegación lo sabe antes del primer fotograma: el aplanado). */
    empezar() { if (activa()) { empezar(); esperarReposo(); } },
    pintada(v) {
      const antes = vista;
      vista = v;
      if (!activa()) return false;
      const firma = `${v.s} ${v.x} ${v.y} ${v.w} ${v.h} ${getAplanado()}`;
      if (firma !== pintadaAntes) {
        pintadaAntes = firma;
        ultimaInteraccion = ahora();
        empezar(!!antes && antes.s === v.s && getAplanado() === aplanadoAntes);
        // Ha entrado otro dedo y cambia la escala: lo guardado ya no vale
        if (enPausa.size && escalaDe(v) !== escalaEnPausa) for (const id of [...enPausa]) poner(id, false);
        aplanadoAntes = getAplanado();
        avisar('cambio');
        esperarReposo();
      }
      pintar();
      return moviendo ? vivos.size === 0 : false;
    },
    /** El modo, la vista o el contexto han cambiado: ponerla o quitarla. */
    actualizar() {
      if (activa()) {
        outer.classList.add('con-hibrida');
        if (!moviendo) { inst.reanudar(); pintar(); colocar({ seguir: true }); }
      } else {
        soltar();
      }
    },
    /** Repintar sin que se haya movido nada (la luz, la inclinación). */
    repintar() {
      if (!activa()) return;
      pintar();
      if (!moviendo && !enseñando) colocar();
    },
    escuchar(que, f) { oyentes[que].add(f); return () => oyentes[que].delete(f); },
    info: () => pintor.info?.() || '',
    /** Para el contador y las pruebas. */
    estado: () => ({
      activa: activa(), moviendo, enseñando, fondosListos,
      vivos: [...vivos], enPausa: [...enPausa], texturas: PANELES.filter(id => pintor.tiene(id)).length,
      alDia: PANELES.filter(alDia).length, punteros: punteros.size
    }),
    destruir() {
      clearTimeout(reposo);
      soltar();
      inst.destruir();
      ventana.removeEventListener('pointerdown', abajo, true);
      ventana.removeEventListener('pointerup', arriba, true);
      ventana.removeEventListener('pointercancel', arriba, true);
      doc.removeEventListener('visibilitychange', alOcultar);
      pintor.destruir?.();
      lienzo.remove();
      actual = null;
    }
  };
  // Para medir y comprobar desde fuera (design/zoom-general/probar_hibrida.mjs)
  ventana.__synthVistaHibrida = actual;
  return actual;
}

function cargarImagen(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`no se pudo cargar ${url}`));
    img.src = url;
  });
}
