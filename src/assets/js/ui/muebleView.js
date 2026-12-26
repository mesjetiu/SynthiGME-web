/**
 * Vista general «mueble»: el Synthi 100 entero, con su armario, la regleta de
 * conectores, el pupitre en perspectiva y el reposabrazos.
 *
 * Lo decidido (module_research/mueble/estudio.md, «Decidido», 12-dic-2026):
 * - En el mueble no se maneja nada: los paneles se ven con su estado real,
 *   pero sus mandos y pines no responden (CSS: pointer-events fuera).
 * - Tocar un panel lo despliega delante como PiP (pipManager hace la
 *   animación; los del pupitre se levantan desde su inclinación).
 * - Tocar el hueco de un panel desplegado lo vuelve a guardar.
 *
 * Modo zoom (design/zoom-general/ESTUDIO.md): con todo a la vista, el mueble
 * con su perspectiva; al ampliar pasado un umbral se aplana (el «aplanado» de
 * muebleState, que decide la navegación con histéresis) hasta quedar plano:
 * pupitre a 0°, la regleta de frente (el armario plano se funde encima del
 * hundido) y el armario con toda la luz. El paso de un estado al otro es una
 * animación por tiempo que corre en el compositor (Web Animations sobre
 * transform y opacity): ni se recalculan estilos ni se re-rasterizan los
 * paneles en cada fotograma, y la hoja del mueble se rehace una vez, al final. En perspectiva los paneles solo se
 * miran; planos, se manejan en la propia vista general. Ningún toque
 * despliega nada: las PiP se abren solo desde el menú del panel. El pupitre
 * no se pinta en el lienzo: sus paneles van vivos sobre su fondo en SVG, con
 * la inclinación del momento.
 *
 * Con WebGL, en el modo zoom lo que se ve de lejos y mientras se mueve es un
 * lienzo con todo como texturas (ui/vistaHibrida.js), y lo de aquí (las piezas,
 * los paneles vivos) solo se enseña al parar, de cerca. Entonces la hoja y las
 * clases no se tocan durante el gesto: se ponen al parar. Sin WebGL, los
 * lienzos 2D con todo a la vista, como antes.
 *
 * Los paneles son los mismos nodos de siempre: no se duplica nada. Aquí solo
 * se añaden las piezas del mueble (el armario, el reposabrazos y el pie como <img> de
 * SVG, que no suman nodos a la página, y el pupitre como un lienzo con las
 * instantáneas de sus paneles: ui/pupitreLienzo.js), un velo que da a la cara
 * del armario menos luz que al pupitre, como en las fotos, y una hoja de estilos con
 * el sitio y la perspectiva de cada panel, calculada en utils/muebleGeometry.js.
 */

import { APLANADO, aplanadoEnCurso, clavesAplanado, cssDelMueble, posturaAplanado, veloDeLuz } from '../utils/muebleGeometry.js';
import {
  geometriaVista, getAplanado, getLuzArmario, getLuzEfectiva, isAplanadoEnTransicion,
  isModoZoom, isMueblePlano, isVistaMueble
} from '../utils/muebleState.js';
import { crearDetectorToque } from '../utils/toqueSimple.js';
import { openPip, closePip, isPipped } from './pipManager.js';
import { crearLienzoPupitre } from './pupitreLienzo.js';
import { crearLienzoArmario } from './armarioLienzo.js';
import { iniciarVistaHibrida, hibridaActiva, hibridaEnMovimiento, hibridaPermitida, getVistaHibrida } from './vistaHibrida.js';
import { crearTecladoEnMueble } from './tecladoEnMueble.js';
import { actualizarCabeceras } from './cabecerasMatriz.js';
import { crearPosturaViva, mismaPostura } from './posturaViva.js';
import { luces } from '../utils/corriente.js';
import { PANELES_ARMARIO, panelDe } from '../utils/paneles.js';
import { agujerosDe, aplicarVelos, iniciarVelos } from './velosPaneles.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('MuebleView');

const ARMARIO = './assets/panels/mueble_armario.svg';
/** El del modo zoom: la regleta de frente, sin hundir ni sombra. */
const ARMARIO_PLANO = './assets/panels/mueble_armario_plano.svg';
/** Encima de los paneles de la regleta, mientras está hundida. */
const SOMBRA_REGLETA = './assets/panels/mueble_regleta_sombra.svg';
const REPOSABRAZOS = './assets/panels/mueble_reposabrazos.svg';
const PIE = './assets/panels/mueble_pie.svg';
/** En el orden en que se pintan: el pie, debajo de todo (el reposabrazos le tapa el borde de arriba). */
const PIEZAS = [
  ['pie', PIE],
  ['armario', ARMARIO],
  ['reposabrazos', REPOSABRAZOS]
];
/** La sala: en el lienzo, estas texturas; en HTML, los fondos de cuatro cajas (main.css, .mueble-sala). */
const SALA = Object.freeze({
  'sala-pared': './assets/panels/sala_pared.jpg',
  'sala-luz': './assets/panels/sala_luz.png',
  'sala-moqueta': './assets/panels/sala_moqueta.jpg',
  'sala-suelo': './assets/panels/sala_suelo.png',
  'sala-sombra': './assets/panels/sala_sombra.png',
  'sala-genelec': './assets/panels/sala_genelec.webp',
  'sala-rotulo-izq': './assets/panels/sala_rotulo_izq.webp',
  'sala-rotulo-der': './assets/panels/sala_rotulo_der.webp'
});
const FONDO_PUPITRE = './assets/panels/mueble_pupitre.svg';
const TECLADO = './assets/panels/keyboards.svg';

/**
 * Sin la vista híbrida (sin WebGL): modo zoom con todo a la vista (en perspectiva
 * y quieto), el mueble como
 * imágenes ya pintadas (el armario y el pupitre con las instantáneas de sus
 * paneles) y lo vivo sin pintar. Ampliar o desplazar es entonces mover
 * texturas en el compositor, sin volver a pasar vectores a píxeles
 * (design/zoom-general/ESTUDIO.md, «el tirón del primer zoom»). Al empezar a
 * aplanarse, todo vivo.
 */
const enImagen = () => !hibridaActiva() && isVistaMueble() && isModoZoom() && getAplanado() === 0 && !isAplanadoEnTransicion();
/** El lienzo del pupitre (instantáneas en perspectiva): el mueble del modo PiP y el del zoom en imagen. */
const lienzoActivo = () => isVistaMueble() && (!isModoZoom() || enImagen());

/**
 * A qué resolución pintar las imágenes del modo zoom: la de la pantalla con
 * todo a la vista, con margen hasta el umbral del aplanado (lo más que se
 * amplían antes de cambiar a lo vivo). Fija: no se rehacen con cada gesto.
 */
function resolucionEnImagen() {
  if (!isModoZoom()) return null;
  const encaje = window.__synthNavState?.escalaDeAjuste?.();
  if (!encaje) return null;
  return encaje * (window.devicePixelRatio || 1) * APLANADO.aplanar;
}

/** Tras abrir o cerrar, un momento sin aceptar toques en el mueble (el doble toque no reabre). */
const PAUSA_TRAS_CAMBIO_MS = 450;

let inner = null;
let hojaEstilo = null;
let geometria = null;
let pausaHasta = 0;
let pupitre = null;
let armarioLienzo = null;
let velo = null;
let sombraRegleta = null;
let armario = null;
let armarioPlano = null;
let fondoPupitre = null;
let reposabrazos = null;
let pie = null;
let sueloSala = null;
let genelecs = [];
let teclado = null;
/** Lo del pupitre que sigue vivo mientras la vista se mueve, con la postura del lienzo. */
let posturaViva = null;
/** Las animaciones del aplanado en curso (Web Animations), para cortarlas al acabar. */
let animaciones = [];

/**
 * La cara del armario con menos luz que el pupitre (Ajustes → Interfaz): un velo
 * negro con opacidad (no un color con alfa), para poder animarlo en el compositor.
 */
function aplicarLuz() {
  if (!velo) return;
  const l = luces();
  velo.style.opacity = opacidadDelVelo(getLuzEfectiva(), l).toFixed(4);
  // Con la híbrida va debajo de los paneles, que llevan el suyo; sin ella los tapa, y se abre donde algo luce
  const recorte = hibridaActiva() ? '' : agujerosDelArmario();
  if (velo.dataset.recorte !== recorte) {
    velo.dataset.recorte = recorte;
    velo.style.clipPath = recorte;
  }
  const oscurecer = (el, factor) => {
    const filtro = factor < 1 ? `brightness(${factor.toFixed(3)})` : '';
    if (el && el.style.filter !== filtro) el.style.filter = filtro;
  };
  for (const el of [pie, reposabrazos, teclado?.lienzo]) oscurecer(el, l.mueble);
  for (const el of [fondoPupitre, pupitre?.lienzo]) oscurecer(el, l.pupitre);
  for (const el of inner.querySelectorAll(':scope > .mueble-sala')) oscurecer(el, l.sala);
  aplicarVelos();
}

/** El velo del armario: el de Ajustes, y encima lo que le falte de la luz de la sala y de los paneles. */
const opacidadDelVelo = (luz, l = luces()) => 1 - (1 - veloDeLuz(luz)) * l.armario;

/** Los agujeros del velo del armario entero, en sus px: los de cada panel, llevados a su sitio. */
function agujerosDelArmario() {
  if (!geometria || luces().armario >= 1) return '';
  const { x, y, ancho, alto } = geometria.piezas.armario;
  const trozos = PANELES_ARMARIO.map((id) => {
    const p = document.getElementById(id);
    const h = geometria.huecos[id];
    return p?.parentElement === inner ? agujerosDe(p, { x: h.x - x, y: h.y - y }) : '';
  }).join('');
  return trozos && `path(evenodd, "M0 0H${ancho}V${alto}H0Z${trozos}")`;
}

/** Cuánto se ve de un panel en HTML: lo que no le tape ya el velo del armario. */
function luzDeUnPanel(id, el) {
  const l = luces();
  const { zona } = panelDe(id);
  if (el.parentElement !== inner || !isVistaMueble() || zona === 'pupitre') return l[zona];
  return hibridaActiva() ? (1 - veloDeLuz(getLuzEfectiva())) * l[zona] : 1;
}

function cortarAnimaciones() {
  for (const a of animaciones) a.cancel();
  animaciones = [];
}

/**
 * Empieza la animación del aplanado (synth:aplanadoTransicion): cada pieza que
 * se mueve recibe sus fotogramas clave (los de clavesAplanado, los mismos que
 * sigue la navegación para el punto bajo el dedo) y corre sola en el
 * compositor desde `inicio`. Al dar la vuelta a medias, la nueva empieza donde
 * iba la otra. Lo que no se anima (huecos de paneles desplegados) salta al final.
 */
function animarAplanado(ev) {
  if (!inner || !isModoZoom() || !isVistaMueble()) return;
  const { desde, hasta, inicio, duracion, curva, pasos } = ev.detail || {};
  cortarAnimaciones();
  // La híbrida aplana en su lienzo; aquí solo se anima lo que siga vivo
  getVistaHibrida()?.empezar();
  const enElLienzo = !!inner.classList.contains('solo-lienzo');
  // Lo vivo, ya: las imágenes del mueble no se aplanan (el pupitre lleva la perspectiva pintada)
  aplicarImagen();
  // Mientras se anima no cuenta como plano: en perspectiva, los paneles solo se miran
  if (!enElLienzo) document.body.classList.add('mueble-en-perspectiva');
  if (typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') return;
  // Con la híbrida, el pupitre y el reposabrazos que sigan vivos los inclina posturaViva, en el
  // mismo fotograma que el lienzo: desde dónde se mira cambia con el gesto, y no se sabe de antemano
  const losInclinaElLienzo = hibridaActiva();
  if (enElLienzo && losInclinaElLienzo) return;
  const claves = clavesAplanado(desde, hasta, pasos, curva);
  const luz = getLuzArmario();
  const posturas = claves.map(c => posturaAplanado(geometriaVista({ aplanado: c.aplanado }).g));
  const animar = (el, fotogramas) => {
    if (!el) return;
    const a = el.animate(fotogramas, { duration: duracion, easing: 'linear', fill: 'both' });
    if (Number.isFinite(inicio)) a.startTime = inicio;
    animaciones.push(a);
  };
  const transformes = (elegir) => claves.map((c, i) => ({ offset: c.offset, transform: elegir(posturas[i]) }));
  if (!losInclinaElLienzo) {
    for (const id of Object.keys(posturas[0].paneles)) {
      const el = document.getElementById(id);
      if (el?.parentElement === inner) animar(el, transformes(p => p.paneles[id]));
    }
    animar(fondoPupitre, transformes(p => p.fondoPupitre));
    animar(reposabrazos, transformes(p => p.reposabrazos));
    animar(pie, transformes(p => p.pie));
    animar(sueloSala, transformes(p => p.sueloDeLaSala));
    genelecs.forEach((caja, i) => animar(caja, transformes(p => p.genelec[i])));
  }
  teclado?.animar((t) => aplanadoEnCurso(desde, hasta, (t - inicio) / duracion, pasos, curva), inicio + duracion);
  // Los dos armarios a la vista mientras dura; el plano se funde encima
  if (armario) armario.style.visibility = '';
  if (armarioPlano) armarioPlano.style.visibility = '';
  animar(armarioPlano, claves.map(c => ({ offset: c.offset, opacity: c.aplanado })));
  if (sombraRegleta) sombraRegleta.style.visibility = '';
  animar(sombraRegleta, claves.map(c => ({ offset: c.offset, opacity: 1 - c.aplanado })));
  animar(velo, claves.map(c => ({ offset: c.offset, opacity: opacidadDelVelo(luz + (100 - luz) * c.aplanado) })));
}

/**
 * Lo que cambia con el aplanado (y con el modo): la hoja de estilos, la luz, el
 * armario plano fundido sobre el hundido y si los paneles se manejan. Cada
 * fotograma del aplanado pasa por aquí: nada de instantáneas ni del lienzo.
 */
let aplazado = false;
function aplicarAplanado({ ya = false } = {}) {
  if (!inner) return;
  // Con la híbrida moviéndose, la hoja y las clases esperan a que pare (las animaciones de lo
  // que siga vivo se quedan en su último fotograma hasta entonces)
  if (!ya && hibridaEnMovimiento()) { aplazado = true; return; }
  aplazado = false;
  const zoom = isModoZoom();
  ponerHoja();
  // En un atributo y no en una variable CSS del body: una variable heredada invalida los
  // estilos de toda la página (34 ms por cambio, medido), y no la usa ninguna regla
  document.body.dataset.inclinacionPupitre = String(geometria.inclinacion);
  // El armario plano (regleta de frente) encima del hundido, con la opacidad del aplanado;
  // el que no se ve, fuera del pintado
  const t = zoom ? getAplanado() : 0;
  if (armarioPlano) {
    armarioPlano.style.opacity = String(t);
    armarioPlano.style.visibility = t > 0 ? '' : 'hidden';
  }
  if (sombraRegleta) {
    sombraRegleta.style.opacity = String(1 - t);
    sombraRegleta.style.visibility = t < 1 ? '' : 'hidden';
  }
  if (armario) armario.style.visibility = t >= 1 ? 'hidden' : '';
  document.body.classList.toggle('mueble-en-perspectiva', zoom && isVistaMueble() && !isMueblePlano());
  aplicarLuz();
  aplicarImagen();
  // Ya con la hoja y los estilos del final: fuera las animaciones (si se cortan antes, un
  // fotograma saldría con la postura de la hoja vieja)
  if (!isAplanadoEnTransicion()) cortarAnimaciones();
}

/** La hoja del mueble, para la geometría de ahora. */
function ponerHoja() {
  const { g, alto } = geometriaVista();
  geometria = g;
  hojaEstilo.textContent = cssDelMueble(geometria, undefined, { alto });
  posturaViva.soltar();
  teclado?.colocar();
}

/** ¿Están las cajas que reciben los toques donde se ven ahora los paneles, y sin la tapa de solo mirar? */
const enSuPostura = () => !aplazado && (!geometria || mismaPostura(geometria, geometriaVista().g));

/** La vista híbrida ha parado, o un toque no puede esperar a que pare: lo que se aplazó, antes de enseñar nada vivo. */
function alParar() {
  if (aplazado) aplicarAplanado({ ya: true });
  // Se mira desde otro sitio: las cajas que reciben los toques, donde se ven ahora los paneles
  else if (!enSuPostura()) ponerHoja();
  actualizarCabeceras();
}

/**
 * Imágenes o vivo (modo zoom): con todo a la vista, el armario y el pupitre
 * enseñan sus instantáneas (las que siguen al día no se rehacen; las de los
 * paneles que cambiaron mientras tanto, sí, y hasta entonces se ven vivos);
 * al dejarlo, todos los paneles vuelven a pintarse.
 */
let imagenAntes = null;
function aplicarImagen() {
  if (!isModoZoom()) {
    document.body.classList.remove('mueble-en-imagen');
    if (imagenAntes) armarioLienzo?.pintar();
    imagenAntes = false;
    return;
  }
  const ahora = enImagen();
  document.body.classList.toggle('mueble-en-imagen', ahora);
  if (ahora === imagenAntes) return;
  imagenAntes = ahora;
  if (ahora) {
    pupitre?.reanudar();
    armarioLienzo?.reanudar();
  } else {
    pupitre?.pintar();
    armarioLienzo?.pintar();
  }
}

/**
 * La tapa de cada panel del mueble: transparente y, en perspectiva, encima de
 * todo lo del panel, para que se mire sin manejarlo (CSS, .panel-solo-mirar).
 */
function taparPaneles() {
  for (const panel of inner.querySelectorAll(':scope > .panel')) {
    if (panel.querySelector(':scope > .panel-solo-mirar')) continue;
    const tapa = document.createElement('div');
    tapa.className = 'panel-solo-mirar';
    tapa.setAttribute('aria-hidden', 'true');
    panel.appendChild(tapa);
  }
}

/** El panel al que corresponde un elemento del mueble (el panel o su hueco), o null. */
export function panelDelMueble(el) {
  if (!el || !inner || typeof el.closest !== 'function') return null;
  const slot = el.closest('.panel, .pip-placeholder');
  if (!slot || slot.parentElement !== inner) return null;
  if (slot.classList.contains('pip-placeholder')) return slot.id.replace(/^pip-placeholder-/, '');
  return slot.id || null;
}

function aplicar(cambioDeVista = true) {
  if (!inner) return;
  const mueble = isVistaMueble();
  const zoom = isModoZoom();
  document.body.classList.toggle('vista-mueble', mueble);
  document.body.classList.toggle('vista-plana', !mueble);
  document.body.classList.toggle('modo-zoom', zoom);
  aplicarAplanado();
  getVistaHibrida()?.actualizar();
  if (!mueble) return;
  // Al pasar al mueble, instantáneas nuevas; si solo cambia la inclinación, basta proyectar otra vez.
  // En el modo zoom, las imágenes las lleva aplicarImagen (dentro de aplicarAplanado).
  if (zoom) {
    if (!cambioDeVista) { pupitre?.pintar(); armarioLienzo?.pintar(); }
    return;
  }
  if (cambioDeVista && lienzoActivo()) pupitre?.activar();
  else pupitre?.pintar();
}

function crearPiezas() {
  const frag = document.createDocumentFragment();
  // La sala, lo primero. Con la híbrida no se ve: la pinta su lienzo, que está siempre debajo
  genelecs = [];
  for (const nombre of ['pared', 'suelo', 'genelec-0', 'genelec-1']) {
    const caja = document.createElement('div');
    caja.className = `mueble-pieza mueble-sala mueble-sala-${nombre}`;
    caja.setAttribute('aria-hidden', 'true');
    frag.appendChild(caja);
    if (nombre === 'suelo') sueloSala = caja;
    if (nombre.startsWith('genelec')) genelecs.push(caja);
  }
  for (const [nombre, url] of PIEZAS) {
    const img = document.createElement('img');
    img.className = `mueble-pieza mueble-${nombre}`;
    img.src = url;
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.draggable = false;
    img.decoding = 'async';
    frag.appendChild(img);
    if (nombre === 'reposabrazos') reposabrazos = img;
    if (nombre === 'pie') pie = img;
    if (nombre === 'armario') {
      armario = img;
      // El armario plano, para el modo zoom: encima del hundido, se funde con el aplanado
      armarioPlano = img.cloneNode();
      armarioPlano.className = 'mueble-pieza mueble-armario mueble-armario-plano';
      armarioPlano.src = ARMARIO_PLANO;
      armarioPlano.style.opacity = '0';
      armarioPlano.style.visibility = 'hidden';
      frag.appendChild(armarioPlano);
    }
  }
  // El fondo del pupitre en SVG, para el modo zoom (nítido a cualquier escala;
  // en el modo PiP lo lleva el lienzo, y esta imagen no se ve)
  fondoPupitre = document.createElement('img');
  fondoPupitre.className = 'mueble-pieza mueble-pupitre mueble-pupitre-svg';
  fondoPupitre.src = FONDO_PUPITRE;
  fondoPupitre.alt = '';
  fondoPupitre.setAttribute('aria-hidden', 'true');
  fondoPupitre.draggable = false;
  fondoPupitre.decoding = 'async';
  frag.insertBefore(fondoPupitre, frag.lastChild);
  pupitre = crearLienzoPupitre({
    inner,
    fondoUrl: FONDO_PUPITRE,
    getGeometria: () => geometria,
    activo: lienzoActivo,
    resolucion: resolucionEnImagen
  });
  frag.insertBefore(pupitre.lienzo, frag.lastChild);
  // El resaltado del flujo de señal, justo encima del pupitre (y debajo del reposabrazos)
  for (const h of pupitre.halos || []) frag.insertBefore(h, frag.lastChild);
  // La sombra de la regleta, encima de sus paneles
  sombraRegleta = document.createElement('div');
  sombraRegleta.className = 'mueble-pieza mueble-regleta-sombra';
  sombraRegleta.setAttribute('aria-hidden', 'true');
  // El armario como imagen (modo zoom, todo a la vista): encima de su SVG, que tapa
  armarioLienzo = crearLienzoArmario({
    inner,
    fondoUrl: ARMARIO,
    sombraUrl: SOMBRA_REGLETA,
    getGeometria: () => geometria,
    activo: enImagen,
    resolucion: resolucionEnImagen,
    tapar: [armario, sombraRegleta]
  });
  frag.insertBefore(armarioLienzo.lienzo, armarioPlano.nextSibling);
  const antes = armarioLienzo.lienzo.nextSibling;
  frag.insertBefore(armarioLienzo.vivo, antes);
  for (const h of armarioLienzo.halos) frag.insertBefore(h, antes);
  // El teclado, delante del pie y debajo del reposabrazos, que lo tapa un poco
  teclado = crearTecladoEnMueble({
    url: TECLADO, hibrida: hibridaActiva, alPulsar: () => getVistaHibrida()?.pintarTeclado()
  });
  frag.insertBefore(teclado.lienzo, frag.lastChild);
  frag.insertBefore(teclado.caja, frag.lastChild);
  inner.insertBefore(frag, inner.firstChild);
  inner.appendChild(sombraRegleta);
  // El velo va después de los paneles: los oscurece sin tocar sus dibujos
  velo = document.createElement('div');
  velo.className = 'mueble-pieza mueble-luz';
  velo.setAttribute('aria-hidden', 'true');
  inner.appendChild(velo);
  aplicarLuz();
}

function escucharToques() {
  const detector = crearDetectorToque();
  let panelAbajo = null;

  inner.addEventListener('pointerdown', (e) => {
    // En el modo zoom los paneles se manejan aquí mismo: ningún toque despliega
    if (!isVistaMueble() || isModoZoom()) return;
    panelAbajo = panelDelMueble(e.target);
    if (!panelAbajo) {
      detector.cancel(e);
      return;
    }
    detector.down(e);
  });
  inner.addEventListener('pointermove', (e) => detector.move(e));
  inner.addEventListener('pointercancel', (e) => detector.cancel(e));
  inner.addEventListener('pointerup', (e) => {
    const toque = detector.up(e);
    const panelId = panelAbajo;
    if (!toque || !isVistaMueble() || isModoZoom() || !panelId || panelDelMueble(e.target) !== panelId) return;
    const ahora = performance.now();
    if (ahora < pausaHasta) return;
    pausaHasta = ahora + PAUSA_TRAS_CAMBIO_MS;
    if (isPipped(panelId)) {
      closePip(panelId);
    } else {
      openPip(panelId);
    }
  });

  // Que el doble toque o doble clic no deshaga lo que acaba de hacer el primero
  // (se cuenta desde que empieza a abrirse o a cerrarse, y otra vez al terminar)
  const pausa = () => { pausaHasta = performance.now() + PAUSA_TRAS_CAMBIO_MS; };
  for (const ev of ['pip:opening', 'pip:open', 'pip:closing', 'pip:close']) window.addEventListener(ev, pausa);
}

/**
 * Monta el mueble en #viewportInner. Llamar antes de initViewportNavigation,
 * para que el primer encaje ya mida el mueble.
 */
export function initMuebleView({ viewportInner = document.getElementById('viewportInner') } = {}) {
  if (inner || !viewportInner) return;
  inner = viewportInner;
  posturaViva = crearPosturaViva({ inner, deLaHoja: () => geometria, piezas: () => ({ pupitre: fondoPupitre, reposabrazos, pie }) });
  hojaEstilo = document.createElement('style');
  hojaEstilo.id = 'muebleEstilo';
  document.head.appendChild(hojaEstilo);
  crearPiezas();
  taparPaneles();
  iniciarVelos(luzDeUnPanel);
  if (inner.parentElement && hibridaPermitida()) {
    iniciarVistaHibrida({
      outer: inner.parentElement,
      inner,
      fondos: {
        armario: ARMARIO, 'armario-plano': ARMARIO_PLANO, 'regleta-sombra': SOMBRA_REGLETA, pupitre: FONDO_PUPITRE, reposabrazos: REPOSABRAZOS, pie: PIE, teclado: TECLADO, ...SALA
      },
      teclado: () => teclado.estado(),
      alParar,
      enSuPostura,
      alPintar: (g) => posturaViva.seguir(g),
      alCambiar: () => aplicar()
    });
  }
  aplicar();
  escucharToques();
  document.addEventListener('synth:vistaChange', aplicar);
  document.addEventListener('synth:modoTrabajoChange', () => aplicar(true));
  document.addEventListener('synth:inclinacionChange', () => aplicar(false));
  document.addEventListener('synth:luzArmarioChange', () => { aplicarLuz(); getVistaHibrida()?.repintar(); });
  for (const que of ['synth:lucesChange', 'synth:encendidoChange']) {
    document.addEventListener(que, () => { aplicarLuz(); getVistaHibrida()?.repintar(); armarioLienzo?.pintarLoVivo(); });
  }
  document.addEventListener('synth:aplanadoChange', aplicarAplanado);
  document.addEventListener('synth:aplanadoTransicion', animarAplanado);
  log.info(`Vista ${isVistaMueble() ? 'mueble' : 'plana'}, modo ${isModoZoom() ? 'zoom' : 'PiP'}${hibridaActiva() ? ' (WebGL)' : ''}, pupitre a ${geometria.inclinacion}°`);
}

export function getGeometriaMueble() {
  return geometria;
}
