// Módulo de navegación del viewport: zoom, pan, pinch
// Extraído de app.js para mejor organización del código

import { renderCanvasBgViewport, shouldUseCanvasBg, renderCanvasBgPanels } from '../utils/canvasBackground.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { IDS_DE_PANEL, TODOS_LOS_PANELES } from '../utils/paneles.js';
import { keyboardShortcuts } from '../ui/keyboardShortcuts.js';
import { perfMonitor } from '../utils/perfMonitor.js';
import { isPerformanceMode } from '../utils/gpuDetect.js';
import {
  isVistaMueble, isModoZoom, geometriaVista, getAplanado, setAplanado,
  empezarTransicionAplanado, avanzarAplanado, isAplanadoEnTransicion, getAplanadoObjetivo
} from '../utils/muebleState.js';
import { APLANADO, aplanadoEnCurso, cajaDeAbrir, cajaEntera, desplazamientoAnclado, miraDeLaVista, planoSegunEscala } from '../utils/muebleGeometry.js';
import { crearViaje } from '../utils/viajeVista.js';
import { maneraDeViajar } from '../ui/pruebaViajes.js';
import { factorDePellizco } from '../utils/pellizco.js';
import { actualizarCabeceras } from '../ui/cabecerasMatriz.js';
import { crearMinimapa } from '../ui/minimapa.js';
import { vistaEnPunto } from '../utils/minimapaGeometria.js';
import { hibridaActiva, vistaPintada } from '../ui/vistaHibrida.js';
import { ID_TECLADO, esDeTeclaViva } from '../ui/tecladoEnMueble.js';
import { ponerArbitro, olvidarDedo, repartirDedo, dejaDeSerToque, esDedoDeLaVista, levantarDedo, mandoDe, tocadoPor, TOQUE_PX } from '../utils/mandosAlTacto.js';
import { vistaDeDetalle, vistaEnLoLibre, topesEnLoLibre, loLibre } from './detalle.js';
import { enConcierto, esMando } from '../utils/modoConcierto.js';
import { bloquearVista, getBloqueoVista, vistaQuieta } from './bloqueoVista.js';

/**
 * Inicializa el sistema de navegación del viewport.
 * @param {Object} options - Opciones de configuración
 * @param {HTMLElement} options.outer - Elemento contenedor exterior (#viewportOuter)
 * @param {HTMLElement} options.inner - Elemento contenedor interior (#viewportInner)
 */
export function initViewportNavigation({ outer, inner } = {}) {
  if (!outer || !inner) {
    outer = document.getElementById('viewportOuter');
    inner = document.getElementById('viewportInner');
  }
  if (!outer || !inner) return;

  // Flags de sesión para bloquear gestos de navegación.
  // Aplica a todas las plataformas: táctil (pinch/pan) y desktop (wheel/ratón).
  // Modo PiP: la vista general queda quieta (bloqueada). Modo zoom
  // (design/zoom-general/ESTUDIO.md): se amplía y se desplaza entera.
  window.__synthNavLocks = window.__synthNavLocks || { zoomLocked: true, panLocked: true };
  const navLocks = window.__synthNavLocks;
  const bloqueadaPorModo = !isModoZoom();
  navLocks.zoomLocked = bloqueadaPorModo;
  navLocks.panLocked = bloqueadaPorModo;

  // ─── Opciones de interacción táctil ────────────────────────────────────
  // Multitouch: permite mover varios knobs/faders simultáneamente (off por defecto)
  // Single-finger pan: arrastrar canvas con un dedo en táctil (on por defecto)
  let multitouchControlsEnabled = localStorage.getItem(STORAGE_KEYS.MULTITOUCH_CONTROLS) === 'true';
  let singleFingerPanEnabled = localStorage.getItem(STORAGE_KEYS.SINGLE_FINGER_PAN) !== 'false'; // true por defecto

  document.addEventListener('synth:multitouchControlsChange', (e) => {
    multitouchControlsEnabled = e.detail?.enabled ?? false;
  });

  document.addEventListener('synth:singleFingerPanChange', (e) => {
    singleFingerPanEnabled = e.detail?.enabled ?? true;
  });

  // Al tacto, en el modo zoom, la vista manda sobre los mandos que no estén encendidos
  // (utils/mandosAlTacto.js). Si un dedo no la mueve, o está bloqueada, no hay por qué.
  ponerArbitro(() => isModoZoom() && singleFingerPanEnabled && !navLocks.panLocked);

  // Detectar Firefox (siempre renderiza nítido, no necesita rasterización)
  const isFirefox = /Firefox\/\d+/.test(navigator.userAgent);
  window.__synthIsFirefox = isFirefox;
  // Safari, y todos los del iPhone y el iPad, que por dentro son el mismo
  window.__synthIsWebKit = /AppleWebKit\//.test(navigator.userAgent) && !/Chrome\/|Chromium\//.test(navigator.userAgent);

  // ─── Rasterización adaptativa (sharp mode) ─────────────────────────────
  // En Chrome/Safari, transform:scale() escala texturas GPU ya rasterizadas
  // → resultado borroso al hacer zoom in. Solución: cuando el usuario deja
  // de interactuar, aplicar CSS zoom al nivel de escala actual para forzar
  // re-rasterización del DOM a resolución real. Al volver a mover/zoom,
  // revertir a transform:scale() para fluidez de 60fps.
  // Opción controlable por el usuario desde Ajustes > Visualización.
  let rasterizeTimer = null;
  const RASTERIZE_DELAY_MS = 200;
  const MAX_SHARP_ZOOM = 3;
  const MAX_RASTER_DIMENSION = 16384;
  const MIN_SHARP_SCALE = 1.05; // Sin beneficio visual por debajo de ~1×
  let sharpMode = false;
  let sharpZoomFactor = 1;

  // Preferencia del usuario (por defecto desactivado)
  const savedSharpPref = localStorage.getItem(STORAGE_KEYS.SHARP_RASTERIZE_ENABLED);
  let sharpRasterizeEnabled = savedSharpPref === 'true';

  // Escuchar cambios de la opción desde Ajustes o menú Electron
  document.addEventListener('synth:sharpRasterizeChange', (e) => {
    sharpRasterizeEnabled = e.detail?.enabled ?? false;
    if (!sharpRasterizeEnabled) {
      cancelRasterize();
      clearActiveZoom();
      render();
    } else {
      // Al activar, programar rasterización si hay zoom
      scheduleRasterize();
    }
  });

  // ── Zoom residual ──────────────────────────────────────────────────────
  // Cuando el sharp mode está activo, inner.style.zoom se fija a un valor.
  // Al desactivar el sharp mode (por interacción del usuario), NO quitamos
  // el CSS zoom — eso causaría otra re-rasterización costosa a 1× que
  // bloquea el hilo principal. En su lugar, mantenemos el zoom CSS como
  // "residual" y lo compensamos en el transform. Resultado:
  // - Entrada a sharp: render() aplica CSS zoom (re-rasterización → nítido)
  // - Salida de sharp: transform compensa (instantáneo, sin re-rasterización)
  // - El zoom residual solo se limpia en momentos seguros (fullscreen, cambio
  //   de resolución manual) o al re-entrar en sharp a un nivel diferente.
  let activeZoom = 1; // CSS zoom actualmente aplicado al DOM

  // ── Commit diferido: aplica el CSS zoom en un RAF, cancelable por input ──
  let sharpCommitRaf = null;
  const MAX_SHARP_DEFER_FRAMES = 10; // Máx frames esperando input libre
  let sharpDeferCount = 0;

  function requestSharpCommit() {
    cancelSharpCommit();
    sharpDeferCount = 0;
    sharpCommitRaf = requestAnimationFrame(commitSharpMode);
  }

  function cancelSharpCommit() {
    if (sharpCommitRaf) {
      cancelAnimationFrame(sharpCommitRaf);
      sharpCommitRaf = null;
    }
    sharpDeferCount = 0;
  }

  /**
   * Commit real del sharp mode. Comprueba isInputPending() antes de aplicar
   * el CSS zoom para evitar bloquear el hilo principal si hay eventos pendientes.
   * Si hay input pendiente, difiere al siguiente frame (hasta MAX_SHARP_DEFER_FRAMES).
   */
  function commitSharpMode() {
    const t0 = perfMonitor.isEnabled() ? performance.now() : 0;
    sharpCommitRaf = null;

    // Si se canceló entre el schedule y el commit, abortar
    if (sharpZoomFactor <= 1) return;

    // Comprobar si hay input pendiente (Chrome 87+)
    const hasPendingInput = typeof navigator?.scheduling?.isInputPending === 'function'
      && navigator.scheduling.isInputPending({ includeContinuous: true });

    if (hasPendingInput && sharpDeferCount < MAX_SHARP_DEFER_FRAMES) {
      sharpDeferCount++;
      if (perfMonitor.isEnabled()) {
        perfMonitor.incrementCounter('viewport.sharpCommit.deferred');
      }
      sharpCommitRaf = requestAnimationFrame(commitSharpMode);
      return;
    }

    // Aplicar: activar sharp mode y renderizar con nuevo CSS zoom
    sharpMode = true;
    if (perfMonitor.isEnabled()) {
      perfMonitor.incrementCounter('viewport.sharpCommit.applied');
      perfMonitor.recordDuration('viewport.sharpCommit', performance.now() - t0, {
        sharpZoomFactor,
        deferredFrames: sharpDeferCount,
        hadPendingInput: !!hasPendingInput
      });
      perfMonitor.mark('viewport:sharp-commit', {
        sharpZoomFactor,
        deferredFrames: sharpDeferCount,
        hadPendingInput: !!hasPendingInput
      });
    }
    render();
  }

  /**
   * Cancela cualquier rasterización pendiente y desactiva sharp mode.
   * NO quita el CSS zoom del DOM — se mantiene como zoom residual para
   * evitar re-rasterización costosa al empezar a interactuar.
   */
  function cancelRasterize() {
    if (rasterizeTimer) {
      clearTimeout(rasterizeTimer);
      rasterizeTimer = null;
    }
    cancelSharpCommit();
    sharpMode = false;
    sharpZoomFactor = 1;
    if (perfMonitor.isEnabled()) {
      perfMonitor.incrementCounter('viewport.rasterize.cancel');
    }
    // NO requestRender(): el CSS zoom se mantiene como residual.
    // render() lo compensará vía activeZoom en el transform.
  }

  /**
   * Limpia forzosamente el zoom residual del DOM.
   * Solo llamar en momentos seguros donde el lag es aceptable
   * (fullscreen, cambio de resolución manual).
   */
  function clearActiveZoom() {
    if (activeZoom > 1) {
      activeZoom = 1;
      inner.style.zoom = '';
    }
  }

  function scheduleRasterize() {
    if (!sharpRasterizeEnabled) return;
    cancelRasterize();
    if (perfMonitor.isEnabled()) {
      perfMonitor.incrementCounter('viewport.rasterize.schedule');
    }
    rasterizeTimer = setTimeout(() => {
      rasterizeTimer = null;
      enterSharpMode();
    }, RASTERIZE_DELAY_MS);
  }

  /**
   * Prepara el modo sharp: calcula el zoom seguro y programa su aplicación
   * diferida vía requestAnimationFrame + isInputPending().
   */
  function enterSharpMode() {
    if (!sharpRasterizeEnabled) return;
    // Mientras el mueble se aplana, nada de re-rasterizar: se vuelve a intentar al rato
    if (isAplanadoEnTransicion()) {
      scheduleRasterize();
      return;
    }

    const target = Math.min(scale, MAX_SHARP_ZOOM);
    if (target < MIN_SHARP_SCALE) {
      // Escala demasiado baja para beneficio visual.
      // Limpiar zoom residual si existe (la vista general es pequeña,
      // el coste de re-rasterizar a 1× es bajo).
      if (activeZoom > 1) {
        clearActiveZoom();
        render();
      }
      return;
    }

    // Verificar límites del compositor GPU
    const cw = metrics.contentWidth || 1;
    const ch = metrics.contentHeight || 1;
    const maxByW = MAX_RASTER_DIMENSION / cw;
    const maxByH = MAX_RASTER_DIMENSION / ch;
    const safeZoom = Math.min(target, maxByW, maxByH);
    if (safeZoom < MIN_SHARP_SCALE) return;

    sharpZoomFactor = Math.round(safeZoom * 100) / 100;
    requestSharpCommit();
  }

  // Exponer estado de sharp mode para depuración
  window.__synthSharpMode = {
    get active() { return sharpMode; },
    get zoom() { return sharpZoomFactor; },
    get activeZoom() { return activeZoom; },
    get pending() { return sharpCommitRaf !== null; }
  };

  let scale = 1;
  let maxScale = 6.0;
  const VIEWPORT_MARGIN = 0.95;
  
  // Lo que se encaja es el mueble con su perspectiva y sin el pie (metrics.fit*): en el modo
  // zoom, al alejarlo todo, el mueble vuelve a ella, aunque ampliado vaya plano y más alto.
  function escalaDeAjuste() {
    const fw = metrics.fitWidth || metrics.contentWidth;
    const fh = metrics.fitHeight || metrics.contentHeight;
    if (!metrics.outerWidth || !metrics.outerHeight || !fw || !fh) return 0.1;
    const scaleX = (metrics.outerWidth * VIEWPORT_MARGIN) / fw;
    const scaleY = (metrics.outerHeight * VIEWPORT_MARGIN) / fh;
    return Math.min(scaleX, scaleY);
  }

  /**
   * Lo más que se aleja. No es la del encaje: el mueble sigue hasta el suelo y tiene un altavoz a
   * cada lado (metrics.entero*), que no cuentan para encajarlo. Se ven al moverse o al alejar más,
   * hasta que cabe todo.
   */
  function getMinScale() {
    const encaje = escalaDeAjuste();
    const ew = metrics.enteroWidth || metrics.fitWidth || metrics.contentWidth;
    const eh = metrics.enteroHeight || metrics.fitHeight || metrics.contentHeight;
    if (!metrics.outerWidth || !metrics.outerHeight || !ew || !eh) return encaje;
    return Math.min(encaje, (metrics.outerWidth * VIEWPORT_MARGIN) / ew, (metrics.outerHeight * VIEWPORT_MARGIN) / eh);
  }

  /** La escala con la que queda el mueble a la vista (la del encaje, ya ajustada a la rejilla). */
  function escalaDeEncaje() {
    const encaje = escalaDeAjuste();
    return Math.max(encaje, snapScale(encaje));
  }

  /** Lo que se ve del mueble, sin la sala: sus px. */
  function muebleVisto() {
    const ancho = metrics.fitWidth || metrics.contentWidth;
    const w = metrics.muebleWidth || ancho;
    return { x: (ancho - w) / 2, y: 0, w, h: metrics.fitHeight || metrics.contentHeight };
  }

  /**
   * La vista de abrir: en el modo zoom, el mueble hasta el suelo con un altavoz a cada lado
   * (cajaDeAbrir; Carlos, 20-dic-2026). En la vista plana y en el modo Ventanas, que tiene la vista
   * quieta y no se puede acercar, lo de siempre: el encaje. Es también a la que se vuelve con el
   * doble clic o el doble toque (Carlos, 19-dic-2026), así que sale de un solo sitio. Los umbrales
   * del aplanado no cuentan desde ella, sino desde la del encaje.
   */
  function vistaDeAbrir() {
    const { outerWidth, outerHeight } = metrics;
    const ancho = metrics.fitWidth || metrics.contentWidth;
    let arriba = 0;
    let alto = metrics.fitHeight || metrics.contentHeight;
    let s = escalaDeEncaje();
    if (metrics.abrir) {
      const caja = outerWidth > outerHeight ? metrics.abrir.apaisada : metrics.abrir.dePie;
      ({ arriba, alto } = caja);
      s = Math.min((outerWidth * caja.margen) / caja.ancho, (outerHeight * caja.margen) / caja.alto);
    }
    s = Math.min(maxScale, s);
    // `suma`: arriba más abajo de lo encuadrado, el doble de su centro
    return { scale: s, offsetX: (outerWidth - ancho * s) / 2, offsetY: (outerHeight - alto * s) / 2 - arriba * s, suma: 2 * arriba + alto };
  }

  /**
   * Modo zoom, vista de mueble: plano o en perspectiva según la escala, con histéresis
   * (planoSegunEscala). Al cruzar un umbral, el cambio es una animación por tiempo que
   * siempre se acaba (si se cruza el otro umbral mientras dura, da la vuelta desde donde
   * va): las piezas del mueble se animan solas en el compositor (muebleView) y aquí, en
   * cada fotograma, solo se corrige el desplazamiento. Como el pupitre cambia de sitio y
   * de alto al aplanarse, con un ancla (el punto bajo el dedo o el puntero, en px de la
   * vista; el último del gesto) lo que hay debajo no se mueve.
   */
  let animacionAplanado = null; // { desde, hasta, inicio, ancla }
  let rafAplanado = null;

  function actualizarAplanado(ancla = null) {
    if (!isModoZoom() || !isVistaMueble()) return;
    if (animacionAplanado && ancla) animacionAplanado.ancla = ancla;
    const objetivo = getAplanadoObjetivo();
    const hasta = planoSegunEscala(scale / escalaDeEncaje(), objetivo === 1) ? 1 : 0;
    if (hasta === objetivo) return;
    animarAplanadoHasta(hasta, ancla);
  }

  /** Empieza la animación del aplanado, por tiempo, desde el de ahora. */
  function animarAplanadoHasta(hasta, ancla) {
    const inicio = document.timeline?.currentTime ?? performance.now();
    animacionAplanado = { desde: getAplanado(), hasta, inicio, ancla };
    empezarTransicionAplanado(hasta, { duracion: APLANADO.duracionMs, inicio });
    if (rafAplanado === null) rafAplanado = requestAnimationFrame(pasoAplanado);
  }

  /** Un fotograma de la animación del aplanado: el valor de la curva y el ancla en su sitio. */
  function pasoAplanado(ahora) {
    rafAplanado = null;
    const anim = animacionAplanado;
    // Cortada desde fuera (encajar, cambiar de modo o de vista: setAplanado la acaba)
    if (!anim || !isAplanadoEnTransicion()) {
      animacionAplanado = null;
      return;
    }
    const p = Math.min(1, Math.max(0, (ahora - anim.inicio) / APLANADO.duracionMs));
    moverAplanado(p >= 1 ? anim.hasta : aplanadoEnCurso(anim.desde, anim.hasta, p), anim.ancla);
    if (p >= 1) {
      animacionAplanado = null;
      setAplanado(anim.hasta);
    } else {
      rafAplanado = requestAnimationFrame(pasoAplanado);
    }
    render();
  }

  /** Lleva el aplanado de ahora a `t` corrigiendo el desplazamiento para que el ancla no se mueva. */
  function moverAplanado(t, ancla) {
    const antes = getAplanado();
    if (t === antes) return;
    const despues = geometriaVista({ aplanado: t }).g;
    if (ancla) {
      // En la vista híbrida quien mira va con la vista: al corregirla, cambia también el pupitre
      const sigue = hibridaActiva();
      const vista = { s: scale, x: offsetX, y: offsetY, w: metrics.outerWidth };
      const previa = geometriaVista({ aplanado: antes, mira: sigue ? miraDeLaVista(vista) : null }).g;
      const corregido = desplazamientoAnclado(
        previa, (mira) => geometriaVista({ aplanado: t, mira }).g, ancla, vista, sigue
      );
      offsetX = corregido.x;
      offsetY = corregido.y;
    }
    metrics.contentWidth = despues.anchoTotal;
    metrics.contentHeight = despues.altoConPie;
    avanzarAplanado(t);
  }

  window.__synthNavState = {
    get scale() { return scale; },
    /** ¿Va la vista sola a algún sitio? */
    get viajando() { return viaje !== null; },
    escalaDeAjuste,
    escalaDeEncaje,
    getMinScale,
    /** Hasta dónde apoya el pie, en las medidas del mueble (para el medidor del encuadre). */
    altoDeAbrir: () => metrics.abrir?.dePie.alto ?? null
  };

  let focusedPanelId = null;

  /**
   * Anima el zoom/pan hacia un panel específico o vuelve a vista general.
   * @param {string|null} panelId - ID del panel a enfocar, o null para vista general
   * @param {object} [detalle] - con `sinViaje`, llega sin animación; con `zona`, algo del panel que ha de verse bien (los tutoriales): su caja en px del
   *   panel (`ancho`: cuántos mide; si no se dice, 760), el tamaño mínimo que ha de tener su lado corto (px) y la
   *   parte libre de la ventana
   * @param {{x:number, y:number, w:number, h:number}} detalle.zona
   * @param {number} detalle.lado
   * @param {{x:number, y:number, w:number, h:number}} detalle.libre
   * @returns {number} lo que durará el viaje (ms)
   */
  function animateToPanel(panelId, { sinViaje = false, ...detalle } = {}) {
    metricsDirty = true;
    refreshMetrics();
    
    const vv = window.visualViewport;
    const currentOuterWidth = vv ? vv.width : outer.clientWidth;
    const currentOuterHeight = vv ? vv.height : outer.clientHeight;
    
    let targetScale, targetOffsetX, targetOffsetY;
    /** Con algo que tape parte de la ventana, al lado de ello. */
    const alLibre = (caja) => {
      const libre = loLibre();
      if (!libre) return;
      ({ offsetX: targetOffsetX, offsetY: targetOffsetY } = vistaEnLoLibre(
        { scale: targetScale, offsetX: targetOffsetX, offsetY: targetOffsetY }, caja, libre, { w: currentOuterWidth, h: currentOuterHeight }));
    };
    
    if (panelId) {
      const panelEl = document.getElementById(panelId);
      if (!panelEl) return 0;
      
      const panelRect = panelEl.getBoundingClientRect();
      const innerRect = inner.getBoundingClientRect();
      
      let panelLeft = (panelRect.left - innerRect.left) / scale;
      let panelTop = (panelRect.top - innerRect.top) / scale;
      let panelWidth = panelRect.width / scale;
      let panelHeight = panelRect.height / scale;
      // Modo zoom, mueble: al llegar al panel el mueble ya irá plano; su sitio, el del plano
      // (el de ahora, en perspectiva, es otro para los del pupitre)
      const plano = isModoZoom() && isVistaMueble() ? geometriaVista({ aplanado: 1 }).g : null;
      const hueco = plano && (panelId === ID_TECLADO ? plano.piezas.teclado : plano.huecos[panelId]);
      if (hueco) {
        panelLeft = hueco.x;
        panelTop = hueco.y;
        panelWidth = hueco.ancho;
        panelHeight = hueco.alto;
      }
      
      const MIN_PADDING = 8;
      const PADDING_RATIO = 0.01;
      const extraPadding = Math.min(currentOuterWidth, currentOuterHeight) * PADDING_RATIO;
      const totalPadding = MIN_PADDING + extraPadding;
      
      const availableW = Math.max(100, currentOuterWidth - totalPadding * 2);
      const availableH = Math.max(100, currentOuterHeight - totalPadding * 2);
      const scaleX = availableW / panelWidth;
      const scaleY = availableH / panelHeight;
      targetScale = Math.min(scaleX, scaleY, maxScale);
      
      const scaledPanelWidth = panelWidth * targetScale;
      const scaledPanelHeight = panelHeight * targetScale;
      targetOffsetX = (currentOuterWidth - scaledPanelWidth) / 2 - panelLeft * targetScale;
      targetOffsetY = (currentOuterHeight - scaledPanelHeight) / 2 - panelTop * targetScale;
      if (detalle.zona) {
        const vista = vistaDeDetalle({
          panel: { x: panelLeft, y: panelTop, w: panelWidth, h: panelHeight }, escala: targetScale, maxima: maxScale,
          ventana: { w: currentOuterWidth, h: currentOuterHeight }, ...detalle
        });
        targetScale = vista.s;
        targetOffsetX = vista.x;
        targetOffsetY = vista.y;
      } else {
        alLibre({ x: panelLeft, y: panelTop, w: panelWidth, h: panelHeight });
      }
      
      focusedPanelId = panelId;
    } else {
      ({ scale: targetScale, offsetX: targetOffsetX, offsetY: targetOffsetY } = vistaDeAbrir());
      alLibre(muebleVisto());
      
      focusedPanelId = null;
      // Es la vista de abrir: si cambia la ventana, se vuelve a encajar
      userHasAdjustedView = false;
    }
    
    return viajar({ scale: targetScale, offsetX: targetOffsetX, offsetY: targetOffsetY }, { sinViaje });
  }

  /** El viaje en marcha, o null: { raf, hasta (el aplanado al que va, o null) }. */
  let viaje = null;
  /** Con «reducir movimiento» en el sistema, la vista llega sin viaje. */
  const sinMovimiento = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  /**
   * Lleva la vista a otra. Todos los viajes automáticos pasan por aquí, con la misma regla
   * (utils/viajeVista.js): el tiempo sale de lo lejos que se va, no de quién lo pide. El mueble se
   * aplana (o vuelve a su perspectiva) con la misma curva y a la vez, según adónde se llega.
   * @returns {number} lo que dura (ms)
   */
  function viajar(destino, { sinViaje = false } = {}) {
    if (viaje) cancelAnimationFrame(viaje.raf);
    stopViewportKeyboardZoom();
    stopViewportWheelZoom();
    const { duracion, curva, en } = crearViaje({ scale, offsetX, offsetY }, destino,
      { w: metrics.outerWidth, h: metrics.outerHeight }, maneraDeViajar());
    const este = viaje = { raf: 0, hasta: null };
    const conMueble = isModoZoom() && isVistaMueble();
    const plano = conMueble && planoSegunEscala(destino.scale / escalaDeEncaje(), getAplanadoObjetivo() === 1) ? 1 : 0;
    const desdePlano = getAplanado();
    const aplana = conMueble && (desdePlano !== plano || isAplanadoEnTransicion());
    let inicio = null;

    const poner = (t) => {
      ({ scale, offsetX, offsetY } = en(t));
      if (este.hasta !== null) {
        if (t < 1) moverAplanado(aplanadoEnCurso(desdePlano, plano, t, APLANADO.pasosDeViaje, curva), null);
        else setAplanado(plano);
      }
      render();
    };
    const llegar = () => {
      viaje = null;
      scheduleLowZoomUpdate();
      scheduleRasterize();
      scheduleViewportSave();
    };

    cancelRasterize();
    // Ocultar tooltips de knobs/sliders: el contenido se mueve bajo el puntero
    // y no se dispara pointerleave, dejando el tooltip activo indefinidamente.
    dismissViewportTransientUi();
    // La animación del aplanado que hubiera en marcha (un pellizco) la sigue el viaje
    animacionAplanado = null;
    if (aplana) este.hasta = plano;

    if (sinViaje || duracion === 0 || sinMovimiento()) {
      // En el fotograma siguiente: quien lo pide puede estar aún colocando cosas
      este.raf = requestAnimationFrame(() => {
        poner(1);
        llegar();
      });
      return 0;
    }

    const paso = (ahora) => {
      if (este !== viaje) return;
      if (inicio === null) {
        inicio = ahora;
        if (aplana) empezarTransicionAplanado(plano, { duracion, inicio, curva, pasos: APLANADO.pasosDeViaje });
      }
      const t = Math.min(1, Math.max(0, (ahora - inicio) / duracion));
      poner(t);
      if (t < 1) este.raf = requestAnimationFrame(paso);
      else llegar();
    };
    este.raf = requestAnimationFrame(paso);
    return duracion;
  }

  /**
   * Para el viaje donde esté: han apoyado un dedo, movido la rueda o pulsado una tecla, y manda
   * eso. El aplanado a medias se acaba con su animación de siempre, sin mover lo que hay bajo `ancla`.
   */
  function pararViaje(ancla = null) {
    if (!viaje) return;
    cancelAnimationFrame(viaje.raf);
    const aMedias = viaje.hasta;
    viaje = null;
    focusedPanelId = null;
    markUserAdjusted();
    if (aMedias !== null) {
      const hasta = planoSegunEscala(scale / escalaDeEncaje(), aMedias === 1) ? 1 : 0;
      animarAplanadoHasta(hasta, ancla ?? { x: metrics.outerWidth / 2, y: metrics.outerHeight / 2 });
    }
    scheduleLowZoomUpdate();
    scheduleRasterize();
  }

  /** Lo que se apoya durante un viaje lo para, salvo con la vista bloqueada: no se podría acabar a mano. */
  function pararConElDedo(ev) {
    if (!viaje || navLocks.panLocked || navLocks.zoomLocked || esDeTeclaViva(ev.target)) return;
    const r = outer.getBoundingClientRect();
    pararViaje({ x: ev.clientX - r.left, y: ev.clientY - r.top });
  }
  outer.addEventListener('pointerdown', pararConElDedo, true);

  /** Lleva la vista, sin cambiar el zoom, a un sitio del Synthi (px de la vista), hasta donde deja el tope. */
  function animarAPunto(punto) {
    if (navLocks.panLocked) return;
    if (metricsDirty) refreshMetrics();
    const [antesX, antesY] = [offsetX, offsetY];
    ({ offsetX, offsetY } = vistaEnPunto(punto, scale, { w: metrics.outerWidth, h: metrics.outerHeight }, loLibre()));
    clampOffsets();
    const destino = { scale, offsetX, offsetY };
    [offsetX, offsetY] = [antesX, antesY];
    focusedPanelId = null;
    markUserAdjusted();
    viajar(destino);
  }

  /** Pone la vista en un sitio sin viaje, hasta donde deja el tope: el minimapa, arrastrando. */
  function moverA(vista) {
    if (navLocks.panLocked) return;
    pararViaje();
    cancelRasterize();
    dismissViewportTransientUi();
    promoteWillChange();
    ({ offsetX, offsetY } = vista);
    focusedPanelId = null;
    requestRender();
    markUserAdjusted();
    scheduleRasterize();
    demoteWillChange();
  }

  window.__synthAnimateToPanel = animateToPanel;
  window.__synthGetFocusedPanel = () => focusedPanelId;
  window.__synthResetFocusedPanel = () => {
    focusedPanelId = null;
    // DESACTIVADO: botón de zoom en panel
    // if (typeof updatePanelZoomButtons === 'function') {
    //   updatePanelZoomButtons();
    // }
  };

  const LOW_ZOOM_ENTER = 0.45;
  const LOW_ZOOM_EXIT = 0.7;
  const LOW_ZOOM_CLASS = 'is-low-zoom';
  const LOW_ZOOM_EXIT_DELAY_MS = 500;
  const wheelPanFactor = 0.35;
  const wheelPanSmoothing = 0.92;
  /** Lo ancho que se ve el mueble, con el pupitre en perspectiva, contra su armazón. */
  const VUELO_PUPITRE = 1.09;
  const MAX_PAN_MARGIN_RATIO = 0.25; // Máximo 1/4 del viewport vacío en cada borde
  /** Lo más que se cierra ese margen de alto al alejar: en la mínima queda un 40 % (un 10 % de la ventana). */
  const CIERRE_MAXIMO = 0.6;
  const PINCH_SCALE_EPSILON = 0.002;
  const MULTI_PAN_EPSILON = 0.05;
  let clampDisabled = false;
  let offsetX = 0;
  let offsetY = 0;
  let userHasAdjustedView = false;
  let lastViewportWidth = 0;
  let lastViewportHeight = 0;

  function snapScale(value) {
    const dpr = window.devicePixelRatio || 1;
    const snapUnit = value < 0.6 ? 24 : 12;
    const denom = snapUnit * dpr;
    if (!denom) return value;
    return Math.round(value * denom) / denom;
  }

  const activeTouchMap = new Map();

  /**
   * ¿Son esos dedos un gesto de la vista, y no de los mandos?
   * - Sin multitouch, a partir de dos, siempre; con él, si al menos uno está fuera de los mandos.
   * - Con la vista quieta (los dos candados), nunca: cada dedo, a su mando.
   * - Con solo el desplazamiento bloqueado (utils/modoConcierto.js), si ninguno está en un mando.
   */
  function esGesto(cuantos, fuera) {
    if (cuantos < 2 || vistaQuieta()) return false;
    if (getBloqueoVista().panLocked) return fuera === cuantos;
    return !multitouchControlsEnabled || fuera >= 1;
  }

  function updateNavGestureFlagFromCapture() {
    let totalTouches = 0;
    let nonInteractiveTouches = 0;
    activeTouchMap.forEach((isInteractive) => {
      totalTouches++;
      if (!isInteractive) nonInteractiveTouches++;
    });
    const navActive = esGesto(totalTouches, nonInteractiveTouches);
    const wasActive = window.__synthNavGestureActive;
    window.__synthNavGestureActive = navActive;
    outer.classList.toggle('is-gesturing', navActive);
    // Al iniciar gesto de navegación, ocultar tooltips de todos los controles
    if (navActive && !wasActive) {
      dismissViewportTransientUi();
    }
  }

  const metrics = {
    contentWidth: 0,
    contentHeight: 0,
    outerWidth: 0,
    outerHeight: 0,
    outerLeft: 0,
    outerTop: 0
  };
  let metricsDirty = true;

  const isCoarsePointer = (() => {
    try {
      return window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    } catch {
      return false;
    }
  })();

  function computeContentSizeFromPanels() {
    // Vista de mueble: lo que ocupa el mueble proyectado (con el pupitre inclinado) hasta el
    // suelo, que es por donde se puede ir; lo que se encaja, el mueble con su perspectiva (en el
    // modo zoom, sin aplanar) y sin el pie; y entero, con él y los altavoces: lo más que se aleja
    if (isVistaMueble()) {
      const mueble = geometriaVista().g;
      const encaje = isModoZoom() ? geometriaVista({ aplanado: 0 }).g : mueble;
      const entera = cajaEntera(encaje);
      return {
        width: mueble.anchoTotal, height: mueble.altoConPie,
        fitWidth: encaje.anchoTotal, fitHeight: encaje.altoTotal, muebleWidth: encaje.ancho * VUELO_PUPITRE,
        enteroWidth: entera.ancho, enteroHeight: entera.alto, enteroArriba: entera.arriba, enteroAbajo: encaje.altoConPie,
        abrir: isModoZoom() ? { apaisada: cajaDeAbrir(encaje, true), dePie: cajaDeAbrir(encaje, false) } : null
      };
    }
    const panels = inner.querySelectorAll('.panel');
    if (!panels || panels.length === 0) {
      return {
        width: inner.scrollWidth,
        height: inner.scrollHeight
      };
    }

    let maxRight = 0;
    let maxBottom = 0;
    panels.forEach(panel => {
      const right = (panel.offsetLeft || 0) + (panel.offsetWidth || 0);
      const bottom = (panel.offsetTop || 0) + (panel.offsetHeight || 0);
      if (right > maxRight) maxRight = right;
      if (bottom > maxBottom) maxBottom = bottom;
    });

    return {
      width: maxRight,
      height: maxBottom
    };
  }

  function refreshMetrics() {
    const t0 = perfMonitor.isEnabled() ? performance.now() : 0;
    const rect = outer.getBoundingClientRect();
    const content = computeContentSizeFromPanels();
    metrics.contentWidth = content.width;
    metrics.contentHeight = content.height;
    metrics.fitWidth = content.fitWidth || content.width;
    metrics.muebleWidth = content.muebleWidth || 0;
    metrics.fitHeight = content.fitHeight || content.height;
    metrics.enteroWidth = content.enteroWidth || metrics.fitWidth;
    metrics.enteroHeight = content.enteroHeight || metrics.fitHeight;
    metrics.enteroArriba = content.enteroArriba || 0;
    metrics.enteroAbajo = content.enteroAbajo || 0;
    metrics.abrir = content.abrir || null;
    metrics.outerWidth = outer.clientWidth;
    metrics.outerHeight = outer.clientHeight;
    metrics.outerLeft = rect.left;
    metrics.outerTop = rect.top;
    metricsDirty = false;
    if (perfMonitor.isEnabled()) {
      perfMonitor.incrementCounter('viewport.refreshMetrics');
      perfMonitor.recordDuration('viewport.refreshMetrics', performance.now() - t0, {
        contentWidth: metrics.contentWidth,
        contentHeight: metrics.contentHeight,
        outerWidth: metrics.outerWidth,
        outerHeight: metrics.outerHeight
      });
    }
  }

  let renderRaf = null;
  function requestRender() {
    if (perfMonitor.isEnabled()) {
      perfMonitor.incrementCounter('viewport.requestRender');
      if (renderRaf) {
        perfMonitor.incrementCounter('viewport.requestRender.coalesced');
      }
    }
    if (renderRaf) return;
    renderRaf = requestAnimationFrame(() => {
      renderRaf = null;
      render();
    });
  }

  function clampOffsets() {
    if (clampDisabled) return;
    const contentWidth = metrics.contentWidth;
    const contentHeight = metrics.contentHeight;
    if (!contentWidth || !contentHeight) return;

    const outerWidth = metrics.outerWidth;
    const outerHeight = metrics.outerHeight;
    if (!outerWidth || !outerHeight) return;

    const scaledWidth = contentWidth * scale;
    const scaledHeight = contentHeight * scale;

    const allowOverscroll = true;

    if (allowOverscroll) {
      // Máximo 1/4 del viewport vacío en cada borde al hacer pan
      const marginX = outerWidth * MAX_PAN_MARGIN_RATIO;
      const marginY = outerHeight * MAX_PAN_MARGIN_RATIO;

      // minOffset: borde derecho del contenido no más a la izquierda que 3/4 del viewport
      // maxOffset: borde izquierdo del contenido no más a la derecha que 1/4 del viewport
      // Más lejos que el encaje, ese margen se va cerrando: en la mínima no queda, y el
      // mueble está centrado con su pie y los altavoces, entero a la vista (si no, alejando desde el
      // centro de la ventana el pie asomaría por abajo). Pero hasta la vista de abrir el centro es el
      // suyo, para que al tocarla no se mueva sola; de ahí a la mínima, pasa de uno a otro.
      const encaje = escalaDeAjuste();
      const minima = getMinScale();
      // De alto, nunca del todo: alejado, todavía se puede subir o bajar un poco (Carlos, 20-dic-2026,
      // para dejar fuera algo del pie y ganar aire arriba). De lado, sí: los altavoces, enteros.
      const cierre = scale < encaje && minima < encaje ? Math.min(1, (encaje - scale) / (encaje - minima)) : 0;
      const cerrar = (tope, centrado, c = cierre) => tope + (centrado - tope) * c;
      const cierreY = Math.min(CIERRE_MAXIMO, cierre);
      const centroX = (outerWidth - scaledWidth) / 2;
      const abrir = vistaDeAbrir();
      const sobra = metrics.enteroAbajo ? metrics.enteroAbajo - abrir.suma : 0;
      const lejos = scale < abrir.scale && minima < abrir.scale ? Math.min(1, (abrir.scale - scale) / (abrir.scale - minima)) : 0;
      const centroY = (outerHeight - scaledHeight + (sobra + ((metrics.enteroArriba || 0) - sobra) * lejos) * scale) / 2;

      let minOffsetX = cerrar(outerWidth - marginX - scaledWidth, centroX);
      let maxOffsetX = cerrar(marginX, centroX);
      // Con la tarjeta de un tutorial a un lado, se puede ir hasta donde no tape el mueble
      const libre = loLibre();
      if (libre) {
        const x = vistaEnLoLibre({ scale, offsetX: centroX, offsetY: 0 }, muebleVisto(), libre, { w: outerWidth, h: outerHeight }).offsetX;
        minOffsetX = Math.min(minOffsetX, x);
        maxOffsetX = Math.max(maxOffsetX, x);
      }
      if (minOffsetX <= maxOffsetX) {
        offsetX = Math.min(Math.max(offsetX, minOffsetX), maxOffsetX);
      } else {
        offsetX = (minOffsetX + maxOffsetX) / 2;
      }

      // El centro entra siempre: en una ventana de pie, con el mueble más bajo que media ventana,
      // los dos topes se cruzan
      const topes = [Math.min(centroY, cerrar(outerHeight - marginY - scaledHeight, centroY, cierreY)),
        Math.max(centroY, cerrar(marginY, centroY, cierreY))];
      const [minOffsetY, maxOffsetY] = libre?.h < outerHeight ? topesEnLoLibre(topes, scaledHeight, libre, marginY) : topes;
      offsetY = Math.min(Math.max(offsetY, minOffsetY), maxOffsetY);
      return;
    }

    if (scaledWidth <= outerWidth) {
      offsetX = (outerWidth - scaledWidth) / 2;
    } else {
      const minOffsetX = outerWidth - scaledWidth;
      const maxOffsetX = 0;
      offsetX = Math.min(Math.max(offsetX, minOffsetX), maxOffsetX);
    }

    if (scaledHeight <= outerHeight) {
      offsetY = (outerHeight - scaledHeight) / 2;
    } else {
      const minOffsetY = outerHeight - scaledHeight;
      const maxOffsetY = 0;
      offsetY = Math.min(Math.max(offsetY, minOffsetY), maxOffsetY);
    }
  }

  let lowZoomActive = false;
  let lowZoomIdleTimer = null;

  function computeLowZoomState() {
    return lowZoomActive
      ? scale < LOW_ZOOM_EXIT
      : scale < LOW_ZOOM_ENTER;
  }

  function applyLowZoomMode(pedido) {
    // Con la vista híbrida, lo lejano lo pinta su lienzo: la vista lejana sobra
    const nextLowZoom = pedido && !hibridaActiva();
    if (nextLowZoom === lowZoomActive) return;
    lowZoomActive = nextLowZoom;
    inner.classList.toggle(LOW_ZOOM_CLASS, lowZoomActive);
  }

  function scheduleLowZoomUpdate() {
    const nextLowZoom = computeLowZoomState();

    if (nextLowZoom) {
      if (lowZoomIdleTimer) {
        clearTimeout(lowZoomIdleTimer);
        lowZoomIdleTimer = null;
      }
      applyLowZoomMode(true);
      return;
    }

    if (!lowZoomActive) return;

    if (lowZoomIdleTimer) {
      clearTimeout(lowZoomIdleTimer);
      lowZoomIdleTimer = null;
    }

    lowZoomIdleTimer = setTimeout(() => {
      lowZoomIdleTimer = null;
      const stillWantsLowZoom = computeLowZoomState();
      if (!stillWantsLowZoom) {
        applyLowZoomMode(false);
      }
    }, LOW_ZOOM_EXIT_DELAY_MS);
  }

  function render() {
    const t0 = perfMonitor.isEnabled() ? performance.now() : 0;
    if (metricsDirty) {
      refreshMetrics();
    }
    clampOffsets();

    const dpr = window.devicePixelRatio || 1;
    if (dpr > 0) {
      offsetX = Math.round(offsetX * dpr) / dpr;
      offsetY = Math.round(offsetY * dpr) / dpr;
    }

    // En modo performance, usar translate() en vez de translate3d()
    // para evitar forzar composición GPU (más rápido en software rendering)
    const perfMode = isPerformanceMode();
    const canvasOk = hibridaActiva() || renderCanvasBgViewport(scale, offsetX, offsetY);
    if (!shouldUseCanvasBg() || canvasOk) {
      // Determinar zoom efectivo:
      // 1. Sharp mode activo → zoom del sharp mode (re-rasterización nueva)
      // 2. Zoom residual → mantener CSS zoom existente para evitar
      //    re-rasterización costosa al empezar a interactuar
      let effectiveZoom = 1;
      // En modo performance, desactivar sharp mode (no tiene sentido sin GPU compositing)
      if (!perfMode && sharpMode && sharpZoomFactor > 1) {
        effectiveZoom = sharpZoomFactor;
      } else if (!perfMode && activeZoom > 1) {
        effectiveZoom = activeZoom;
      }

      if (effectiveZoom > 1) {
        const visualScale = scale / effectiveZoom;
        // Solo modificar inner.style.zoom si cambió (evitar trabajo innecesario)
        if (effectiveZoom !== activeZoom) {
          inner.style.zoom = effectiveZoom;
        }
        inner.style.transform = `translate3d(${offsetX / effectiveZoom}px, ${offsetY / effectiveZoom}px, 0) scale(${visualScale})`;
      } else {
        if (activeZoom > 1) {
          inner.style.zoom = '';
        }
        if (perfMode) {
          // translate() sin Z: evita forzar capa GPU; el navegador usa rasterización CPU
          inner.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
        } else {
          inner.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scale})`;
        }
      }
      activeZoom = effectiveZoom;
      window.__synthViewTransform = { scale, offsetX, offsetY };
      // El lienzo de la vista híbrida, en el mismo fotograma
      const todoEnElLienzo = vistaPintada({
        s: scale, x: offsetX, y: offsetY, w: metrics.outerWidth, h: metrics.outerHeight
      });
      // Las cabeceras fijas de las matrices siguen a la vista (modo zoom); sin nada vivo, al parar
      if (!todoEnElLienzo) actualizarCabeceras();
      minimapa.seguir({ s: scale, x: offsetX, y: offsetY, w: metrics.outerWidth, h: metrics.outerHeight });
    }

    if (isCoarsePointer) {
      scheduleLowZoomUpdate();
    }

    if (perfMonitor.isEnabled()) {
      perfMonitor.incrementCounter('viewport.render');
      perfMonitor.recordDuration('viewport.render', performance.now() - t0, {
        scale,
        activeZoom,
        sharpMode,
        sharpZoomFactor,
        contentWidth: metrics.contentWidth,
        contentHeight: metrics.contentHeight,
        outerWidth: metrics.outerWidth,
        outerHeight: metrics.outerHeight
      });
    }
  }

  const minimapa = crearMinimapa({ irA: animarAPunto, moverA, escalaDeEncaje });
  refreshMetrics();
  lastViewportWidth = metrics.outerWidth;
  lastViewportHeight = metrics.outerHeight;
  render();

  // ─── will-change dinámico en modo performance ───────────────────────────
  // En modo performance, will-change:transform está desactivado (CSS: auto).
  // Lo activamos temporalmente solo durante interacciones (wheel/pointer) y
  // lo quitamos 300ms después para reducir consumo de VRAM en reposo.
  let willChangeTimer = null;

  function promoteWillChange() {
    if (!isPerformanceMode()) return;
    // En la vista híbrida lo que se mueve es el lienzo, y cambiar esto vuelve a pintar la
    // capa entera con el dedo ya puesto (ESTUDIO.md, «El arrastre que empieza en un mando»)
    if (outer.classList.contains('con-hibrida')) return;
    if (willChangeTimer) {
      clearTimeout(willChangeTimer);
      willChangeTimer = null;
    }
    inner.style.willChange = 'transform';
  }

  function demoteWillChange() {
    if (!isPerformanceMode()) return;
    if (willChangeTimer) clearTimeout(willChangeTimer);
    willChangeTimer = setTimeout(() => {
      willChangeTimer = null;
      inner.style.willChange = '';
    }, 300);
  }

  // ─── Estabilización de viewport en móvil/tablet ───
  // En dispositivos móviles, el viewport puede cambiar varias veces durante la carga
  // (barras de navegación que aparecen/desaparecen, teclado virtual, etc.)
  // Escuchamos los primeros cambios de visualViewport para recalcular y estabilizar
  if (window.visualViewport) {
    let stabilizationCount = 0;
    const MAX_STABILIZATION_CALLS = 5;
    
    const handleViewportStabilization = () => {
      // Skip stabilization during fullscreen transition (handled separately)
      if (window.__synthFullscreenTransition || document.fullscreenElement) return;
      
      // Si el usuario (o la restauración de sesión) ya ajustó la vista,
      // no resetear a vista general — respetar la posición/zoom guardados
      if (userHasAdjustedView || focusedPanelId) {
        window.visualViewport.removeEventListener('resize', handleViewportStabilization);
        return;
      }
      
      stabilizationCount++;
      metricsDirty = true;
      refreshMetrics();
      
      // Recalcular vista general
      ({ scale, offsetX, offsetY } = vistaDeAbrir());
      requestRender();
      
      // Dejar de escuchar después de suficientes estabilizaciones
      if (stabilizationCount >= MAX_STABILIZATION_CALLS) {
        window.visualViewport.removeEventListener('resize', handleViewportStabilization);
      }
    };
    
    window.visualViewport.addEventListener('resize', handleViewportStabilization);
    
    // Auto-limpieza: dejar de escuchar después de 4 segundos aunque no haya llegado al máximo
    setTimeout(() => {
      window.visualViewport.removeEventListener('resize', handleViewportStabilization);
    }, 4000);
  }

  function fitContentToViewport() {
    if (!outer || !inner) return;
    if (viaje) cancelAnimationFrame(viaje.raf);
    viaje = null;
    // Con todo a la vista, el mueble con su perspectiva
    if (isModoZoom() && isVistaMueble()) setAplanado(0);
    refreshMetrics();
    const contentWidth = metrics.fitWidth || metrics.contentWidth;
    const contentHeight = metrics.fitHeight || metrics.contentHeight;
    if (!contentWidth || !contentHeight) return;
    const outerWidth = metrics.outerWidth;
    const outerHeight = metrics.outerHeight;
    if (!outerWidth || !outerHeight) return;
    
    ({ scale, offsetX, offsetY } = vistaDeAbrir());
    requestRender();
  }

  requestAnimationFrame(() => {
    fitContentToViewport();
  });

  // Cambiar de vista (mueble / plana) o la inclinación del pupitre cambia lo
  // que hay que encajar: se vuelve a la vista general.
  const reencajar = () => {
    cancelRasterize();
    metricsDirty = true;
    userHasAdjustedView = false;
    focusedPanelId = null;
    fitContentToViewport();
    render();
  };
  document.addEventListener('synth:vistaChange', reencajar);
  document.addEventListener('synth:inclinacionChange', reencajar);
  // Cambiar de modo de trabajo: bloquear o soltar la vista general, y a la vista general
  document.addEventListener('synth:modoTrabajoChange', () => {
    const bloquear = !isModoZoom();
    bloquearVista({ zoomLocked: bloquear, panLocked: bloquear });
    reencajar();
  });

  /**
   * Pre-calcula y aplica las dimensiones de fullscreen ANTES de que el navegador
   * haga la transición. Esto evita el lapsus de pantalla en blanco porque el
   * contenido ya está posicionado/escalado correctamente para el tamaño de pantalla.
   * @param {boolean} entering - true si estamos entrando a fullscreen, false si salimos
   */
  function prepareForFullscreen(entering) {
    if (!outer || !inner) return;
    
    cancelRasterize();
    clearActiveZoom(); // Limpiar zoom residual — fullscreen recalcula todo
    window.__synthFullscreenTransition = true;
    
    // Calcular las dimensiones objetivo
    let targetWidth, targetHeight;
    if (entering) {
      // Usar screen.availWidth/availHeight para fullscreen (excluye barras del sistema)
      // Fallback a screen.width/height si no disponible
      // En iOS Safari, usar window.screen con orientation
      const isLandscape = window.matchMedia('(orientation: landscape)').matches;
      if (isLandscape) {
        targetWidth = Math.max(screen.availWidth || screen.width, screen.availHeight || screen.height);
        targetHeight = Math.min(screen.availWidth || screen.width, screen.availHeight || screen.height);
      } else {
        targetWidth = Math.min(screen.availWidth || screen.width, screen.availHeight || screen.height);
        targetHeight = Math.max(screen.availWidth || screen.width, screen.availHeight || screen.height);
      }
    } else {
      // Al salir, las dimensiones actuales del viewport son las correctas
      // (el navegador aún no ha cambiado)
      targetWidth = outer.clientWidth;
      targetHeight = outer.clientHeight;
    }
    
    // Calcular escala mínima para las nuevas dimensiones
    const contentWidth = metrics.contentWidth;
    const contentHeight = metrics.contentHeight;
    if (!contentWidth || !contentHeight || !targetWidth || !targetHeight) return;
    
    const scaleX = (targetWidth * VIEWPORT_MARGIN) / contentWidth;
    const scaleY = (targetHeight * VIEWPORT_MARGIN) / contentHeight;
    const newMinScale = Math.min(scaleX, scaleY);
    const newScale = Math.min(maxScale, Math.max(newMinScale, snapScale(newMinScale)));
    
    // Calcular offsets para centrar
    const finalWidth = contentWidth * newScale;
    const finalHeight = contentHeight * newScale;
    const newOffsetX = (targetWidth - finalWidth) / 2;
    const newOffsetY = (targetHeight - finalHeight) / 2;
    
    // Aplicar inmediatamente
    scale = newScale;
    offsetX = newOffsetX;
    offsetY = newOffsetY;
    
    // Forzar actualización del transform directamente (sin pasar por render que puede bloquear por canvas)
    inner.style.zoom = '';
    inner.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scale})`;
    window.__synthViewTransform = { scale, offsetX, offsetY };
  }
  
  // Exponer globalmente para que quickbar pueda llamarla
  window.__synthPrepareForFullscreen = prepareForFullscreen;

  // ─── Serialización / restauración del viewport ─────────────────────────
  // Permite guardar y restaurar la posición/zoom del canvas principal.
  // Usado por patches (configuración visual) y persistencia entre sesiones.

  /**
   * Devuelve el estado actual del viewport como objeto serializable.
   * @returns {{ scale: number, offsetX: number, offsetY: number, focusedPanelId: string|null }}
   */
  window.__synthSerializeViewportState = () => ({
    scale,
    offsetX,
    offsetY,
    focusedPanelId
  });

  /**
   * Restaura el viewport a un estado previamente serializado.
   * @param {{ scale: number, offsetX: number, offsetY: number, focusedPanelId?: string|null }} state
   */
  window.__synthRestoreViewportState = (state) => {
    focusedPanelId = null;
    userHasAdjustedView = false;
    fitContentToViewport();
  };

  /**
   * Guarda el estado del viewport en localStorage si la preferencia está activa.
   */
  function saveViewportStateIfEnabled() {
    if (localStorage.getItem(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT) !== 'true') return;
    try {
      const state = window.__synthSerializeViewportState();
      localStorage.setItem(STORAGE_KEYS.VIEWPORT_STATE, JSON.stringify(state));
    } catch { /* silenciar errores de storage */ }
  }

  // ─── Guardado periódico con debounce al cambiar zoom/pan ────────────────
  // Complementa beforeunload/visibilitychange para no perder estado si el
  // navegador no dispara esos eventos (crash, kill, cierre forzado).
  let _viewportSaveTimer = null;
  const VIEWPORT_SAVE_DEBOUNCE_MS = 2000;
  function scheduleViewportSave() {
    if (_viewportSaveTimer) clearTimeout(_viewportSaveTimer);
    _viewportSaveTimer = setTimeout(() => {
      _viewportSaveTimer = null;
      saveViewportStateIfEnabled();
    }, VIEWPORT_SAVE_DEBOUNCE_MS);
  }

  // Guardar viewport al cerrar/ocultar la pestaña
  window.addEventListener('beforeunload', saveViewportStateIfEnabled);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveViewportStateIfEnabled();
  });

  // Escuchar cambios en la preferencia de recordar disposición visual
  document.addEventListener('synth:settingChanged', (e) => {
    if (e.detail?.key === 'rememberVisualLayout') {
      if (e.detail.value) {
        saveViewportStateIfEnabled();
      }
    }
  });

  function setClampDisabled(value) {
    if (clampDisabled === value) return;
    clampDisabled = value;
    requestRender();
  }

  function markUserAdjusted() {
    userHasAdjustedView = true;
    scheduleViewportSave();
  }

  let lastViewportTooltipDismissTs = 0;

  function dismissViewportTransientUi() {
    const now = globalThis.performance?.now?.() ?? Date.now();
    if (now - lastViewportTooltipDismissTs < 16) return;
    lastViewportTooltipDismissTs = now;
    document.dispatchEvent(new Event('synth:dismissTooltips'));
  }

  // ─── Atajos de teclado para navegación del viewport ───
  // Shift: deshabilitar clamp de bordes
  // Flechas: paneo del canvas (paso proporcional al viewport)
  // Ctrl+/Ctrl-/Ctrl+0: zoom (funciona tanto en navegador como en Electron)
  const ARROW_PAN_FACTOR = 0.15; // fracción del viewport por pulsación
  const VIEWPORT_KEYBOARD_ZOOM_BASE_RATE = 1.25;
  const VIEWPORT_KEYBOARD_ZOOM_MAX_RATE = 3.6;
  const VIEWPORT_KEYBOARD_ZOOM_ACCELERATION_MS = 520;
  const VIEWPORT_KEYBOARD_ZOOM_FRAME_MS = 1000 / 60;
  const VIEWPORT_WHEEL_ZOOM_SENSITIVITY = 0.00125;
  const VIEWPORT_WHEEL_ZOOM_SMOOTHING = 0.28;
  const ACTIVE_ARROW_KEYS = new Set();
  const ACTIVE_ZOOM_KEYS = new Set();
  const viewportKeyboardZoomState = {
    direction: null,
    rafId: null,
    lastTs: 0,
    startedAt: 0
  };
  const viewportWheelZoomState = {
    pendingDelta: 0,
    targetScale: 1,
    rafId: null,
    clientX: null,
    clientY: null
  };

  function syncFocusedPipKeyboardPan() {
    if (!window.__synthPanFocusedPip) return false;
    const dirX = (ACTIVE_ARROW_KEYS.has('ArrowRight') ? 1 : 0) - (ACTIVE_ARROW_KEYS.has('ArrowLeft') ? 1 : 0);
    const dirY = (ACTIVE_ARROW_KEYS.has('ArrowDown') ? 1 : 0) - (ACTIVE_ARROW_KEYS.has('ArrowUp') ? 1 : 0);
    return window.__synthPanFocusedPip(dirX, dirY, { continuous: true });
  }

  function getKeyboardZoomDirection(key) {
    if (key === '+' || key === '=') return 'in';
    if (key === '-' || key === '_') return 'out';
    return null;
  }

  function getActiveKeyboardZoomDirection() {
    const zoomIn = ACTIVE_ZOOM_KEYS.has('in');
    const zoomOut = ACTIVE_ZOOM_KEYS.has('out');
    if (zoomIn === zoomOut) return null;
    return zoomIn ? 'in' : 'out';
  }

  function stopViewportKeyboardZoom() {
    if (viewportKeyboardZoomState.rafId) {
      cancelAnimationFrame(viewportKeyboardZoomState.rafId);
      viewportKeyboardZoomState.rafId = null;
    }
    viewportKeyboardZoomState.direction = null;
    viewportKeyboardZoomState.lastTs = 0;
    viewportKeyboardZoomState.startedAt = 0;
  }

  function stopViewportWheelZoom({ syncTarget = true } = {}) {
    if (viewportWheelZoomState.rafId) {
      cancelAnimationFrame(viewportWheelZoomState.rafId);
      viewportWheelZoomState.rafId = null;
    }
    viewportWheelZoomState.pendingDelta = 0;
    viewportWheelZoomState.clientX = null;
    viewportWheelZoomState.clientY = null;
    if (syncTarget) {
      viewportWheelZoomState.targetScale = scale;
    }
  }

  function stepViewportKeyboardZoom(timestamp) {
    const direction = viewportKeyboardZoomState.direction;
    if ((direction !== 'in' && direction !== 'out') || navLocks.zoomLocked) {
      stopViewportKeyboardZoom();
      return;
    }

    const dtMs = viewportKeyboardZoomState.lastTs > 0
      ? Math.max(8, Math.min(40, timestamp - viewportKeyboardZoomState.lastTs))
      : VIEWPORT_KEYBOARD_ZOOM_FRAME_MS;
    viewportKeyboardZoomState.lastTs = timestamp;

    const heldMs = Math.max(0, timestamp - viewportKeyboardZoomState.startedAt);
    const accel = Math.min(1, heldMs / VIEWPORT_KEYBOARD_ZOOM_ACCELERATION_MS);
    const zoomRate = VIEWPORT_KEYBOARD_ZOOM_BASE_RATE
      + ((VIEWPORT_KEYBOARD_ZOOM_MAX_RATE - VIEWPORT_KEYBOARD_ZOOM_BASE_RATE) * (1 - ((1 - accel) ** 4)));
    const zoomFactor = Math.exp(zoomRate * (dtMs / 1000));

    metricsDirty = true;
    refreshMetrics();
    cancelRasterize();
    const cx = (metrics.outerWidth || outer.clientWidth) / 2;
    const cy = (metrics.outerHeight || outer.clientHeight) / 2;
    const minScale = getMinScale();
    const newScale = direction === 'in'
      ? Math.min(maxScale, Math.max(minScale, scale * zoomFactor))
      : Math.min(maxScale, Math.max(minScale, scale / zoomFactor));
    adjustOffsetsForZoom(cx, cy, newScale);
    markUserAdjusted();
    scheduleRasterize();
    if (!isCoarsePointer) {
      scheduleLowZoomUpdate();
    }

    viewportKeyboardZoomState.rafId = requestAnimationFrame(stepViewportKeyboardZoom);
  }

  function stepViewportWheelZoom() {
    viewportWheelZoomState.rafId = null;

    if (navLocks.zoomLocked) {
      stopViewportWheelZoom();
      return;
    }

    metricsDirty = true;
    refreshMetrics();
    cancelRasterize();

    const outerLeft = metrics.outerLeft || 0;
    const outerTop = metrics.outerTop || 0;
    const cx = viewportWheelZoomState.clientX != null
      ? (viewportWheelZoomState.clientX - outerLeft)
      : ((metrics.outerWidth || outer.clientWidth) / 2);
    const cy = viewportWheelZoomState.clientY != null
      ? (viewportWheelZoomState.clientY - outerTop)
      : ((metrics.outerHeight || outer.clientHeight) / 2);

    if (viewportWheelZoomState.pendingDelta !== 0) {
      const minScale = getMinScale();
      const zoomFactor = Math.exp((-viewportWheelZoomState.pendingDelta) * VIEWPORT_WHEEL_ZOOM_SENSITIVITY);
      viewportWheelZoomState.targetScale = Math.min(
        maxScale,
        Math.max(minScale, viewportWheelZoomState.targetScale * zoomFactor)
      );
      viewportWheelZoomState.pendingDelta = 0;
    }

    const diff = viewportWheelZoomState.targetScale - scale;
    if (Math.abs(diff) <= 0.0008) {
      viewportWheelZoomState.targetScale = scale;
      scheduleRasterize();
      if (!isCoarsePointer) {
        scheduleLowZoomUpdate();
      }
      return;
    }

    const nextScale = scale + (diff * VIEWPORT_WHEEL_ZOOM_SMOOTHING);
    adjustOffsetsForZoom(cx, cy, nextScale);
    markUserAdjusted();
    scheduleRasterize();
    if (!isCoarsePointer) {
      scheduleLowZoomUpdate();
    }

    viewportWheelZoomState.rafId = requestAnimationFrame(stepViewportWheelZoom);
  }

  function scheduleViewportWheelZoom() {
    if (viewportWheelZoomState.rafId) return;
    viewportWheelZoomState.rafId = requestAnimationFrame(stepViewportWheelZoom);
  }

  function syncContinuousKeyboardZoom() {
    const direction = getActiveKeyboardZoomDirection();

    if (window.__synthFocusedPip && window.__synthZoomFocusedPip) {
      stopViewportKeyboardZoom();
      return window.__synthZoomFocusedPip(direction || 'stop', { continuous: true });
    }

    if (!direction) {
      stopViewportKeyboardZoom();
      return false;
    }

    if (navLocks.zoomLocked) {
      stopViewportKeyboardZoom();
      return true;
    }

    pararViaje();
    const now = globalThis.performance?.now?.() ?? Date.now();
    const directionChanged = viewportKeyboardZoomState.direction !== direction;
    viewportKeyboardZoomState.direction = direction;
    if (directionChanged) {
      viewportKeyboardZoomState.startedAt = now;
      viewportKeyboardZoomState.lastTs = now - VIEWPORT_KEYBOARD_ZOOM_FRAME_MS;
    }
    if (!viewportKeyboardZoomState.rafId) {
      viewportKeyboardZoomState.rafId = requestAnimationFrame(stepViewportKeyboardZoom);
    }
    return true;
  }

  /**
   * Comprueba si el usuario está escribiendo en un campo de texto.
   * En ese caso, las flechas y atajos de zoom no deben interceptarse.
   */
  function _isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT' && target.type?.toLowerCase() !== 'range') return true;
    if (target.isContentEditable) return true;
    return false;
  }

  window.addEventListener('keydown', ev => {
    if (ev.key === 'Shift') {
      setClampDisabled(true);
    }

    // ── Zoom con Ctrl+Plus / Ctrl+Minus / Ctrl+0 (navegador) ──
    // En Electron estos atajos se interceptan en main.cjs (before-input-event)
    // y se reenvían vía IPC. Aquí se manejan para que funcionen también en
    // el navegador web, previniendo el zoom nativo de la página.
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey) {
      const k = ev.key;
      const zoomDirection = getKeyboardZoomDirection(k);
      if (zoomDirection) {
        ev.preventDefault();
        ACTIVE_ZOOM_KEYS.add(zoomDirection);
        syncContinuousKeyboardZoom();
        return;
      }
      if (k === '0') {
        ev.preventDefault();
        ACTIVE_ZOOM_KEYS.clear();
        syncContinuousKeyboardZoom();
        if (window.__synthFocusedPip && window.__synthZoomFocusedPip) {
          window.__synthZoomFocusedPip('reset');
        } else {
          document.dispatchEvent(new CustomEvent('synth:zoomReset'));
        }
        return;
      }
    }

    // ── Paneo con flechas ──
    // Solo cuando no se está escribiendo y sin modificadores (excepto Shift)
    if (_isTypingInInput(ev.target)) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

    const arrowDir = {
      ArrowLeft:  [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp:    [0, 1],
      ArrowDown:  [0, -1]
    }[ev.key];

    if (arrowDir) {
      ev.preventDefault();
      // Si hay un PiP en foco, redirigir paneo a su viewport
      if (window.__synthFocusedPip && window.__synthPanFocusedPip) {
        ACTIVE_ARROW_KEYS.add(ev.key);
        syncFocusedPipKeyboardPan();
        return;
      }
      if (isModoZoom() && navLocks.panLocked) return;
      pararViaje();
      cancelRasterize();
      const stepX = (metrics.outerWidth || outer.clientWidth) * ARROW_PAN_FACTOR;
      const stepY = (metrics.outerHeight || outer.clientHeight) * ARROW_PAN_FACTOR;
      dismissViewportTransientUi();
      offsetX += arrowDir[0] * stepX;
      offsetY += arrowDir[1] * stepY;
      requestRender();
      markUserAdjusted();
      scheduleRasterize();
    }
  });

  // Con Tab, el navegador desplaza la caja para enseñar el mando que coge el foco,
  // y se descuadraría todo: ese desplazamiento se lo queda la vista
  outer.addEventListener('scroll', () => {
    const { scrollLeft, scrollTop } = outer;
    if (!scrollLeft && !scrollTop) return;
    outer.scrollLeft = 0;
    outer.scrollTop = 0;
    if (isModoZoom() && navLocks.panLocked) return;
    cancelRasterize();
    offsetX -= scrollLeft;
    offsetY -= scrollTop;
    requestRender();
    markUserAdjusted();
    scheduleRasterize();
  });

  window.addEventListener('keyup', ev => {
    const zoomDirection = getKeyboardZoomDirection(ev.key);
    if (zoomDirection && ACTIVE_ZOOM_KEYS.has(zoomDirection)) {
      ACTIVE_ZOOM_KEYS.delete(zoomDirection);
      syncContinuousKeyboardZoom();
    } else if (ev.key === 'Control' || ev.key === 'Meta') {
      ACTIVE_ZOOM_KEYS.clear();
      syncContinuousKeyboardZoom();
    }
    if (ACTIVE_ARROW_KEYS.has(ev.key)) {
      ACTIVE_ARROW_KEYS.delete(ev.key);
      syncFocusedPipKeyboardPan();
    }
    if (ev.key === 'Shift') {
      setClampDisabled(false);
    }
  });

  window.addEventListener('blur', () => {
    ACTIVE_ZOOM_KEYS.clear();
    syncContinuousKeyboardZoom();
    stopViewportWheelZoom();
    ACTIVE_ARROW_KEYS.clear();
    syncFocusedPipKeyboardPan();
    setClampDisabled(false);
  });

  // ─── Capture-phase touch tracking ─────────────────────────────────
  // Registrar TODOS los touch pointers en capture phase para que:
  // 1) activeTouchMap + __synthNavGestureActive funcione siempre
  // 2) pointers map tenga datos para zoom incluso cuando controles
  //    interactivos (ej. joystick pad) usan stopPropagation en burbujeo
  // ───────────────────────────────────────────────────────────────────
  window.addEventListener('pointerdown', olvidarDedo, true);
  outer.addEventListener('pointerdown', ev => {
    if (ev.pointerType !== 'touch') return;
    // El de una tecla del teclado es suyo: dos a la vez son un acorde, no un pellizco
    if (esDeTeclaViva(ev.target)) return;
    repartirDedo(ev);
    const isInteractive = esInteractivo(ev);
    activeTouchMap.set(ev.pointerId, isInteractive);
    updateNavGestureFlagFromCapture();
    // Alimentar pointers map desde captura para que el zoom funcione
    // aunque el control bloquee propagación con stopPropagation.
    // Si el evento llega también por burbujeo, se sobreescribirá
    // con los mismos datos (sin efecto negativo).
    if (!pointers.has(ev.pointerId)) {
      pointers.set(ev.pointerId, {
        x: ev.clientX, y: ev.clientY,
        pointerType: ev.pointerType,
        isInteractive
      });
      recomputeNavGestureState();
    }
  }, true);

  // Capture-phase pointermove: actualizar coordenadas para zoom.
  // Necesario porque controles con stopPropagation impiden que
  // el pointermove llegue al handler de burbujeo del viewport.
  outer.addEventListener('pointermove', ev => {
    if (ev.pointerType !== 'touch') return;
    if (!pointers.has(ev.pointerId)) return;
    const prev = pointers.get(ev.pointerId);
    pointers.set(ev.pointerId, {
      x: ev.clientX, y: ev.clientY,
      pointerType: prev?.pointerType,
      isInteractive: prev?.isInteractive
    });
  }, true);

  const handleTouchEndCapture = ev => {
    if (ev.pointerType !== 'touch') return;
    if (ev.type === 'pointerup') levantarDedo(ev);
    activeTouchMap.delete(ev.pointerId);
    updateNavGestureFlagFromCapture();
    // Limpiar pointers map para evitar pointers fantasma cuando
    // un control usa setPointerCapture y el pointerup no llega
    // al handler de burbujeo del viewport.
    if (pointers.has(ev.pointerId)) {
      pointers.delete(ev.pointerId);
      recomputeNavGestureState();
      if (pointers.size < 2) {
        lastDist = null;
        lastCentroid = null;
      }
      if (panPointerId === ev.pointerId) {
        isPanning = false;
        panPointerId = null;
      }
    }
  };

  outer.addEventListener('pointerup', handleTouchEndCapture, true);
  outer.addEventListener('pointercancel', handleTouchEndCapture, true);

  function isInteractiveTarget(el) {
    if (!el) return false;
    const selector = '.knob, .knob-inner, .knob-cap, .pin-btn, .joystick-pad, .panel7-joystick-pad, .joystick-handle, .output-fader, .slider, .fader, .switch, .toggle, [data-prevent-pan="true"]';
    return !!el.closest(selector);
  }

  /** ¿Se queda el dedo (o el ratón) con lo que hay debajo? Un dedo de la vista, nunca. */
  function esInteractivo(ev) {
    if (ev.pointerType === 'touch' && esDedoDeLaVista(ev.pointerId)) return false;
    if (ev.pointerType === 'touch' && enConcierto(ev.target) && esMando(ev.target)) return true;
    return isInteractiveTarget(ev.target);
  }

  function adjustOffsetsForZoom(cx, cy, newScale, { snap = false } = {}) {
    const worldX = (cx - offsetX) / scale;
    const worldY = (cy - offsetY) / scale;
    const minScale = getMinScale();
    const clamped = Math.min(maxScale, Math.max(minScale, newScale));
    scale = snap ? snapScale(clamped) : clamped;
    offsetX = cx - worldX * scale;
    offsetY = cy - worldY * scale;
    actualizarAplanado({ x: cx, y: cy });
    dismissViewportTransientUi();
    requestRender();
  }

  // Zoom con rueda (desktop)
  outer.addEventListener('wheel', ev => {
    metricsDirty = true;
    promoteWillChange();
    if (ev.ctrlKey || ev.metaKey) {
      if (perfMonitor.isEnabled()) {
        perfMonitor.incrementCounter('viewport.wheel.zoom');
      }
      ev.preventDefault();
      if (navLocks.zoomLocked) return;
      pararConElDedo(ev);
      const lineHeight = 16;
      const deltaUnit = ev.deltaMode === 1 ? lineHeight : (ev.deltaMode === 2 ? (metrics.outerHeight || outer.clientHeight) : 1);
      viewportWheelZoomState.pendingDelta += ev.deltaY * deltaUnit;
      viewportWheelZoomState.clientX = ev.clientX;
      viewportWheelZoomState.clientY = ev.clientY;
      if (!viewportWheelZoomState.rafId) {
        viewportWheelZoomState.targetScale = scale;
      }
      scheduleViewportWheelZoom();
      return;
    }

    if (perfMonitor.isEnabled()) {
      perfMonitor.incrementCounter('viewport.wheel.pan');
    }
    ev.preventDefault();
    if (navLocks.panLocked) return;
    pararConElDedo(ev);
    cancelRasterize();
    const lineHeight = 16;
    const deltaUnit = ev.deltaMode === 1 ? lineHeight : (ev.deltaMode === 2 ? (metrics.outerHeight || outer.clientHeight) : 1);
    const moveX = ev.deltaX * deltaUnit * wheelPanFactor * wheelPanSmoothing;
    const moveY = ev.deltaY * deltaUnit * wheelPanFactor * wheelPanSmoothing;
    dismissViewportTransientUi();
    offsetX -= moveX;
    offsetY -= moveY;
    requestRender();
    markUserAdjusted();
    scheduleRasterize();
    demoteWillChange();
  }, { passive: false });

  // Estado para pan con un dedo
  let isPanning = false;
  let panPointerId = null;
  let panEnEspera = false;             // empezó en un mando, un pin o un botón: aún puede ser un toque
  let panDesdeMando = false;           // y ya no lo es
  let finPanDesdeMando = -Infinity;
  let lastX = 0;
  let lastY = 0;
  let didMove = false;
  // Tras un gesto de dos, el dedo que queda sigue con la vista. Pero al soltar un pellizco no se
  // levantan a la vez: hasta pasado un momento, y moverse más que un toque, no la mueve
  const RELEVO_MS = 50;
  let relevo = null;                   // { x, y, t }: dónde estaba al quedarse solo

  // Pinch-zoom con dos dedos
  const pointers = new Map();
  let lastDist = null;
  let lastCentroid = null;
  let needsSnapOnEnd = false;
  let lastPinchZoomAnchor = null;
  let didPinchZoom = false;

  let activeTouchCount = 0;
  let navGestureActive = false;
  window.__synthNavGestureActive = false;

  function recomputeNavGestureState() {
    let touchCount = 0;
    let nonInteractiveCount = 0;
    pointers.forEach(p => {
      if (p && p.pointerType === 'touch') {
        touchCount += 1;
        if (!p.isInteractive) nonInteractiveCount++;
      }
    });
    activeTouchCount = touchCount;
    const next = esGesto(touchCount, nonInteractiveCount);
    if (next !== navGestureActive) {
      navGestureActive = next;
      window.__synthNavGestureActive = navGestureActive;
      outer.classList.toggle('is-gesturing', navGestureActive);
      
      if (navGestureActive) {
        cancelRasterize();
      }
    }
  }

  /**
   * Se levanta un dedo (o se pierde). Llega por varios sitios: solo cuenta el primero. Si era un
   * gesto de dos, el que queda sigue desplazando la vista.
   */
  function quitarPuntero(ev) {
    if (!pointers.has(ev.pointerId)) return;
    const eraGesto = navGestureActive;
    pointers.delete(ev.pointerId);
    recomputeNavGestureState();
    // Lo medido era entre los dedos de antes
    lastDist = null;
    lastCentroid = null;
    if (panPointerId === ev.pointerId) {
      if (panDesdeMando) finPanDesdeMando = ev.timeStamp;
      isPanning = false;
      panPointerId = null;
      didMove = false;
    }
    if (!eraGesto || pointers.size !== 1 || !singleFingerPanEnabled || navLocks.panLocked) return;
    const [[id, queda]] = pointers;
    if (queda.pointerType !== 'touch' || queda.isInteractive) return;
    cancelRasterize();
    isPanning = true;
    panPointerId = id;
    panEnEspera = false;
    panDesdeMando = false;
    relevo = { x: queda.x, y: queda.y, t: ev.timeStamp };
  }

  outer.addEventListener('pointerdown', ev => {
    if (esDeTeclaViva(ev.target)) return;
    const isInteractive = esInteractivo(ev);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, pointerType: ev.pointerType, isInteractive });
    recomputeNavGestureState();
    promoteWillChange();
    const isMouseLike = ev.pointerType === 'mouse' || ev.pointerType === 'pen';
    const isTouchPan = ev.pointerType === 'touch' && singleFingerPanEnabled && !navLocks.panLocked;

    if ((isMouseLike || isTouchPan) && pointers.size === 1 && !isInteractive) {
      cancelRasterize(); // Salir de sharp mode al iniciar pan
      isPanning = true;
      panPointerId = ev.pointerId;
      relevo = null;
      lastX = ev.clientX;
      lastY = ev.clientY;
      // Desde un mando, un pin o un botón puede ser un toque: se espera a ver. Lo que toca no
      // siempre es el `target`: si su panel no oía, es lo que había debajo (utils/mandosAlTacto.js)
      panDesdeMando = false;
      const tocado = tocadoPor(ev.pointerId) || ev.target;
      panEnEspera = esDedoDeLaVista(ev.pointerId) && !!(mandoDe(tocado) || isInteractiveTarget(tocado) || tocado.closest('button'));
    }
  });

  // El clic que el navegador aún pudiera dar al soltar un arrastre que empezó en un
  // botón o en un pin
  outer.addEventListener('click', ev => {
    if (ev.timeStamp > finPanDesdeMando + 350 || ev.pointerType === 'mouse') return;
    ev.preventDefault();
    ev.stopPropagation();
  }, true);

  outer.addEventListener('pointermove', ev => {
    if (!pointers.has(ev.pointerId)) return;
    const prev = pointers.get(ev.pointerId);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, pointerType: prev?.pointerType, isInteractive: prev?.isInteractive });

    if (pointers.size === 2 && navGestureActive) {
      metricsDirty = true;
      ev.preventDefault();
      const arr = Array.from(pointers.values());
      const [p1, p2] = arr;
      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      const dist = Math.hypot(dx, dy);
      const centroidClientX = (p1.x + p2.x) / 2;
      const centroidClientY = (p1.y + p2.y) / 2;
      const localCx = centroidClientX - (metrics.outerLeft || 0);
      const localCy = centroidClientY - (metrics.outerTop || 0);

      const outerW = metrics.outerWidth || outer.clientWidth || 0;
      const outerH = metrics.outerHeight || outer.clientHeight || 0;
      const zoomAnchorX = navLocks.panLocked ? outerW / 2 : localCx;
      const zoomAnchorY = navLocks.panLocked ? outerH / 2 : localCy;
      lastPinchZoomAnchor = { x: zoomAnchorX, y: zoomAnchorY };

      let transformDirty = false;
      let didZoom = false;
      if (lastCentroid) {
        const panDx = centroidClientX - lastCentroid.x;
        const panDy = centroidClientY - lastCentroid.y;
        if (!navLocks.panLocked) {
          if (Math.abs(panDx) > MULTI_PAN_EPSILON || Math.abs(panDy) > MULTI_PAN_EPSILON) {
            offsetX += panDx;
            offsetY += panDy;
            transformDirty = true;
          }
        }
      }

      if (lastDist != null) {
        const zoomFactor = factorDePellizco(lastDist, dist);

        const MAX_ZOOM_DELTA = 0.12;
        const clampedFactor = Math.max(1 - MAX_ZOOM_DELTA, Math.min(1 + MAX_ZOOM_DELTA, zoomFactor));

        if (!navLocks.zoomLocked) {
          if (Math.abs(clampedFactor - 1) > PINCH_SCALE_EPSILON) {
            cancelRasterize();
            const minScale = getMinScale();
            const newScale = Math.min(maxScale, Math.max(minScale, scale * clampedFactor));
            adjustOffsetsForZoom(zoomAnchorX, zoomAnchorY, newScale, { snap: false });
            didZoom = true;
          }
        }
      }

      lastDist = dist;
      lastCentroid = { x: centroidClientX, y: centroidClientY };

      if (didZoom || transformDirty) {
        dismissViewportTransientUi();
        if (didZoom) didPinchZoom = true;
        requestRender();
        markUserAdjusted();
      }

      isPanning = false;
      panPointerId = null;
      return;
    }

    if (pointers.size === 1 && isPanning && panPointerId === ev.pointerId) {
      if (navLocks.panLocked) {
        isPanning = false;
        panPointerId = null;
        return;
      }
      if (relevo) {
        if (ev.timeStamp - relevo.t < RELEVO_MS || Math.hypot(ev.clientX - relevo.x, ev.clientY - relevo.y) <= TOQUE_PX) return;
        relevo = null;
        // Desde donde está ahora, sin salto. Y si cayó en un botón, que al soltar no lo pulse
        panDesdeMando = true;
        lastX = ev.clientX;
        lastY = ev.clientY;
        try { outer.setPointerCapture(ev.pointerId); } catch { /* ya no está en la pantalla */ }
        return;
      }
      if (panEnEspera) {
        const desde = dejaDeSerToque(ev);
        if (!desde) return;
        panEnEspera = false;
        panDesdeMando = true;
        lastX = desde.x;
        lastY = desde.y;
        // El dedo, para la vista: el botón en el que cayó lo ve marcharse (y suelta)
        try { outer.setPointerCapture(ev.pointerId); } catch { /* ya no está en la pantalla */ }
      }
      const dx = ev.clientX - lastX;
      const dy = ev.clientY - lastY;
      lastX = ev.clientX;
      lastY = ev.clientY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        didMove = true;
        dismissViewportTransientUi();
        offsetX += dx;
        offsetY += dy;
        requestRender();
        markUserAdjusted();
      }
    }
  }, { passive: false });

  outer.addEventListener('pointerup', ev => {
    quitarPuntero(ev);

    if (pointers.size === 0) {
      didPinchZoom = false;
      
      needsSnapOnEnd = false;
      lastPinchZoomAnchor = null;
      scheduleLowZoomUpdate('pinch');
      scheduleRasterize(); // Siempre programar sharp mode al soltar
      requestRender();
      demoteWillChange();

      if (ev.pointerType === 'touch') {
        requestAnimationFrame(() => renderCanvasBgPanels());
      }
    }
  });

  outer.addEventListener('pointercancel', ev => {
    quitarPuntero(ev);

    if (pointers.size === 0) {
      needsSnapOnEnd = false;
      lastPinchZoomAnchor = null;
      scheduleLowZoomUpdate('pinch');
      scheduleRasterize(); // Programar sharp mode al soltar
      requestRender();
      demoteWillChange();

      if (ev.pointerType === 'touch') {
        requestAnimationFrame(() => renderCanvasBgPanels());
      }
    }
  });

  // Disable browser context menu globally (except for text input fields, matrix pins, panels, PiP placeholders, and viewport empty space)
  document.addEventListener('contextmenu', ev => {
    const tag = ev.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || ev.target.isContentEditable) return;
    // Allow contextmenu on matrix pin buttons (for color selection)
    if (ev.target.closest?.('button.pin-btn')) return;
    // Allow contextmenu on panels (for PiP detach) and on the PiP frame around them
    if (ev.target.closest?.('.panel, .pip-container')) return;
    // Allow contextmenu on PiP placeholders (for panel restore)
    if (ev.target.closest?.('.pip-placeholder')) return;
    // Allow contextmenu on panel notes (header & body menus, including viewport notes)
    if (ev.target.closest?.('.panel-note')) return;
    // Allow contextmenu on keyboards (floating window, or in their place)
    if (ev.target.closest?.(`#keyboardWindow, #${ID_TECLADO}`)) return;
    // Allow contextmenu on viewportInner empty space (for creating viewport notes)
    if (ev.target.id === 'viewportInner') return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }, { capture: true });

  // Fallback for Samsung/Android Chrome — no bloquear si el target es un placeholder o viewportInner
  outer.oncontextmenu = (e) => {
    if (e.target.closest?.(`.pip-placeholder, #${ID_TECLADO}`)) return true;
    if (e.target.id === 'viewportInner') return true;
    return false;
  };

  // ─────────────────────────────────────────────────────────────────────
  // LIMPIEZA DEFENSIVA de pointer maps
  // En Android/Samsung, pointerup/pointercancel pueden perderse si:
  // - Un PiP intercepta con stopPropagation
  // - El navegador consume el evento internamente
  // - Se cambia de pestaña/app durante un gesto
  // Resultado: pointers/activeTouchMap quedan con entradas fantasma y
  // el pinch-zoom deja de funcionar (pointers.size nunca es 2).
  // ─────────────────────────────────────────────────────────────────────
  
  // Fallback: pointerup/pointercancel a nivel document (capture) como red de seguridad
  // Si el pointer se perdió en outer, al menos lo limpiamos aquí
  document.addEventListener('pointerup', (ev) => {
    quitarPuntero(ev);
    if (activeTouchMap.has(ev.pointerId)) {
      activeTouchMap.delete(ev.pointerId);
      updateNavGestureFlagFromCapture();
    }
  }, { capture: true });
  
  document.addEventListener('pointercancel', (ev) => {
    quitarPuntero(ev);
    if (activeTouchMap.has(ev.pointerId)) {
      activeTouchMap.delete(ev.pointerId);
      updateNavGestureFlagFromCapture();
    }
  }, { capture: true });
  
  // Limpiar todo al cambiar de pestaña/app o al volver (Android multitask)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pointers.clear();
      activeTouchMap.clear();
      recomputeNavGestureState();
      lastDist = null;
      lastCentroid = null;
      isPanning = false;
      panPointerId = null;
      window.__synthPipGestureActive = false;
    }
  });

  // Resize handler
  let navResizeTimer = null;
  const handleNavResize = () => {
    cancelRasterize(); // Salir de sharp mode durante resize
    const oldWidth = lastViewportWidth;
    const oldHeight = lastViewportHeight;
    
    // Las de la última vez: las métricas puede haberlas rehecho ya otro con la ventana nueva
    const oldOuterWidth = oldWidth || metrics.outerWidth;
    const oldOuterHeight = oldHeight || metrics.outerHeight;
    const oldScale = scale;
    const oldOffsetX = offsetX;
    const oldOffsetY = offsetY;
    
    const worldCenterX = oldOuterWidth > 0 ? (oldOuterWidth / 2 - oldOffsetX) / oldScale : 0;
    const worldCenterY = oldOuterHeight > 0 ? (oldOuterHeight / 2 - oldOffsetY) / oldScale : 0;
    
    refreshMetrics();
    const newWidth = metrics.outerWidth;
    const newHeight = metrics.outerHeight;
    lastViewportWidth = newWidth;
    lastViewportHeight = newHeight;
    
    if (oldWidth > 0 && newWidth > 0 && Math.abs(newWidth - oldWidth) > 10) {
      // Al girar el aparato manda el lado corto: los paneles son cuadrados, y lo que se veía entero de
      // una manera ha de verse entero de la otra. Por el ancho, al ponerlo de pie se quedaba en la mitad.
      const girado = oldHeight > 0 && (oldWidth > oldHeight) !== (newWidth > newHeight);
      const ratio = girado ? Math.min(newWidth, newHeight) / Math.min(oldWidth, oldHeight) : newWidth / oldWidth;
      const newScale = oldScale * ratio;
      const minScale = getMinScale();
      scale = Math.min(maxScale, Math.max(minScale, snapScale(newScale)));
      
      offsetX = (newWidth / 2) - worldCenterX * scale;
      offsetY = (newHeight / 2) - worldCenterY * scale;
      actualizarAplanado({ x: newWidth / 2, y: newHeight / 2 });
    }

    refreshMetrics();
    clampOffsets();
    requestRender();

    if (userHasAdjustedView) {
      scheduleRasterize();
      return;
    }
    
    // En un panel, se sigue en él, encajado a la ventana nueva
    if (focusedPanelId) {
      animateToPanel(focusedPanelId);
      return;
    }
    fitContentToViewport();
    scheduleRasterize();
  };

  window.addEventListener('resize', () => {
    // Bypass debounce during fullscreen transition
    if (window.__synthFullscreenTransition) {
      handleNavResize();
      return;
    }
    if (navResizeTimer) clearTimeout(navResizeTimer);
    navResizeTimer = setTimeout(() => {
      navResizeTimer = null;
      if (window.__synthNavGestureActive) {
        navResizeTimer = setTimeout(() => {
          navResizeTimer = null;
          if (!window.__synthNavGestureActive) handleNavResize();
        }, 180);
        return;
      }
      handleNavResize();
    }, 90);
  }, { passive: true });

  // ─── Zoom programático (Ctrl+/Ctrl- desde menú Electron) ───
  // Permite hacer zoom centrado en el viewport desde eventos globales
  // El candado también vale para el menú y para el teclado
  const zoomEchado = () => getBloqueoVista().zoomLocked;

  document.addEventListener('synth:zoomIn', () => {
    if (zoomEchado()) return;
    pararViaje();
    stopViewportWheelZoom();
    metricsDirty = true;
    refreshMetrics();
    cancelRasterize();
    const cx = (metrics.outerWidth || outer.clientWidth) / 2;
    const cy = (metrics.outerHeight || outer.clientHeight) / 2;
    const minScale = getMinScale();
    const newScale = Math.min(maxScale, Math.max(minScale, scale * 1.25));
    adjustOffsetsForZoom(cx, cy, newScale);
    markUserAdjusted();
    scheduleRasterize();
  });

  document.addEventListener('synth:zoomOut', () => {
    if (zoomEchado()) return;
    pararViaje();
    stopViewportWheelZoom();
    metricsDirty = true;
    refreshMetrics();
    cancelRasterize();
    const cx = (metrics.outerWidth || outer.clientWidth) / 2;
    const cy = (metrics.outerHeight || outer.clientHeight) / 2;
    const minScale = getMinScale();
    const newScale = Math.min(maxScale, Math.max(minScale, scale * 0.8));
    adjustOffsetsForZoom(cx, cy, newScale);
    markUserAdjusted();
    scheduleRasterize();
  });

  document.addEventListener('synth:zoomReset', () => {
    if (zoomEchado()) return;
    pararViaje();
    stopViewportWheelZoom();
    cancelRasterize();
    metricsDirty = true;
    refreshMetrics();
    fitContentToViewport();
    render();
    userHasAdjustedView = false;
    focusedPanelId = null;
    if (window.__synthResetFocusedPanel) {
      window.__synthResetFocusedPanel();
    }
    scheduleRasterize();
    // Guardar estado de reset (vista general) para que se restaure así
    scheduleViewportSave();
  });

  // ─── Fullscreen transition handling ───
  // Handle fullscreen changes immediately without debounce to prevent blank screen
  document.addEventListener('fullscreenchange', () => {
    cancelRasterize(); // Salir de sharp mode durante transición fullscreen
    window.__synthFullscreenTransition = true;
    
    // Clear any pending debounced resize
    if (navResizeTimer) {
      clearTimeout(navResizeTimer);
      navResizeTimer = null;
    }
    
    // Refrescar y renderizar inmediatamente
    metricsDirty = true;
    refreshMetrics();
    fitContentToViewport();
    render();
    renderCanvasBgPanels();
    
    // Renderizar de nuevo en el próximo frame para capturar cambios del navegador
    requestAnimationFrame(() => {
      metricsDirty = true;
      refreshMetrics();
      fitContentToViewport();
      render();
      renderCanvasBgPanels();
      
      // Y otro render después de un pequeño delay para asegurar estabilidad
      requestAnimationFrame(() => {
        metricsDirty = true;
        handleNavResize();
        render();
        renderCanvasBgPanels();
        
        // Disparar evento para que la app redibuje todos los componentes
        document.dispatchEvent(new CustomEvent('synth:fullscreenComplete'));
        
        // Limpiar flag de transición
        setTimeout(() => {
          window.__synthFullscreenTransition = false;
          
          // Redibujado final de seguridad después de que el navegador termine
          metricsDirty = true;
          refreshMetrics();
          handleNavResize();
          render();
          renderCanvasBgPanels();
          
          // Disparar evento de nuevo para asegurar redibujado completo
          document.dispatchEvent(new CustomEvent('synth:fullscreenComplete'));
          
          // Programar sharp mode tras estabilización de fullscreen
          scheduleRasterize();
        }, 400);
      });
    });
  });
}

// ─── DESACTIVADO: botón de zoom en esquina inferior derecha de cada panel ───
// Se mantiene la funcionalidad de doble click/tap para centrar panel.
// Descomentar si se quiere recuperar el botón.
//
// /**
//  * Configura botones de zoom en cada panel.
//  */
// export function setupPanelZoomButtons() {
//   const PANEL_IDS = ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'panel-5', 'panel-6', 'panel-output'];
//   const ICON_SPRITE = './assets/icons/ui-sprite.svg';
//   
//   const iconSvg = symbolId => `
//     <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
//       <use href="${ICON_SPRITE}#${symbolId}"></use>
//     </svg>
//   `;
//   
//   PANEL_IDS.forEach(panelId => {
//     const panel = document.getElementById(panelId);
//     if (!panel) return;
//     
//     const btn = document.createElement('button');
//     btn.type = 'button';
//     btn.className = 'panel-zoom-btn';
//     btn.setAttribute('aria-label', 'Enfocar panel');
//     btn.setAttribute('data-panel-id', panelId);
//     btn.innerHTML = iconSvg('ti-focus-2');
//     
//     btn.style.cssText = 'position:absolute; right:6px; bottom:6px; left:auto; top:auto;';
//     
//     btn.addEventListener('click', (ev) => {
//       ev.stopPropagation();
//       const animateFn = window.__synthAnimateToPanel;
//       const getFocused = window.__synthGetFocusedPanel;
//       if (!animateFn) return;
//       
//       if (getFocused && getFocused() === panelId) {
//         animateFn(null);
//       } else {
//         animateFn(panelId);
//       }
//     });
//     
//     panel.appendChild(btn);
//   });
// }

/** Mapeo de actionId → panelId para los badges de shortcut */
const PANEL_SHORTCUT_MAP = TODOS_LOS_PANELES.map(({ id, accion }) => ({ actionId: accion, panelId: id }));

/**
 * Obtiene el texto corto del shortcut para mostrar en el badge.
 * @param {string} actionId - ID de la acción (ej: 'panel1')
 * @returns {string} Texto a mostrar (ej: '1', 'A', 'Ctrl+1'...)
 */
function getShortcutLabel(actionId) {
  const binding = keyboardShortcuts.get(actionId);
  if (!binding || !binding.key) return '—';
  // Si es solo una tecla sin modificadores, mostrar solo la tecla en mayúscula
  const hasMods = binding.ctrl || binding.alt || binding.shift;
  if (!hasMods) return binding.key.toUpperCase();
  return keyboardShortcuts.formatBinding(binding);
}

/**
 * Actualiza el texto de todos los badges (panel + PiP) según los atajos actuales.
 */
function refreshShortcutBadges() {
  PANEL_SHORTCUT_MAP.forEach(({ actionId, panelId }) => {
    const label = getShortcutLabel(actionId);
    // Badge en el panel del canvas
    const panel = document.getElementById(panelId);
    const badge = panel?.querySelector('.panel-shortcut-badge');
    if (badge) {
      badge.textContent = label;
    }
    // Badge en la ventana PiP (si existe)
    const pipContainer = document.querySelector(`.pip-container[data-panel-id="${panelId}"] .pip-shortcut-badge`);
    if (pipContainer) {
      pipContainer.textContent = label;
    }
  });
}

/**
 * Crea badges con el shortcut en cada panel y se suscribe a cambios.
 */
export function setupPanelShortcutBadges() {
  PANEL_SHORTCUT_MAP.forEach(({ actionId, panelId }) => {
    const panel = document.getElementById(panelId);
    if (!panel) return;

    // Evitar duplicados
    if (panel.querySelector('.panel-shortcut-badge')) return;

    const label = getShortcutLabel(actionId);
    const badge = document.createElement('span');
    badge.className = 'panel-shortcut-badge';
    badge.textContent = label;
    badge.setAttribute('aria-hidden', 'true');
    
    panel.appendChild(badge);
  });

  // Actualizar badges cuando el usuario cambie los atajos en ajustes
  keyboardShortcuts.onChange(() => refreshShortcutBadges());
}

// DESACTIVADO: actualización visual de botones de zoom (botón desactivado)
// export function updatePanelZoomButtons() {
//   const focusedId = window.__synthGetFocusedPanel ? window.__synthGetFocusedPanel() : null;
//   document.querySelectorAll('.panel-zoom-btn').forEach(btn => {
//     const panelId = btn.getAttribute('data-panel-id');
//     btn.classList.toggle('is-zoomed', panelId === focusedId);
//   });
// }

/**
 * Configura doble tap/click en paneles para alternar detach/return vía PiP. En el modo zoom, acerca el panel; y ya de
 * cerca, vuelve al Synthi entero, también desde la madera y los huecos que hay entre panel y panel.
 */
export function setupPanelDoubleTapZoom() {
  const DOUBLE_TAP_DELAY = 300;
  /** Distancia máxima (px en pantalla) entre los dos clics/taps para considerarlos doble clic */
  const MAX_DBLCLICK_DISTANCE = 50;
  
  const INTERACTIVE_SELECTORS = [
    'button', 'input', 'select', 'textarea', 'a',
    '.knob', '.knob-inner', '.knob-cap', '.knob-wrap',
    '.slider', '.switch', '.toggle', '.fader',
    '.output-fader', '.output-channel__slider', '.output-channel__switch',
    '.synth-toggle',
    '.pin-btn', '.matrix-cell',
    '.joystick-pad', '.joystick-handle',
    '.panel7-joystick-pad',
    '.panel7-seq-switch', '.panel7-seq-button',
    '.sgme-osc__knob', '.noise-generator__knob', '.random-voltage__knob',
    '.panel-zoom-btn',
    '[role="button"]', '[role="slider"]', '[draggable="true"]',
    '[data-prevent-pan="true"]'
  ].join(',');

  // La madera y los huecos: lo que no es ni un panel ni el teclado, que tienen el suyo
  const mueble = document.getElementById('viewportOuter');
  const esMadera = (el) => !el.closest(`.panel, #${ID_TECLADO}`);

  [...IDS_DE_PANEL, null].forEach(panelId => {
    const panel = panelId ? document.getElementById(panelId) : mueble;
    if (!panel) return;

    // Estado separado para touch (táctil).
    // El ratón usa `dblclick` nativo en captura para evitar carreras con
    // listeners hijos que hagan stopPropagation() sobre clicks sueltos.
    let touchTime = 0;
    let touchX = 0;
    let touchY = 0;
    /** Marca temporal del último touchend para descartar clicks sintéticos */
    let lastTouchEndTime = 0;

    function isInteractiveElement(el) {
      if (!panelId && !(isModoZoom() && esMadera(el))) return true;
      if (!el || el === panel) return false;
      return !!el.closest(INTERACTIVE_SELECTORS);
    }

    function handleZoomToggle() {
      // Modo zoom: con todo a la vista, el doble toque acerca el panel; ampliado (como sea: con
      // otro doble toque, el pellizco o la rueda), vuelve a la vista con la que se abre.
      // Las PiP, en ese modo, solo se abren desde el menú del panel.
      if (isModoZoom()) {
        const candado = getBloqueoVista();
        if (candado.panLocked || candado.zoomLocked) return;
        const nav = window.__synthNavState;
        const ampliado = nav.scale / nav.escalaDeEncaje() > APLANADO.volver;
        if (!ampliado && !panelId) return;
        window.__synthAnimateToPanel?.(ampliado ? null : panelId);
        return;
      }
      window.__synthToggleRememberedPip?.(panelId);
    }

    // Ratón: usar dblclick nativo en captura para que ningún hijo del panel
    // pueda romper la detección con stopPropagation() en clicks individuales.
    panel.addEventListener('dblclick', (ev) => {
      // En la vista de mueble del modo PiP un toque simple ya despliega el panel (ui/muebleView.js)
      if (isVistaMueble() && !isModoZoom()) return;
      if (panel.classList.contains('panel--pipped')) return;
      if (isInteractiveElement(ev.target)) return;
      // Descartar dblclick sintético inmediatamente posterior a un gesto táctil.
      if (Date.now() - lastTouchEndTime < 500) return;
      handleZoomToggle();
      ev.preventDefault();
      ev.stopPropagation();
    }, { capture: true });

    panel.addEventListener('touchend', (ev) => {
      // Ignorar si el panel está en PiP (tiene sus propios handlers)
      if (panel.classList.contains('panel--pipped')) return;
      if (isVistaMueble() && !isModoZoom()) return;
      if (isInteractiveElement(ev.target)) return;
      lastTouchEndTime = Date.now();
      if (window.__synthNavGestureActive) {
        touchTime = 0;
        return;
      }
      if ((ev.touches && ev.touches.length > 0) || (ev.changedTouches && ev.changedTouches.length > 1)) {
        touchTime = 0;
        return;
      }

      const touch = ev.changedTouches[0];
      // La hora del toque, no la de atenderlo: si la página está ocupada tras el primero (lo que
      // pinta al tocar, o una tarjeta lenta), el segundo se atiende tarde y, contado con Date.now(),
      // un doble toque de verdad pasaba de los 300 ms y no contaba
      const now = ev.timeStamp;
      const timeSinceLastTap = now - touchTime;
      const dx = touch.clientX - touchX;
      const dy = touch.clientY - touchY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (timeSinceLastTap < DOUBLE_TAP_DELAY && dist < MAX_DBLCLICK_DISTANCE) {
        ev.preventDefault();
        handleZoomToggle();
        touchTime = 0;
      } else {
        touchTime = now;
        touchX = touch.clientX;
        touchY = touch.clientY;
      }
    }, { passive: false });
  });
}
