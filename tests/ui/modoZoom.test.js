/**
 * Modo de trabajo «general con zoom» (design/zoom-general/ESTUDIO.md): la vista
 * general se amplía entera, plana, y sus paneles se manejan en ella; las PiP se
 * abren solo desde el menú del panel, nunca con gestos. El modo PiP sigue como
 * estaba. Contratos fijados sobre el código (como doubleTapZoom.test.js) y
 * sobre el SVG del armario plano.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (r) => readFileSync(path.join(RAIZ, r), 'utf8');
const nav = leer('src/assets/js/navigation/viewportNavigation.js');
const vista = leer('src/assets/js/ui/muebleView.js');
const css = leer('src/assets/css/main.css');

describe('Modo zoom: la navegación de la vista general', () => {
  it('los bloqueos siguen al modo al arrancar, no se fuerzan a true', () => {
    assert.match(nav, /const bloqueadaPorModo = !isModoZoom\(\);\s*navLocks\.zoomLocked = bloqueadaPorModo;\s*navLocks\.panLocked = bloqueadaPorModo;/);
    assert.doesNotMatch(nav, /navLocks\.zoomLocked = true;/);
  });

  it('al cambiar de modo se bloquea o se suelta, y se vuelve a la vista general', () => {
    const i = nav.indexOf("addEventListener('synth:modoTrabajoChange'");
    assert.ok(i > 0);
    const bloque = nav.slice(i, i + 300);
    assert.match(bloque, /bloquearVista\(\{ zoomLocked: bloquear, panLocked: bloquear \}\)/);
    assert.match(bloque, /reencajar\(\)/);
  });

  it('el encaje es el del mueble con su perspectiva; lo que ocupa, el del aplanado de ahora', () => {
    assert.match(nav, /const mueble = geometriaVista\(\)\.g;/);
    assert.match(nav, /const encaje = isModoZoom\(\) \? geometriaVista\(\{ aplanado: 0 \}\)\.g : mueble;/);
    assert.match(nav, /const fw = metrics\.fitWidth \|\| metrics\.contentWidth;/);
  });

  it('la vista de abrir con todo es del modo zoom: en el modo Ventanas, quieta, el mueble encajado como siempre', () => {
    assert.match(nav, /abrir: isModoZoom\(\) \? \{ apaisada: cajaDeAbrir\(encaje, true\), dePie: cajaDeAbrir\(encaje, false\) \} : null/);
    assert.match(nav, /let s = escalaDeEncaje\(\);\s*if \(metrics\.abrir\) \{/);
  });

  it('el aplanado: plano o perspectiva con histéresis, animación por tiempo y el punto bajo el dedo quieto', () => {
    const i = nav.indexOf('function adjustOffsetsForZoom(');
    assert.match(nav.slice(i, i + 600), /actualizarAplanado\(\{ x: cx, y: cy \}\)/);
    const j = nav.indexOf('function actualizarAplanado(');
    const bloque = nav.slice(j, j + 900);
    // Decide el estado con histéresis y, si cambia, empieza la animación (nunca un valor intermedio)
    assert.match(bloque, /planoSegunEscala\(scale \/ escalaDeEncaje\(\), objetivo === 1\)/);
    assert.match(bloque, /empezarTransicionAplanado\(hasta, \{ duracion: APLANADO\.duracionMs, inicio \}\)/);
    assert.doesNotMatch(bloque, /setAplanado\(/);
    // Cada fotograma: la misma curva que corre en el compositor, y al final, quieto en un extremo
    const k = nav.indexOf('function pasoAplanado(');
    const paso = nav.slice(k, k + 900);
    assert.match(paso, /aplanadoEnCurso\(anim\.desde, anim\.hasta, p\)/);
    assert.match(paso, /setAplanado\(anim\.hasta\)/);
    const m = nav.indexOf('function moverAplanado(');
    const mover = nav.slice(m, m + 1200);
    assert.match(mover, /desplazamientoAnclado\(\s*previa, \(mira\) => geometriaVista\(\{ aplanado: t, mira \}\)\.g, ancla, vista, sigue/);
    assert.match(mover, /avanzarAplanado\(t\)/);
    // Al encajarlo todo, la perspectiva; en un viaje, el aplanado va con la curva del viaje, hacia donde se llega
    assert.match(nav, /if \(isModoZoom\(\) && isVistaMueble\(\)\) setAplanado\(0\);/);
    const a = nav.indexOf('function viajar(');
    const viaje = nav.slice(a, nav.indexOf('function pararViaje('));
    assert.match(viaje, /planoSegunEscala\(destino\.scale \/ escalaDeEncaje\(\)/);
    assert.match(viaje, /empezarTransicionAplanado\(plano, \{ duracion, inicio, curva, pasos: APLANADO\.pasosDeViaje \}\)/);
    assert.match(viaje, /aplanadoEnCurso\(desdePlano, plano, t, APLANADO\.pasosDeViaje, curva\)/);
    // Mientras se aplana, no se re-rasteriza la vista (se vuelve a intentar al rato)
    const r = nav.indexOf('function enterSharpMode(');
    assert.match(nav.slice(r, r + 400), /if \(isAplanadoEnTransicion\(\)\) \{\s*scheduleRasterize\(\);\s*return;/);
  });

  it('el aplanado se anima en el compositor y la hoja del mueble se rehace solo al final', () => {
    assert.match(vista, /addEventListener\('synth:aplanadoTransicion', animarAplanado\)/);
    const i = vista.indexOf('function animarAplanado(');
    const bloque = vista.slice(i, vista.indexOf('\n}\n', i));
    assert.match(bloque, /clavesAplanado\(desde, hasta, pasos, curva\)/);
    assert.match(bloque, /el\.animate\(fotogramas, \{ duration: duracion, easing: 'linear', fill: 'both' \}\)/);
    assert.match(bloque, /a\.startTime = inicio/);
    assert.doesNotMatch(bloque, /hojaEstilo/);
    // Al acabar: hoja nueva y fuera las animaciones (en ese orden)
    const j = vista.indexOf('function aplicarAplanado(');
    const fin = vista.slice(j, vista.indexOf('\n}\n', j));
    assert.ok(fin.indexOf('hojaEstilo.textContent') < fin.indexOf('cortarAnimaciones()'));
    // Nada que invalide los estilos de toda la página en cada cambio
    assert.doesNotMatch(vista, /setProperty\('--inclinacion-pupitre'/);
    // El velo de la luz, negro con opacidad (se anima en el compositor)
    assert.match(vista, /velo\.style\.opacity = opacidadDelVelo\(getLuzEfectiva\(\), l\)/);
    assert.match(css, /#viewportInner > \.mueble-luz \{[^}]*background-color: #000;/);
  });

  it('el doble toque, en el modo zoom, acerca o aleja el panel y no abre PiP', () => {
    const i = nav.indexOf('function handleZoomToggle()');
    const bloque = nav.slice(i, nav.indexOf('\n    }\n', i));
    const zoom = bloque.indexOf('if (isModoZoom())');
    const pip = bloque.indexOf('__synthToggleRememberedPip');
    assert.ok(zoom > 0 && pip > zoom, 'el modo zoom se decide antes de tocar las PiP');
    assert.match(bloque.slice(zoom, pip), /__synthAnimateToPanel\?\.\(ampliado \? null : panelId/);
    assert.match(bloque.slice(zoom, pip), /return;/);
  });

  it('el doble toque solo se ignora en el mueble del modo PiP', () => {
    assert.equal((nav.match(/if \(isVistaMueble\(\) && !isModoZoom\(\)\) return;/g) || []).length, 2);
  });
});

describe('Modo zoom: los Ajustes', () => {
  it('la inclinación del pupitre y la luz del armario se ajustan también en el modo zoom', () => {
    // En el modo zoom, con todo a la vista, el mueble lleva la perspectiva de Ajustes:
    // si no se puede cambiar, cada instalación se queda con la que tuviera guardada.
    const ajustes = leer('src/assets/js/ui/ajustes/catalogo.js');
    assert.match(ajustes, /const enMueble = \(\) => getVistaGeneral\(\) === 'mueble';/);
    assert.equal(ajustes.match(/visible: enMueble,/g).length, 2);
    assert.match(nav, /addEventListener\('synth:inclinacionChange', reencajar\)/);
  });
});

describe('Modo zoom: el mueble', () => {
  it('ningún toque despliega un panel en el modo zoom', () => {
    assert.match(vista, /if \(!isVistaMueble\(\) \|\| isModoZoom\(\)\) return;/);
    assert.match(vista, /if \(!toque \|\| !isVistaMueble\(\) \|\| isModoZoom\(\)/);
  });

  it('pupitre plano, armario plano, luz efectiva y el lienzo del pupitre solo en el modo PiP o en imagen', () => {
    assert.match(vista, /const \{ g, alto \} = geometriaVista\(\);/);
    assert.match(vista, /veloDeLuz\(getLuzEfectiva\(\)\)/);
    assert.match(vista, /mueble_armario_plano\.svg/);
    // El armario plano se funde sobre el hundido con el aplanado, y en perspectiva solo se mira
    assert.match(vista, /armarioPlano\.style\.opacity = String\(t\)/);
    assert.match(vista, /addEventListener\('synth:aplanadoChange', aplicarAplanado\)/);
    assert.match(vista, /classList\.toggle\('mueble-en-perspectiva', zoom && isVistaMueble\(\) && !isMueblePlano\(\)\)/);
    // El lienzo del pupitre: el del modo PiP y, en el zoom, solo con todo a la vista (imagen)
    assert.match(vista, /const lienzoActivo = \(\) => isVistaMueble\(\) && \(!isModoZoom\(\) \|\| enImagen\(\)\);/);
    assert.match(vista, /activo: lienzoActivo/);
    assert.match(vista, /classList\.toggle\('modo-zoom', zoom\)/);
  });

  it('CSS: los paneles se manejan en el modo zoom; el pupitre va vivo sobre su SVG', () => {
    assert.match(css, /body\.vista-mueble:not\(\.modo-zoom\) #viewportInner > \.panel \* \{\s*pointer-events: none !important;/);
    assert.doesNotMatch(css, /body\.vista-mueble #viewportInner > \.panel \* \{/);
    // En perspectiva, una tapa encima de cada panel (no .panel * { pointer-events }, que
    // recalcula los estilos de todos sus nodos al poner o quitar la clase)
    assert.doesNotMatch(css, /body\.mueble-en-perspectiva #viewportInner > \.panel \* \{/);
    assert.match(css, /#viewportInner > \.panel > \.panel-solo-mirar \{\s*display: none;/);
    assert.match(css, /body\.mueble-en-perspectiva #viewportInner > \.panel > \.panel-solo-mirar \{\s*display: block;/);
    assert.match(vista, /tapa\.className = 'panel-solo-mirar'/);
    assert.match(css, /body:not\(\.modo-zoom\) #viewportInner > \.mueble-pupitre-svg,\s*body\.modo-zoom\.mueble-en-imagen #viewportInner > \.mueble-pupitre-svg,\s*body\.modo-zoom:not\(\.mueble-en-imagen\) #viewportInner > canvas\.mueble-pupitre,\s*body:not\(\.mueble-en-imagen\) #viewportInner > \.mueble-armario-lienzo \{\s*display: none !important;/);
  });

  it('sin WebGL, con todo a la vista, el mueble como imágenes; al empezar a aplanarse, todo vivo', () => {
    // En imagen: modo zoom, en perspectiva y quieto (ESTUDIO.md, «el paso 1 de la opción A»)
    assert.match(vista, /const enImagen = \(\) => !hibridaActiva\(\) && isVistaMueble\(\) && isModoZoom\(\) && getAplanado\(\) === 0 && !isAplanadoEnTransicion\(\);/);
    assert.match(vista, /const lienzoActivo = \(\) => isVistaMueble\(\) && \(!isModoZoom\(\) \|\| enImagen\(\)\);/);
    assert.match(vista, /activo: enImagen,/);
    // Al empezar la animación, lo vivo antes de animar (los paneles en-lienzo no se animan)
    const i = vista.indexOf('function animarAplanado(');
    const bloque = vista.slice(i, vista.indexOf('\n}\n', i));
    assert.ok(bloque.indexOf('aplicarImagen()') > 0 && bloque.indexOf('aplicarImagen()') < bloque.indexOf('clavesAplanado('));
    // Al volver, las que siguen al día no se rehacen (reanudar, no activar)
    const j = vista.indexOf('function aplicarImagen(');
    const ai = vista.slice(j, vista.indexOf('\n}\n', j));
    assert.match(ai, /pupitre\?\.reanudar\(\);\s*armarioLienzo\?\.reanudar\(\);/);
    assert.match(css, /body\.vista-mueble #viewportInner > \.mueble-pieza\.tapado \{\s*visibility: hidden;/);
  });

  it('el hueco de la regleta va en fuga en el armario hundido y no en el plano; las placas y su sombra, aparte', () => {
    const plano = leer('src/assets/panels/mueble_armario_plano.svg');
    const hundido = leer('src/assets/panels/mueble_armario.svg');
    assert.match(hundido, /url\(#lado-izq\)/);
    assert.doesNotMatch(plano, /url\(#lado-izq\)|url\(#lado-der\)/);
    // La sombra se funde sola al venirse de frente: es una pieza, no parte del armario
    for (const svg of [plano, hundido]) assert.doesNotMatch(svg, /url\(#sombra-regleta\)/);
    assert.match(leer('src/assets/panels/mueble_regleta_sombra.svg'), /Gradient/);
    // Mismo tamaño: se cambia una imagen por la otra sin tocar la geometría
    const caja = (svg) => svg.match(/viewBox="([^"]+)"/)[1];
    assert.equal(caja(plano), caja(hundido));
  });
});
