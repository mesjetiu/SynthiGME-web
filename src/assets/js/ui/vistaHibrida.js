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
 * todas las que se ven, se quita el telón.
 *
 * Lo que se toca no espera a eso (estudio.md del mueble, «El mando tocado justo después del zoom»).
 * El mando que se enciende, o lo que cambie en un panel preparado, se enseña vivo en el acto, pero
 * solo su rectángulo: una o dos teselas, y no el panel entero y las piezas de golpe (en un móvil,
 * más de un segundo de tarjeta sin que se vea nada). Lo demás sigue por bandas, cuando se deja de
 * tocar. Con el telón puesto, que taparía lo que se está moviendo, se aparta mientras tanto.
 *
 * Y el dedo no espera a que la vista se dé por parada: en cuanto deja de cambiar, el panel en el
 * que cae se prepara ahí mismo y se mira qué mando hay debajo (con `en-lienzo` el toque se queda
 * en el panel). Antes ese toque se perdía.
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
import { miraDeLaVista, veloDeLuz, PANELES_ARMARIO, PANELES_PUPITRE, PANELES_REGLETA } from '../utils/muebleGeometry.js';
import { PANELES, FONDOS, SALA, MOSAICOS, escenaMueble, panelesALaVista } from '../utils/escenaMueble.js';
import panel7Blueprint from '../panelBlueprints/panel7.blueprint.js';
import { PANEL_EN_RELIEVE, leerMandos, mandosConTrozo, seMueveEnRelieve } from '../utils/relievePanel7.js';
import { bandasDePanel, crearRitmo, dejarSoloTrozo, destaparPanel, recortarPanel } from '../utils/bandasPanel.js';
import { avisarAlEncender, elementoDeMando, esDelMando, hayMandoEncendido, ponerOido } from '../utils/mandosAlTacto.js';
import { crearPintorMueble, PIEL_ASA } from './pintorMueble.js';
import { getCabecerasFijas, cabecerasEnTextura } from './cabecerasMatriz.js';
import { crearInstantaneas, INTERVALO_MIN_MS, REINTENTOS } from './instantaneasPaneles.js';
import { crearCapasVivas, enLaEscena } from './capasVivas.js';
import { crearMandosQueGiran } from './mandosQueGiran.js';
import { luces } from '../utils/corriente.js';
import { aplicarVelos } from './velosPaneles.js';
import { crearFotografo } from '../utils/instantaneaPanel.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('VistaHibrida');

/** Sin que la vista cambie y sin dedos, cuánto se espera para darla por parada. */
export const REPOSO_MS = 220;
/** Tras cambiar la escala, cuánto se espera sin tocar nada para pintar lo nítido. */
export const NITIDO_MS = 700;
/**
 * La ventana del doble toque (DOUBLE_TAP_DELAY de setupPanelDoubleTapZoom, en viewportNavigation.js):
 * tras un toque que puede ser el primero de un doble toque no se manda nada a la tarjeta hasta que pasa.
 */
export const DOBLE_TOQUE_MS = 300;
/** Sin que la vista cambie, cuánto hace falta para que un dedo que cae sea ya para lo que tiene debajo. */
export const QUIETA_MS = 40;
/** Con un mando encendido lo nítido espera: cada cuánto se mira si sigue encendido. */
export const MANDO_MS = 250;
/** Lo que se enseña de más alrededor de un mando que se toca (px del panel): su sombra. */
export const MARGEN_MANDO_PX = 10;
/** Cuántas veces espera lo nítido a que el trozo tocado tenga su textura al día (cada TROZO_MS × 2). */
const ESPERAS_TROZO = 8;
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
 * La de las primeras, con la pantalla de carga delante: hacerlas es casi toda la espera, y así son menos
 * píxeles. En la vista general, que es lo que se ve entonces, un panel ocupa menos que esto. Las buenas,
 * después y en reposo (REVISION-PRIMERA-VISITA-2026-12.md).
 */
export const ESCALA_BORRADOR = 1;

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
/** El relieve del panel 7 en la vista plana, mientras llega su foto con las asas: se dibuja, pero no sobresale. */
const SIN_ALZADO = 1e-6;
/** Cada cuánto se mira si hay un rato libre para las chapas de los mandos (ms). */
const RATO_MS = 500;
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
 * @param {() => boolean} [o.enSuPostura] false si aún queda algo aplazado: lo que hay bajo un dedo no es lo que se ve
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
  outer, inner, fondos, alParar = () => {}, enSuPostura = () => true, alPintar = () => {}, alCambiar = () => {}, teclado = () => ({}),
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
  let ultimoCambio = -Infinity;        // cuándo cambió la vista por última vez
  const vivos = new Set();             // paneles que se están pintando en HTML
  const enPausa = new Set();           // escondidos mientras se desplaza, con lo pintado guardado
  let escalaEnPausa = '';              // para qué escala (y aplanado) vale eso
  const porPintar = new Set();         // de esos, los que la tarjeta aún no ha pintado a esta escala
  let nitido = 0;                      // el reloj de lo nítido
  let destapar = null;                 // lo que hará; null si no hay nada esperando
  let rematar = null;                  // enseñarlo todo ya, sin bandas
  let ultimoToque = -Infinity;         // cuándo se levantó el último dedo
  let telon = false;
  const porBandas = new Map();         // los que aún tienen alguna banda sin descubrir, y qué trozo llevan descubierto
  /** El telón, apartado para un mando que se toca: su panel, el mando (`el`), los demás paneles, escondidos, y si el mueble estaba ya en HTML. */
  let apartado = null;
  const soloTrozo = new Set();         // los que en este zoom van vivos, pero solo lo que ha cambiado
  /** Los preparados que enseñan vivo solo un trozo: el mando que se toca (`el`) y lo que haya cambiado. */
  const alToque = new Map();
  const oidos = new Set();             // los preparados antes de parar, porque les cayó un dedo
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
      // Un trozo con asas en una foto sin ellas, o al revés, deja la mitad mal: la entera
      if (id === PANEL_EN_RELIEVE && sinAsas() !== mandosAparte()) return null;
      if (moviendo || punteros.size || porSubir.has(id)) return Infinity;
      // Su foto nueva está hecha y aún no se ha apuntado para subir: el trozo sería a otra resolución
      if (tomadas.get(id)?.deCuando !== e.deCuando) return Infinity;
      // Una aguja, cuando se asienta: si no para, como siempre (`cuando`)
      if (e.leve) return Math.max(0, Math.max(ultimaInteraccion, e.cambioLeve) + QUIETO_MS - ahora());
      // De cerca se ve el panel vivo: hasta que el cambio acabe no hay prisa
      const listo = Math.max(ultimaInteraccion + TROZO_MS, vivos.has(id) ? e.cambio + TROZO_MS : e.parcheado + INTERVALO_MIN_MS);
      return Math.max(0, listo - ahora());
    },
    // Inclinado, un trozo del panel no es un rectángulo de la pantalla: se mide sin su postura. Ahí
    // nunca está pintado (pintor.tiene), así que no se ve ni cuesta
    dePlano: (id, hacer) => {
      if (isMueblePlano() || PANELES_ARMARIO.includes(id)) return hacer();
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
      else girando?.puesta(id, leido, trozo);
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
      // El trozo que se tocaba ya lo enseña la textura: el panel vuelve a oír entero
      if (alToque.has(id) && !punteros.size && alDia(id)) esconderTrozo(id);
      // Si estaba vivo solo por tener la textura vieja, vuelve al lienzo
      if (!enseñando && vivos.has(id) && !tocanVivos().includes(id)) colocar();
    }
  };

  const foto = fotografo || crearFotografo({ doc });
  const capas = foto.fotografiarLamina ? crearCapasVivas({
    panel, fotografo: foto, doc, alCambiar: pintarLoVivo, alFallar: () => inst.rehacerTodas()
  }) : null;
  const girando = capas && crearMandosQueGiran({
    panel, fotografo: foto, doc, escala: ESCALA_TEXTURA, alGirar: pintarLoVivo,
    deLejos: (id) => activa() && inst.enSitio(id) && pintor.tiene(id) && !vivos.has(id),
    rehacer: (id, mandos) => inst.rehacerEsos(id, mandos),
    // Con el dedo puesto la tanda está parada: no hay a quién retrasar, y lo que se toca va seguido
    enTanda: () => inst.enTanda() && !moviendo && !punteros.size,
    chapas: {
      // Con la página ya abierta, las fotos hechas y nada girando: no corre prisa
      async ratoLibre() {
        while (activa()) {
          await esperarCalma();
          if (doc.defaultView?.synthEscenaLista && !girando.cuantos().fuera && ![...inst.estado.values()].some(e => e.haciendose || e.borrador || (e.sucio && !e.leve))) return true;
          // Sin tener esperando a nadie más: en los tests, que no acabarían
          await new Promise(r => setTimeout(r, RATO_MS).unref?.());
        }
        return false;
      },
      fotografiar: (id, quitar) => foto.fotografiar(panel(id), ESCALA_TEXTURA, { limpiar: (clon) => { inst.limpiar(clon); quitar(clon); }, paraTextura: true, esperar: esperarCalma }),
      subir: (nombre, lienzo) => pintor.subir(nombre, lienzo, { reducir: false }),
      tiene: (nombre) => pintor.tiene(nombre),
      olvidar: (id, mando) => inst.olvidar(id, mando)
    }
  });
  /** Lo que se pinta encima de la foto: lo que luce o se mueve solo, y los mandos mientras giran. */
  const encima = capas && {
    esSuyo: (m) => capas.esSuyo(m) || girando.esSuyo(m),
    cambio: (id, cambios) => { capas.cambio(id, cambios); girando.cambio(id, cambios); },
    limpiar: (clon) => { capas.limpiar(clon); girando.limpiar(clon); }
  };

  /** Los faders y las perillas del panel 7 se mueven en su relieve, sin rehacer la foto. Plano no hay relieve. */
  const mandosAparte = () => !!pintor.conRelieve && !isMueblePlano();
  let fotoSinAsas = false;             // la última que se ha empezado: sin ella, un fader sí pide foto
  /** Lo que no va en la foto: eso, y los del panel 7. */
  const aparte = encima && {
    esSuyo: (m) => encima.esSuyo(m) || (fotoSinAsas && mandosAparte() && !!m.target.parentElement?.closest(`#${PANEL_EN_RELIEVE}`) && seMueveEnRelieve(m)),
    limpiar(clon) {
      encima.limpiar(clon);
      if (clon.id === PANEL_EN_RELIEVE && mandosAparte()) for (const s of clon.querySelectorAll('.output-channel__slider')) s.style.visibility = 'hidden';
    },
    cambio(id, mutaciones) {
      if (id !== PANEL_EN_RELIEVE) { encima.cambio(id, mutaciones); return; }
      const suyas = mutaciones.filter(m => encima.esSuyo(m));
      if (suyas.length) encima.cambio(id, suyas);
      if (suyas.length === mutaciones.length) return;
      mandosMovidos = true;
      pintarLoVivo(id);
    }
  };

  const inst = crearInstantaneas({
    ids: PANELES, inner, activo: activa, escala: ESCALA_TEXTURA, fotografo: foto, doc, aparte,
    paraTextura: true, esLeve: esCambioLeve, trozos,
    leer: (id) => {
      if (id !== PANEL_EN_RELIEVE) return girando?.leer(id) ?? null;
      fotoSinAsas = !!aparte && mandosAparte();
      return leerMandos(panel(id), undefined, { asasAparte: fotoSinAsas });
    },
    // Una que ya estaba empezada se para entre paso y paso (cada uno puede pasar de 100 ms en un móvil)
    alCambiar: (id, leve, donde) => {
      girando?.tocado(id, donde);
      if (leve) return;
      // En un panel preparado: solo lo que ha cambiado, y ya. Si no se sabe qué es, todo de una vez
      if (porPintar.has(id) && !enseñarTrozo(id)) rematar?.();
      // Otro mando del mismo panel (un patch, MIDI): también tiene que verse
      if (soloTrozo.has(id)) dejarSoloLoCambiado(id);
    },
    esperar: esperarCalma,
    borrador: {
      escala: ESCALA_BORRADOR,
      vale: () => !doc.defaultView?.synthEscenaLista,
      cuando: () => (moviendo || punteros.size || !doc.defaultView?.synthEscenaLista ? Infinity : Math.max(0, ultimaInteraccion + QUIETO_MS - ahora()))
    },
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
  /** Alguno se ha movido desde lo último que se pintó. */
  let mandosMovidos = false;
  /** ¿Le faltan las asas de los faders a la foto que está en la tarjeta? Las pone el relieve. */
  const sinAsas = () => !!mandos?.asa?.some(a => a.aparte);
  let asasPedidas = false;
  /** Plano no hay relieve que las ponga: a la foto. Mientras llega, el relieve sigue, sin alzado. */
  function pedirAsas() {
    if (asasPedidas || !isMueblePlano() || !sinAsas()) return;
    asasPedidas = true;
    inst.rehacerEsos(PANEL_EN_RELIEVE);
  }
  function ponerMandos(valores) {
    mandos = valores;
    asasPedidas = false;
    pintor.ponerMandos(valores);
    mandosMovidos = mandosAparte();
  }

  /** Las instantáneas nuevas, a la tarjeta. Solo en reposo. */
  function subir() {
    for (const [id, lienzoPanel] of porSubir) {
      try {
        pintor.subir(id, lienzoPanel);
        const { deCuando, leido } = tomadas.get(id);
        if (id === PANEL_EN_RELIEVE) ponerMandos(leido); else girando?.puesta(id, leido);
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

  const alEncenderLinea = (ev) => pintarLoVivo(ev.detail?.panel);

  let porPintarLoVivo = false;
  /** Algo se ha movido solo en ese panel: otro fotograma, si lo que se ve de él es el lienzo. */
  function pintarLoVivo(id) {
    if (porPintarLoVivo || !vista || !activa() || !inst.enSitio(id) || !seVe(id)) return;
    if (vivos.has(id) && !soloTrozo.has(id) && !alToque.has(id) && !telon) return;
    porPintarLoVivo = true;
    const siFalta = () => { if (porPintarLoVivo) pintar(); };
    // En marcha ya pinta la navegación: solo si en este fotograma no lo ha hecho
    fotograma(() => { if (moviendo) setTimeout(siFalta, 0); else siFalta(); });
  }

  /** Lo que se mueve solo, encima de la pieza de su panel. */
  function conLoVivo(p) {
    const queGiran = girando?.loDe(p.id) || [];
    if (!(queGiran.length || capas?.ids().includes(p.id)) || !seVe(p.id)) return [p];
    if (capas.lamina && !pintor.tiene('lamina')) pintor.subir('lamina', capas.lamina);
    for (const tubo of capas.tubos(p.id)) {
      if (!pintor.tiene(tubo.id)) pintor.subir(tubo.id, tubo.el);
      else if (tubo.sucio) pintor.subirTrozo(tubo.id, tubo.el, 0, 0);
      tubo.sucio = false;
    }
    return [p, ...enLaEscena(p, [...queGiran, ...capas.loDe(p.id)])];
  }

  function pintar() {
    porPintarLoVivo = false;
    if (!vista || !activa()) return;
    if (mandosMovidos) {
      mandosMovidos = false;
      pintor.moverMandos(leerMandos(panel(PANEL_EN_RELIEVE)));
    }
    pedirAsas();
    const { g } = geometriaVista();
    const escena = escenaMueble(g, {
      aplanado: getAplanado(),
      velo: veloDeLuz(getLuzEfectiva()),
      luces: luces(),
      teclado: teclado(),
      hay: (id) => pintor.tiene(id) && (FONDOS.includes(id) || SALA.includes(id) || inst.enSitio(id))
    });
    // Las cabeceras fijas, y la fila y la columna encendidas, también con la vista en marcha: no pueden esperar a que pare
    escena.piezas = escena.piezas.flatMap(p => (MATRICES.includes(p.id)
      ? [p, ...cabecerasEnTextura(p, vista, isMueblePlano()).map(f => ({ ...p, ...f }))] : [p]));
    if (isMueblePlano() && sinAsas()) for (const p of escena.piezas) if (p.id === PANEL_EN_RELIEVE) p.relieve = SIN_ALZADO;
    girando?.componer(pintor, seVe);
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
    if (alToque.delete(id)) dejarSoloTrozo(p, null);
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
    const recortado = [soloTrozo.delete(id), alToque.delete(id)].some(Boolean);
    if (recortado || panel(id)?.style?.clipPath) dejarSoloTrozo(panel(id), null);
  }

  /** El rectángulo de algo de un panel, en px del panel (como los de inst.trozoCambiado). */
  function cajaEnPanel(id, el, margen = 0) {
    const de = panel(id).getBoundingClientRect();
    const k = panel(id).offsetWidth / de.width;
    const c = el.getBoundingClientRect();
    if (!(k > 0 && Number.isFinite(k)) || !(c.width || c.height)) return null;
    return { x: (c.left - de.left) * k - margen, y: (c.top - de.top) * k - margen, ancho: c.width * k + 2 * margen, alto: c.height * k + 2 * margen };
  }
  const elQueCubre = (a, b) => {
    const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
    return { x, y, ancho: Math.max(a.x + a.ancho, b.x + b.ancho) - x, alto: Math.max(a.y + a.alto, b.y + b.alto) - y };
  };

  /**
   * Un panel preparado enseña vivo, ya, solo un rectángulo: el del mando que se toca (`el`) y lo que
   * haya cambiado desde su textura. Lo demás lo sigue enseñando el lienzo, y llega luego, por bandas.
   * Fuera del rectángulo el panel no recibe los toques: de eso se ocupa `oir`.
   * @returns {boolean} false si no se puede (no está preparado, o no se sabe qué ha cambiado)
   */
  function enseñarTrozo(id, el = alToque.get(id)?.el || null) {
    if (!pintor.tiene(id) || !isMueblePlano() || !inst.enSitio(id)) return false;
    // Bajo el telón no se vería, tenga o no descubiertas ya sus bandas: para luego
    const conTelon = telon && porPintar.has(id) && !alToque.has(id);
    if (conTelon && apartarTelon(id, el)) return true;
    if (conTelon) dejarLasBandas();
    const puesto = ponerTrozo(id, el);
    if (conTelon) colocar();
    return puesto;
  }
  /** El rectángulo del mando que se toca y de lo que ha cambiado desde la textura; null si no se sabe dónde ha sido. */
  function loQueSeToca(id, el) {
    const cambio = inst.trozoCambiado(id);
    if (!cambio && inst.estado.get(id).cambiado.size) return null;
    const cajas = [el && cajaEnPanel(id, el, MARGEN_MANDO_PX), cambio].filter(Boolean);
    return cajas.length ? cajas.reduce(elQueCubre) : null;
  }
  /** Una perilla, girada, ocupa otro cuadrado: el trozo solo crece, o se cambiaría el recorte en cada fotograma. */
  const sinEncoger = (trozo, antes) => (trozo && antes ? elQueCubre(antes, trozo) : trozo);
  function ponerTrozo(id, el) {
    if (!porPintar.has(id) || !(enPausa.has(id) || alToque.has(id))) return false;
    const antes = alToque.get(id);
    const trozo = sinEncoger(loQueSeToca(id, el), antes?.el === el && antes.trozo);
    if (!trozo) return false;
    const p = panel(id);
    const firma = [trozo.x, trozo.y, trozo.ancho, trozo.alto].map(v => v.toFixed(1)).join();
    if (antes?.firma !== firma) dejarSoloTrozo(p, trozo);
    alToque.set(id, { el, firma, trozo });
    vivos.add(id);
    if (enPausa.delete(id)) p.classList.remove('en-pausa');
    return true;
  }

  /** El trozo que se tocaba ya no hace falta vivo: el panel, preparado como estaba. */
  function esconderTrozo(id) {
    if (!alToque.has(id)) return;
    preparar(id);
  }

  /** Las bandas a medias, para luego: los paneles, preparados otra vez, y el telón, fuera. */
  function dejarLasBandas() {
    reponerTelon();
    for (const id of [...porPintar]) { descubrir(id); preparar(id); }
  }

  /**
   * La vista se mueve: lo que se enseñaba o se había preparado por un toque, fuera.
   * @returns {string[]} los que tienen la textura vieja: siguen vivos, y hay que dejarlos en lo cambiado
   */
  function soltarLoTocado() {
    const viejos = [];
    for (const id of [...alToque.keys()]) {
      if (alDia(id)) esconderTrozo(id);
      else { alToque.delete(id); viejos.push(id); }
    }
    return viejos;
  }

  /** ¿Se podría manejar lo que hay a la vista, si estuviera parada? */
  const manejable = () => isMueblePlano() && !isAplanadoEnTransicion() && !!vista && vista.s * geometriaVista().g.panel >= VIVO_MIN_PX;

  /** Lo que hay bajo el dedo en un panel a medio descubrir. Se le quita el recorte y se le vuelve a poner antes de que se pinte. */
  function sinBandas(id, punto) {
    const p = panel(id);
    const visto = porBandas.get(id);
    destaparPanel(p);
    const debajo = punto();
    recortarPanel(p, visto);
    return debajo && p.contains(debajo) ? debajo : null;
  }

  const oidas = new WeakMap();
  /**
   * Lo que hay de verdad bajo un dedo que ha caído donde no se oye (utils/mandosAlTacto.js):
   * - en un panel escondido con `en-lienzo`, con la vista ya quieta aunque no se haya dado por parada:
   *   se prepara ahí mismo;
   * - en un panel a medio descubrir por bandas: se mira como si no las llevara;
   * - en un panel que enseña solo un trozo, fuera de él: si su textura está al día, se esconde el trozo.
   * @returns {Element|null} null si lo que dice el suceso vale
   */
  function oir(ev) {
    if (oidas.has(ev)) return oidas.get(ev);
    const debajo = mirarDebajo(ev);
    oidas.set(ev, debajo);
    return debajo;
  }
  function mirarDebajo(ev) {
    const el = ev.target;
    if (!activa() || !vista || typeof el?.closest !== 'function') return null;
    const punto = () => doc.elementFromPoint?.(ev.clientX, ev.clientY) || null;
    if (el.classList.contains('panel') && PANELES.includes(el.id)) {
      const id = el.id;
      if (el.classList.contains('en-lienzo')) {
        if (!manejable() || ahora() - ultimoCambio < QUIETA_MS || !pintor.tiene(id) || !inst.enSitio(id) || !fondosListos) return null;
        if (!enSuPostura()) {
          // Recolocarlo todo cuesta: con un dedo, al levantarlo si era un toque, y no si va a arrastrar
          if (ev.type === 'pointerdown' && ev.pointerType === 'touch') return null;
          alParar();
        }
        preparar(id);
        if (moviendo) oidos.add(id);
      } else if (telon && porBandas.has(id)) return sinBandas(id, punto);
      // Y si ya oye (el dedo cayó antes, y al levantarse el suceso sigue siendo del panel), lo de debajo
      const debajo = punto();
      return debajo && el.contains(debajo) ? debajo : null;
    }
    if (apartado && !apartado.el?.contains(el)) {
      // Otra cosa: el telón, en su sitio, y a ver qué hay
      reponerTelon();
      const debajo = punto();
      const id = debajo?.closest?.('.panel')?.id;
      return debajo?.id === id && porBandas.has(id) ? sinBandas(id, punto) : debajo;
    }
    if (!alToque.size || el.closest('.panel')) return null;
    // Fuera de su trozo, un panel recortado no recibe nada: ni él
    for (const id of alToque.keys()) {
      const p = panel(id);
      const c = p.getBoundingClientRect();
      if (ev.clientX < c.left || ev.clientX > c.right || ev.clientY < c.top || ev.clientY > c.bottom) continue;
      if (alDia(id)) { esconderTrozo(id); return punto(); }
      // Su textura aún no enseña lo último: el trozo se queda, y se mira debajo sin el recorte
      const recorte = p.style.clipPath;
      p.style.clipPath = '';
      const debajo = punto();
      p.style.clipPath = recorte;
      if (debajo && p.contains(debajo) && debajo !== p) enseñarTrozo(id, debajo);
      return debajo && p.contains(debajo) ? debajo : null;
    }
    return null;
  }
  ponerOido(oir);
  // El mando que se enciende con un toque: su trozo, ya pintado para cuando se agarre
  avisarAlEncender((el) => {
    const id = el?.closest?.('.panel')?.id;
    if (!activa() || !PANELES.includes(id)) return;
    if (!telon) { enseñarTrozo(id, el); return; }
    // Con el telón, primero el halo y el cartelito, que van por encima y no esperan a nada; y para cuando
    // se agarre, el telón ya apartado y el mando a la vista, que si su banda no había salido no oía
    fotograma(() => fotograma(() => { if (telon && activa() && hayMandoEncendido()) enseñarTrozo(id, el); }));
  });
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
    if (apartado && ![apartado.id, ...apartado.otros].every(inst.enSitio)) reponerTelon();
    for (const id of [...porBandas.keys()]) if (!inst.enSitio(id)) descubrir(id);
    for (const id of [...soloTrozo, ...alToque.keys()]) if (!inst.enSitio(id)) enseñarEntero(id);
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
    // Los paneles que sigan vivos, con la luz que hay ahora
    aplicarVelos();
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
    for (const id of [...porBandas.keys()]) if (vivos.has(id) && !porPintar.has(id)) descubrir(id);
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
    // Solo puede esperar lo que el lienzo ya enseña bien, o lo que no enseña bien va vivo en su trozo
    const esperan = cerca && fondosListos && !vuelven.length ? faltan.filter(id => alDia(id) || alToque.has(id)) : [];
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
    const colocarUno = (id) => {
      if (!esperan.includes(id)) ensenar(id);
      // El que enseña el trozo que se está tocando se queda como está
      else if (!alToque.has(id)) preparar(id);
    };
    deUnoEnUno(faltan, colocarUno, () => {
      if (!esperan.length) { acabar(); return; }
      let esperas = 0;
      destapar = () => {
        if (mio !== turno || !destapar) return;
        if (punteros.size) { enEspera.push(destapar); return; }
        clearTimeout(nitido);
        // Lo nítido, cuando se deja de tocar. Con un mando encendido, no: quien lo encendió va a
        // usarlo, y bajo el telón ni lo vería girar ni, si su banda aún no ha salido, lo oiría el mando
        const falta = Math.max(ultimaInteraccion + NITIDO_MS - ahora(), hayMandoEncendido() ? MANDO_MS : 0);
        if (falta > 0) { nitido = setTimeout(() => destapar?.(), falta); return; }
        // El trozo que se tocaba, con su textura al día, ya no hace falta vivo; si aún no lo está,
        // su parche está al caer
        for (const id of [...alToque.keys()]) if (alDia(id)) esconderTrozo(id);
        if (alToque.size && esperas++ < ESPERAS_TROZO) { nitido = setTimeout(() => destapar?.(), TROZO_MS * 2); return; }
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
      descubrirTrozo(id, { desde: 0, hasta: 0 });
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
    descubrirTrozo(banda.id, banda);
    if (banda.entero) descubrir(banda.id);
  }
  function descubrirTrozo(id, { desde, hasta }) {
    porBandas.set(id, { desde, hasta });
    recortarPanel(panel(id), { desde, hasta });
  }

  /**
   * Un mando que se toca (`el`), o algo que cambia, bajo el telón: se aparta el telón, sin tirar lo que
   * lleva pintado. Los demás paneles se esconden con opacidad, que lo conserva, y de este se enseña solo ese
   * rectángulo; las bandas siguen donde estaban cuando se apaga (`porTandas`).
   * @returns {boolean} false si no se puede: no se sabe qué ha cambiado, o ya está apartado para otro panel
   */
  function apartarTelon(id, el) {
    if (apartado && apartado.id !== id) {
      if (!el) return false;
      reponerTelon();
    }
    el ||= apartado?.el || null;
    const caja = sinEncoger(loQueSeToca(id, el), apartado?.el === el && apartado.caja);
    if (!caja) return false;
    // Su banda, si aún no ha salido: solo la suya, y luego vuelven a empezar por arriba
    const visto = porBandas.get(id);
    if (visto && (caja.y < visto.desde - 0.5 || caja.y + caja.alto > visto.hasta + 0.5)) {
      descubrirTrozo(id, { desde: Math.max(0, caja.y), hasta: caja.y + caja.alto });
    }
    dejarSoloTrozo(panel(id), caja);
    if (!apartado) {
      const otros = [...porPintar].filter(otro => otro !== id);
      for (const otro of otros) panel(otro)?.classList.add('en-pausa');
      // El mueble en HTML, que sale lo último, taparía el lienzo: el resto del panel se vería negro
      const mueble = !inner.classList.contains('solo-lienzo');
      if (mueble) inner.classList.add('solo-lienzo');
      outer.classList.remove('con-telon');
      apartado = { id, otros, mueble };
    }
    Object.assign(apartado, { el, caja });
    return true;
  }
  function reponerTelon() {
    if (!apartado) return;
    const { id, otros, mueble } = apartado;
    apartado = null;
    dejarSoloTrozo(panel(id), null);
    for (const otro of otros) panel(otro)?.classList.remove('en-pausa');
    if (!telon) return;
    outer.classList.add('con-telon');
    if (mueble) inner.classList.remove('solo-lienzo');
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
    let esperas = 0;
    const siguiente = () => {
      if (mio !== turno) return;
      if (aplazarPorDedos(siguiente)) return;
      if (apartado) {
        // Se está usando ese mando; y luego, hasta que la textura, que es el telón, lo enseñe como ha quedado
        const enUso = hayMandoEncendido();
        if (enUso || (!alDia(apartado.id) && esperas++ < ESPERAS_TROZO)) { setTimeout(siguiente, enUso ? MANDO_MS : TROZO_MS * 2); return; }
        reponerTelon();
      }
      esperas = 0;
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
    destapar = null;
    rematar = null;
    if (!telon) return;
    telon = false;
    reponerTelon();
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
    const viejos = soltarLoTocado();
    oidos.clear();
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
    // Del que se tocaba solo hay pintado su trozo: entero no puede ir, ni al desplazar
    for (const id of viejos) if (vivos.has(id) && !soloTrozo.has(id)) dejarSoloLoCambiado(id);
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
    oidos.clear();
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
    for (const id of [...porBandas.keys()]) descubrir(id);
    for (const id of [...soloTrozo, ...alToque.keys()]) enseñarEntero(id);
    oidos.clear();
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
  let porPulsar = null;                // lo que había debajo al apretar donde aún no se oía
  const abajo = (ev) => {
    punteros.add(ev.pointerId);
    ultimaInteraccion = ahora();
    porPulsar = null;
    if (!activa()) return;
    const debajo = oir(ev);
    porPulsar = debajo;
    // El mando que se agarra (con el ratón, o con el dedo si ya está encendido): su trozo, vivo ya
    const el = elementoDeMando(debajo || ev.target);
    const id = el?.closest('.panel')?.id;
    if (el && PANELES.includes(id) && esDelMando(ev, el)) enseñarTrozo(id, el);
  };
  const arriba = (ev) => {
    ultimaInteraccion = ahora();
    if (!punteros.delete(ev.pointerId) || punteros.size) return;
    ultimoToque = ahora();
    if (moviendo) { esperarReposo(); return; }
    // Un toque no remata nada: puede ser el primero de un doble toque, que aleja, y pintar de golpe
    // los paneles y las piezas del mueble (en un móvil, 50 a 150 teselas, medio segundo de tarjeta o
    // más) dejaba la vuelta atascada detrás (estudio.md del mueble, «El atasco de la vuelta»). Lo
    // que el toque encienda o cambie se enseña por su cuenta, en su trozo (enseñarTrozo)
    reanudarLoParado();
    inst.continuar();
  };
  /**
   * Un botón se pulsa con el clic, y el navegador se lo da a lo que hay en común entre donde se apretó
   * y donde se soltó: si al apretar su panel aún no oía, al panel, y el botón no se entera. Se le da a él.
   * Si tampoco se pudo mirar al apretar, porque el zoom estaba acabando, se mira ahora.
   */
  const alClic = (ev) => {
    const el = porPulsar || (activa() && PANELES.includes(ev.target?.id) ? oir(ev) : null);
    porPulsar = null;
    if (!el || el === ev.target || !ev.target?.contains?.(el)) return;
    const suelta = doc.elementFromPoint?.(ev.clientX, ev.clientY);
    if (!suelta || !(el.contains(suelta) || suelta.contains(el)) || suelta.contains(ev.target)) return;
    ev.stopPropagation();
    ev.preventDefault();
    // Que se sepa que es de un dedo: en una matriz, el pin es entonces toda su celda (ui/largeMatrix.js)
    const Clic = ventana.PointerEvent || ventana.MouseEvent;
    el.dispatchEvent(new Clic('click', { bubbles: true, cancelable: true, view: ventana, clientX: ev.clientX, clientY: ev.clientY, button: ev.button, pointerId: ev.pointerId, pointerType: ev.pointerType }));
  };
  const ventana = doc.defaultView;
  ventana.addEventListener('pointerdown', abajo, true);
  ventana.addEventListener('click', alClic, true);
  ventana.addEventListener('pointerup', arriba, true);
  ventana.addEventListener('pointercancel', arriba, true);
  // Un dedo cuyo final se perdió (cambio de aplicación) no puede dejarla sin parar nunca
  const alOcultar = () => { if (doc.hidden) { punteros.clear(); if (moviendo) esperarReposo(); else reanudarLoParado(); } };
  doc.addEventListener('visibilitychange', alOcultar);
  doc.addEventListener('synth:luzDeMatriz', alEncenderLinea);
  // Ya se ve la escena: las primeras fotos, ahora a toda su resolución
  const alVerse = () => { ultimaInteraccion = ahora(); inst.continuar(); };
  doc.addEventListener('synth:escenaLista', alVerse, { once: true });

  /** El asa de los faders del panel 7, que se mueve en su relieve y no sale en la foto. */
  async function cargarPiel() {
    const asa = await cargarFondo('./assets/panels/panel7_asa.svg');
    if (pintor.perdido) return;
    const { capWidth, capHeight } = panel7Blueprint.outputChannelUI.fader;
    const c = doc.createElement('canvas');
    c.width = Math.round(capWidth * 4);
    c.height = Math.round(capHeight * 4);
    c.getContext('2d').drawImage(asa, 0, 0, c.width, c.height);
    pintor.subir(PIEL_ASA, c);
    c.width = 0;
  }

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
    // Sin ella, los faders siguen saliendo en la foto
    await cargarPiel().catch(err => log.error(`Los faders del panel 7, en la foto: ${err?.message || err}`));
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
    /** Para medir y comprobar desde fuera (design/coste/mandos_que_giran.mjs) */
    girando, inst,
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
        ultimaInteraccion = ultimoCambio = ahora();
        // Ya en marcha (un dedo cayó con la vista quieta, antes de darla por parada): lo que ese dedo
        // preparó, fuera
        if (moviendo && (alToque.size || oidos.size)) {
          for (const id of soltarLoTocado()) dejarSoloLoCambiado(id);
          for (const id of oidos) if (enPausa.has(id) && porPintar.has(id)) poner(id, false);
          oidos.clear();
        }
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
          Promise.resolve(capas?.preparar([...PANELES_ARMARIO, ...PANELES_REGLETA])).then(() => { capasAcabadas = true; return girando?.preparar(PANELES_ARMARIO); });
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
      const conFoto = aqui.filter(id => pintor.tiene(id) || inst.estado.get(id).imagen);
      const perdidas = aqui.filter(id => !conFoto.includes(id) && perdida(id));
      const fondosHechos = FONDOS.filter(pintor.tiene);
      const hechas = SALA.filter(pintor.tiene).length + fondosHechos.length + (conFoto.length + perdidas.length) * PESO_FOTO + (capasAcabadas ? 1 : 0);
      return {
        // Lo que ya se puede encender en el dibujo, y lo que no va a llegar
        listas: [...fondosHechos, ...conFoto], perdidas, paneles: { n: conFoto.length + perdidas.length, total: aqui.length }, fondosAcabados,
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
    vivosEnMarcha: () => (moviendo ? [...vivos].filter(id => !soloTrozo.has(id) && !alToque.has(id)) : []),
    /** Para el contador y las pruebas. */
    estado: () => ({
      activa: activa(), moviendo, enseñando, fondosListos,
      vivos: [...vivos], enPausa: [...enPausa], porPintar: [...porPintar], alToque: [...alToque.keys()], telon, apartado: apartado?.id || null, texturas: PANELES.filter(id => pintor.tiene(id)).length,
      alDia: PANELES.filter(alDia).length, borradores: PANELES.filter(id => inst.estado.get(id).borrador).length, punteros: punteros.size,
      haciendose: PANELES.filter(id => inst.estado.get(id).haciendose || porSubir.has(id))
    }),
    destruir() {
      clearTimeout(reposo);
      soltar();
      inst.destruir();
      capas?.destruir();
      girando?.destruir();
      ponerOido(null);
      avisarAlEncender(null);
      ventana.removeEventListener('pointerdown', abajo, true);
      ventana.removeEventListener('click', alClic, true);
      ventana.removeEventListener('pointerup', arriba, true);
      ventana.removeEventListener('pointercancel', arriba, true);
      doc.removeEventListener('visibilitychange', alOcultar);
      doc.removeEventListener('synth:luzDeMatriz', alEncenderLinea);
      doc.removeEventListener('synth:escenaLista', alVerse);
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
