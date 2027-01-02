/**
 * Electron Main Process
 * 
 * Punto de entrada para la aplicación de escritorio Synthi GME.
 * Carga la aplicación web desde dist-app/index.html con máxima compatibilidad
 * de Web Audio API y AudioWorklet.
 */

const { app, BrowserWindow, dialog, ipcMain, powerSaveBlocker, globalShortcut, utilityProcess, MessageChannelMain } = require('electron');
const path = require('path');
const { createServer } = require('http');
const { readFileSync } = require('fs');
const { rutaLocal } = require('./rutaLocal.cjs');
const { OSCServer } = require('./oscServer.cjs');
const { Multicanal } = require('./multicanal.cjs');
const { SonidoNativo } = require('./sonidoNativo.cjs');
const { Motor, pedido: motorPedido } = require('./motor.cjs');
const { GrabarMotor, sinRutas } = require('./grabarMotor.cjs');
const { MicroDelSistema } = require('./microDelSistema.cjs');
const { BloquesCortos } = require('./bloquesCortos.cjs');
const { AvisosDeArranque } = require('./avisosDeArranque.cjs');
const { abrirAlSalir } = require('./reabrir.cjs');
const { initMenu, rebuildMenu, updateMenuState, updateTranslations, confirmarSalida, confirmarSinGrabacion, avisarCaida, confirmarReinicio, abrirUrl, isQuitConfirmed, setQuitConfirmed } = require('./electronMenu.cjs');

// Establecer nombre de la aplicación (visible en PipeWire/PulseAudio)
app.setName('SynthiGME');

// ─────────────────────────────────────────────────────────────────────────────
// Flags de Chromium para audio
// ─────────────────────────────────────────────────────────────────────────────
// AudioServiceOutOfProcess deshabilitado hace que el audio se procese dentro
// del proceso de la app: en PipeWire/PulseAudio sale con el nombre del ejecutable
// («synthigme») en lugar de "Chromium".
//
// En Linux, Chromium saca los canales que diga el servidor de sonido, y el de
// fábrica dice dos. Para sacarlos todos, multicanal.cjs pone uno propio.
// ─────────────────────────────────────────────────────────────────────────────
app.commandLine.appendSwitch('disable-features', 'AudioServiceOutOfProcess');

// Habilitar SharedArrayBuffer: por él se pasa el multicanal de una tarjeta a la otra
app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer');

const bloquesCortos = new BloquesCortos({ fichero: path.join(app.getPath('userData'), 'bloques-cortos.json') });
bloquesCortos.arrancar(app.commandLine);
const avisosDeArranque = new AvisosDeArranque(path.join(app.getPath('userData'), 'avisos-de-arranque.json'));

// Una sola copia: el puerto del servidor local es fijo y la segunda no podría usarlo. Abrirla
// otra vez trae al frente la que ya está.
const esLaPrimera = app.requestSingleInstanceLock();
if (!esLaPrimera) app.exit(0);

// Antes de que Electron esté listo: Chromium se conecta al servidor de sonido una sola vez
const multicanal = new Multicanal({
  fichero: path.join(app.getPath('userData'), 'multicanal.json'),
  alCaer: () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('multicanal:caido');
  },
  alCambiarCables: (estado) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('multicanal:cables', estado);
  },
  alFaltar: (motivo) => letrero(`La caja de conexiones no puede enseñar los programas ni las tarjetas del sistema: ${motivo}`),
  alTarjeta: (tarjeta) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('motor:dice', [{ tarjeta, deLasTomas: true }]);
  },
  esNuestro: (pid) => app.getAppMetrics().some(p => p.pid === pid)
});
// Antes de arrancar el multicanal, que cambia PULSE_SERVER: el programa que suena va al servidor del sistema
const sonidoNativo = new SonidoNativo({
  env: { ...process.env },
  alCaer: (motivo) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('sonidoNativo:caido', motivo);
  }
});
// El motor en C++ para todo el Synthi, y no solo para una voz (motor.cjs). Escondido: sin SYNTHIGME_MOTOR=1, no hay ninguno
const motor = motorPedido() ? new Motor({
  env: { ...process.env },
  alDecir: (dichos) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('motor:dice', dichos);
  },
  alTomas: (puestas) => multicanal.tomasDelMotor(puestas),
  alGrabar: (graba, dicho) => grabacion.oir(graba, dicho),
  alSoltar: () => { grabado = grabacion?.cortar(); },
  alCaer: (motivo) => {
    if (grabado) motivo += `. Lo que se estaba grabando está en ${grabado}`;
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('motor:caido', motivo);
  }
}) : null;
/** Lo que se graba con él va derecho al disco (grabarMotor.cjs) */
let grabado = null;
const grabacion = motor && new GrabarMotor({
  carpeta: () => app.getPath('downloads'),
  mandar: (orden) => motor.ordenes(orden),
  alAcabar: (graba) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('motor:dice', [{ graba }]);
  },
  letrero,
  preguntar: async (nombre) => (await dialog.showSaveDialog(mainWindow, { defaultPath: path.join(app.getPath('downloads'), nombre), filters: [{ name: 'WAV', extensions: ['wav'] }] })).filePath || null
});
/** Qué micrófono es el de por defecto (microDelSistema.cjs): solo con el motor en C++, que los pide por su nombre */
const microDelSistema = motor && process.platform === 'linux' ? new MicroDelSistema({
  alCambiar: (el) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('motor:otroMicro', el);
  }
}) : null;
/** Algo del motor que tiene que leer quien lo usa (motor/ventana.js) */
function letrero(texto) {
  console.error('[Motor]', texto);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('motor:dice', [{ letrero: texto }]);
}
if (esLaPrimera && !motor) multicanal.arrancar();
let volverAAbrir = false;

app.on('second-instance', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

// Mantener referencia global para evitar garbage collection
let mainWindow = null;
let server = null;
let oscServer = null;
let powerBlockerId = null;

// Tipos MIME para archivos estáticos
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
};

// Puerto fijo para que localStorage e IndexedDB persistan entre sesiones
// (el origen http://127.0.0.1:PORT determina el almacenamiento)
const FIXED_PORT = 49371; // Puerto en rango dinámico/privado (49152-65535)

/**
 * Inicia un servidor HTTP local para servir los archivos. En macOS la aplicación sigue viva sin
 * ventana, y al abrir otra el servidor ya está en marcha.
 */
function startServer(docsPath) {
  if (server?.listening) return Promise.resolve(FIXED_PORT);
  return new Promise((resolve, reject) => {
    server = createServer((req, res) => {
      const delMotor = motor?.sirve(req.url);
      const filePath = delMotor ? '.js' : rutaLocal(docsPath, req.url);
      if (!filePath) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      
      const ext = delMotor ? '.js' : path.extname(filePath);
      const mimeType = mimeTypes[ext] || 'application/octet-stream';
      
      try {
        const content = delMotor ?? (motor && ext === '.html' ? motor.pagina(readFileSync(filePath)) : readFileSync(filePath));
        // Headers para deshabilitar caché de Chromium
        // Esto asegura que siempre se carguen los archivos del paquete actual
        // COOP/COEP headers habilitan SharedArrayBuffer para comunicación lock-free
        // CSP: seguridad del renderer (blob: para AudioWorklet y, en connect-src, para las matrices
        // que la vista WebGL lee como imagen; wss: para la sala; unsafe-inline para estilos dinámicos)
        res.writeHead(200, { 
          'Content-Type': mimeType,
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0',
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'require-corp',
          'Content-Security-Policy': "default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' blob: ws: wss: https://script.google.com https://script.googleusercontent.com; font-src 'self' data:"
        });
        res.end(content);
      } catch (err) {
        res.writeHead(500);
        res.end('Error loading file');
      }
    });
    
    server.listen(FIXED_PORT, '127.0.0.1', () => {
      console.log(`Local server running on http://127.0.0.1:${FIXED_PORT}`);
      resolve(FIXED_PORT);
    });
    
    server.on('error', reject);
  });
}

// Lo que se le da a la página para guardar y despedirse antes de cerrarla sin más
const ESPERA_CIERRE_MS = 5000;

// Deshabilitar aceleración de hardware si causa problemas de audio
// app.disableHardwareAcceleration();

/**
 * Crea la ventana principal de la aplicación
 */
async function createWindow() {
  // Limpiar TODAS las cachés de Chromium al iniciar
  // Esto asegura que siempre se cargue la versión actual del paquete
  const { session } = require('electron');
  const ses = session.defaultSession;

  // La página no sabe si se ha cancelado el diálogo de guardar: se le dice cómo acaba cada descarga
  ses.on('will-download', (e, item, webContents) => {
    const url = item.getURL();
    if (grabacion?.esSuya(item.getMimeType())) {
      e.preventDefault(); // la página no tiene el sonido: se guarda el fichero del programa
      grabacion.guardar(item.getFilename()).then((estado) => { if (!webContents.isDestroyed()) webContents.send('descarga:fin', { url, estado }); });
      return;
    }
    item.once('done', (_, estado) => { if (!webContents.isDestroyed()) webContents.send('descarga:fin', { url, estado }); });
  });
  
  // Conceder acceso MIDI automáticamente (sin popup de permisos)
  ses.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'midi' || permission === 'midiSysex') {
      callback(true);
      return;
    }
    callback(true);
  });

  // Limpiar caché HTTP
  await ses.clearCache();
  
  // Limpiar caché de código (V8 bytecode cache)
  await ses.clearCodeCaches({});
  
  // Limpiar datos de almacenamiento excepto localStorage/IndexedDB (preferencias de usuario)
  await ses.clearStorageData({
    storages: ['serviceworkers', 'cachestorage', 'shadercache', 'websql']
  });
  
  // Iniciar servidor local
  const appPath = path.join(__dirname, '../dist-app');
  let port;
  try {
    port = await startServer(appPath);
  } catch (err) {
    console.error('No se pudo abrir el servidor local:', err);
    dialog.showErrorBox('Synthi GME', err.code === 'EADDRINUSE'
      ? avisosDeArranque.texto('startup.portInUse', { port: FIXED_PORT })
      : avisosDeArranque.texto('startup.failed', { reason: err.message }));
    app.exit(1);
    return;
  }
  
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1024,
    minHeight: 600,
    title: 'Synthi GME',
    icon: path.join(__dirname, '../dist-app/assets/pwa/icons/app-icon-512.png'),
    webPreferences: {
      // Seguridad: deshabilitar integración con Node.js en el renderer
      nodeIntegration: false,
      // NOTA: contextIsolation deshabilitado: el preload cuelga sus API de window, y por
      // ellas pasan los puertos de las entradas multicanal
      // Seguro porque: cargamos desde localhost, nodeIntegration=false
      contextIsolation: false,
      // La página corre encerrada, como en Chrome: por eso el preload solo puede pedir 'electron'
      sandbox: true,
      // Preload script para exponer APIs seguras (OSC, etc.)
      preload: path.join(__dirname, 'preload.cjs'),
      ...(motor && { additionalArguments: ['--synthigme-motor'] }),
      // Permitir autoplay de audio (necesario para síntesis)
      autoplayPolicy: 'no-user-gesture-required'
    }
  });

  // Los enlaces de fuera se abren en el navegador del sistema, no en otra ventana de la aplicación;
  // y un enlace o un fichero soltado encima no se lleva por delante lo que haya abierto
  const origen = `http://127.0.0.1:${port}`;
  const fuera = (url) => { if (/^(https?|mailto):/i.test(url)) abrirUrl(url); };
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    fuera(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (URL.canParse(url) && new URL(url).origin === origen) return;
    e.preventDefault();
    fuera(url);
  });

  // Cargar desde servidor local
  mainWindow.loadURL(`http://127.0.0.1:${port}/`).catch(err => {
    console.error('Error loading:', err);
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Bloquear atajos de recarga y zoom nativo de Chromium
  // Recarga: F5, Ctrl+R → bloqueados para evitar reinicios accidentales
  // Zoom: Ctrl+/-, Ctrl+0 → bloqueados para que los maneje el menú nativo
  //   (el menú envía acciones al renderer que hacen zoom en el canvas)
  // ─────────────────────────────────────────────────────────────────────────
  mainWindow.webContents.on('before-input-event', (event, input) => {
    const isRefresh =
      input.key === 'F5' ||
      (input.control && input.key === 'r') ||
      (input.control && input.shift && input.key === 'R');
    // Bloquear zoom nativo de Chromium (Ctrl+Plus, Ctrl+Minus, Ctrl+0)
    // NOTA: event.preventDefault() aquí también bloquea los accelerators del menú
    // nativo en Linux, así que enviamos la acción directamente vía IPC.
    const isZoom = input.control && (
      input.key === '+' || input.key === '=' ||
      input.key === '-' || input.key === '_' ||
      input.key === '0'
    );
    if (isRefresh || isZoom) {
      event.preventDefault();
    }
    // Despachar acciones de zoom manualmente (los accelerators no llegan al menú)
    if (isZoom && input.type === 'keyDown') {
      if (input.key === '+' || input.key === '=') {
        mainWindow.webContents.send('menu:action', { action: 'zoomIn' });
      } else if (input.key === '-' || input.key === '_') {
        mainWindow.webContents.send('menu:action', { action: 'zoomOut' });
      } else if (input.key === '0') {
        mainWindow.webContents.send('menu:action', { action: 'zoomReset' });
      }
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Restaurar menú nativo tras salir de fullscreen
  // document.requestFullscreen() en Electron dispara AMBOS eventos:
  //   enter-full-screen (native) + enter-html-full-screen
  // Al salir, setMenuBarVisibility(true) no basta porque Electron no
  // re-renderiza el menú. Solución: reconstruir el menú completo y
  // forzar foco de la ventana con un delay para que la transición termine.
  // ─────────────────────────────────────────────────────────────────────────
  const restoreMenuAfterFullscreen = () => {
    setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      mainWindow.setAutoHideMenuBar(false);
      mainWindow.setMenuBarVisibility(true);
      rebuildMenu();
      mainWindow.focus();
    }, 200);
  };

  mainWindow.on('leave-full-screen', restoreMenuAfterFullscreen);
  mainWindow.on('leave-html-full-screen', restoreMenuAfterFullscreen);

  // Abrir DevTools en desarrollo (descomentar si necesario)
  // mainWindow.webContents.openDevTools();

  // ───────────────────────────────────────────────────────────────────────────
  // Confirmación de cierre (Alt+F4, botón X de ventana)
  // Si el usuario no ha confirmado vía menú, mostrar diálogo de confirmación
  // ───────────────────────────────────────────────────────────────────────────
  let respaldo = null;
  mainWindow.on('close', async (e) => {
    if (isQuitConfirmed()) { // Ya confirmado, aquí o desde el menú
      clearTimeout(respaldo);
      respaldo = setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.destroy();
      }, ESPERA_CIERRE_MS);
      return;
    }
    e.preventDefault();
    if (await confirmarSalida()) cerrarDeVerdad();
  });

  // close() y no destroy(): así la página se entera (beforeunload) y guarda la sesión al salir.
  // Si está colgada no contesta, y se cierra igual.
  const cerrarDeVerdad = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    setQuitConfirmed(true);
    mainWindow.close();
  };

  // La página pide no irse cuando está grabando. Electron le hace caso sin decir nada: hay que preguntar.
  mainWindow.webContents.on('will-prevent-unload', (e) => {
    clearTimeout(respaldo);
    if (confirmarSinGrabacion()) {
      e.preventDefault(); // en este evento quiere decir «que se vaya»
    } else {
      setQuitConfirmed(false);
      volverAAbrir = false;
    }
  });

  sonidoNativo.seguirA(mainWindow.webContents);
  motor?.seguirA(mainWindow.webContents);

  // Si la página se cae (sin memoria, por ejemplo) la ventana se queda en blanco
  mainWindow.webContents.on('render-process-gone', async (e, { reason }) => {
    if (reason === 'clean-exit' || isQuitConfirmed()) return;
    console.error('La página se ha caído:', reason);
    const recargar = await avisarCaida();
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (recargar) mainWindow.reload();
    else cerrarDeVerdad();
  });

  // Manejar cierre de ventana
  mainWindow.on('closed', () => {
    clearTimeout(respaldo);
    setQuitConfirmed(false); // en macOS la aplicación sigue, y la próxima ventana pregunta otra vez
    mainWindow = null;
  });

  // Menú nativo (menuTemplate.cjs)
  initMenu(mainWindow);
}

// ─────────────────────────────────────────────────────────────────────────────
// Handlers IPC para Menú nativo (sincronización bidireccional)
// ─────────────────────────────────────────────────────────────────────────────

// Renderer → Main: sincronizar estado de checkboxes del menú
ipcMain.on('menu:syncState', (event, state) => {
  updateMenuState(state);
});

// Renderer → Main: sincronizar traducciones del menú
ipcMain.on('menu:syncTranslations', (event, nuevos) => {
  updateTranslations(nuevos);
  avisosDeArranque.guardar(nuevos.textos);
  // Actualizar título de la ventana con la traducción del idioma activo
  const titulo = nuevos.textos['app.windowTitle'];
  if (mainWindow && titulo) mainWindow.setTitle(titulo);
});

// ─────────────────────────────────────────────────────────────────────────────
// Prevención de suspensión del sistema
// Bloquea apagado de pantalla y suspensión mientras el motor de audio está activo.
// El renderer activa/desactiva al iniciar/detener el audio.
// ─────────────────────────────────────────────────────────────────────────────

ipcMain.handle('power:preventSleep', () => {
  if (powerBlockerId !== null && powerSaveBlocker.isStarted(powerBlockerId)) {
    return { success: true, alreadyActive: true };
  }
  powerBlockerId = powerSaveBlocker.start('prevent-display-sleep');
  console.log('[Power] Sleep prevention activated (id:', powerBlockerId, ')');
  return { success: true };
});

ipcMain.handle('power:allowSleep', () => {
  if (powerBlockerId !== null && powerSaveBlocker.isStarted(powerBlockerId)) {
    powerSaveBlocker.stop(powerBlockerId);
    console.log('[Power] Sleep prevention deactivated');
    powerBlockerId = null;
    return { success: true };
  }
  return { success: true, alreadyInactive: true };
});

// ─────────────────────────────────────────────────────────────────────────────
// Configuración OSC
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Inicializa el servidor OSC para comunicación peer-to-peer
 * @param {Object} [config] - Configuración opcional
 * @param {number} [config.port] - Puerto UDP (default: 57121)
 * @see /OSC.md - Documentación del protocolo
 */
function initOSCServer(config = {}) {
  oscServer = new OSCServer(config);
  
  // Callback cuando se recibe un mensaje OSC de la red
  oscServer.onMessage = (address, args, rinfo) => {
    // Reenviar mensaje al renderer process
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('osc:message', { address, args, from: rinfo.address });
    }
  };
  
  oscServer.onError = (err) => {
    console.error('[OSC] Error:', err.message);
  };
  
  oscServer.onReady = () => {
    console.log('[OSC] Servidor listo en puerto', oscServer.config.port);
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Handlers IPC para OSC (comunicación main <-> renderer)
// ─────────────────────────────────────────────────────────────────────────────

// Iniciar servidor OSC
ipcMain.handle('osc:start', async (event, config = {}) => {
  // Si hay servidor activo con puerto diferente, detenerlo
  if (oscServer && oscServer.running && config.port && oscServer.config.port !== config.port) {
    await oscServer.stop();
    oscServer = null;
  }
  
  if (!oscServer) initOSCServer(config);
  try {
    await oscServer.start();
    return { success: true, status: oscServer.getStatus() };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Detener servidor OSC
ipcMain.handle('osc:stop', async () => {
  if (oscServer) {
    await oscServer.stop();
    return { success: true };
  }
  return { success: false, error: 'Servidor no inicializado' };
});

// Enviar mensaje OSC
ipcMain.handle('osc:send', (event, address, args) => {
  if (oscServer && oscServer.running) {
    return oscServer.send(address, args);
  }
  return false;
});

// Obtener estado del servidor OSC
ipcMain.handle('osc:status', () => {
  if (oscServer) {
    return oscServer.getStatus();
  }
  return { running: false };
});

// Añadir target unicast (para enviar a SuperCollider u otras apps)
ipcMain.handle('osc:addTarget', (event, host, port) => {
  if (oscServer) {
    oscServer.addUnicastTarget(host, port);
    return { success: true, targets: oscServer.getUnicastTargets() };
  }
  return { success: false, error: 'Servidor no inicializado' };
});

// Eliminar target unicast
ipcMain.handle('osc:removeTarget', (event, host, port) => {
  if (oscServer) {
    oscServer.removeUnicastTarget(host, port);
    return { success: true, targets: oscServer.getUnicastTargets() };
  }
  return { success: false, error: 'Servidor no inicializado' };
});

// Obtener targets unicast
ipcMain.handle('osc:getTargets', () => {
  if (oscServer) {
    return oscServer.getUnicastTargets();
  }
  return [];
});

// ─────────────────────────────────────────────────────────────────────────────
// Multicanal con el servidor de sonido propio (multicanal.cjs)
// ─────────────────────────────────────────────────────────────────────────────

ipcMain.on('multicanal:estado', (event) => { event.returnValue = multicanal.estado(); });

// Entrar en el modo pide volver a abrir la aplicación. Contesta si se va a hacer.
ipcMain.handle('multicanal:pedir', async () => {
  if (!await confirmarReinicio()) return false;
  multicanal.pedir(true);
  volverAAbrir = true;
  setQuitConfirmed(true);
  mainWindow.close();
  return true;
});

// Las entradas las lee un proceso aparte, y van directas al hilo de audio de la página
let lector = null;
ipcMain.on('multicanal:abrirEntradas', (event) => {
  lector?.kill();
  lector = utilityProcess.fork(path.join(__dirname, 'entradas.cjs'), [], { serviceName: 'SynthiGME entradas' });
  const tuberias = multicanal.tuberias();
  const canales = tuberias.map(() => new MessageChannelMain());
  lector.postMessage(tuberias, canales.map(c => c.port1));
  event.sender.postMessage('multicanal:entradas', tuberias.map(t => t.canales), canales.map(c => c.port2));
});
ipcMain.on('multicanal:cerrarEntradas', () => {
  lector?.kill();
  lector = null;
});

ipcMain.on('multicanal:seguir', () => multicanal.pedir(true));
ipcMain.on('multicanal:dejar', () => multicanal.pedir(false));
ipcMain.on('multicanal:fallo', (event, motivo) => multicanal.fallo(motivo));

// Los cables con los programas y aparatos del sistema (patchbay.cjs)
ipcMain.handle('multicanal:cables', () => multicanal.cables?.estado() ?? { vivo: false });
ipcMain.handle('multicanal:ponerCables', async (event, toma, sitios) => {
  if (!motor) return multicanal.cables?.poner(toma, sitios);
  // Con el motor las tomas van y vienen, y deshacer puede llegar cuando ya no están. La página no enseña este fallo: se enseña aquí
  try {
    if (!multicanal.cables) throw new Error('las dieciséis salidas no están puestas');
    await multicanal.cables.poner(toma, sitios);
  } catch (err) {
    letrero(`No se ha cambiado la conexión: ${err.message}`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// El programa que suena (sonidoNativo.cjs)
// ─────────────────────────────────────────────────────────────────────────────

ipcMain.on('sonidoNativo:estado', (event) => { event.returnValue = sonidoNativo.estado(); });
ipcMain.handle('sonidoNativo:encender', () => sonidoNativo.encender());
ipcMain.on('sonidoNativo:apagar', () => sonidoNativo.parar());
ipcMain.on('sonidoNativo:orden', (event, linea) => sonidoNativo.ordenar(linea));

// El motor en C++ (motor.cjs)
if (motor) {
  ipcMain.on('motor:abrir', async (event) => { const dicho = await motor.paraLaPagina(), queda = grabacion.sinGuardar(); event.returnValue = queda ? { ...dicho, letrero: queda } : dicho; });
  ipcMain.on('motor:ordenes', (event, texto) => motor.ordenes(sinRutas(texto)));
  ipcMain.on('motor:graba', (event, pistas, cual) => grabacion.empezar(pistas, cual));
  ipcMain.handle('motor:micro', () => microDelSistema?.cual() ?? null);
}

// Los bloques de sonido cortos (bloquesCortos.cjs)
ipcMain.on('bloquesCortos:estado', (event) => { event.returnValue = bloquesCortos.estado(); });
ipcMain.on('bloquesCortos:poner', (event, si) => { event.returnValue = bloquesCortos.poner(si); });

// Cuando Electron esté listo, crear ventana
app.whenReady().then(() => {
  if (!esLaPrimera) return;
  motor?.encender(); // mientras se abre la ventana, que lo va a esperar
  createWindow();
  
  // Inicializar servidor OSC (no iniciado hasta que el usuario lo active)
  initOSCServer();

  // ───────────────────────────────────────────────────────────────────────────
  // Atajos de teclado globales (funcionan sin foco de la app)
  // Útiles durante actuaciones en directo cuando se usa otra aplicación.
  // Ctrl+Shift+M: silenciar/desilenciar (igual que Teams/Zoom)
  // NOTA: Cmd+M en macOS es "minimizar ventana", por eso usamos Shift+M
  // ───────────────────────────────────────────────────────────────────────────
  globalShortcut.register('CommandOrControl+Shift+M', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('menu:action', { action: 'toggleMute' });
    }
  });

  // En macOS, recrear ventana si se hace clic en el dock
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Salir cuando todas las ventanas estén cerradas (excepto en macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Limpiar recursos al salir
app.on('will-quit', async () => {
  // Liberar atajos globales
  globalShortcut.unregisterAll();

  sonidoNativo.pararYa();
  motor?.pararYa();
  multicanal.parar();
  microDelSistema?.parar();
  const sinGuardar = grabacion?.sinGuardar(); // cerrar la ventana grabando
  if (sinGuardar) dialog.showMessageBoxSync({ type: 'info', title: 'Synthi GME', message: sinGuardar });
  if (volverAAbrir) {
    const args = process.argv.slice(1);
    if (process.env.APPIMAGE) abrirAlSalir(process.env.APPIMAGE, args);
    else app.relaunch({ args });
  }

  // Desactivar bloqueo de suspensión
  if (powerBlockerId !== null && powerSaveBlocker.isStarted(powerBlockerId)) {
    powerSaveBlocker.stop(powerBlockerId);
    powerBlockerId = null;
  }

  if (oscServer && oscServer.running) {
    await oscServer.stop();
  }
  if (server) {
    server.close();
  }
});

// Manejar errores no capturados
process.on('uncaughtException', (error) => {
  console.error('Error no capturado:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Promise no capturada:', reason);
});
