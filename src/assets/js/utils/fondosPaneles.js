import { createLogger } from './logger.js';

const log = createLogger('FondosPaneles');

// Los fondos de los paneles: su dibujo, puesto dentro de cada uno (en línea o como imagen).

/**
 * Inyecta un fondo SVG inline en un panel usando fetch.
 * Usa fetch() en lugar de <object> para pasar correctamente por el service worker.
 * Incluye retry logic para mejorar fiabilidad offline.
 * @param {string} panelId - ID del panel
 * @param {string} svgUrl - URL del archivo SVG
 * @param {number} [retries=3] - Número de reintentos en caso de fallo
 */
export async function injectInlinePanelSvgBackground(panelId, svgUrl, retries = 3) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  if (panel.querySelector(':scope > .panel-inline-bg')) return;

  const host = document.createElement('div');
  host.className = 'panel-inline-bg';
  panel.insertBefore(host, panel.firstChild);

  // Intentar cargar el SVG con reintentos
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const response = await fetch(svgUrl, { cache: 'force-cache' });
      if (response.ok) {
        const svgText = await response.text();
        host.innerHTML = svgText;
        
        // Configurar el SVG inyectado
        const svg = host.querySelector('svg');
        if (svg) {
          svg.style.cssText = 'width: 100%; height: 100%; display: block;';
          svg.setAttribute('aria-hidden', 'true');
        }
        
        panel.classList.add('has-inline-bg');
        return; // Éxito, salir
      }
    } catch (e) {
      if (attempt < retries - 1) {
        // Esperar antes de reintentar (100ms, 200ms, 300ms...)
        await new Promise(r => setTimeout(r, 100 * (attempt + 1)));
      } else {
        log.warn(` Failed to load ${svgUrl} after ${retries} attempts:`, e);
      }
    }
  }
  
  panel.classList.add('has-inline-bg'); // Marcar como procesado aunque falle
}

/**
 * Pone el fondo SVG de un panel como imagen (<img>), no en línea.
 *
 * Un SVG en línea mete todos sus elementos en la página (los de las matrices,
 * más de 2.000 cada uno), y Firefox los recorre en cada fotograma al arrastrar
 * o hacer zoom en una PiP. Como imagen es un solo elemento, y el navegador lo
 * sigue pintando como vector, nítido a cualquier zoom. A cambio, la imagen no
 * ve las fuentes de la página: el SVG no puede llevar <text> (los rótulos, a
 * trazos). Plan «Firefox fluido», ESTRATEGIA-PLATAFORMAS.md.
 *
 * El contenedor es el mismo .panel-inline-bg que el del SVG en línea, para
 * que el CSS y las PiP lo traten igual.
 * @param {string} panelId - ID del panel
 * @param {string} svgUrl - URL del archivo SVG
 */
export function injectPanelSvgImageBackground(panelId, svgUrl) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  if (panel.querySelector(':scope > .panel-inline-bg')) return;

  const host = document.createElement('div');
  host.className = 'panel-inline-bg';
  const img = document.createElement('img');
  img.src = svgUrl;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.setAttribute('aria-hidden', 'true');
  host.appendChild(img);
  panel.insertBefore(host, panel.firstChild);
  panel.classList.add('has-inline-bg');
}
