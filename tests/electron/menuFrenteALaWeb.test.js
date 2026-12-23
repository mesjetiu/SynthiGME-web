/**
 * Que el menú de escritorio no se vuelva a quedar atrás: todo lo que la web deja hacer en la
 * barra rápida, en Ajustes, con un atajo o en el menú contextual está en él
 * (electron/menuTemplate.cjs), o está aquí abajo con el motivo de que no esté.
 *
 * Si este test falla porque has añadido algo a la web: ponlo en el menú y apúntalo en su tabla,
 * o explica en la tabla por qué no va. Las dos cosas valen; lo que no vale es no enterarse.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montar, opcion, opcionesDelMenu } from './menuDePrueba.js';

/** Botón de la barra rápida → opción del menú */
const BARRA_RAPIDA = {
  btnAprender: 'aprender',
  btnLockPan: 'bloqueoPan',
  btnLockZoom: 'bloqueoZoom',
  btnUndo: 'deshacer',
  btnRedo: 'rehacer',
  btnPatches: 'patches',
  btnPip: 'paneles',
  btnDetachAllPips: 'extraerTodos',
  btnAttachAllPips: 'devolverTodos',
  btnKeyboard: 'teclados',
  btnRecord: 'grabar',
  btnReset: 'reiniciar',
  btnSala: 'salaAbrir',
  btnOsc: 'osc-enable-checkbox',
  btnFullscreen: 'pantallaCompleta',
  btnGeneralSettings: 'ajustes',
  btnGlobalMute: 'mute'
};

/** Atajo de teclado → opción del menú, o [motivo] */
const ATAJOS = {
  undo: 'deshacer',
  redo: 'rehacer',
  mute: 'mute',
  record: 'grabar',
  patches: 'patches',
  settings: 'ajustes',
  fullscreen: 'pantallaCompleta',
  reset: 'reiniciar',
  showPanelHints: ['tecla que se mantiene pulsada'],
  signalFlow: ['tecla que se mantiene pulsada'],
  panel1: 'pip-panel-1',
  panel2: 'pip-panel-2',
  panel3: 'pip-panel-3',
  panel4: 'pip-panel-4',
  panel5: 'pip-panel-5',
  panel6: 'pip-panel-6',
  panelOutput: 'pip-panel-output',
  closeAllPips: 'devolverTodos',
  openAllPips: 'extraerTodos',
  toggleKeyboard: 'teclados'
};

/** Opción del menú contextual (su clave de texto) → opción del menú, o [motivo] */
const CONTEXTUAL = {
  'pip.attach': 'paneles',
  'pip.detach': 'paneles',
  'pip.lock': 'bloqueoPan',
  'pip.unlock': 'bloqueoPan',
  'pip.maximize': ['de la ventana pulsada'],
  'pip.minimize': ['de la ventana pulsada'],
  'pip.fitPanel': ['de la ventana pulsada'],
  'matrix.headers.fix': 'cabecerasFijas',
  'matrix.headers.unfix': 'cabecerasFijas',
  'notes.add': ['la nota se pone donde se pulsa'],
  'notes.ctx.pasteNote': ['la nota se pone donde se pulsa'],
  'contextMenu.resetPanel': ['del panel pulsado'],
  'contextMenu.resetModule': ['del módulo pulsado'],
  'contextMenu.resetControl': ['del mando pulsado'],
  'contextMenu.midiLearn': ['del mando pulsado'],
  'contextMenu.midiUnlearn': ['del mando pulsado']
};

/** Lo que solo está en el diálogo de Ajustes: selector → motivo */
const SOLO_EN_AJUSTES = {
  '.settings-shortcuts-list input, .settings-shortcuts-list select, .settings-shortcuts-list button, .settings-shortcuts-reset':
    'los atajos se capturan en su casilla',
  '.settings-reset-btn--danger': 'borra todas las preferencias: no conviene a un clic en un menú',
  '.settings-update-btn': 'actualiza la web instalada; en el escritorio, Ayuda → Buscar actualizaciones',
  '.audio-settings-content select:not(#webAudioLatencySelect), .audio-settings-content input, .audio-settings-content button':
    'dispositivos y ruteo: son los que tenga cada ordenador, en una matriz (Audio → Configuración de audio)',
  '.recording-settings-content select, .recording-settings-content button': 'la grabadora y su matriz de pistas (Audio → Configuración de audio)',
  '#osc-sc-port-input, #osc-port-input, #osc-prefix-input, .osc-targets-add__ip, .osc-targets-add__port': 'se escriben',
  '[data-tab="osc"] button': 'lista de destinos, que se escriben',
  '[data-tab="about"] a': 'créditos y enlaces (Ayuda → Acerca de)',
  '[data-tab="midi"] button': 'los mismos del menú MIDI: midiExportar, midiImportar, midiBorrar'
};

let ajustes, controles;
before(async () => {
  ({ ajustes } = await montar('es'));
  for (const tab of Object.keys(ajustes.tabButtons)) ajustes._asegurarPestana(tab);
  controles = [...Object.values(ajustes.tabContents)].flatMap(c => [...c.querySelectorAll('input, select, button, a, textarea')]);
});

const nombre = (el) => (el.type === 'radio' ? el.name : el.id) || `${el.tagName.toLowerCase()}.${el.className} «${el.textContent.trim().slice(0, 40)}»`;

/** Comprueba una tabla contra lo que hay de verdad: ni falta nada ni sobra, y lo que apunta existe */
function cuadra(tabla, hay, donde) {
  assert.deepEqual(hay.filter(x => !Object.hasOwn(tabla, x)), [], `${donde}: nuevo y sin decidir si va en el menú`);
  assert.deepEqual(Object.keys(tabla).filter(x => !hay.includes(x)), [], `${donde}: en la tabla, pero ya no está en la web`);
  for (const [x, donde2] of Object.entries(tabla)) {
    if (!Array.isArray(donde2)) assert.ok(opcion(donde2), `${donde}: ${x} dice estar en «${donde2}», que no existe en el menú`);
  }
}

describe('El menú de escritorio frente a la web', () => {
  it('cada botón de la barra rápida', () => {
    const botones = [...document.querySelectorAll('#mobileQuickbar button')]
      .filter(b => !b.matches('.mobile-quickbar__tab, .pip-menu__volver')); // lo que abre, cierra y vuelve
    const paneles = botones.filter(b => b.dataset.panelId);
    assert.ok(paneles.length >= 7);
    for (const b of paneles) assert.ok(opcion(`pip-${b.dataset.panelId}`), `falta el panel ${b.dataset.panelId}`);
    const resto = botones.filter(b => !b.dataset.panelId);
    assert.deepEqual(resto.filter(b => !b.id).map(nombre), [], 'botón sin id: hace falta para apuntarlo aquí');
    cuadra(BARRA_RAPIDA, resto.map(b => b.id), 'Barra rápida');
  });

  it('cada atajo de teclado', async () => {
    const { keyboardShortcuts } = await import('../../src/assets/js/ui/keyboardShortcuts.js');
    cuadra(ATAJOS, keyboardShortcuts.getActionIds(), 'Atajos');
  });

  it('cada opción del menú contextual', () => {
    const codigo = readFileSync(new URL('../../src/assets/js/ui/contextMenuManager.js', import.meta.url), 'utf8');
    const cuerpo = codigo.slice(codigo.indexOf('export function showContextMenu'));
    const textos = [...cuerpo.matchAll(/createMenuItem\(\s*ICON_\w+,\s*(.*)/g)].map(m => m[1]);
    assert.equal(textos.length, cuerpo.slice(0, cuerpo.indexOf('function createMenuItem')).split('createMenuItem(').length - 1,
      'hay una opción escrita de otra manera, que este test no sabe leer');
    cuadra(CONTEXTUAL, [...new Set(textos.flatMap(x => [...x.matchAll(/t\('([^']+)'/g)].map(m => m[1])))], 'Menú contextual');
  });

  it('cada control de Ajustes', () => {
    assert.ok(controles.length > 60, `solo ${controles.length}`);
    const faltan = controles.filter(el => !opcion(nombre(el)) && !opcion(nombre(el).replace(/^languageSelect$/, 'idioma'))
      && !Object.keys(SOLO_EN_AJUSTES).some(s => el.matches(s)));
    assert.deepEqual([...new Set(faltan.map(nombre))], [], 'Ajustes: nuevo y sin decidir si va en el menú');
    for (const s of Object.keys(SOLO_EN_AJUSTES)) {
      for (const parte of s.split(', ')) assert.ok(controles.some(el => el.matches(parte)), `«${parte}» ya no está en Ajustes`);
      assert.deepEqual(controles.filter(el => el.matches(s) && opcion(nombre(el))).map(nombre), [], 'a la vez en el menú y en las excepciones');
    }
  });

  it('cada desplegable y grupo de radios tiene en el menú los mismos valores', () => {
    const valoresDelMenu = (id) => opcion(id).submenu.filter(i => i.type === 'radio').map(i => i.id.slice(id.length + 1)).sort();
    let vistos = 0;
    for (const name of new Set(controles.filter(el => el.type === 'radio' && opcion(el.name)).map(el => el.name))) {
      vistos++;
      assert.deepEqual(valoresDelMenu(name), controles.filter(el => el.name === name).map(el => el.value).sort(), name);
    }
    for (const el of controles.filter(c => c.tagName === 'SELECT' && opcion(c.id === 'languageSelect' ? 'idioma' : c.id))) {
      vistos++;
      assert.deepEqual(valoresDelMenu(el.id === 'languageSelect' ? 'idioma' : el.id), [...el.options].map(o => o.value).sort(), el.id);
    }
    for (const el of controles.filter(c => c.type === 'range' && opcion(c.id))) {
      vistos++;
      for (const v of valoresDelMenu(el.id).map(Number)) {
        assert.ok(v >= Number(el.min) && v <= Number(el.max) && (v - Number(el.min)) % Number(el.step || 1) === 0, `${el.id}: ${v} no cabe en el deslizador`);
      }
    }
    assert.ok(vistos >= 11, `solo ${vistos}`);
  });

  it('nada del menú mueve un ajuste que ya no existe', () => {
    const fuente = readFileSync(new URL('../../electron/menuTemplate.cjs', import.meta.url), 'utf8');
    // Los que solo se ponen si la web los trae: sin adónde enviar los reportes, su casilla no está
    const condicionales = [...fuente.matchAll(/'(\w+)' in ajustes/g)].map(m => m[1]);
    assert.deepEqual(condicionales, ['telemetryEnabledCheckbox']);
    for (const c of condicionales) assert.ok(!opcion(c), `${c} cuelga del menú sin estar en Ajustes`);
    const pedidos = [...fuente.matchAll(/(?:casilla|opciones|pasos)\('([^']+)'/g)].map(m => m[1])
      .filter(p => !condicionales.includes(p));
    assert.ok(pedidos.length > 30);
    const hay = new Set(controles.map(nombre));
    assert.deepEqual(pedidos.filter(p => !hay.has(p)), []);
    for (const p of pedidos) assert.ok(opcionesDelMenu().some(o => o.item.id === p), `${p} está escrito, pero no cuelga de ningún menú`);
  });

  it('cada pestaña de Ajustes se puede abrir desde el menú', () => {
    const fuente = readFileSync(new URL('../../electron/menuTemplate.cjs', import.meta.url), 'utf8');
    // «General» está repartida entera por los menús Archivo, Edición y Preferencias
    const abre = new Set([...fuente.matchAll(/ajustesDe\('\w+', '[^']+', '(\w+)'\)|\{ tab: '(\w+)' \}/g)].map(m => m[1] ?? m[2]));
    assert.deepEqual(Object.keys(ajustes.tabButtons).filter(tab => !abre.has(tab) && tab !== 'general'), []);
  });
});
