/**
 * Ajustes → OSC. Solo en la aplicación de escritorio: el navegador no puede mandar ni recibir OSC,
 * así que allí la página no sale.
 *
 * @module ui/ajustes/paginaOsc
 */

import { rotular } from '../../i18n/index.js';
import { oscBridge } from '../../osc/oscBridge.js';
import { STORAGE_KEYS } from '../../utils/constants.js';
import { leerSiNo } from './catalogo.js';
import { el, texto, grupo, fila, interruptor, desplegable, boton, parrafo } from './piezas.js';

export const hayOsc = () => typeof window.oscAPI !== 'undefined';

const K = STORAGE_KEYS;
const SC_IP = '127.0.0.1';
const PUERTO_SC = '57120';
const esPuerto = (n, min = 1) => Number.isInteger(n) && n >= min && n <= 65535;
const puertoSC = () => parseInt(localStorage.getItem(K.OSC_SUPERCOLLIDER_PORT) || PUERTO_SC, 10);
const guardados = () => JSON.parse(localStorage.getItem(K.OSC_UNICAST_TARGETS) || '[]');

async function ponerDestino(ip, port) {
  try {
    await window.oscAPI.addTarget(ip, port);
    const destinos = guardados();
    if (!destinos.some(d => d.ip === ip && d.port === port)) {
      localStorage.setItem(K.OSC_UNICAST_TARGETS, JSON.stringify([...destinos, { ip, port }]));
    }
  } catch (error) {
    console.error('Error adding OSC target:', error);
  }
}

async function quitarDestino(ip, port) {
  try {
    await window.oscAPI.removeTarget(ip, port);
    localStorage.setItem(K.OSC_UNICAST_TARGETS, JSON.stringify(guardados().filter(d => !(d.ip === ip && d.port === port))));
  } catch (error) {
    console.error('Error removing OSC target:', error);
  }
}

function escribible(tipo, id, valor, extra = {}) {
  const e = el('input', `settings-input${tipo === 'number' ? ' settings-input--number' : ''}`);
  Object.assign(e, { type: tipo, value: valor, ...extra });
  if (id) e.id = id;
  return e;
}

/** Interruptor que se guarda y avisa con synth:settingChanged. */
function casilla(id, clave, key, nombre, detalle, despues) {
  const pieza = interruptor({ id, nombre, detalle });
  pieza.control.checked = leerSiNo(clave, false);
  pieza.control.addEventListener('change', () => {
    const value = pieza.control.checked;
    localStorage.setItem(clave, String(value));
    document.dispatchEvent(new CustomEvent('synth:settingChanged', { detail: { key, value } }));
    return despues?.(value);
  });
  return pieza;
}

export function crearPaginaOsc() {
  // ── Encendido, con lo que pasa de verdad debajo ──
  const activar = interruptor({ id: 'osc-enable-checkbox', nombre: 'settings.osc.enable', detalle: 'settings.osc.status.stopped' });
  const estado = activar.fila.querySelector('.settings-row__detail');
  const mirarEstado = async () => {
    try {
      const { running } = await window.oscAPI.getStatus();
      activar.control.checked = Boolean(running);
      rotular(estado, running ? 'settings.osc.status.running' : 'settings.osc.status.stopped');
    } catch {
      rotular(estado, 'settings.osc.status.error');
    }
  };
  mirarEstado();
  activar.control.addEventListener('change', () => document.dispatchEvent(new CustomEvent('osc:toggle')));
  document.addEventListener('osc:statusChanged', (e) => {
    activar.control.checked = e.detail?.enabled ?? false;
    mirarEstado();
  });

  const modo = desplegable({
    id: 'osc-mode',
    nombre: 'settings.osc.mode',
    opciones: ['peer', 'master', 'slave'].map(m => [m, `settings.osc.mode.${m}`])
  });
  modo.control.value = localStorage.getItem(K.OSC_MODE) || 'peer';
  modo.control.addEventListener('change', () => {
    localStorage.setItem(K.OSC_MODE, modo.control.value);
    oscBridge.aplicarAjustes();
  });

  const prefijo = escribible('text', 'osc-prefix-input', localStorage.getItem(K.OSC_PREFIX) || 'SynthiGME', { placeholder: 'SynthiGME' });
  prefijo.addEventListener('change', () => {
    prefijo.value = prefijo.value.replace(/[\s#*,?[\]{}]/g, '').replace(/^\/+|\/+$/g, '') || 'SynthiGME';
    localStorage.setItem(K.OSC_PREFIX, prefijo.value);
    oscBridge.aplicarAjustes();
  });

  const puerto = escribible('number', 'osc-port-input', localStorage.getItem(K.OSC_PORT) || '57121', { min: '1024', max: '65535' });
  puerto.addEventListener('change', () => {
    const n = parseInt(puerto.value, 10);
    if (esPuerto(n, 1024)) localStorage.setItem(K.OSC_PORT, String(n));
    else puerto.value = localStorage.getItem(K.OSC_PORT) || '57121';
  });

  // ── Destinos ──
  const lista = el('div', 'settings-list');
  lista.id = 'osc-targets-list';
  const cargarDestinos = async () => {
    try {
      const destinos = await window.oscAPI.getTargets();
      lista.replaceChildren(...destinos.map(({ ip, port }) => {
        const f = fila({ control: [boton('settings.osc.targets.remove', async () => {
          await quitarDestino(ip, port);
          cargarDestinos();
        })] });
        f.querySelector('.settings-row__label').textContent = `${ip}:${port}`;
        return f;
      }));
    } catch (error) {
      console.error('Error loading OSC targets:', error);
    }
  };
  cargarDestinos();

  const ip = escribible('text', '', '');
  const puertoDestino = escribible('number', '', PUERTO_SC, { min: '1', max: '65535' });
  ip.classList.add('osc-targets-add__ip');
  puertoDestino.classList.add('osc-targets-add__port');
  for (const [campo, clave] of [[ip, 'settings.osc.targets.ip'], [puertoDestino, 'settings.osc.targets.port']]) {
    rotular(campo, clave, 'placeholder');
    rotular(campo, clave, 'aria-label');
  }
  const anadir = boton('settings.osc.targets.add', async () => {
    const n = parseInt(puertoDestino.value, 10);
    if (!ip.value.trim() || !esPuerto(n)) return;
    await ponerDestino(ip.value.trim(), n);
    ip.value = '';
    cargarDestinos();
  });

  // ── SuperCollider: un destino más, en esta máquina ──
  const enviar = casilla('osc-sc-send-checkbox', K.OSC_SUPERCOLLIDER_SEND, 'oscSendToSC',
    'settings.osc.supercollider.send', 'settings.osc.supercollider.send.description', async (si) => {
      await (si ? ponerDestino : quitarDestino)(SC_IP, puertoSC());
      cargarDestinos();
    });
  const recibir = casilla('osc-sc-receive-checkbox', K.OSC_SUPERCOLLIDER_RECEIVE, 'oscReceiveFromSC',
    'settings.osc.supercollider.receive', 'settings.osc.supercollider.receive.description');
  const puertoDeSC = escribible('number', 'osc-sc-port-input', String(puertoSC()), { min: '1024', max: '65535' });
  puertoDeSC.addEventListener('change', async () => {
    const nuevo = parseInt(puertoDeSC.value, 10);
    const antes = puertoSC();
    if (!esPuerto(nuevo, 1024)) {
      puertoDeSC.value = String(antes);
      return;
    }
    localStorage.setItem(K.OSC_SUPERCOLLIDER_PORT, String(nuevo));
    if (!enviar.control.checked) return;
    await quitarDestino(SC_IP, antes);
    await ponerDestino(SC_IP, nuevo);
    cargarDestinos();
  });

  const registro = casilla('osc-log-checkbox', K.OSC_LOG_VISIBLE, 'oscLogVisible', 'settings.osc.log.show', undefined,
    (visible) => { window.dispatchEvent(new CustomEvent('osc:log-visibility', { detail: { visible } })); });

  return [
    parrafo('settings.osc.description'),
    grupo('', activar.fila, modo.fila,
      fila({ nombre: 'settings.osc.prefix', detalle: 'settings.osc.prefix.description', control: [prefijo], etiqueta: 'label' }),
      fila({ nombre: 'settings.osc.port', detalle: 'settings.osc.port.description', control: [puerto], etiqueta: 'label' }),
      registro.fila),
    grupo('settings.osc.supercollider', enviar.fila, recibir.fila,
      fila({ nombre: 'settings.osc.supercollider.port', control: [puertoDeSC], etiqueta: 'label' })),
    grupo('settings.osc.targets',
      fila({ detalle: 'settings.osc.targets.description' }),
      lista,
      el('div', 'settings-row settings-row--add', ip, puertoDestino, anadir))
  ];
}
