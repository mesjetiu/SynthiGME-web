/**
 * El menú nativo: lo monta con lo que dice menuTemplate.cjs y guarda el estado y los textos
 * que manda la aplicación (ui/electronMenuBridge.js, por menu:syncState y
 * menu:syncTranslations). Lo que se pulsa vuelve por 'menu:action'.
 */

const { execFile } = require('child_process');
const { Menu, app, shell, dialog } = require('electron');
const { plantillaMenu, plantillaMinima, ESTADO_INICIAL } = require('./menuTemplate.cjs');

/** @type {BrowserWindow|null} */
let mainWindow = null;

/** El usuario ya ha dicho que sí, que quiere salir */
let _quitConfirmed = false;

let estado = { ...ESTADO_INICIAL };
/** Todos los textos de la web en el idioma puesto, o null si aún no han llegado */
let textos = null;
let idiomas = { actual: 'en', todos: [] };

/** @param {string} clave @param {string} [sinTextos] - para los diálogos de antes de que arranque la aplicación */
function t(clave, sinTextos = clave) {
  return textos?.[clave] || sinTextos;
}

/**
 * Pulsar el menú nativo no es, para Chromium, un gesto del usuario en la página, y sin gesto no deja
 * abrir el selector de ficheros: «Importar» no hacía nada. El `true` se lo da por hecho.
 */
async function enviar(action, data) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const { webContents } = mainWindow;
  await webContents.executeJavaScript('0', true).catch(() => {});
  if (!webContents.isDestroyed()) webContents.send('menu:action', { action, data });
}

async function confirmar(tipo, boton, mensaje) {
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: tipo,
    buttons: [boton, t('common.cancel', 'Cancel')],
    defaultId: 1,
    cancelId: 1,
    title: boton,
    message: mensaje
  });
  return response === 0;
}

const sistema = {
  async recargar() {
    if (!mainWindow) return;
    if (await confirmar('warning', t('menu.file.reload', 'Reload'),
      t('menu.file.reload.confirm', 'Reload the application? Unsaved changes will be lost.'))) mainWindow.reload();
  },
  async salir() {
    if (!mainWindow) { app.quit(); return; }
    if (await confirmar('question', t('menu.file.quit', 'Quit'), t('menu.file.quit.confirm', 'Quit the application?'))) {
      _quitConfirmed = true;
      app.quit();
    }
  },
  devTools() { mainWindow?.webContents.toggleDevTools(); },
  abrirUrl(url) {
    shell.openExternal(url).catch(err => {
      console.error('[Menu] No se pudo abrir', url, err);
      if (process.platform === 'win32') return;
      execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], (e) => {
        if (e) console.error('[Menu] Tampoco con el comando del sistema:', e);
      });
    });
  }
};

/** Monta el menú con el estado y los textos que haya. */
function rebuildMenu() {
  const plantilla = textos
    ? plantillaMenu({ t, estado, idiomas, mac: process.platform === 'darwin', enviar, sistema })
    : plantillaMinima({ sistema });
  Menu.setApplicationMenu(Menu.buildFromTemplate(plantilla));
}

/** @param {Partial<typeof ESTADO_INICIAL>} parcial - lo que ha cambiado */
function updateMenuState(parcial) {
  estado = { ...estado, ...parcial };
  rebuildMenu();
}

/** @param {{ idioma: string, idiomas: string[], textos: Record<string, string> }} nuevos */
function updateTranslations(nuevos) {
  textos = nuevos.textos;
  idiomas = { actual: nuevos.idioma, todos: nuevos.idiomas };
  rebuildMenu();
}

/** @param {BrowserWindow} win */
function initMenu(win) {
  mainWindow = win;
  rebuildMenu();
}

module.exports = {
  initMenu,
  rebuildMenu,
  updateMenuState,
  updateTranslations,
  abrirUrl: sistema.abrirUrl,
  /** Va a cerrarse o recargarse a media grabación. Contesta en el acto: el evento no espera. */
  confirmarSinGrabacion: () => dialog.showMessageBoxSync(mainWindow, {
    type: 'warning',
    buttons: [t('common.yes', 'Yes'), t('common.no', 'No')],
    defaultId: 1,
    cancelId: 1,
    title: 'Synthi GME',
    message: !estado.recording && (estado.sesion.grabando || !estado.sesion.guardada)
      ? t('sesion.lost.quit', 'There is a recorded session that has not been saved, and it will be lost. Continue anyway?')
      : t('menu.file.recordingLost', 'A recording is in progress and will be lost. Continue anyway?')
  }) === 0,
  /** @returns {Promise<boolean>} true si quiere recargar */
  avisarCaida: async () => (await dialog.showMessageBox(mainWindow, {
    type: 'error',
    buttons: [t('menu.file.reload', 'Reload'), t('menu.file.quit', 'Quit')],
    defaultId: 0,
    cancelId: 0,
    title: 'Synthi GME',
    message: t('menu.file.crashed', 'The application has stopped working. Reload it?')
  })).response === 0,
  confirmarReinicio: () => confirmar('question', t('menu.multicanal.reiniciar', 'Restart'), t('menu.multicanal.aviso', 'Multichannel needs the application to restart. Restart now?')),
  confirmarSalida: () => confirmar('question', t('menu.file.quit', 'Quit'), t('menu.file.quit.confirm', 'Quit the application?')),
  isQuitConfirmed: () => _quitConfirmed,
  setQuitConfirmed: (si) => { _quitConfirmed = si; }
};
