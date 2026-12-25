/**
 * La ventana de las sesiones: grabar, reproducir, pausar, volver al principio, por dónde va, cuánto queda, lo más
 * que se espera entre un gesto y el siguiente, abrir y guardar; y en una demo, qué se está oyendo. Lo hace sesion/index.js; aquí solo se pide.
 *
 * @module ui/sesionVentana
 */

import { demoDe, textoDe } from '../demos/catalogo.js';
import { onLocaleChange, rotular, t } from '../i18n/index.js';
import { SESION_EN_REPOSO } from './sesionMenu.js';
import { crearVentana } from './ventanaFlotante.js';

/** Lo más que se espera, a elegir (ms); null, lo que se tardó. Las mismas, en electron/menuTemplate.cjs */
export const ESPERAS = [null, 1000, 2000, 5000, 10000, 30000];
/** Cada cuánto se mueve la cuenta (ms): son segundos, y pintar cuesta */
const MS_CUENTA = 250;

export const minutos = (ms) => {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const icono = (id) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><use href="./assets/icons/ui-sprite.svg#${id}"></use></svg>`;

/** @param {() => { va: number, total: number }} momento - por dónde va y cuánto dura (ms) */
export function crearVentanaSesion(momento) {
  let estado = SESION_EN_REPOSO;
  let cuenta = null;
  const ventana = crearVentana({ id: 'sesion', titulo: 'sesion.title', alCambiar: () => pintar() });
  const pedir = (que, detail) => document.dispatchEvent(new CustomEvent(`sesion:${que}`, { detail }));

  const boton = (que, clase = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ventana__boton ${clase}`;
    b.dataset.pide = que;
    b.addEventListener('click', () => pedir(que));
    return b;
  };
  const conIcono = (b, id, clave) => {
    if (b.dataset.icono !== id) { b.dataset.icono = id; b.innerHTML = icono(id); }
    b.title = t(clave);
    b.setAttribute('aria-label', b.title);
  };
  const grabar = boton('grabar', 'ventana__boton--grabar');
  const principio = boton('principio');
  const tocar = boton('tocar');
  const abrir = boton('abrir', 'ventana__boton--texto');
  const guardar = boton('guardar', 'ventana__boton--texto');
  rotular(abrir, 'sesion.window.open');
  rotular(guardar, 'sesion.window.save');
  const mandos = document.createElement('div');
  mandos.className = 'sesion-mandos';
  mandos.append(grabar, principio, tocar, abrir, guardar);

  const avance = document.createElement('div');
  avance.className = 'sesion-avance';
  const como = document.createElement('span');
  como.className = 'sesion-avance__como';
  como.setAttribute('role', 'status');
  const va = document.createElement('span');
  va.className = 'sesion-avance__va';
  const queda = document.createElement('span');
  queda.className = 'sesion-avance__queda';
  const barra = document.createElement('div');
  barra.className = 'sesion-avance__barra';
  barra.append(document.createElement('i'));
  avance.append(va, como, queda, barra);

  // En una demo: qué se está oyendo
  const parte = document.createElement('p');
  parte.className = 'sesion-parte';
  parte.setAttribute('aria-live', 'polite');

  const espera = document.createElement('label');
  espera.className = 'sesion-espera';
  const rotulo = document.createElement('span');
  rotular(rotulo, 'sesion.wait');
  const lista = document.createElement('select');
  for (const ms of ESPERAS) {
    const o = document.createElement('option');
    o.value = String(ms);
    if (ms === null) rotular(o, 'sesion.wait.none');
    else o.textContent = `${ms / 1000} s`;
    lista.append(o);
  }
  lista.addEventListener('change', () => pedir('espera', { ms: ESPERAS[lista.selectedIndex] }));
  espera.append(rotulo, lista);
  ventana.cuerpo.append(mandos, avance, parte, espera);

  const poner = (el, texto) => { if (el.textContent !== texto) el.textContent = texto; };
  function contar() {
    const m = momento();
    poner(va, minutos(m.va));
    // Lo que queda, redondeado hacia arriba: con lo que va, suma lo que dura
    poner(queda, estado.hay ? `−${minutos(Math.floor(m.total / 1000) * 1000 - Math.floor(m.va / 1000) * 1000)}` : '');
    barra.firstChild.style.transform = `scaleX(${estado.hay && m.total ? (m.va / m.total).toFixed(4) : 0})`;
  }

  function pintar() {
    const { grabando, hay } = estado;
    const suena = estado.estado === 'sonando';
    const demo = demoDe(estado.demo);
    const cual = estado.parte >= 1 && estado.parte <= demo?.partes ? estado.parte : 'hear';
    parte.hidden = !demo;
    poner(parte, demo ? t(textoDe(demo.id, cual)) : '');
    ventana.el.classList.toggle('esta-grabando', grabando);
    conIcono(grabar, grabando ? 'ti-player-stop' : 'ti-circle', grabando ? 'sesion.stop' : 'sesion.record');
    conIcono(principio, 'ti-player-skip-back', 'sesion.rewind');
    conIcono(tocar, suena ? 'ti-player-pause' : 'ti-player-play', suena ? 'sesion.pause' : estado.estado === 'pausa' ? 'sesion.resume' : 'sesion.play');
    principio.disabled = !hay || estado.estado === 'parado';
    tocar.disabled = guardar.disabled = !hay;
    abrir.disabled = grabando;
    lista.selectedIndex = Math.max(0, ESPERAS.indexOf(estado.espera));
    poner(como, grabando ? t('sesion.window.recording') : !hay ? t('sesion.window.empty')
      : demo ? t(textoDe(demo.id, 'name')) : estado.guardada ? estado.nombre : t('sesion.window.unsaved'));
    como.classList.toggle('avisa', hay && !estado.guardada);
    contar();
    clearInterval(cuenta);
    cuenta = ventana.abierta && (grabando || suena) ? setInterval(contar, MS_CUENTA) : null;
  }

  document.addEventListener('sesion:estado', (e) => { estado = e.detail; pintar(); });
  document.addEventListener('sesion:ventana', () => ventana.abrir());
  onLocaleChange(pintar);
  pintar();
  return ventana;
}
