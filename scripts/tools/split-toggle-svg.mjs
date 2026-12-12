#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════
// Parte el interruptor (design/knobs/toggle-switch.svg) en dos imágenes
// ═══════════════════════════════════════════════════════════════════════════
//
// La página ya no inserta el interruptor en línea: sus dos filtros de sombra
// (`shadowFilter` en la tuerca y `leverShadowFilter` en la palanca), vivos en
// el DOM, hacían que Firefox los evaluase de nuevo en cada fotograma bajo la
// perspectiva del pupitre (ESTRATEGIA-PLATAFORMAS.md, «La vista de mueble en
// Firefox»). Ahora son dos <img>, que el navegador rasteriza una vez:
//
//   toggle-switch-base.svg   la tuerca hexagonal, con su sombra (no se mueve)
//   toggle-switch-lever.svg  la palanca, con su sombra (arriba; abajo se
//                            voltea en CSS alrededor de y = 100, que es el
//                            centro del viewBox: lo mismo que el
//                            translate(0,200) scale(1,-1) de antes)
//
// Cada pieza es el SVG fuente sin el grupo de la otra: mismo viewBox, mismos
// <defs>, mismo dibujo. Se regeneran con:
//
//   node scripts/tools/split-toggle-svg.mjs
//
// y tests/tools/toggleSwitchSvgs.test.js comprueba que están al día.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

export const SOURCE_SVG = path.join(ROOT, 'design/knobs/toggle-switch.svg');
export const OUTPUTS = {
  base: path.join(ROOT, 'src/assets/knobs/toggle-switch-base.svg'),
  lever: path.join(ROOT, 'src/assets/knobs/toggle-switch-lever.svg')
};

const HEADER = (piece) =>
  `<!-- Generado por scripts/tools/split-toggle-svg.mjs desde design/knobs/toggle-switch.svg: ` +
  `${piece}. No editar a mano. -->\n`;

/**
 * Quita del SVG el grupo <g id="…">…</g> (sin grupos anidados) y el
 * comentario de cabecera que lo precede.
 */
function removeGroup(svgText, id) {
  const re = new RegExp(
    `(?:[ \\t]*<!-- =+ -->\\s*<!--[^\\n]*-->\\s*(?:<!--[^\\n]*-->\\s*)*<!-- =+ -->\\s*)?` +
    `<g id="${id}"[^>]*>[\\s\\S]*?</g>\\s*`
  );
  if (!re.test(svgText)) throw new Error(`toggle-switch.svg: falta el grupo #${id}`);
  return svgText.replace(re, '');
}

/**
 * Devuelve las dos piezas del interruptor a partir del SVG fuente.
 * @param {string} svgText
 * @returns {{ base: string, lever: string }}
 */
export function splitToggleSvg(svgText) {
  const insertHeader = (text, piece) => text.replace(/(<\?xml[^>]*\?>\s*)/, `$1${HEADER(piece)}`);
  return {
    base: insertHeader(removeGroup(svgText, 'toggle-lever'), 'la tuerca'),
    lever: insertHeader(removeGroup(svgText, 'toggle-base'), 'la palanca, arriba')
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pieces = splitToggleSvg(readFileSync(SOURCE_SVG, 'utf8'));
  for (const [piece, file] of Object.entries(OUTPUTS)) {
    writeFileSync(file, pieces[piece]);
    console.log(`  ${path.relative(ROOT, file)}`);
  }
}
