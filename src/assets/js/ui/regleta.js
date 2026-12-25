/**
 * La regleta en marcha: los enchufes de A, B y C con sus clavijas (ui/regletaClavijas.js), y la caja de conexiones que se abre
 * al tocar uno (ui/cajaDeConexiones.js). Las dos miran lo mismo que Ajustes › Audio (regleta/conexiones.js).
 */

import { Conexiones } from '../regleta/conexiones.js';
import { enchufeDe, enchufesDe } from '../regleta/enchufes.js';
import { Niveles } from '../regleta/niveles.js';
import { cajaDe } from '../tutoriales/sitio.js';
import { getBloqueoVista } from '../navigation/bloqueoVista.js';
import { isModoZoom, isVistaMueble } from '../utils/muebleState.js';
import { crearDetectorToque } from '../utils/toqueSimple.js';
import { CajaDeConexiones } from './cajaDeConexiones.js';
import { isPipped } from './pipManager.js';
import { proyeccionDe } from './proyeccionPanel.js';
import { RegletaClavijas } from './regletaClavijas.js';

const ACERCAR_MS = 600;
/** Si el panel ya se ve al menos así de ancho, no se mueve la vista: una parte del ancho de la ventana. */
const DE_CERCA = 0.85;
/** Lo que se espera a ver si un toque de lejos es doble, que acerca el panel sin más (ms). */
const DOBLE_MS = 320;

/** El enchufe que hay en un punto de la ventana. */
export function enchufeEn(panel, x, y, proyectar = proyeccionDe) {
  const p = proyectar(panel);
  if (!p) return null;
  return enchufesDe(panel).find(({ caja }) => {
    const c = cajaDe(p.de({ x: caja.x, y: caja.y, w: caja.ancho, h: caja.alto }));
    return x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h;
  }) ?? null;
}

function acercar(panel) {
  if (!isModoZoom() || !isVistaMueble() || isPipped(panel)) return;
  const candado = getBloqueoVista();
  const p = proyeccionDe(panel);
  if (!p || candado.panLocked || candado.zoomLocked) return;
  if (p.escala * 760 < window.innerWidth * DE_CERCA) window.__synthAnimateToPanel?.(panel, ACERCAR_MS);
}

export function iniciarRegleta(app, { sistema = null } = {}) {
  const conexiones = new Conexiones({ modal: app.audioSettingsModal, sistema });
  const verEnAjustes = (sale) => app.settingsModal.open('audio', sale ? 'conexiones-salida' : 'conexiones-entrada');
  const caja = new CajaDeConexiones({ conexiones, verEnAjustes });
  // Del menú contextual de cada enchufe
  document.addEventListener('synth:enchufe', ({ detail: { id, accion } }) => {
    const enchufe = enchufeDe(id);
    if (accion === 'enAjustes') verEnAjustes(enchufe.sale);
    else conexiones[accion](enchufe);
  });
  const abrir = (enchufe, boton) => {
    acercar(enchufe.panel);
    caja.abrir(enchufe, boton);
  };
  const clavijas = new RegletaClavijas({ conexiones, alTocar: abrir });

  const niveles = new Niveles({
    app, conexiones, puestos: () => clavijas.puestos(), alCambiar: (enchufe, luz) => clavijas.ponerLuz(enchufe, luz)
  });

  // De lejos los paneles solo se miran, y el toque es del panel entero. Aquí, si cae en un enchufe, se va a él. Un toque puede ser el primero de un doble toque: hay que esperar a saberlo.
  let espera = 0;
  for (const panel of ['panel-a', 'panel-b', 'panel-c']) {
    const el = document.getElementById(panel);
    if (!el) continue;
    const detector = crearDetectorToque();
    el.addEventListener('pointerdown', (e) => { clearTimeout(espera); detector.down(e); });
    el.addEventListener('pointermove', (e) => detector.move(e));
    el.addEventListener('pointercancel', (e) => detector.cancel(e));
    el.addEventListener('pointerup', (e) => {
      if (!detector.up(e) || !isModoZoom() || e.target.closest?.('.regleta-enchufe')) return;
      const enchufe = enchufeEn(panel, e.clientX, e.clientY);
      if (enchufe) espera = setTimeout(() => abrir(enchufe, clavijas.enchufes.get(enchufe.id)?.boton), DOBLE_MS);
    });
  }
  return { conexiones, clavijas, caja, niveles };
}
