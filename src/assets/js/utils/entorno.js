/**
 * Dónde corre la página. Lo del escritorio se pregunta por lo que ofrece (`window.oscAPI`, `window.menuAPI`…).
 *
 * @module utils/entorno
 */

/** @returns {boolean} Dentro de la aplicación de Android (capacitor/): lo pone Capacitor antes de cargar la página */
export const enAndroid = () => Boolean(globalThis.window?.Capacitor?.isNativePlatform?.());

/**
 * Llama a lo nuestro de Android (capacitor/nativo/SynthiPlugin.java).
 * @param {string} metodo
 * @param {Object} [datos]
 */
export const nativo = (metodo, datos = {}) => window.Capacitor.nativePromise('Synthi', metodo, datos);
