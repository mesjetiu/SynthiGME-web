// Módulo de registro del Service Worker
// Gestiona actualizaciones y prompts al usuario

import { enAndroid } from './entorno.js';
import { buscarApk } from './apkNuevo.js';
import { t } from '../i18n/index.js';
import { ConfirmDialog } from '../ui/confirmDialog.js';
import { createLogger } from './logger.js';

const log = createLogger('ServiceWorker');

/** Referencia al registro del SW */
let swRegistration = null;

/** Worker en espera de activación */
let waitingWorker = null;

/** Evita recargas múltiples */
let refreshing = false;

/** Callbacks para notificar cuando hay actualización disponible */
const updateCallbacks = [];

/**
 * Registra un callback para ser notificado cuando hay actualización disponible
 * @param {Function} callback
 * @returns {Function} Función para cancelar la suscripción
 */
export function onUpdateAvailable(callback) {
  updateCallbacks.push(callback);
  // Si ya hay una actualización pendiente, notificar inmediatamente
  if (waitingWorker || swRegistration?.waiting) {
    callback(true);
  }
  return () => {
    const idx = updateCallbacks.indexOf(callback);
    if (idx >= 0) updateCallbacks.splice(idx, 1);
  };
}

/** En Android, la versión publicada más nueva que esta, si la hay. */
let apkNuevo = null;

/**
 * Notifica a todos los listeners que hay actualización
 */
function notifyUpdateAvailable() {
  updateCallbacks.forEach(cb => {
    try { cb(true); } catch (e) { log.error(' Error en callback:', e); }
  });
}

/**
 * Lo que la página cargó antes de que hubiera service worker no pasó por él: se le
 * pasa la lista para que lo guarde, y la aplicación abra sin red tras una sola visita.
 */
function guardarLoYaCargado() {
  const urls = performance.getEntriesByType('resource')
    .map(r => r.name)
    .filter(u => u.startsWith(new URL('./', window.location.href).href));
  navigator.serviceWorker.controller?.postMessage({ type: 'GUARDAR', urls });
}

/**
 * Registra el Service Worker y gestiona actualizaciones.
 * No se registra en Electron ni en el envoltorio de Android: allí los ficheros ya
 * vienen dentro de la aplicación, y su caché serviría los de la versión anterior.
 */
export function registerServiceWorker() {
  // En Electron no usar Service Worker - no es PWA
  if (typeof window.oscAPI !== 'undefined') {
    log.info('Entorno Electron detectado, saltando registro de Service Worker');
    return;
  }
  
  if (enAndroid()) {
    log.info('Envoltorio de Android detectado, saltando registro de Service Worker');
    // Con el arranque ya acabado, y sin molestar: enciende el punto de Ajustes
    setTimeout(checkForUpdates, 20000).unref?.();
    return;
  }

  if (!('serviceWorker' in navigator)) return;

  // En la primera visita no hay ninguno, y el recién instalado toma la página
  // (clients.claim): ni es una actualización ni hay que recargar a quien acaba de llegar
  let habiaControlador = !!navigator.serviceWorker.controller;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaControlador) {
      habiaControlador = true;
      guardarLoYaCargado();
      // Y otra vez al rato: lo que estaba a medio bajar no sale aún en la lista
      setTimeout(guardarLoYaCargado, 5000);
      return;
    }
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  const promptUserToRefresh = async (worker) => {
    if (!worker || !habiaControlador) return;
    waitingWorker = worker;
    notifyUpdateAvailable();
    
    const result = await ConfirmDialog.show({
      title: t('update.available'),
      confirmText: t('update.installNow'),
      cancelText: t('update.later')
    });
    if (result.confirmed) {
      worker.postMessage({ type: 'SKIP_WAITING' });
    }
    // Si dice no, el worker queda en espera y el puntito en ajustes indica que hay actualización
  };

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then(registration => {
      swRegistration = registration;
      
      if (registration.update) {
        registration.update().catch(() => {});
      }

      if (registration.waiting) {
        waitingWorker = registration.waiting;
        promptUserToRefresh(registration.waiting);
      }

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed') {
            promptUserToRefresh(newWorker);
          }
        });
      });
    })
    .catch(error => {
      log.error('No se pudo registrar el service worker:', error);
    });
}

/** Estado en que acaba un worker que se está instalando, o null si no hay ninguno. */
function terminaDeBajar(worker) {
  if (!worker) return Promise.resolve(null);
  return new Promise(resolve => {
    const mirar = () => { if (worker.state !== 'installing') resolve(worker.state); };
    worker.addEventListener('statechange', mirar);
    mirar();
  });
}

/**
 * Busca actualizaciones manualmente.
 * @returns {Promise<{found: boolean, waiting: boolean, error?: string}>}
 */
export async function checkForUpdates() {
  if (enAndroid()) {
    try {
      apkNuevo = await buscarApk(window.__synthBuildVersion);
      if (apkNuevo) notifyUpdateAvailable();
      return { found: Boolean(apkNuevo), waiting: Boolean(apkNuevo) };
    } catch (err) {
      log.warn('No se ha podido mirar si hay otra versión:', err);
      return { found: false, waiting: false, error: err.message };
    }
  }

  if (!swRegistration) {
    return { found: false, waiting: false, error: 'no-sw' };
  }
  
  try {
    await swRegistration.update();
    
    // Si hay versión nueva, a medio bajar: hasta que no termine no se sabe si hay algo que instalar
    if (await terminaDeBajar(swRegistration.installing) === 'redundant') {
      return { found: false, waiting: false, error: 'install-failed' };
    }
    
    const hasWaiting = !!swRegistration.waiting;
    if (hasWaiting) {
      waitingWorker = swRegistration.waiting;
      notifyUpdateAvailable();
    }
    
    return { found: hasWaiting, waiting: hasWaiting };
  } catch (err) {
    log.error(' Error checking for updates:', err);
    return { found: false, waiting: false, error: err.message };
  }
}

/**
 * Aplica una actualización pendiente (si existe).
 * @returns {boolean} true si había un SW waiting
 */
export function applyUpdate() {
  if (apkNuevo) {
    window.open(apkNuevo.url, '_blank');
    return true;
  }

  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }
  
  if (swRegistration?.waiting) {
    swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }
  
  return false;
}

/**
 * Verifica si hay una actualización pendiente.
 * @returns {boolean}
 */
export function hasWaitingUpdate() {
  return !!(apkNuevo || waitingWorker || swRegistration?.waiting);
}

