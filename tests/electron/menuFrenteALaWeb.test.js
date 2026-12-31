/**
 * Que el menú de escritorio no se vuelva a quedar atrás: todo lo que la web deja hacer en la
 * barra rápida, en Ajustes, con un atajo o en el menú contextual está en él
 * (electron/menuTemplate.cjs), o está aquí abajo con el motivo de que no esté.
 *
 * Si este test falla porque has añadido algo a la web: ponlo en el menú y apúntalo en su tabla,
 * o explica en la tabla por qué no va. Las dos cosas valen; lo que no vale es no enterarse.
 * También falla si algo se llama de otra manera, enseña otro atajo o cae en otra sección.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { montar, opcion, opcionesDelMenu, esperar } from './menuDePrueba.js';

/** Botón de la barra rápida → opción del menú */
const BARRA_RAPIDA = {
  btnAprender: 'aprender',
  btnEstado: 'estado',
  btnLockPan: 'bloqueoPan',
  btnLockZoom: 'bloqueoZoom',
  btnUndo: 'deshacer',
  btnRedo: 'rehacer',
  btnLlave: 'llave',
  btnSalaAOscuras: 'salaAOscuras',
  btnPanelLights: 'panelLights',
  btnSonidos: 'sonidos',
  btnDemos: 'demos',
  btnPatches: 'patches',
  btnPip: 'paneles',
  btnDetachAllPips: 'extraerTodos',
  btnAttachAllPips: 'devolverTodos',
  btnKeyboard: 'teclados',
  btnRecord: 'grabar',
  btnSesion: 'sesion',
  btnSesionGrabar: 'sesionGrabar',
  btnSesionTocar: 'sesionTocar',
  btnSesionPrincipio: 'sesionPrincipio',
  btnSesionVentana: 'sesionVentana',
  btnSesionGuardar: 'sesionGuardar',
  btnSesionAbrir: 'sesionAbrir',
  btnReset: 'reiniciar',
  btnSala: 'sala',
  btnOsc: 'osc',
  btnMinimapa: 'minimapa',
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
  encender: 'llave',
  salaAOscuras: 'salaAOscuras',
  panelLights: 'panelLights',
  showPanelHints: ['tecla que se mantiene pulsada'],
  signalFlow: ['tecla que se mantiene pulsada'],
  panel1: 'pip-panel-1',
  panel2: 'pip-panel-2',
  panel3: 'pip-panel-3',
  panel4: 'pip-panel-4',
  panel5: 'pip-panel-5',
  panel6: 'pip-panel-6',
  panelOutput: 'pip-panel-output',
  panelA: 'pip-panel-a',
  panelB: 'pip-panel-b',
  panelC: 'pip-panel-c',
  panelD: 'pip-panel-d',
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
  'regleta.caja.desconectar': ['del enchufe pulsado'],
  'regleta.caja.deSerie': ['del enchufe pulsado'],
  'regleta.caja.enAjustes': ['del enchufe pulsado'],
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
  '[data-abre]': 'llevan a otra página de Ajustes',
  '.audio-settings-content select:not(#webAudioLatencySelect), .audio-settings-content button, [data-tab="audio"] .settings-subpage button, #mic-destino-1, #mic-destino-2':
    'dispositivos y conexiones: son los que tenga cada ordenador, en una matriz (Audio → Tarjetas, conexiones y grabación)',
  '.recording-settings-content select': 'la grabadora (Audio → Tarjetas, conexiones y grabación)',
  '#osc-sc-port-input, #osc-port-input, #osc-prefix-input, .osc-targets-add__ip, .osc-targets-add__port': 'se escriben',
  '[data-tab="osc"] button': 'lista de destinos, que se escriben',
  '[data-tab="about"] a': 'créditos y enlaces (Ayuda → Acerca de)',
  '[data-tab="midi"] button': 'los mismos del menú MIDI: midiExportar, midiImportar, midiBorrar'
};

/** Sección de Ajustes → menú donde van sus opciones */
const SECCIONES = {
  general: 'ajustesGeneral',
  interface: 'ajustesPantalla',
  controls: 'ajustesManejo',
  audio: 'audio',
  midi: 'midi',
  osc: 'osc',
  advanced: 'ajustesAvanzado',
  about: 'ayuda'
};

let ajustes, controles, i18n, keyboardShortcuts;
before(async () => {
  ({ ajustes, i18n } = await montar('es'));
  ({ keyboardShortcuts } = await import('../../src/assets/js/ui/keyboardShortcuts.js'));
  for (const tab of Object.keys(ajustes.tabButtons)) ajustes._asegurarPestana(tab);
  controles = [...Object.values(ajustes.tabContents)].flatMap(c => [...c.querySelectorAll('input, select, button, a, textarea')]);
});

const nombre = (el) => el.id || `${el.tagName.toLowerCase()}.${el.className} «${el.textContent.trim().slice(0, 40)}»`;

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

  it('cada atajo de teclado, y el menú enseña el mismo', async () => {
    cuadra(ATAJOS, keyboardShortcuts.getActionIds(), 'Atajos');
    const { acelerador } = await import('../../src/assets/js/ui/electronMenuBridge.js');
    const enseña = ([atajo, id]) => [atajo, opcion(id).accelerator ?? null];
    const van = Object.entries(ATAJOS).filter(([, id]) => !Array.isArray(id));
    assert.deepEqual(Object.fromEntries(van.map(enseña)),
      Object.fromEntries(van.map(([atajo]) => [atajo, acelerador(keyboardShortcuts.get(atajo))])));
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

  it('cada desplegable y deslizador tiene en el menú los mismos valores', () => {
    const valoresDelMenu = (id) => opcion(id).submenu.filter(i => i.type === 'radio').map(i => i.id.slice(id.length + 1)).sort();
    let vistos = 0;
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

  it('el búfer: los mismos que en Ajustes, y el guardado de otra versión sale marcado', async () => {
    const { COLCHONES } = await import('../../src/assets/js/utils/pruebaLatencia.js');
    assert.deepEqual(opcion('webAudioLatencySelect').submenu.filter(i => i.type === 'radio').map(i => i.id.split(':')[1]), COLCHONES);
    const { plantillaMenu, ESTADO_INICIAL } = createRequire(import.meta.url)('../../electron/menuTemplate.cjs');
    for (const [valor, rotulo] of [['balanced', 'Medio, a criterio del navegador'], ['playback', 'Grande, a criterio del navegador'], ['0.05', '50 ms'], ['0.2', '200 ms']]) {
      const estado = { ...ESTADO_INICIAL, ajustes: { webAudioLatencySelect: valor } };
      const radios = opcionesDelMenu(plantillaMenu({ t: i18n.t, estado, idiomas: { todos: [] }, enviar() {}, sistema: {} }))
        .map(o => o.item).filter(i => i.id?.startsWith('webAudioLatencySelect:'));
      assert.deepEqual(radios.filter(i => i.checked).map(i => i.label), [rotulo]);
      assert.equal(radios.length, COLCHONES.length + !COLCHONES.includes(valor));
    }
  });

  it('nada del menú mueve un ajuste que ya no existe', () => {
    const fuente = readFileSync(new URL('../../electron/menuTemplate.cjs', import.meta.url), 'utf8');
    // Los que solo se ponen si la web los trae: sin adónde enviar los reportes, su casilla no está
    const condicionales = [...fuente.matchAll(/'(\w+)' in ajustes/g)].map(m => m[1]);
    assert.deepEqual(condicionales, ['telemetryEnabledCheckbox', 'sonidoNativoCheckbox', 'bloquesCortosCheckbox']);
    for (const c of condicionales) {
      assert.equal(!!opcion(c), controles.some(el => el.id === c), `${c}: o en Ajustes y en el menú, o en ninguno`);
    }
    assert.ok(opcion('sonidoNativoCheckbox'), 'aquí el programa de sonido está');
    assert.ok(opcion('bloquesCortosCheckbox'), 'y es Linux');
    const pedidos = [...fuente.matchAll(/(?:casilla|opciones|pasos)\('([^']+)'/g)].map(m => m[1])
      .filter(p => !condicionales.includes(p));
    assert.ok(pedidos.length > 30);
    const hay = new Set(controles.map(nombre));
    assert.deepEqual(pedidos.filter(p => !hay.has(p)), []);
    for (const p of pedidos) assert.ok(opcionesDelMenu().some(o => o.item.id === p), `${p} está escrito, pero no cuelga de ningún menú`);
  });

  it('todo se llama igual que en la web, en todos los idiomas', async () => {
    const limpio = (x) => x.replaceAll('&&', '&').replace(/…$/, '').trim();
    const boton = (b) => (b.querySelector('.quick-panel__nombre') ?? b).textContent.trim() || b.getAttribute('aria-label');
    const distintos = [];
    // Los de solo icono llevan de más el atajo y alguna palabra: «Silenciar audio (M)»
    const mira = (donde, web, menu, corto = false) => {
      if (web !== limpio(menu) && !(corto && web.startsWith(limpio(menu)))) distintos.push(`${donde}: «${web}», y en el menú «${menu}»`);
    };
    for (const idioma of i18n.getSupportedLocales()) {
      await i18n.setLocale(idioma);
      await esperar();
      for (const [id, donde] of Object.entries(BARRA_RAPIDA)) {
        const b = document.getElementById(id);
        // Aprender y el candado llevan detrás lo que es
        if (id === 'btnAprender' || id === 'btnLockPan') assert.ok(opcion(donde).label.startsWith(boton(b)), idioma);
        else if (id !== 'btnPip' && id !== 'btnGeneralSettings') mira(`${idioma} ${id}`, boton(b), opcion(donde).label, !b.textContent.trim());
      }
      mira(`${idioma} btnPip`, boton(document.getElementById('btnPip')), opcion('panelesFlotantes').label);
      mira(`${idioma} btnGeneralSettings`, boton(document.getElementById('btnGeneralSettings')), opcion('menuAjustes').label);
      for (const [tab, menu] of Object.entries(SECCIONES)) {
        if (tab !== 'about') mira(`${idioma} ${tab}`, ajustes.tabButtons[tab].textContent.trim(), opcion(menu).label);
      }
      for (const el of controles) {
        const item = el.id && opcion(el.id === 'languageSelect' ? 'idioma' : el.id);
        if (!item) continue;
        mira(`${idioma} ${el.id}`, el.closest('.settings-row').querySelector('.settings-row__label').textContent.trim(), item.label);
        for (const o of el.options ?? []) mira(`${idioma} ${el.id}`, o.textContent.trim(), opcion(`${item.id}:${o.value}`).label);
      }
    }
    await i18n.setLocale('es');
    await esperar();
    assert.deepEqual(distintos, []);
  });

  it('cada ajuste, en el menú de su sección y en el orden de la ventana', () => {
    assert.deepEqual(Object.keys(SECCIONES).sort(), Object.keys(ajustes.tabButtons).sort(), 'sección nueva sin menú');
    for (const [tab, menu] of Object.entries(SECCIONES)) {
      const deLaVentana = controles.filter(el => ajustes.tabContents[tab].contains(el))
        .map(el => (el.id === 'languageSelect' ? 'idioma' : el.id)).filter(id => id && opcion(id));
      const delMenu = opcion(menu).submenu.map(i => i.id).filter(id => deLaVentana.includes(id));
      assert.deepEqual(delMenu, deLaVentana, tab);
    }
  });

  it('cada pestaña de Ajustes se puede abrir desde el menú', () => {
    const fuente = readFileSync(new URL('../../electron/menuTemplate.cjs', import.meta.url), 'utf8');
    const abre = new Set([...fuente.matchAll(/ajustesDe\('\w+', '[^']+', '(\w+)'\)/g)].map(m => m[1]));
    assert.deepEqual(Object.keys(ajustes.tabButtons).filter(tab => !abre.has(tab)), []);
  });
});
