/**
 * Ajustes → Acerca de: qué es, cómo escribir, quién lo ha hecho y quién lo ha pagado.
 *
 * @module ui/ajustes/acercaDe
 */

import { el, texto, grupo, fila, parrafo } from './piezas.js';

/** Adónde escribe quien quiere dar su opinión. Vacía, el botón no sale. */
const CORREO = 'synthigme@academiadeorgano.com';

export const version = () => window.__synthBuildVersion || '-';

const REPO = 'https://github.com/mesjetiu/SynthiGME-web';
const ENLACES = [
  ['settings.about.repository', REPO],
  ['settings.about.issues', `${REPO}/issues`],
  ['settings.about.telegram', 'https://t.me/synthigme'],
  ['', 'https://fuzzygab.uclm.es/', 'Fuzzy Gab'],
  ['settings.about.originalProject', 'https://github.com/mesjetiu/SynthiGME']
];
const CREDITOS = [
  ['settings.about.credits.development', 'Carlos Arturo Guerra Parra (Fuzzy Gab)'],
  ['settings.about.credits.appIcons', 'Sylvia Molina Muro (Fuzzy Gab)'],
  ['settings.about.credits.uiIcons', 'Tabler Icons (MIT)', 'https://tabler.io/icons'],
  ['settings.about.credits.inspiration', 'EMS Synthi 100 – Gabinete de Música Electroacústica de Cuenca'],
  ['settings.about.license', 'GNU GPL v3']
];
const LOGOS = [
  ['funding-logos.jpg', 'Cofinanciado por la Unión Europea, Ministerio de Hacienda y Función Pública, Fondos Europeos, Castilla-La Mancha'],
  ['uclm-fuzzygab.jpg', 'Universidad de Castilla-La Mancha (UCLM) – Fuzzy Gab']
];

function fuera(a, href) {
  return Object.assign(a, { href, target: '_blank', rel: 'noopener noreferrer' });
}

/** El correo se abre con la versión y el navegador ya escritos. */
export function crearOpinion(correo = CORREO) {
  if (!correo) return null;
  const cuerpo = `\r\n\r\n---\r\nSynthiGME-web ${version()}\r\n${navigator.userAgent}`;
  const enlace = texto('a', 'settings-button settings-about__correo', 'settings.about.feedback.button');
  enlace.href = `mailto:${correo}?subject=${encodeURIComponent('SynthiGME-web')}&body=${encodeURIComponent(cuerpo)}`;
  const f = fila({ detalle: 'settings.about.feedback.description', control: [enlace], clase: 'settings-row--stack' });
  f.append(el('span', 'settings-about__direccion', correo));
  return grupo('settings.about.feedback', f);
}

export function crearAcercaDe() {
  const que = parrafo('settings.about.description');
  const enlaces = ENLACES.map(([clave, href, nombre]) => {
    const a = fuera(el('a', 'settings-row settings-row--more'), href);
    a.append(el('span', 'settings-row__texts', nombre ? el('span', 'settings-row__label', nombre) : texto('span', 'settings-row__label', clave)));
    return a;
  });
  const creditos = CREDITOS.map(([clave, quien, href]) => {
    const f = fila({ detalle: clave });
    const valor = href ? fuera(el('a', 'settings-row__label', quien), href) : el('span', 'settings-row__label', quien);
    f.querySelector('.settings-row__label').replaceWith(valor);
    f.classList.add('settings-row--credit');
    return f;
  });
  const logos = LOGOS.map(([fichero, alt]) => Object.assign(el('img', 'settings-about__logo'), { src: `./assets/icons/funding/${fichero}`, alt, loading: 'lazy' }));
  return [
    el('p', 'settings-about__name', `SynthiGME-web ${version()}`),
    que,
    crearOpinion(),
    grupo('settings.about.links', ...enlaces),
    grupo('settings.about.credits', ...creditos),
    grupo('settings.about.funding', el('div', 'settings-row settings-row--stack', texto('span', 'settings-row__detail', 'settings.about.funding.description'), ...logos))
  ];
}
