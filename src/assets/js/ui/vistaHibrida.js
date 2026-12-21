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
 *
 * Tras un zoom lo pintado no vale, y pintarlo de una vez son cientos de ms de tarjeta que no se
 * pueden cortar: el zoom siguiente esperaría detrás. Por eso, al parar, los paneles se quedan
 * «preparados»: con `en-pausa`, sin pintar, pero en su sitio para recibir los toques (con
 * `en-lienzo` solo los recibe el panel, no sus mandos). Lo nítido llega NITIDO_MS después, y por
 * bandas (utils/bandasPanel.js): el lienzo se pone encima, de telón, y debajo se van descubriendo
 * unas pocas cada vez, sin mandar más hasta que la tarjeta acaba con las anteriores. Cuando están
 * todas las que se ven, se quita el telón. Un toque, o un cambio en el panel, lo enseña ya.
 *
 * El panel que se queda vivo en un zoom, porque su mando se acaba de mover, no puede ir entero: lo
 * que hay pintado es del zoom de antes, y al alejar la tarjeta tendría que pintar el resto a ese
 * tamaño. Va solo el trozo que ha cambiado; lo demás lo enseña bien la textura de debajo.
 *
 * Y eso, solo si el dedo llega muy pronto: en cuanto se suelta el mando, se rehace de la textura nada
 * más que ese trozo (TROZO_MS), y desde entonces el panel se esconde como los demás.
 *
 * Las piezas del mueble (SVG) se esconden igual, con `solo-lienzo` en
 * #viewportInner; taparían las texturas de los paneles, así
 * que vuelven las últimas, cuando todos los que se ven están vivos.
 *
 * El pupitre se ve desde donde se mira: frente al centro de la ventana (setPuntoDeVista). En el lienzo
 * es un número por fotograma. Lo que en ese momento siga vivo en HTML lleva la misma postura, en el
 * mismo fotograma (`alPintar`); las cajas que reciben los toques, al parar.
 *
 * En perspectiva, los mandos del panel 7 sobresalen (ui/pintorRelieve.js). Solo los hay en el lienzo:
 * en cuanto el pupitre deja de estar plano, ese panel va en su textura y no vivo, que los taparía. La
 * forma se lee al fotografiarlo y se sube con la textura: las dos enseñan el mismo momento.
 *
 * Lo que se mueve solo (agujas, cifras, luces, el tubo del osciloscopio) no va en las texturas: el
 * lienzo lo pinta encima (ui/capasVivas.js), también parado, de lejos y con la vista en marcha.
 *
 * Sin WebGL, o mientras esté perdido, `activa()` es false y ui/muebleView.js
 * sigue con los lienzos 2D de antes.
 */

import { getAplanado, getLuzEfectiva, geometriaVista, isAplanadoEnTransicion, isModoZoom, isMueblePlano, isVistaMueble, setPuntoDeVista } from '../utils/muebleState.js';
import { miraDeLaVista, veloDeLuz, PANELES_ARMARIO, PANELES_PUPITRE } from '../utils/muebleGeometry.js';
import { PANELES, FONDOS, SALA, MOSAICOS, escenaMueble, panelesALaVista } from '../utils/escenaMueble.js';
import { PANEL_EN_RELIEVE, leerMandos, mandosConTrozo } from '../utils/relievePanel7.js';
import { bandasDePanel, crearRitmo, dejarSoloTrozo, destaparPanel, recortarPanel } from '../utils/bandasPanel.js';
import { crearPintorMueble } from './pintorMueble.js';
import { getCabecerasFijas, franjasEnTextura } from './cabecerasMatriz.js';
import { crearInstantaneas, INTERVALO_MIN_MS, REINTENTOS } from './instantaneasPaneles.js';
import { crearCapasVivas, enLaEscena } from './capasVivas.js';
import { crearFotografo } from '../utils/instantaneaPanel.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('VistaHibrida');

/** Sin que la vista cambie y sin dedos, cuánto se espera para darla por parada. */
export const REPOSO_MS = 220;
/** Tras cambiar la escala, cuánto se espera sin tocar nada para pintar lo nítido. */
export const NITIDO_MS = 700;
/**
 * La ventana del doble toque (DOUBLE_TAP_DELAY de setupPanelDoubleTapZoom, en viewportNavigation.js):
 * un toque que puede ser el primero de un doble toque no remata lo nítido hasta que pasa.
 */
export const DOBLE_TOQUE_MS = 300;
/** Lo que tarda la tarjeta con unas bandas (ms): por debajo, la vez siguiente van más; por encima, menos. */
export const TANDA_HOLGADA_MS = 70;
export const TANDA_LARGA_MS = 110;
/**
 * Cuánto se espera tras lo último que se tocó o se movió para rehacer una textura (de cerca,
 * también tras lo último que cambió). A mano se encadenan gestos con menos de un segundo
 * entre uno y otro, y rehacerla cuesta cientos de ms en un móvil.
 */
export const QUIETO_MS = 1200;
/** Tras lo último que se tocó o cambió, cuánto se espera para rehacer solo el trozo que ha cambiado. */
export const TROZO_MS = 80;
/** Lo que cambia solo y sí va en la textura la rehace como mucho cada tanto, y solo de lejos. */
export const LEVE_MS = 10000;
/** Lo que tiene que medir un panel en pantalla (px CSS) para enseñarlo vivo: más pequeño no hay quien lo maneje. */
export const VIVO_MIN_PX = 200;
/** Píxeles de la textura de un panel por px de la web. */
export const ESCALA_TEXTURA = 2;

/**
 * Píxeles de la textura de una pieza del mueble por px de la web; las que no están, 1. El pie va
 * en sombra y casi liso, y entero pesaría como el armario: de cerca lo pinta nítido su SVG.
 * El teclado, a más: en un móvil de pie se toca sin que se llegue a lo vivo.
 */
export const ESCALA_FONDO = Object.freeze({ pie: 0.5, teclado: 1.25 });

/** En lo cargado (`carga`), una foto de panel cuenta como tantas imágenes: es lo que más tarda. */
const PESO_FOTO = 3;

/** Los que llevan cabeceras fijas (ui/cabecerasMatriz.js). */
const MATRICES = ['panel-5', 'panel-6'];
/**
 * El botón de las cabeceras fijas, que cambia de color al ponerlas: por eso no merece la pena llevar la
 * matriz entera viva en el arrastre siguiente. Y las agujas y las cifras, por si no pueden ir en su capa.
 */
const LEVES = '.voltmeter__needle, .freq-meter-display, .matriz-cabeceras__boton';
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
 * @param {Record<string, string>} o.fondos por pieza del mueble y de la sala (escenaMueble.FONDOS y SALA), su imagen
 * @param {() => void} [o.alParar] lo que quedó aplazado durante el movimiento (la hoja del mueble)
 * @param {(g: Object) => void} [o.alPintar] en cada fotograma, con el mueble que acaba de pintar
 * @param {() => void} [o.alCambiar] se puso o se quitó (contexto perdido o recuperado)
 * @param {() => {pulsadas: string[], fuera: boolean}} [o.teclado] cómo está el teclado (ui/tecladoEnMueble.js)
 * @param {Function} [o.crearPintor]
 * @param {{fotografiar: Function}} [o.fotografo]
 * @param {(url: string) => Promise<any>} [o.cargarFondo]
 * @param {number} [o.leveMs]
 * @returns {Object|null} null si no hay WebGL
 */
export function iniciarVistaHibrida({
  outer, inner, fondos, alParar = () => {}, alPintar = () => {}, alCambiar = () => {}, teclado = () => ({}),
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
  let fondosAcabados = false;          // también si alguno ha fallado
  let capasAcabadas = false;
  let ultimaInteraccion = -Infinity;
  const vivos = new Set();             // paneles que se están pintando en HTML
  const enPausa = new Set();           // escondidos mientras se desplaza, con lo pintado guardado
  let escalaEnPausa = '';              // para qué escala (y aplanado) vale eso
  const porPintar = new Set();         // de esos, los que la tarjeta aún no ha pintado a esta escala
  let nitido = 0;                      // el reloj de lo nítido
  let destapar = null;                 // lo que hará; null si no hay nada esperando
  let rematar = null;                  // enseñarlo todo ya, sin bandas
  let rematarTras = 0;                 // el reloj de rematar tras un toque (DOBLE_TOQUE_MS)
  let ultimoToque = -Infinity;         // cuándo se levantó el último dedo
  let telon = false;
  const porBandas = new Set();         // los que aún tienen alguna banda sin descubrir
  const soloTrozo = new Set();         // los que en este zoom van vivos, pero solo lo que ha cambiado
  const porSubir = new Map();          // instantáneas hechas que esperan al reposo para ir a la tarjeta
  const punteros = new Set();
  const enEspera = [];                 // lo que está a medias (una instantánea, enseñar lo vivo), parado hasta el reposo
  const reanudarLoParado = () => { for (const seguir of enEspera.splice(0)) seguir(); };
  const oyentes = { empezar: new Set(), cambio: new Set(), parar: new Set(), vivo: new Set(), trozo: new Set() };
  const avisar = (que, dato) => { for (const f of oyentes[que]) f(dato); };

  const activa = () => !pintor.perdido && isModoZoom() && isVistaMueble();
  const ahora = () => performance.now();
  const panel = (id) => doc.getElementById(id);

  /**
   * Una foto a medias no sigue con la vista en marcha ni con un dedo puesto. Y tampoco en cuanto
   * se levanta: entre encender un mando y moverlo, o entre un arrastre y otro, hay un momento, y
   * lo que falta caería encima del siguiente. La misma calma que para empezarla, QUIETO_MS; si
   * hay algún panel sin textura, en cambio, cuanto antes.
   */
  async function esperarCalma() {
    while (activa()) {
      if (moviendo || punteros.size) { await new Promise(r => enEspera.push(r)); continue; }
      const falta = ultimaInteraccion + QUIETO_MS - ahora();
      if (falta <= 0 || PANELES.some(id => inst.enSitio(id) && !pintor.tiene(id))) return;
      await new Promise(r => setTimeout(r, falta));
    }
  }

  /**
   * Lo que cambia en un sitio conocido se rehace solo ahí, en cuanto se levanta el dedo: cuesta
   * poco, y con la textura al día su panel no tiene que ir vivo en el gesto siguiente.
   */
  let loDeAntes = null;                // marca en la cola de la tarjeta, antes del primer trozo
  const trozos = {
    cuando: (id, e) => {
      if (!pintor.tiene(id)) return null;
      if (moviendo || punteros.size || porSubir.has(id)) return Infinity;
      // Una aguja, cuando se asienta: si no para, como siempre (`cuando`)
      if (e.leve) return Math.max(0, Math.max(ultimaInteraccion, e.cambioLeve) + QUIETO_MS - ahora());
      // De cerca se ve el panel vivo: hasta que el cambio acabe no hay prisa
      const listo = Math.max(ultimaInteraccion + TROZO_MS, vivos.has(id) ? e.cambio + TROZO_MS : e.parcheado + INTERVALO_MIN_MS);
      return Math.max(0, listo - ahora());
    },
    // Inclinado, un trozo del panel no es un rectángulo de la pantalla: se mide sin su postura. Ahí
    // nunca está pintado (pintor.tiene), así que no se ve ni cuesta
    dePlano: (id, hacer) => {
      if (isMueblePlano() || !PANELES_PUPITRE.includes(id)) return hacer();
      const { style } = panel(id);
      const antes = style.transform;
      style.transform = 'none';
      try { return hacer(); } finally { style.transform = antes; }
    },
    async esperar() {
      while (activa()) {
        if (moviendo || punteros.size) { await new Promise(r => enEspera.push(r)); continue; }
        const falta = ultimaInteraccion + TROZO_MS - ahora();
        if (falta <= 0) return;
        await new Promise(r => setTimeout(r, falta));
      }
    },
    poner: (id, { lienzo: foto, x, y, trozo, leido }) => {
      if (oyentes.trozo.size) loDeAntes ??= pintor.marcar();
      pintor.subirTrozo(id, foto, x, y);
      if (id === PANEL_EN_RELIEVE) ponerMandos(mandosConTrozo(mandos, leido, trozo));
    },
    puesto: (id, cuentas) => {
      pintar();
      if (oyentes.trozo.size && !cuentas.leve) {
        // Para el contador: lo que tarda la página, y lo que tarda luego la tarjeta con el trozo
        // (antes estará con el panel vivo, que también ha cambiado)
        let t = ahora();
        const ms = t - ultimaInteraccion;
        const [antes, pasada] = [loDeAntes, pintor.marcar()];
        const mirar = () => {
          if (pasada()) { avisar('trozo', { ...cuentas, ms, tarjeta: ahora() - t }); return; }
          if (!antes?.()) t = ahora();
          fotograma(mirar);
        };
        mirar();
      }
      loDeAntes = null;
      // Si estaba vivo solo por tener la textura vieja, vuelve al lienzo
      if (!enseñando && vivos.has(id) && !tocanVivos().includes(id)) colocar();
    }
  };

  const foto = fotografo || crearFotografo({ doc });
  const capas = foto.fotografiarLamina ? crearCapasVivas({
    panel, fotografo: foto, doc, alCambiar: pintarLoVivo, alFallar: () => inst.rehacerTodas()
  }) : null;

  const inst = crearInstantaneas({
    ids: PANELES, inner, activo: activa, escala: ESCALA_TEXTURA, fotografo: foto, doc, aparte: capas,
    paraTextura: true, esLeve: esCambioLeve, trozos,
    leer: (id) => (id === PANEL_EN_RELIEVE ? leerMandos(panel(id)) : null),
    // Una que ya estaba empezada se para entre paso y paso (cada uno puede pasar de 100 ms en un móvil)
    alCambiar: (id, leve) => {
      if (leve) return;
      if (porPintar.has(id)) rematar?.();
      // Otro mando del mismo panel (un patch, MIDI): también tiene que verse
      if (soloTrozo.has(id)) dejarSoloLoCambiado(id);
    },
    esperar: esperarCalma,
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
          tomadas.set(id, { deCuando: e.deCuando, leido: e.leido });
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
      descubrirLosDeFuera();
      if (moviendo || !activa()) return;
      subir();
      pintar();
      // Con su textura al día, lo que estaba vivo por no tenerla vuelve al lienzo
      if (!enseñando) colocar();
    }
  });
  let sitioAntes = '';
  /** De cada instantánea que espera a subir: de cuándo es, y lo que se leyó del panel entonces. */
  const tomadas = new Map();
  /** Cómo están los mandos en relieve en la textura de su panel. */
  let mandos = null;
  function ponerMandos(valores) {
    mandos = valores;
    pintor.ponerMandos(valores);
  }

  /** Las instantáneas nuevas, a la tarjeta. Solo en reposo. */
  function subir() {
    for (const [id, lienzoPanel] of porSubir) {
      try {
        pintor.subir(id, lienzoPanel);
        const { deCuando, leido } = tomadas.get(id);
        if (id === PANEL_EN_RELIEVE) ponerMandos(leido);
        inst.yaSeEnsena(id, deCuando);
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

  /** ¿Enseña ahora este panel sus mandos en relieve? Entonces no puede ir vivo encima. */
  const enRelieve = (id) => id === PANEL_EN_RELIEVE && !isMueblePlano() && pintor.tiene(id);
  /** Los que siguen vivos aunque no se miren de cerca: sin textura, o con ella vieja y ya vivos. */
  const sigueVivo = (id) => !pintor.tiene(id) || (vivos.has(id) && !alDia(id) && !enRelieve(id));

  /** ¿Asoma este panel a la ventana? */
  const seVe = (id) => panelesALaVista(geometriaVista().g, vista, [id]).length > 0;

  let porPintarLoVivo = false;
  /** Algo se ha movido solo en ese panel: otro fotograma, si lo que se ve de él es el lienzo. */
  function pintarLoVivo(id) {
    if (porPintarLoVivo || !vista || !activa() || !inst.enSitio(id) || !seVe(id)) return;
    if (vivos.has(id) && !soloTrozo.has(id) && !telon) return;
    porPintarLoVivo = true;
    const siFalta = () => { if (porPintarLoVivo) pintar(); };
    // En marcha ya pinta la navegación: solo si en este fotograma no lo ha hecho
    fotograma(() => { if (moviendo) setTimeout(siFalta, 0); else siFalta(); });
  }

  /** Lo que se mueve solo, encima de la pieza de su panel. */
  function conLoVivo(p) {
    if (!capas?.ids().includes(p.id) || !seVe(p.id)) return [p];
    if (capas.lamina && !pintor.tiene('lamina')) pintor.subir('lamina', capas.lamina);
    for (const tubo of capas.tubos(p.id)) {
      if (!pintor.tiene(tubo.id)) pintor.subir(tubo.id, tubo.el);
      else if (tubo.sucio) pintor.subirTrozo(tubo.id, tubo.el, 0, 0);
      tubo.sucio = false;
    }
    return [p, ...enLaEscena(p, capas.loDe(p.id))];
  }

  function pintar() {
    porPintarLoVivo = false;
    if (!vista || !activa()) return;
    const { g } = geometriaVista();
    const escena = escenaMueble(g, {
      aplanado: getAplanado(),
      velo: veloDeLuz(getLuzEfectiva()),
      teclado: teclado(),
      hay: (id) => pintor.tiene(id) && (FONDOS.includes(id) || SALA.includes(id) || inst.enSitio(id))
    });
    // Las cabeceras fijas, también con la vista en marcha: no pueden esperar a que pare
    if (isMueblePlano() && getCabecerasFijas()) {
      escena.piezas = escena.piezas.flatMap(p => (MATRICES.includes(p.id)
        ? [p, ...franjasEnTextura(p, vista).map(f => ({ ...p, ...f }))] : [p]));
    }
    escena.piezas = escena.piezas.flatMap(conLoVivo);
    pintor.pintar(escena, { ...vista, dpr: globalThis.devicePixelRatio || 1 });
    alPintar(g);
  }

  function poner(id, vivo) {
    const p = panel(id);
    enseñarEntero(id);
    if (vivo) vivos.add(id); else vivos.delete(id);
    if (!vivo) { porPintar.delete(id); descubrir(id); }
    if (enPausa.delete(id)) p?.classList.remove('en-pausa');
    if (p?.classList.contains('en-lienzo') === vivo) p.classList.toggle('en-lienzo', !vivo);
  }

  /** En su sitio y sin pintar: no se ve, pero sus mandos reciben el toque. */
  function preparar(id) {
    const p = panel(id);
    vivos.delete(id);
    enPausa.add(id);
    porPintar.add(id);
    p?.classList.add('en-pausa');
    p?.classList.remove('en-lienzo');
  }

  function dejarSoloLoCambiado(id) {
    const trozo = pintor.tiene(id) && isMueblePlano() ? inst.trozoCambiado(id) : null;
    if (!trozo) { enseñarEntero(id); return; }
    soloTrozo.add(id);
    dejarSoloTrozo(panel(id), trozo);
  }
  function enseñarEntero(id) {
    if (soloTrozo.delete(id)) dejarSoloTrozo(panel(id), null);
  }
  /** La escala cambia: lo vivo, en lo mínimo. */
  const aligerarLoVivo = () => { for (const id of vivos) if (!soloTrozo.has(id)) dejarSoloLoCambiado(id); };

  /**
   * Al desplazar, lo pintado vale y lo vivo va entero. Salvo una matriz con las cabeceras fijas: se
   * mueven por dentro en cada fotograma, y la tarjeta la repintaría cada vez. Las pone el lienzo.
   */
  const aligerarLasMatrices = () => {
    if (getCabecerasFijas()) for (const id of MATRICES) if (vivos.has(id)) dejarSoloLoCambiado(id);
  };

  /** Las bandas de un panel que falten, todas a la vez. */
  function descubrir(id) {
    if (porBandas.delete(id)) destaparPanel(panel(id));
  }
  /** Un panel que se ha ido a su ventana no puede llevarse el recorte. */
  const descubrirLosDeFuera = () => {
    for (const id of [...porBandas]) if (!inst.enSitio(id)) descubrir(id);
    for (const id of [...soloTrozo]) if (!inst.enSitio(id)) enseñarEntero(id);
  };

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
    const resto = enSitio.filter(id => !cerca.includes(id) && sigueVivo(id));
    return [...cerca, ...resto];
  }

  /**
   * Las piezas del mueble en HTML: solo de cerca (nítidas) o mientras faltan sus texturas.
   * Escondidas van con opacidad (main.css), no con visibility: con visibility Chrome tira su capa,
   * y volver a enseñarlas cuesta el doble de teselas (estudio.md del mueble, «El atasco de la vuelta»).
   */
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
   * Si nada de lo que se ve está pintado a esta escala (ha habido un zoom), lo que
   * falta solo se prepara, y lo nítido llega luego, por bandas.
   */
  function colocar({ seguir = false } = {}) {
    if (!activa() || moviendo) return;
    const mio = ++turno;
    const t0 = ahora();
    olvidarLoNitido();
    // Lo que quedaba por descubrir fuera de la ventana: nadie va a seguir
    for (const id of [...porBandas]) if (vivos.has(id) && !porPintar.has(id)) descubrir(id);
    const quieren = tocanVivos();
    const cerca = deCerca();
    for (const id of PANELES) {
      if (!inst.enSitio(id) || quieren.includes(id)) continue;
      // El que se ha salido de la ventana se queda en pausa: al volver, ya está pintado
      if (enPausa.has(id) && !porPintar.has(id)) continue;
      poner(id, false);
    }
    // Lo que solo estaba en pausa ya está pintado: todo a la vez
    const vuelven = quieren.filter(id => enPausa.has(id) && !porPintar.has(id));
    for (const id of vuelven) { descubrir(id); poner(id, true); }
    const faltan = quieren.filter(id => !vivos.has(id) || porPintar.has(id) || panel(id)?.classList.contains('en-lienzo'));
    // Solo puede esperar lo que el lienzo ya enseña bien
    const esperan = cerca && fondosListos && !vuelven.length ? faltan.filter(alDia) : [];
    const acabar = ({ fuera = [], ...mas } = {}) => {
      enseñando = false;
      olvidarLoNitido();
      porPintar.clear();
      ponerPiezas(cerca || !fondosListos);
      if (faltan.length) avisar('vivo', { paneles: faltan.length, ms: ahora() - t0, ...mas });
      // Lo que queda fuera de la ventana, también poco a poco
      porTandas(turno, fuera, () => { if (seguir) inst.continuar(); });
    };
    // Con algún panel aún en el lienzo, las piezas lo taparían
    if (faltan.length && fondosListos) ponerPiezas(false);
    if (!faltan.length) { acabar(); return; }
    enseñando = true;
    /** Uno por fotograma, y al final. Con un dedo apoyado puede que empiece otro gesto: lo que falta, al levantarlo. */
    const deUnoEnUno = (ids, hacer, alFinal) => {
      let i = 0;
      const siguiente = () => {
        if (mio !== turno) return;
        if (aplazarPorDedos(siguiente)) return;
        hacer(ids[i++]);
        fotograma(i < ids.length ? siguiente : () => { if (mio === turno) alFinal(); });
      };
      siguiente();
    };
    const ensenar = (id) => { porPintar.delete(id); descubrir(id); poner(id, true); };
    if (esperan.length) rematar = () => { turno++; for (const id of faltan) ensenar(id); acabar(); };
    deUnoEnUno(faltan, (id) => (esperan.includes(id) ? preparar(id) : ensenar(id)), () => {
      if (!esperan.length) { acabar(); return; }
      destapar = () => {
        if (mio !== turno || !destapar) return;
        if (punteros.size) { enEspera.push(destapar); return; }
        clearTimeout(nitido);
        destapar = null;
        // Uno vivo porque su textura es vieja: el telón lo taparía con lo de antes
        if (vivos.size) deUnoEnUno(esperan, ensenar, acabar);
        else subirTelon(mio, esperan, acabar);
      };
      nitido = setTimeout(() => destapar?.(), Math.max(0, ultimaInteraccion + NITIDO_MS - ahora()));
    });
  }

  /** Con el lienzo encima, se descubren las bandas que se ven y las piezas del mueble; luego se quita. */
  function subirTelon(mio, ids, alFinal) {
    telon = true;
    outer.classList.add('con-telon');
    const { huecos } = geometriaVista().g;
    const bandas = ids.flatMap(id => {
      const lado = panel(id).offsetHeight || huecos[id].alto;
      return bandasDePanel(huecos[id], vista, lado).map(b => ({ ...b, id, entero: b.desde < 0.01 && b.hasta > lado - 0.01 }));
    });
    for (const id of ids) {
      porBandas.add(id);
      recortarPanel(panel(id), { desde: 0, hasta: 0 });
      poner(id, true);
    }
    const cola = bandas.filter(b => b.seVe).map(b => () => descubrirHasta(b));
    cola.push(() => ponerPiezas(true));
    const fuera = bandas.filter(b => !b.seVe).map(b => () => descubrirHasta(b));
    fotograma(() => porTandas(mio, cola, (cuentas) => alFinal({ ...cuentas, fuera })));
  }

  function descubrirHasta(banda) {
    // Entero ya, o en su ventana
    if (!porBandas.has(banda.id)) return;
    recortarPanel(panel(banda.id), banda);
    if (banda.entero) descubrir(banda.id);
  }

  /**
   * Con un dedo puesto, o recién levantado (la ventana del doble toque), no se manda nada a la
   * tarjeta: si es un doble toque, la vista va a alejarse, y lo mandado (la última tanda son las
   * piezas del mueble, 50 a 80 teselas en su móvil) la dejaría atascada al arrancar. Lo deja para
   * luego y dice que sí; lo de otro turno ya no sigue.
   */
  function aplazarPorDedos(seguir) {
    if (punteros.size) { enEspera.push(seguir); return true; }
    const falta = ultimoToque + DOBLE_TOQUE_MS - ahora();
    if (falta > 0) { setTimeout(seguir, falta); return true; }
    return false;
  }

  /** Hace lo de la cola, de poco en poco: no manda más hasta que la tarjeta acaba con lo anterior. */
  function porTandas(mio, cola, alFinal) {
    const ritmo = crearRitmo({ holgada: TANDA_HOLGADA_MS, larga: TANDA_LARGA_MS });
    const cuentas = { tandas: 0, mayor: 0 };
    const siguiente = () => {
      if (mio !== turno) return;
      if (aplazarPorDedos(siguiente)) return;
      if (!cola.length) { alFinal(cuentas); return; }
      const t = ahora();
      for (const hacer of cola.splice(0, ritmo.cuantas)) hacer();
      let pasada = null;
      const mirar = () => {
        if (mio !== turno) return;
        // La marca se pone un fotograma después: con esto ya mandado a la tarjeta
        pasada ??= pintor.marcar();
        if (!pasada()) { fotograma(mirar); return; }
        const ms = ahora() - t;
        cuentas.tandas++;
        cuentas.mayor = Math.max(cuentas.mayor, ms);
        ritmo.anotar(ms);
        siguiente();
      };
      fotograma(() => fotograma(mirar));
    };
    siguiente();
  }

  function olvidarLoNitido() {
    clearTimeout(nitido);
    clearTimeout(rematarTras);
    destapar = null;
    rematar = null;
    if (!telon) return;
    telon = false;
    outer.classList.remove('con-telon');
  }

  const fotograma = (f) => (doc.defaultView?.requestAnimationFrame
    ? doc.defaultView.requestAnimationFrame(f) : setTimeout(f, 16));

  /** @param {boolean} [soloDesplaza] la escala y el aplanado siguen siendo los de cuando estaba parada */
  function empezar(soloDesplaza = false) {
    if (moviendo) return;
    moviendo = true;
    enseñando = false;
    turno++;
    olvidarLoNitido();
    // Lo vivo, fuera: se queda solo lo que no tiene su textura al día
    for (const id of PANELES) {
      if (!inst.enSitio(id)) continue;
      const seQueda = sigueVivo(id);
      if (soloDesplaza && !seQueda && (vivos.has(id) || enPausa.has(id))) pausar(id);
      else poner(id, seQueda);
    }
    escalaEnPausa = escalaDe(vista);
    if (!soloDesplaza) aligerarLoVivo();
    else aligerarLasMatrices();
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
    for (const id of [...soloTrozo]) enseñarEntero(id);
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
    olvidarLoNitido();
    porPintar.clear();
    for (const id of [...porBandas]) descubrir(id);
    for (const id of [...soloTrozo]) enseñarEntero(id);
    reanudarLoParado();
    porSubir.clear();
    for (const id of PANELES) if (inst.enSitio(id)) panel(id)?.classList.remove('en-lienzo');
    for (const id of [...enPausa]) panel(id)?.classList.remove('en-pausa');
    enPausa.clear();
    vivos.clear();
    ponerPiezas(true);
    setPuntoDeVista(null);
    outer.classList.remove('con-hibrida');
  }

  // ── Dedos y ratón: con alguno puesto no se da la vista por parada ──
  const abajo = (ev) => { punteros.add(ev.pointerId); ultimaInteraccion = ahora(); clearTimeout(rematarTras); };
  const arriba = (ev) => {
    ultimaInteraccion = ahora();
    if (!punteros.delete(ev.pointerId) || punteros.size) return;
    ultimoToque = ahora();
    if (moviendo) { esperarReposo(); return; }
    // Un toque: va a usar un mando, y lo que se le encienda tiene que verse. Pero puede ser el
    // primero de un doble toque, que aleja: rematar entonces es pintar de golpe, a la escala de
    // cerca, los paneles y las piezas del mueble (en su móvil, 50 a 150 teselas, medio segundo de
    // tarjeta), y la vuelta arranca atascada detrás (estudio.md del mueble, «El atasco de la
    // vuelta»). Se remata pasada la ventana del doble toque, si no ha vuelto un dedo; un gesto lo
    // quita (olvidarLoNitido)
    clearTimeout(rematarTras);
    if (rematar) rematarTras = setTimeout(() => { if (!punteros.size && !moviendo) rematar?.(); }, DOBLE_TOQUE_MS);
    reanudarLoParado();
    inst.continuar();
  };
  const ventana = doc.defaultView;
  ventana.addEventListener('pointerdown', abajo, true);
  ventana.addEventListener('pointerup', arriba, true);
  ventana.addEventListener('pointercancel', arriba, true);
  // Un dedo cuyo final se perdió (cambio de aplicación) no puede dejarla sin parar nunca
  const alOcultar = () => { if (doc.hidden) { punteros.clear(); if (moviendo) esperarReposo(); else reanudarLoParado(); } };
  doc.addEventListener('visibilitychange', alOcultar);

  /** La sala, que solo está en el lienzo: en cuanto llega cada imagen. */
  async function cargarSala() {
    for (const id of SALA) {
      const img = await cargarFondo(fondos[id]);
      while (moviendo) await new Promise(r => setTimeout(r, REPOSO_MS));
      if (pintor.perdido) return;
      const c = doc.createElement('canvas');
      c.width = img.naturalWidth || 1;
      c.height = img.naturalHeight || 1;
      c.getContext('2d').drawImage(img, 0, 0);
      pintor.subir(id, c, { mosaico: MOSAICOS.includes(id) });
      c.width = 0;
    }
    if (!moviendo) pintar();
  }

  /** Las imágenes de la sala y los SVG del mueble, a píxeles y a la tarjeta, una vez y de uno en uno. */
  async function cargarFondos() {
    fondosListos = fondosAcabados = false;
    // Sin ella se ve todo lo demás, con el fondo negro
    await cargarSala().catch(err => log.error(`No se pudo preparar la sala: ${err?.message || err}`));
    if (pintor.perdido) return;
    try {
      for (const id of FONDOS) {
        while (moviendo) await new Promise(r => setTimeout(r, REPOSO_MS));
        const img = await cargarFondo(fondos[id]);
        const pieza = geometriaVista({ aplanado: 0 }).g.piezas[id === 'armario-plano' ? 'armario' : id];
        while (moviendo) await new Promise(r => setTimeout(r, REPOSO_MS));
        if (pintor.perdido) return;
        const k = Math.min(ESCALA_FONDO[id] || 1, pintor.maxTextura / pieza.ancho);
        const c = doc.createElement('canvas');
        c.width = Math.max(1, Math.round(pieza.ancho * k));
        c.height = Math.max(1, Math.round(pieza.alto * k));
        const cx = c.getContext('2d');
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(img, 0, 0, c.width, c.height);
        pintor.subir(id, c);
        c.width = 0;
      }
      fondosListos = fondosAcabados = true;
    } catch (err) {
      // Sin sus texturas, las piezas se quedan en HTML: se ve igual, va peor
      fondosAcabados = true;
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
      setPuntoDeVista(miraDeLaVista(v));
      const firma = `${v.s} ${v.x} ${v.y} ${v.w} ${v.h} ${getAplanado()}`;
      if (firma !== pintadaAntes) {
        pintadaAntes = firma;
        ultimaInteraccion = ahora();
        empezar(!!antes && antes.s === v.s && getAplanado() === aplanadoAntes);
        // Ha entrado otro dedo y cambia la escala: lo guardado ya no vale
        if (escalaDe(v) !== escalaEnPausa) {
          escalaEnPausa = escalaDe(v);
          for (const id of [...enPausa]) poner(id, false);
          aligerarLoVivo();
        }
        // Deja de estar plano con su panel aún vivo (un mando recién tocado): a su textura
        if (vivos.has(PANEL_EN_RELIEVE) && enRelieve(PANEL_EN_RELIEVE)) poner(PANEL_EN_RELIEVE, false);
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
        // Con los paneles ya montados, que al arrancar todavía no lo están
        setTimeout(() => {
          if (!activa()) return;
          Promise.resolve(capas?.preparar(PANELES_ARMARIO)).then(() => { capasAcabadas = true; });
        }, 0);
        if (!moviendo) {
          inst.reanudar();
          // Una foto que acabó con la vista ya en otro modo sigue esperando a subir. Si al volver la
          // vista está donde estaba, no habrá una parada que la suba
          subir();
          pintar();
          colocar({ seguir: true });
        }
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
    /** Una tecla del teclado ha bajado o ha subido: otro fotograma, si es el lienzo lo que se ve de él. */
    pintarTeclado() {
      if (!activa() || !vista || porPintarLoVivo || !(inner.classList.contains('solo-lienzo') || telon)) return;
      porPintarLoVivo = true;
      fotograma(() => { if (porPintarLoVivo) pintar(); });
    },
    escuchar(que, f) { oyentes[que].add(f); return () => oyentes[que].delete(f); },
    info: () => pintor.info?.() || '',
    /**
     * Lo que lleva cargado la escena, para la pantalla de carga (ui/pantallaCarga.js). Entera: con todo
     * en la tarjeta, al día y colocado; lo que haya fallado sin remedio ya no se espera.
     */
    carga() {
      const aqui = PANELES.filter(inst.enSitio);
      const perdida = (id) => inst.estado.get(id).fallos > REINTENTOS;
      const hechas = [...SALA, ...FONDOS].filter(pintor.tiene).length
        + aqui.filter(id => pintor.tiene(id) || inst.estado.get(id).imagen || perdida(id)).length * PESO_FOTO + (capasAcabadas ? 1 : 0);
      return {
        hechas, total: SALA.length + FONDOS.length + aqui.length * PESO_FOTO + 1,
        entera: fondosAcabados && capasAcabadas && !moviendo && !enseñando && !porPintarLoVivo && aqui.every(id => alDia(id) || perdida(id))
      };
    },
    /** Cuando la tarjeta acaba con lo que tiene mandado. */
    async tarjetaAlDia() {
      const pasada = pintor.marcar();
      while (!pasada()) await new Promise(r => setTimeout(r, 10));
    },
    /** Con la vista en marcha, los paneles que van vivos y enteros (para el contador). */
    vivosEnMarcha: () => (moviendo ? [...vivos].filter(id => !soloTrozo.has(id)) : []),
    /** Para el contador y las pruebas. */
    estado: () => ({
      activa: activa(), moviendo, enseñando, fondosListos,
      vivos: [...vivos], enPausa: [...enPausa], porPintar: [...porPintar], telon, texturas: PANELES.filter(id => pintor.tiene(id)).length,
      alDia: PANELES.filter(alDia).length, punteros: punteros.size,
      haciendose: PANELES.filter(id => inst.estado.get(id).haciendose || porSubir.has(id))
    }),
    destruir() {
      clearTimeout(reposo);
      soltar();
      inst.destruir();
      capas?.destruir();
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
