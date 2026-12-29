/**
 * El menú de escritorio entero en un test: electron/electronMenu.cjs con un Electron de mentira
 * a un lado, y al otro la web de verdad (Ajustes, barra rápida, puente) en jsdom. Entre los dos
 * solo pasa lo que pasaría por IPC, copiado como lo copia Electron.
 */
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://127.0.0.1:49371/', pretendToBeVisual: true });
const { window } = dom;
for (const k of ['document', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'HTMLElement', 'Element', 'Node',
  'localStorage', 'MutationObserver', 'navigator', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: window[k], configurable: true, writable: true });
}
Object.defineProperty(globalThis, 'window', { value: window, configurable: true, writable: true });
// Lo que Chromium tiene y jsdom no
window.navigator.wakeLock = { request: async () => ({ release: async () => {}, addEventListener() {} }) };
window.navigator.mediaDevices = { enumerateDevices: async () => [], addEventListener() {} };
window.matchMedia = globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} });
window.ResizeObserver = globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

// ─── Al otro lado: Electron ───
export const nativo = { plantilla: null, dialogos: [], urls: [], recargas: 0, salidas: 0, respuesta: 1, montajes: 0, gestos: 0, gestosAlLlegar: [] };
let alRenderer = () => {};
export const ventana = {
  isDestroyed: () => false,
  reload: () => { nativo.recargas++; },
  webContents: {
    isDestroyed: () => false,
    executeJavaScript: async (_, gesto) => { if (gesto) nativo.gestos++; },
    send: (canal, carga) => {
      if (canal === 'menu:action') nativo.gestosAlLlegar.push(nativo.gestos);
      alRenderer(canal, structuredClone(carga));
    },
    toggleDevTools() {}
  }
};
const rutaElectron = require.resolve('electron');
require.cache[rutaElectron] = {
  id: rutaElectron, filename: rutaElectron, loaded: true,
  exports: {
    Menu: { buildFromTemplate: (p) => p, setApplicationMenu: (p) => { nativo.plantilla = p; nativo.montajes++; } },
    app: { quit: () => { nativo.salidas++; } },
    shell: { openExternal: async (url) => { nativo.urls.push(url); } },
    dialog: { showMessageBox: async (_, opciones) => { nativo.dialogos.push(opciones); return { response: nativo.respuesta }; } }
  }
};
export const electronMenu = require('../../electron/electronMenu.cjs');

// ─── Lo que pone preload.cjs ───
export const enviados = { estado: 0, textos: 0 };
window.menuAPI = {
  onMenuAction: (cb) => { alRenderer = (canal, carga) => { if (canal === 'menu:action') cb(carga); }; },
  syncMenuState: (e) => { enviados.estado++; electronMenu.updateMenuState(structuredClone(e)); },
  syncTranslations: (x) => { enviados.textos++; electronMenu.updateTranslations(structuredClone(x)); }
};
// Con el programa de sonido aparte, que en la web no está
window.sonidoNativoAPI = { posible: true, encender: async () => true, apagar() {}, ordenar() {}, alCaer() {} };
// Y en Linux, con los bloques cortos
window.bloquesCortosAPI = { posible: true, activo: false, poner: () => '' };
window.oscAPI = {
  getStatus: async () => ({ running: false }), getTargets: async () => [], onMessage: () => () => {},
  start: async () => ({ success: true }), stop: async () => ({ success: true }), send: async () => {},
  addTarget: async () => [], removeTarget: async () => []
};

/** Deja pasar lo pendiente (la sincronización va en una microtarea y el cambio de idioma es asíncrono) */
export const esperar = (ms = 0) => new Promise(r => setTimeout(r, ms));

/** Todas las opciones del menú, sin rayas, con los menús en los que cuelgan */
export function opcionesDelMenu(items = nativo.plantilla, padres = []) {
  return items.filter(i => i.type !== 'separator')
    .flatMap(i => [{ item: i, padres }, ...(i.submenu ? opcionesDelMenu(i.submenu, [...padres, i]) : [])]);
}

export const opcion = (id) => opcionesDelMenu().find(o => o.item.id === id)?.item;

/** Pulsa como Electron: mueve la marca antes de llamar, y lo deshabilitado no responde */
export async function pulsar(id) {
  const item = opcion(id);
  if (!item) throw new Error(`No hay ninguna opción «${id}» en el menú`);
  if (item.enabled === false) throw new Error(`«${id}» está deshabilitada`);
  if (item.type === 'checkbox') item.checked = !item.checked;
  if (item.type === 'radio') item.checked = true;
  item.click(item);
  await esperar();
}

/** Monta la web con todo lo que tiene que ver con el menú, y los une. */
export async function montar(idioma = 'es') {
  const { setLogLevel, LogLevel } = await import('../../src/assets/js/utils/logger.js');
  setLogLevel(LogLevel.WARN);
  const i18n = await import('../../src/assets/js/i18n/index.js');
  await i18n.setLocale(idioma);
  const { SettingsModal } = await import('../../src/assets/js/ui/settingsModal.js');
  const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
  const { RecordingSettingsModal } = await import('../../src/assets/js/ui/recordingSettingsModal.js');
  const { RecordingEngine } = await import('../../src/assets/js/core/recordingEngine.js');
  const { setupMobileQuickActionsBar } = await import('../../src/assets/js/ui/quickbar.js');
  const { initElectronMenuBridge } = await import('../../src/assets/js/ui/electronMenuBridge.js');
  const ajustes = new SettingsModal({
    audioSettingsModal: new AudioSettingsModal({}),
    recordingSettingsModal: new RecordingSettingsModal({ recordingEngine: new RecordingEngine(null), outputCount: 8 })
  });
  setupMobileQuickActionsBar();
  electronMenu.initMenu(ventana);
  const minima = nativo.plantilla;
  initElectronMenuBridge({ ajustes });
  await esperar();
  return { ajustes, i18n, minima };
}
