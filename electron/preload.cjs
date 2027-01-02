/**
 * Electron Preload Script
 * 
 * Este script se ejecuta antes de cargar la página web en el renderer.
 * Con contextIsolation=false, exponemos APIs directamente en window.
 * 
 * APIs expuestas:
 * - electronAPI: información de plataforma
 * - oscAPI: comunicación OSC peer-to-peer
 * - multicanalAPI: multicanal con las tarjetas virtuales de multicanal.cjs (16 salidas, 14 entradas)
 * 
 * @see /OSC.md - Documentación del protocolo OSC
 */

const { ipcRenderer } = require('electron');

// ─────────────────────────────────────────────────────────────────────────────
// API de plataforma
// ─────────────────────────────────────────────────────────────────────────────
window.electronAPI = {
  /** Indica que estamos en Electron (no en navegador) */
  isElectron: true,
  /** Plataforma: 'darwin', 'win32', 'linux' */
  platform: process.platform
};

// ─────────────────────────────────────────────────────────────────────────────
// Multicanal (multicanal.cjs)
// ─────────────────────────────────────────────────────────────────────────────
window.multicanalAPI = {
  /** { posible, activo }: si aquí se puede y si las tarjetas del Synthi están puestas */
  ...ipcRenderer.sendSync('multicanal:estado'),
  /** Vuelve a abrir la aplicación con ellas. Contesta false si se dice que no. */
  pedir: () => ipcRenderer.invoke('multicanal:pedir'),
  /** Las entradas: [{ canales, puerto }], y por cada puerto llegan sus muestras entrelazadas */
  abrirEntradas: () => new Promise(resolve => {
    ipcRenderer.once('multicanal:entradas', ({ ports }, canales) => {
      resolve(ports.map((puerto, i) => ({ puerto, canales: canales[i] })));
    });
    ipcRenderer.send('multicanal:abrirEntradas');
  }),
  cerrarEntradas: () => ipcRenderer.send('multicanal:cerrarEntradas'),
  /** La próxima vez, otra vez con ellas: se había dejado, y se ha vuelto sin cerrar */
  seguir: () => ipcRenderer.send('multicanal:seguir'),
  /** La próxima vez, sin ellas */
  dejar: () => ipcRenderer.send('multicanal:dejar'),
  /** Están puestas pero no sirven */
  fallo: (motivo) => ipcRenderer.send('multicanal:fallo', motivo),
  /** El servidor de sonido propio se ha parado con la aplicación abierta */
  alCaer: (callback) => ipcRenderer.on('multicanal:caido', () => callback()),
  /** A dónde va cada toma en el sistema, y con qué aparatos y programas se puede unir (patchbay.cjs) */
  cables: {
    estado: () => ipcRenderer.invoke('multicanal:cables'),
    alCambiar: (callback) => ipcRenderer.on('multicanal:cables', (event, estado) => callback(estado)),
    /** Lleva una toma a estos sitios y a ninguno más; con null, a donde va de serie */
    poner: (toma, sitios) => ipcRenderer.invoke('multicanal:ponerCables', toma, sitios)
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// El programa que suena (sonidoNativo.cjs); quien lo usa es sonidoNativo.js
// ─────────────────────────────────────────────────────────────────────────────
window.sonidoNativoAPI = {
  /** { posible }: si es Linux y el programa está */
  ...ipcRenderer.sendSync('sonidoNativo:estado'),
  /** Contesta si ha quedado en marcha; si no, el motivo llega por alCaer */
  encender: () => ipcRenderer.invoke('sonidoNativo:encender'),
  apagar: () => ipcRenderer.send('sonidoNativo:apagar'),
  /** Una línea de las de nativo/LEEME.md: «nota 60 100» */
  ordenar: (linea) => ipcRenderer.send('sonidoNativo:orden', linea),
  /** Se ha quedado sin programa sin pedirlo */
  alCaer: (callback) => ipcRenderer.on('sonidoNativo:caido', (event, motivo) => callback(motivo))
};

// ─────────────────────────────────────────────────────────────────────────────
// El motor en C++ para todo el Synthi (motor.cjs), solo si se ha pedido. Quien lo usa es motor/ventana.js. Se espera aquí a
// que diga la frecuencia de la tarjeta: sin ella no puede nacer el contexto
// ─────────────────────────────────────────────────────────────────────────────
if (process.argv.includes('--synthigme-motor')) {
  window.motorAPI = {
    /** Lo que ha dicho el programa al abrir la tarjeta: { hz, bloque, canales… }, o { error } */
    ...ipcRenderer.sendSync('motor:abrir'),
    mandar: (texto) => ipcRenderer.send('motor:ordenes', texto),
    /** Que se empiece a escribir un fichero de tantas pistas: dónde, lo pone la aplicación (grabarMotor.cjs) */
    graba: (pistas, cual) => ipcRenderer.send('motor:graba', pistas, cual),
    alDecir: (callback) => ipcRenderer.on('motor:dice', (event, dichos) => callback(dichos)),
    alCaer: (callback) => ipcRenderer.on('motor:caido', (event, motivo) => callback(motivo)),
    /** El micrófono que tiene puesto el sistema, { nombre, orden }, o null si no se sabe; y cuando cambie (microDelSistema.cjs) */
    microDelSistema: () => ipcRenderer.invoke('motor:micro'),
    alCambiarMicro: (callback) => ipcRenderer.on('motor:otroMicro', (event, el) => callback(el))
  };
  // Suena todo por él: ni la voz suelta a la vez, ni las tarjetas virtuales de multicanal.cjs. Las 16 salidas las pone el programa, sin volver a abrir
  // la aplicación: `activo` lo lleva motor/ventana.js, y es que se han elegido. Las entradas, también él: esto es lo que se contesta si no las ha puesto
  window.sonidoNativoAPI.posible = false;
  const tomas = window.motorAPI.tomas = process.platform === 'linux' && !window.motorAPI.error;
  Object.assign(window.multicanalAPI, {
    posible: tomas, activo: false,
    abrirEntradas: () => Promise.reject(new Error('el motor nuevo no ha puesto las catorce entradas'))
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Los bloques de sonido cortos (bloquesCortos.cjs)
// ─────────────────────────────────────────────────────────────────────────────
window.bloquesCortosAPI = {
  /** { posible, activo }: si es Linux, y si están pedidos */
  ...ipcRenderer.sendSync('bloquesCortos:estado'),
  /** Para la próxima vez que se abra. Contesta por qué no ha podido, o nada si ha ido bien */
  poner: (si) => ipcRenderer.sendSync('bloquesCortos:poner', si)
};

// ─────────────────────────────────────────────────────────────────────────────
// API de Menú nativo (comunicación bidireccional con el menú de Electron)
// ─────────────────────────────────────────────────────────────────────────────
window.descargasAPI = {
  /** Una vez por descarga: callback({ url, estado }), con 'completed', 'cancelled' o 'interrupted' */
  alAcabar: (callback) => {
    const handler = (event, fin) => callback(fin);
    ipcRenderer.on('descarga:fin', handler);
    return () => ipcRenderer.removeListener('descarga:fin', handler);
  }
};

window.menuAPI = {
  /**
   * Escucha acciones del menú nativo (main → renderer)
   * @param {Function} callback - callback({ action, data })
   * @returns {Function} Función para eliminar el listener
   */
  onMenuAction: (callback) => {
    const handler = (event, payload) => callback(payload);
    ipcRenderer.on('menu:action', handler);
    return () => ipcRenderer.removeListener('menu:action', handler);
  },

  /**
   * Envía estado actualizado al menú nativo (renderer → main)
   * @param {Object} state - lo que ha cambiado del estado de menuTemplate.cjs
   */
  syncMenuState: (state) => {
    ipcRenderer.send('menu:syncState', state);
  },

  /**
   * Envía los textos del idioma puesto al menú nativo (renderer → main)
   * @param {{ idioma: string, idiomas: string[], textos: Record<string, string> }} translations
   */
  syncTranslations: (translations) => {
    ipcRenderer.send('menu:syncTranslations', translations);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// API de gestión de energía (prevención de suspensión del sistema)
// ─────────────────────────────────────────────────────────────────────────────
window.powerAPI = {
  /** Bloquea suspensión del sistema (llamar al iniciar audio) */
  preventSleep: () => ipcRenderer.invoke('power:preventSleep'),
  /** Permite suspensión del sistema (se limpia automáticamente al cerrar) */
  allowSleep: () => ipcRenderer.invoke('power:allowSleep')
};

// ─────────────────────────────────────────────────────────────────────────────
// API OSC para comunicación peer-to-peer
// ─────────────────────────────────────────────────────────────────────────────
window.oscAPI = {
  start: (config) => ipcRenderer.invoke('osc:start', config),
  stop: () => ipcRenderer.invoke('osc:stop'),
  send: (address, args) => ipcRenderer.invoke('osc:send', address, args),
  getStatus: () => ipcRenderer.invoke('osc:status'),
  onMessage: (callback) => {
    const handler = (event, data) => {
      callback(data.address, data.args, data.from);
    };
    ipcRenderer.on('osc:message', handler);
    return () => ipcRenderer.removeListener('osc:message', handler);
  },
  addTarget: (host, port) => ipcRenderer.invoke('osc:addTarget', host, port),
  removeTarget: (host, port) => ipcRenderer.invoke('osc:removeTarget', host, port),
  getTargets: () => ipcRenderer.invoke('osc:getTargets')
};
