/**
 * Sistema de internacionalización (i18n) ligero
 * 
 * Carga dinámica de locales, función t() para traducir,
 * y detección automática del idioma del navegador.
 * 
 * Los archivos de locale se generan desde translations.yaml
 * con: npm run build:i18n
 */

import { guardarAjuste } from '../utils/almacen.js';
import { SUPPORTED_LOCALES, DEFAULT_LOCALE } from './locales/_meta.js';
import { createLogger } from '../utils/logger.js';
import { STORAGE_KEYS } from '../utils/constants.js';

const log = createLogger('i18n');

/** Cache de traducciones cargadas */
const locales = {};

/** Idioma actual */
let currentLocale = DEFAULT_LOCALE;

/** Callbacks para notificar cambios de idioma */
const changeListeners = [];

/**
 * Detecta el idioma preferido del navegador
 * @returns {string} Código de idioma soportado
 */
function detectBrowserLocale() {
  const browserLang = navigator.language?.split('-')[0] || DEFAULT_LOCALE;
  return SUPPORTED_LOCALES.includes(browserLang) ? browserLang : DEFAULT_LOCALE;
}

/**
 * Inicializa el sistema i18n
 * Carga el idioma guardado o detecta del navegador
 */
export async function initI18n() {
  const saved = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
  const locale = saved && SUPPORTED_LOCALES.includes(saved) 
    ? saved 
    : detectBrowserLocale();
  
  await loadLocale(locale);
  return locale;
}

/**
 * Carga un archivo de locale
 * @param {string} lang - Código de idioma (es, en)
 */
export async function loadLocale(lang) {
  if (!SUPPORTED_LOCALES.includes(lang)) {
    log.warn(` Idioma no soportado: ${lang}, usando ${DEFAULT_LOCALE}`);
    lang = DEFAULT_LOCALE;
  }
  
  if (!locales[lang]) {
    try {
      const module = await import(`./locales/${lang}.js`);
      locales[lang] = module.default;
    } catch (err) {
      log.error(` Error cargando locale ${lang}:`, err);
      if (lang !== DEFAULT_LOCALE) {
        return loadLocale(DEFAULT_LOCALE);
      }
      locales[lang] = {};
    }
  }
  
  currentLocale = lang;
  document.documentElement.lang = lang;
}

/**
 * Cambia el idioma actual
 * @param {string} lang - Código de idioma
 * @param {boolean} persist - Guardar en localStorage (default: true)
 */
export async function setLocale(lang, persist = true) {
  if (lang === currentLocale) return;
  
  await loadLocale(lang);
  
  if (persist) {
    guardarAjuste(STORAGE_KEYS.LANGUAGE, lang);
  }
  
  retraducir();
  
  // Notificar a los listeners
  changeListeners.forEach(fn => {
    try { fn(lang); } catch (e) { log.error(' Error en listener:', e); }
  });
}

/**
 * Obtiene el idioma actual
 * @returns {string}
 */
export function getLocale() {
  return currentLocale;
}

/**
 * Obtiene la lista de idiomas soportados
 * @returns {string[]}
 */
export function getSupportedLocales() {
  return [...SUPPORTED_LOCALES];
}

/**
 * Traduce una clave al idioma actual
 * @param {string} key - Clave de traducción (ej: 'settings.title')
 * @param {Object} params - Parámetros para interpolación
 * @returns {string} Texto traducido o la clave si no existe
 */
export function t(key, params = {}) {
  const translations = locales[currentLocale] || {};
  let value = translations[key];
  
  // Fallback al idioma por defecto
  if (value === undefined && currentLocale !== DEFAULT_LOCALE) {
    value = locales[DEFAULT_LOCALE]?.[key];
  }
  
  // Si no existe, devolver la clave
  if (value === undefined) {
    log.warn(` Clave no encontrada: ${key}`);
    return key;
  }
  
  // Interpolación de parámetros: {nombre} → valor
  if (params && typeof value === 'string') {
    value = value.replace(/\{(\w+)\}/g, (_, k) => params[k] ?? `{${k}}`);
  }
  
  return value;
}

/** Atributos que puede llevar un rótulo, además de su texto */
const ATRIBUTOS = ['aria-label', 'title', 'placeholder'];

/**
 * Pone un texto fijo y lo deja apuntado en el elemento (data-i18n…), para que siga al
 * idioma cuando se cambia sin que nadie tenga que acordarse de él.
 * @param {HTMLElement} el
 * @param {string} clave
 * @param {'aria-label'|'title'|'placeholder'} [atributo] - Sin él, el contenido
 */
export function rotular(el, clave, atributo) {
  if (atributo) {
    el.setAttribute(`data-i18n-${atributo}`, clave);
    el.setAttribute(atributo, t(clave));
  } else {
    el.setAttribute('data-i18n', clave);
    el.textContent = t(clave);
  }
}

/** Vuelve a escribir, en el idioma actual, todo lo puesto con rotular(). */
function retraducir() {
  for (const el of document.querySelectorAll?.('[data-i18n]') ?? []) el.textContent = t(el.getAttribute('data-i18n'));
  for (const atributo of ATRIBUTOS) {
    for (const el of document.querySelectorAll?.(`[data-i18n-${atributo}]`) ?? []) {
      el.setAttribute(atributo, t(el.getAttribute(`data-i18n-${atributo}`)));
    }
  }
}

/**
 * Todos los textos en el idioma actual (los que falten, en el idioma por defecto si está
 * cargado). Para el menú nativo de Electron, que se pinta en otro proceso.
 * @returns {Record<string, string>}
 */
export function getTextos() {
  return { ...locales[DEFAULT_LOCALE], ...locales[currentLocale] };
}

/**
 * Registra un listener para cambios de idioma
 * @param {Function} fn - Callback(lang)
 * @returns {Function} Función para eliminar el listener
 */
export function onLocaleChange(fn) {
  changeListeners.push(fn);
  return () => {
    const idx = changeListeners.indexOf(fn);
    if (idx >= 0) changeListeners.splice(idx, 1);
  };
}
