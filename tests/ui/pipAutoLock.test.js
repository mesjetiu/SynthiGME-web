/**
 * Tests para el nuevo contrato PiP-first de locks y foco.
 *
 * El canvas principal queda bloqueado/fijo y los locks visibles se aplican al
 * PiP enfocado, sincronizados entre `pipManager`, `quickbar` y Electron.
 *
 * Método: análisis estático del código fuente.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');

const pipSource = readFileSync(resolve(ROOT, 'src/assets/js/ui/pipManager.js'), 'utf-8');
const quickbarSource = readFileSync(resolve(ROOT, 'src/assets/js/ui/quickbar.js'), 'utf-8');
const bridgeSource = readFileSync(resolve(ROOT, 'src/assets/js/ui/electronMenuBridge.js'), 'utf-8');
const navSource = readFileSync(resolve(ROOT, 'src/assets/js/navigation/viewportNavigation.js'), 'utf-8');
const tooltipManagerSource = readFileSync(resolve(ROOT, 'src/assets/js/ui/tooltipManager.js'), 'utf-8');

describe('Canvas principal fijo', () => {
  it('inicializa el viewport con paneo y zoom bloqueados en el modo PiP (en el modo zoom, sueltos)', () => {
    assert.match(navSource, /window\.__synthNavLocks = window\.__synthNavLocks \|\| \{ zoomLocked: true, panLocked: true \}/);
    assert.match(navSource, /const bloqueadaPorModo = !isModoZoom\(\);/);
    assert.match(navSource, /navLocks\.zoomLocked = bloqueadaPorModo;/);
    assert.match(navSource, /navLocks\.panLocked = bloqueadaPorModo;/);
  });

  it('restaurar viewportState vuelve siempre a overview', () => {
    assert.match(navSource, /window\.__synthRestoreViewportState = \(state\) => \{/);
    assert.match(navSource, /focusedPanelId = null;/);
    assert.match(navSource, /userHasAdjustedView = false;/);
    assert.match(navSource, /fitContentToViewport\(\);/);
  });

  it('redirige las flechas del teclado a un paneo continuo del PiP enfocado y lo detiene en keyup/blur', () => {
    assert.match(navSource, /const ACTIVE_ARROW_KEYS = new Set\(\);/);
    assert.match(navSource, /function syncFocusedPipKeyboardPan\(\) \{[\s\S]*?window\.__synthPanFocusedPip\(dirX, dirY, \{ continuous: true \}\);/);
    assert.match(navSource, /if \(window\.__synthFocusedPip && window\.__synthPanFocusedPip\) \{[\s\S]*?ACTIVE_ARROW_KEYS\.add\(ev\.key\);[\s\S]*?syncFocusedPipKeyboardPan\(\);[\s\S]*?return;/);
    assert.match(navSource, /window\.addEventListener\('keyup', ev => \{[\s\S]*?ACTIVE_ARROW_KEYS\.delete\(ev\.key\);[\s\S]*?syncFocusedPipKeyboardPan\(\);/);
    assert.match(navSource, /window\.addEventListener\('blur', \(\) => \{[\s\S]*?ACTIVE_ARROW_KEYS\.clear\(\);[\s\S]*?syncFocusedPipKeyboardPan\(\);/);
  });

  it('redirige Ctrl+ y Ctrl- a zoom continuo del PiP enfocado o del viewport y lo detiene al soltar', () => {
    assert.match(navSource, /const ACTIVE_ZOOM_KEYS = new Set\(\);/);
    assert.match(navSource, /function getKeyboardZoomDirection\(key\) \{/);
    assert.match(navSource, /function syncContinuousKeyboardZoom\(\) \{[\s\S]*?window\.__synthZoomFocusedPip\(direction \|\| 'stop', \{ continuous: true \}\);/);
    assert.match(navSource, /function stepViewportKeyboardZoom\(timestamp\) \{[\s\S]*?const zoomRate = VIEWPORT_KEYBOARD_ZOOM_BASE_RATE[\s\S]*?Math\.exp\(zoomRate \* \(dtMs \/ 1000\)\)/);
    assert.match(navSource, /if \(zoomDirection\) \{[\s\S]*?ACTIVE_ZOOM_KEYS\.add\(zoomDirection\);[\s\S]*?syncContinuousKeyboardZoom\(\);[\s\S]*?return;/);
    assert.match(navSource, /if \(k === '0'\) \{[\s\S]*?ACTIVE_ZOOM_KEYS\.clear\(\);[\s\S]*?syncContinuousKeyboardZoom\(\);/);
    assert.match(navSource, /if \(zoomDirection && ACTIVE_ZOOM_KEYS\.has\(zoomDirection\)\) \{[\s\S]*?ACTIVE_ZOOM_KEYS\.delete\(zoomDirection\);[\s\S]*?syncContinuousKeyboardZoom\(\);/);
  });

  it('suaviza también Ctrl+rueda/touchpad del viewport con delta acumulado y RAF', () => {
    assert.match(navSource, /const VIEWPORT_WHEEL_ZOOM_SENSITIVITY = 0\.00125;/);
    assert.match(navSource, /const VIEWPORT_WHEEL_ZOOM_SMOOTHING = 0\.28;/);
    assert.match(navSource, /const viewportWheelZoomState = \{/);
    assert.match(navSource, /function stepViewportWheelZoom\(\) \{[\s\S]*?const zoomFactor = Math\.exp\(\(-viewportWheelZoomState\.pendingDelta\) \* VIEWPORT_WHEEL_ZOOM_SENSITIVITY\)/);
    assert.match(navSource, /const nextScale = scale \+ \(diff \* VIEWPORT_WHEEL_ZOOM_SMOOTHING\);/);
    assert.match(navSource, /viewportWheelZoomState\.pendingDelta \+= ev\.deltaY \* deltaUnit;/);
    assert.match(navSource, /scheduleViewportWheelZoom\(\);/);
    assert.match(navSource, /stopViewportWheelZoom\(\);/);
  });

  it('descarta tooltips al mover o escalar el viewport', () => {
    assert.match(navSource, /function dismissViewportTransientUi\(\) \{[\s\S]*?document\.dispatchEvent\(new Event\('synth:dismissTooltips'\)\);/);
    assert.match(navSource, /function adjustOffsetsForZoom\(cx, cy, newScale, \{ snap = false \} = \{\}\) \{[\s\S]*?dismissViewportTransientUi\(\);[\s\S]*?requestRender\(\);/);
    assert.match(navSource, /const moveX = ev\.deltaX \* deltaUnit \* wheelPanFactor \* wheelPanSmoothing;[\s\S]*?dismissViewportTransientUi\(\);[\s\S]*?offsetX -= moveX;/);
    assert.match(navSource, /const stepX = \(metrics\.outerWidth \|\| outer\.clientWidth\) \* ARROW_PAN_FACTOR;[\s\S]*?dismissViewportTransientUi\(\);[\s\S]*?offsetX \+= arrowDir\[0\] \* stepX;/);
    assert.match(navSource, /if \(didZoom \|\| transformDirty\) \{[\s\S]*?dismissViewportTransientUi\(\);[\s\S]*?requestRender\(\);/);
    assert.match(navSource, /if \(Math\.abs\(dx\) > 1 \|\| Math\.abs\(dy\) > 1\) \{[\s\S]*?dismissViewportTransientUi\(\);[\s\S]*?offsetX \+= dx;/);
    assert.match(tooltipManagerSource, /document\.addEventListener\('synth:dismissTooltips', \(\) => \{[\s\S]*?hideAllTooltips\(\);[\s\S]*?\}\);/);
  });
});

describe('pipManager expone foco y locks del PiP', () => {
  it('despacha eventos pip:focuschange y pip:lockchange', () => {
    assert.match(pipSource, /new CustomEvent\('pip:focuschange'/);
    assert.match(pipSource, /new CustomEvent\('pip:lockchange'/);
  });

  it('expone helpers de estado para el PiP enfocado', () => {
    assert.match(pipSource, /export function getFocusedPipLockState\(\)/);
    assert.match(pipSource, /export function setFocusedPipPanLocked\(enabled\)/);
    assert.match(pipSource, /export function setFocusedPipZoomLocked\(enabled\)/);
  });

  it('publica toggleRememberedPip y getFocusedPipLockState en window', () => {
    assert.match(pipSource, /window\.__synthToggleRememberedPip = toggleRememberedPip;/);
    assert.match(pipSource, /window\.__synthGetFocusedPipLockState = getFocusedPipLockState;/);
  });
});

describe('Quickbar ligado al PiP enfocado', () => {
  it('usa helpers del PiP enfocado en vez de locks globales del canvas', () => {
    assert.match(quickbarSource, /getFocusedPipLockState/);
    assert.match(quickbarSource, /setFocusedPipPanLocked/);
    assert.match(quickbarSource, /setFocusedPipZoomLocked/);
    assert.doesNotMatch(quickbarSource, /synth:panLockChange/);
    assert.doesNotMatch(quickbarSource, /synth:zoomLockChange/);
  });

  it('actualiza el estado visual con el del PiP enfocado o, sin él, el de la vista general', () => {
    assert.match(quickbarSource, /const pip = getFocusedPipLockState\(\);\s*if \(pip\.hasFocusedPip\) \{/);
    assert.match(quickbarSource, /const vista = getBloqueoVista\(\);/);
    assert.match(quickbarSource, /btnPan\.setAttribute\('aria-pressed', String\(lock\.panLocked\)\)/);
    assert.match(quickbarSource, /btnZoom\.setAttribute\('aria-pressed', String\(lock\.zoomLocked\)\)/);
  });

  it('deshabilita los botones de lock si no hay ni PiP enfocado ni vista general que bloquear', () => {
    assert.match(quickbarSource, /btnPan\.disabled = !lock\.enabled;/);
    assert.match(quickbarSource, /btnZoom\.disabled = !lock\.enabled;/);
    assert.match(quickbarSource, /enabled: vista\.sePuede/);
  });

  it('escucha eventos PiP para resincronizar el quickbar', () => {
    ['pip:focuschange', 'pip:lockchange', 'pip:open', 'pip:close'].forEach(eventName => {
      assert.match(quickbarSource, new RegExp(`window\\.addEventListener\\('${eventName}'`));
    });
  });
});

describe('Electron bridge ligado al PiP enfocado', () => {
  it('lee lockPan/lockZoom desde getFocusedPipLockState()', () => {
    assert.match(bridgeSource, /lockPan: Boolean\(getFocusedPipLockState\(\)\.panLocked\)/);
    assert.match(bridgeSource, /lockZoom: Boolean\(getFocusedPipLockState\(\)\.zoomLocked\)/);
  });

  it('redirige setLockPan y setLockZoom al PiP enfocado', () => {
    assert.match(bridgeSource, /case 'setLockPan':[\s\S]*?setFocusedPipPanLocked\(Boolean\(data\.enabled\)\);/);
    assert.match(bridgeSource, /case 'setLockZoom':[\s\S]*?setFocusedPipZoomLocked\(Boolean\(data\.enabled\)\);/);
  });

  it('escucha pip:lockchange y pip:focuschange para sincronizar el menú', () => {
    assert.match(bridgeSource, /'pip:lockchange':/);
    assert.match(bridgeSource, /'pip:focuschange':/);
    assert.match(bridgeSource, /const state = getFocusedPipLockState\(\);/);
  });
});
