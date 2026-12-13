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
    assert.match(bloque, /navLocks\.zoomLocked = bloquear/);
    assert.match(bloque, /navLocks\.panLocked = bloquear/);
    assert.match(bloque, /reencajar\(\)/);
  });

  it('el encaje es el del mueble con su perspectiva; lo que ocupa, el del aplanado de ahora', () => {
    assert.match(nav, /const mueble = geometriaVista\(\)\.g;/);
    assert.match(nav, /const encaje = isModoZoom\(\) \? geometriaVista\(\{ aplanado: 0 \}\)\.g : mueble;/);
    assert.match(nav, /const fw = metrics\.fitWidth \|\| metrics\.contentWidth;/);
  });

  it('el aplanado sigue a la escala y el punto bajo el dedo no salta', () => {
    const i = nav.indexOf('function adjustOffsetsForZoom(');
    assert.match(nav.slice(i, i + 600), /actualizarAplanado\(\{ x: cx, y: cy \}\)/);
    const j = nav.indexOf('function actualizarAplanado(');
    const bloque = nav.slice(j, j + 900);
    assert.match(bloque, /aplanadoDeEscala\(scale \/ escalaDeEncaje\(\)\)/);
    assert.match(bloque, /trasladarPunto\(previa, despues/);
    assert.match(bloque, /setAplanado\(t\)/);
    // Al encajarlo todo, la perspectiva; al animar hacia un panel, el aplanado sigue a la escala
    assert.match(nav, /if \(isModoZoom\(\) && isVistaMueble\(\)\) setAplanado\(0\);/);
    const k = nav.indexOf('function animateStep(');
    assert.match(nav.slice(k, k + 600), /actualizarAplanado\(\);/);
  });

  it('el doble toque, en el modo zoom, acerca o aleja el panel y no abre PiP', () => {
    const i = nav.indexOf('function handleZoomToggle()');
    const bloque = nav.slice(i, i + 500);
    const zoom = bloque.indexOf('if (isModoZoom())');
    const pip = bloque.indexOf('__synthToggleRememberedPip');
    assert.ok(zoom > 0 && pip > zoom, 'el modo zoom se decide antes de tocar las PiP');
    assert.match(bloque.slice(zoom, pip), /__synthAnimateToPanel\?\.\(enfocado \? null : panelId/);
    assert.match(bloque.slice(zoom, pip), /return;/);
  });

  it('el doble toque solo se ignora en el mueble del modo PiP', () => {
    assert.equal((nav.match(/if \(isVistaMueble\(\) && !isModoZoom\(\)\) return;/g) || []).length, 2);
  });
});

describe('Modo zoom: el mueble', () => {
  it('ningún toque despliega un panel en el modo zoom', () => {
    assert.match(vista, /if \(!isVistaMueble\(\) \|\| isModoZoom\(\)\) return;/);
    assert.match(vista, /if \(!toque \|\| !isVistaMueble\(\) \|\| isModoZoom\(\)/);
  });

  it('pupitre plano, armario plano, luz efectiva y lienzo solo en el modo PiP', () => {
    assert.match(vista, /const \{ g, alto \} = geometriaVista\(\);/);
    assert.match(vista, /veloDeLuz\(getLuzEfectiva\(\)\)/);
    assert.match(vista, /mueble_armario_plano\.svg/);
    // El armario plano se funde sobre el hundido con el aplanado, y en perspectiva solo se mira
    assert.match(vista, /armarioPlano\.style\.opacity = String\(t\)/);
    assert.match(vista, /addEventListener\('synth:aplanadoChange', aplicarAplanado\)/);
    assert.match(vista, /classList\.toggle\('mueble-en-perspectiva', zoom && isVistaMueble\(\) && !isMueblePlano\(\)\)/);
    assert.match(vista, /const lienzoActivo = \(\) => isVistaMueble\(\) && !isModoZoom\(\);/);
    assert.match(vista, /activo: lienzoActivo/);
    assert.match(vista, /classList\.toggle\('modo-zoom', zoom\)/);
  });

  it('CSS: los paneles se manejan en el modo zoom; el pupitre va vivo sobre su SVG', () => {
    assert.match(css, /body\.vista-mueble:not\(\.modo-zoom\) #viewportInner > \.panel \* \{\s*pointer-events: none !important;/);
    assert.doesNotMatch(css, /body\.vista-mueble #viewportInner > \.panel \* \{/);
    assert.match(css, /body\.mueble-en-perspectiva #viewportInner > \.panel \* \{\s*pointer-events: none !important;/);
    assert.match(css, /body:not\(\.modo-zoom\) #viewportInner > \.mueble-pupitre-svg,\s*body\.modo-zoom #viewportInner > canvas\.mueble-pupitre \{\s*display: none !important;/);
  });

  it('el armario plano lleva la regleta de frente: sin hueco en fuga ni sombra', () => {
    const plano = leer('src/assets/panels/mueble_armario_plano.svg');
    const hundido = leer('src/assets/panels/mueble_armario.svg');
    assert.match(hundido, /url\(#lado-izq\)/);
    assert.match(hundido, /url\(#sombra-regleta\)/);
    assert.doesNotMatch(plano, /url\(#lado-izq\)|url\(#lado-der\)|url\(#sombra-regleta\)/);
    assert.match(plano, /INPUT AMPLIFIERS|<path/);
    // Mismo tamaño: se cambia una imagen por la otra sin tocar la geometría
    const caja = (svg) => svg.match(/viewBox="([^"]+)"/)[1];
    assert.equal(caja(plano), caja(hundido));
  });
});
