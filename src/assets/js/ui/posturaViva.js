/**
 * Lo del pupitre y de la regleta que sigue vivo en HTML mientras la vista se mueve (un panel sin su textura al día,
 * o las piezas mientras se cargan las suyas), con la misma postura que el lienzo WebGL y en su mismo
 * fotograma: la inclinación cambia al aplanarse, y desde dónde se mira, con cada desplazamiento.
 *
 * La hoja del mueble no se toca durante el gesto (rehacerla cuesta): va en el estilo del elemento,
 * encima de la hoja, y se quita cuando esta se pone al día. module_research/mueble/estudio.md,
 * «Desde donde se mira».
 */

import { PANELES_PUPITRE, PANELES_REGLETA } from '../utils/muebleGeometry.js';

/** ¿Se ven igual estos dos muebles? Plano, da igual desde dónde se mire. */
export const mismaPostura = (a, b) => a.inclinacion === b.inclinacion && a.encogeRegleta === b.encogeRegleta
  && (a.inclinacion === 0 || Math.abs(a.origen.x - b.origen.x) < 0.5);

/**
 * @param {Object} o
 * @param {HTMLElement} o.inner #viewportInner
 * @param {() => Object} o.deLaHoja la geometría con la que está hecha la hoja del mueble
 * @param {() => {pupitre: HTMLElement|null, reposabrazos: HTMLElement|null, pie?: HTMLElement|null}} o.piezas
 */
export function crearPosturaViva({ inner, deLaHoja, piezas, doc = document }) {
  const puestos = new Set();
  const quitar = (el) => {
    if (!puestos.delete(el)) return;
    el.style.transform = '';
    el.style.transformOrigin = '';
  };
  return {
    /** El lienzo acaba de pintar el mueble `g`. */
    seguir(g) {
      const hoja = deLaHoja();
      const comoLaHoja = !hoja || mismaPostura(g, hoja);
      if (comoLaHoja && !puestos.size) return;
      const poner = (el, vivo, postura) => {
        if (!el) return;
        if (comoLaHoja || !vivo) { quitar(el); return; }
        const t = postura();
        puestos.add(el);
        el.style.transformOrigin = t.origin;
        el.style.transform = t.transform;
      };
      for (const id of PANELES_PUPITRE) {
        const el = doc.getElementById(id);
        const h = g.huecos[id];
        // El que está en el lienzo se queda en la caja que le da la hoja: recibe los toques
        poner(el, el?.parentElement === inner && !el.classList.contains('en-lienzo'),
          () => g.transformPupitre(h.x, h.y, h.ancho / g.panel));
      }
      for (const id of PANELES_REGLETA) {
        const el = doc.getElementById(id);
        // El que está en el lienzo, también: su caja es la misma, vivo o no
        poner(el, el?.parentElement === inner, () => g.transformRegleta(id));
      }
      const enHtml = !inner.classList.contains('solo-lienzo');
      const { pupitre, reposabrazos, pie } = piezas();
      const pu = g.piezas.pupitre;
      poner(pupitre, enHtml, () => g.transformPupitre(pu.x, pu.y));
      poner(reposabrazos, enHtml, () => g.transformReposabrazosPlano());
      poner(pie, enHtml, () => g.transformPie());
    },
    /** La hoja acaba de ponerse al día. */
    soltar() { for (const el of [...puestos]) quitar(el); }
  };
}
