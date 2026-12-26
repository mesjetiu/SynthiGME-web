/**
 * El menú de escritorio, pulsado opción por opción contra la web de verdad, en los dos sentidos.
 */
import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montar, nativo, enviados, opcion, opcionesDelMenu, pulsar, esperar, electronMenu } from './menuDePrueba.js';

const leer = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');
const oir = (nombre) => {
  const oidos = [];
  document.addEventListener(nombre, (e) => oidos.push(e.detail));
  return oidos;
};
const contar = (nombre, detail) => { document.dispatchEvent(new CustomEvent(nombre, { detail })); return esperar(); };

let ajustes, i18n, minima;
before(async () => { ({ ajustes, i18n, minima } = await montar('es')); });
beforeEach(() => { nativo.dialogos.length = 0; nativo.respuesta = 1; });

describe('Menú de escritorio: textos', () => {
  it('antes de que la web diga el idioma hay un menú mínimo', () => {
    assert.equal(minima.length, 1);
    assert.ok(minima[0].submenu.some(i => i.label === 'Quit'));
  });

  it('en todos los idiomas, todas las opciones tienen su texto', async () => {
    for (const idioma of i18n.getSupportedLocales()) {
      await i18n.setLocale(idioma);
      await esperar();
      const claves = new Set(Object.keys(i18n.getTextos()));
      for (const { item } of opcionesDelMenu()) {
        assert.ok(item.label?.trim(), `${idioma}: «${item.id}» sin texto`);
        assert.ok(!claves.has(item.label) && !/^[a-z]+(\.[a-zA-Z]+)+$/.test(item.label), `${idioma}: «${item.id}» enseña la clave ${item.label}`);
        assert.doesNotMatch(item.label, /\{\w+\}/, `${idioma}: «${item.id}» con un hueco sin rellenar`);
        assert.doesNotMatch(item.label.replaceAll('&&', ''), /&/, `${idioma}: «${item.id}» con un & que el menú se come`);
      }
      assert.ok(opcion(`idioma:${idioma}`).checked);
    }
    await i18n.setLocale('es');
    await esperar();
  });

  it('no hay dos opciones con el mismo id', () => {
    const ids = opcionesDelMenu().map(o => o.item.id);
    assert.ok(ids.every(Boolean), 'alguna opción no tiene id');
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
  });
});

describe('Menú de escritorio: Ajustes, en los dos sentidos', () => {
  const casillas = () => opcionesDelMenu().map(o => o.item)
    .filter(i => i.type === 'checkbox' && ajustes.modal.querySelector(`[id="${i.id}"]`) && !i.id.startsWith('osc-'));
  const grupos = () => opcionesDelMenu().filter(o => o.item.type === 'radio' && !o.item.id.startsWith('idioma:')).map(o => o.item);

  it('cada casilla mueve la de Ajustes, y vuelve', async () => {
    const ids = casillas().map(i => i.id);
    assert.ok(ids.length > 20, `solo ${ids.length}`);
    for (const id of ids) {
      if (opcion(id).enabled === false) continue;
      const antes = ajustes.leerAjustes()[id];
      assert.equal(opcion(id).checked, antes, `${id} no empieza como en Ajustes`);
      await pulsar(id);
      // El motor de audio lo enciende la aplicación: aquí no está, y el menú no debe adelantarse
      const deLaAplicacion = id === 'dspEnabledCheckbox';
      const esperado = deLaAplicacion ? antes : !antes;
      assert.equal(ajustes.leerAjustes()[id], esperado, `${id} no llega a Ajustes`);
      assert.equal(opcion(id).checked, esperado, `${id} no vuelve al menú`);
      if (!deLaAplicacion) await pulsar(id);
      assert.equal(opcion(id).checked, antes, `${id} no se deja como estaba`);
    }
  });

  it('cada valor de un grupo se pone en Ajustes y queda marcado solo él', async () => {
    // Las esperas de la sesión no son de Ajustes: tests/sesion/ventana.test.js
    const ids = grupos().map(i => i.id).filter(id => !id.startsWith('sesionEspera:'));
    assert.ok(ids.length > 25, `solo ${ids.length}`);
    for (const id of ids) {
      const [control, valor] = id.split(':');
      await pulsar(id);
      assert.equal(String(ajustes.leerAjustes()[control]), valor, id);
      const hermanos = opcion(control).submenu.filter(i => i.type === 'radio');
      assert.deepEqual(hermanos.filter(i => i.checked).map(i => i.id), [id]);
      if (id === 'vistaGeneral:plana') assert.equal(opcion('inclinacionPupitre').enabled, false);
      if (id === 'vistaGeneral:plana') await pulsar('vistaGeneral:mueble');
    }
  });

  it('lo que se toca en el diálogo se ve en el menú', async () => {
    const el = ajustes.modal.querySelector('#tooltipVoltageCheckbox');
    const antes = opcion('tooltipVoltageCheckbox').checked;
    el.click();
    await esperar();
    assert.equal(opcion('tooltipVoltageCheckbox').checked, !antes);
    el.click();

    const rango = ajustes.modal.querySelector('#inclinacionPupitre');
    rango.value = '33';
    rango.dispatchEvent(new Event('input', { bubbles: true }));
    rango.dispatchEvent(new Event('change', { bubbles: true }));
    await esperar();
    assert.ok(opcion('inclinacionPupitre:33')?.checked, 'un valor que no es de los pasos se añade');
  });

  it('«Ajustes…» abre la pestaña pedida, también con el diálogo ya abierto', async () => {
    const pedidas = oir('synth:toggleSettings');
    for (const [id, tab] of [['abrirGeneral', 'general'], ['abrirPantalla', 'interface'], ['ajustesAudio', 'audio'], ['atajosDeTeclado', 'controls'], ['abrirAvanzado', 'advanced'],
      ['ajustesMidi', 'midi'], ['ajustesOsc', 'osc'], ['acercaDe', 'about']]) {
      await pulsar(id);
      assert.equal(pedidas.at(-1).tabId, tab);
      ajustes.open(tab);
      assert.equal(ajustes.activeTab, tab);
      assert.ok(ajustes.tabButtons[tab]);
    }
    await pulsar('ajustes');
    assert.equal(pedidas.at(-1).tabId, undefined, 'como en la web: por donde se dejó');
    ajustes.close();
  });
});

describe('Menú de escritorio: lo que está en la barra rápida', () => {
  it('silencio, grabación, patches y OSC piden por el camino de la web y enseñan lo que la web cuenta', async () => {
    for (const [id, pide, cuenta, antes, despues, mira] of [
      ['mute', 'synth:toggleMute', 'synth:muteChanged', { muted: false }, { muted: true }, 'label'],
      ['grabar', 'synth:toggleRecording', 'synth:recordingChanged', { recording: false }, { recording: true }, 'label'],
      ['patches', 'synth:togglePatches', 'synth:patchBrowserChanged', { open: false }, { open: true }, 'checked'],
      ['osc-enable-checkbox', 'osc:toggle', 'osc:statusChanged', { enabled: false }, { enabled: true }, 'checked']
    ]) {
      const pedido = oir(pide);
      const al_empezar = opcion(id)[mira];
      await pulsar(id);
      assert.equal(pedido.length, 1, id);
      assert.equal(opcion(id)[mira], al_empezar, `${id} se adelanta a la aplicación`);
      await contar(cuenta, despues);
      assert.notEqual(opcion(id)[mira], al_empezar, `${id} no se entera`);
      await contar(cuenta, antes);
      assert.equal(opcion(id)[mira], al_empezar);
    }
  });

  it('los tutoriales, en Ayuda', async () => {
    const pedidos = oir('synth:aprender');
    await pulsar('aprender');
    assert.equal(pedidos.length, 1);
  });

  it('reiniciar pregunta antes, como la barra rápida, y «no volver a preguntar» se ve en el menú', async () => {
    const reinicios = oir('synth:resetToDefaults');
    await pulsar('reiniciar');
    assert.equal(reinicios.length, 0);
    const dialogo = document.querySelector('.confirm-dialog');
    assert.ok(dialogo, 'no ha preguntado');
    dialogo.querySelector('input[type="checkbox"]').checked = true;
    dialogo.querySelector('.confirm-dialog__btn--confirm').click();
    await esperar(400);
    assert.equal(reinicios.length, 1);
    assert.equal(opcion('confirmResetCheckbox').checked, false);
    await pulsar('reiniciar');
    assert.equal(reinicios.length, 2, 'con la pregunta quitada, directo');
    await pulsar('confirmResetCheckbox');
  });

  it('los candados siguen a la ventana flotante con el foco y, sin ella, a la vista general', async () => {
    const { getBloqueoVista } = await import('../../src/assets/js/navigation/bloqueoVista.js');
    await pulsar('modoTrabajo:zoom');
    assert.equal(opcion('bloqueoPan').enabled, getBloqueoVista().sePuede);
    if (!getBloqueoVista().sePuede) return;
    await pulsar('bloqueoPan');
    assert.equal(getBloqueoVista().panLocked, true);
    assert.equal(opcion('bloqueoPan').checked, true);
    await pulsar('bloqueoPan');
    assert.equal(getBloqueoVista().panLocked, false);
  });

  it('los teclados se abren y se cierran, y el menú lo sabe', async () => {
    const { initKeyboardWindow, isKeyboardOpen, closeKeyboard } = await import('../../src/assets/js/ui/keyboardWindow.js');
    initKeyboardWindow();
    await pulsar('teclados');
    assert.equal(isKeyboardOpen(), true);
    assert.equal(opcion('teclados').checked, true);
    closeKeyboard();
    await esperar();
    assert.equal(opcion('teclados').checked, false);
  });

  it('lo que se pide desde el menú llega como un gesto del usuario: sin él no se abre el selector de ficheros', async () => {
    nativo.gestos = 0;
    await pulsar('midiImportar');
    assert.equal(nativo.gestosAlLlegar.at(-1), 1);
  });

  it('borrar todas las asignaciones MIDI pregunta antes, como en Ajustes', async () => {
    const { midiLearnManager } = await import('../../src/assets/js/midi/midiLearnManager.js');
    midiLearnManager._mappings.set('x', { midiKey: 'x', target: { moduleId: 'nada' } });
    await contar('midi:mappingChanged');
    const responde = async (boton) => {
      await pulsar('midiBorrar');
      document.querySelector(`.confirm-dialog .confirm-dialog__btn--${boton}`).click();
      await esperar(400);
    };
    await responde('cancel');
    assert.equal(midiLearnManager.mappingCount, 1);
    await responde('confirm');
    assert.equal(midiLearnManager.mappingCount, 0);
    assert.equal(opcion('midiBorrar').enabled, false);
  });

  it('las cabeceras fijas van y vuelven', async () => {
    const { getCabecerasFijas, setCabecerasFijas } = await import('../../src/assets/js/ui/cabecerasMatriz.js');
    const antes = getCabecerasFijas();
    await pulsar('cabecerasFijas');
    assert.equal(getCabecerasFijas(), !antes);
    assert.equal(opcion('cabecerasFijas').checked, !antes);
    setCabecerasFijas(antes);
    await esperar();
    assert.equal(opcion('cabecerasFijas').checked, antes);
  });

  it('el minimapa: siempre, solo al moverse o quitado, y en el modo Ventanas no se ofrece', async () => {
    const { OPCIONES_MINIMAPA, getMinimapa, setMinimapa } = await import('../../src/assets/js/ui/minimapa.js');
    const { getModoTrabajo, setModoTrabajo } = await import('../../src/assets/js/utils/muebleState.js');
    const modo = getModoTrabajo();
    setModoTrabajo('zoom');
    setMinimapa('siempre');
    await esperar();
    const marcada = () => OPCIONES_MINIMAPA.filter(o => opcion(`minimapa:${o}`).checked);
    assert.deepEqual(marcada(), ['siempre']);
    for (const cual of ['movimiento', 'no']) {
      await pulsar(`minimapa:${cual}`);
      assert.equal(getMinimapa(), cual);
      assert.deepEqual(marcada(), [cual]);
    }
    setMinimapa('siempre');
    await esperar();
    assert.deepEqual(marcada(), ['siempre']);
    setModoTrabajo('pip');
    await esperar();
    assert.equal(opcion('minimapa').enabled, false);
    setModoTrabajo(modo);
    await esperar();
  });

  it('el atajo que se cambia en Ajustes es el que enseña el menú', async () => {
    const { keyboardShortcuts } = await import('../../src/assets/js/ui/keyboardShortcuts.js');
    assert.equal(opcion('mute').accelerator, 'M');
    assert.equal(opcion('mute').registerAccelerator, false, 'lo atiende la web, que se calla al escribir');
    keyboardShortcuts.set('mute', { key: 'F4', shift: true, ctrl: false, alt: false });
    await esperar();
    assert.equal(opcion('mute').accelerator, 'Shift+F4');
    keyboardShortcuts.resetToDefaults();
  });
});

describe('Menú de escritorio: sala', () => {
  const fuera = { estado: 'fuera', sala: '', n: 1, maestro: false, candado: false };
  it('fuera solo se puede entrar', async () => {
    await contar('sala:estado', fuera);
    const pedidas = oir('sala:abrir');
    await pulsar('salaAbrir');
    assert.equal(pedidas.length, 1);
    for (const id of ['salaSalir', 'salaMaestro', 'salaCandado']) assert.equal(opcion(id).enabled, false, id);
  });

  it('dentro se sale, se pasa a mandar y, mandando, se echa el candado', async () => {
    await contar('sala:estado', { estado: 'dentro', sala: 'ensayo', n: 3, maestro: false, candado: false });
    assert.match(opcion('salaEstado').label, /ensayo/);
    assert.match(opcion('salaEstado').label, /3/);
    assert.equal(opcion('salaCandado').enabled, false);
    const maestro = oir('sala:maestro');
    await pulsar('salaMaestro');
    assert.equal(maestro.length, 1);

    await contar('sala:estado', { estado: 'dentro', sala: 'ensayo', n: 3, maestro: true, candado: false });
    assert.equal(opcion('salaMaestro').enabled, false);
    const candado = oir('sala:candado');
    await pulsar('salaCandado');
    assert.deepEqual(candado, [{ candado: true }]);
    assert.equal(opcion('salaCandado').checked, false, 'lo marca la sala, no el menú');
    await contar('sala:estado', { estado: 'dentro', sala: 'ensayo', n: 3, maestro: true, candado: true });
    assert.equal(opcion('salaCandado').checked, true);

    const salir = oir('sala:salir');
    await pulsar('salaSalir');
    assert.equal(salir.length, 1);
    await contar('sala:estado', fuera);
  });

  it('con el candado del máster echado no se le puede quitar el mando', async () => {
    await contar('sala:estado', { estado: 'dentro', sala: 'ensayo', n: 2, maestro: false, candado: true });
    assert.equal(opcion('salaMaestro').enabled, false);
    await contar('sala:estado', fuera);
  });
});

describe('Menú de escritorio: el hilo entre los dos lados', () => {
  it('ninguna opción pide algo que la web no sepa hacer', async (t) => {
    const quejas = [];
    t.mock.method(console, 'error', (...a) => quejas.push(a.join(' ')));
    t.mock.method(console, 'warn', (...a) => quejas.push(a.join(' ')));
    // Las demás se pulsan una a una arriba; estas solo piden un evento
    for (const id of ['deshacer', 'rehacer', 'zoomIn', 'zoomOut', 'zoomReset', 'midiImportar']) {
      opcion(id).click(opcion(id));
    }
    await esperar();
    assert.deepEqual(quejas, []);
  });

  it('main.cjs no manda acciones que la web no tenga', () => {
    const acciones = [...leer('electron/main.cjs').matchAll(/'menu:action', { action: '(\w+)'/g)].map(m => m[1]);
    const puente = leer('src/assets/js/ui/electronMenuBridge.js');
    assert.ok(acciones.length);
    for (const a of acciones) assert.match(puente, new RegExp(`^    ${a}: `, 'm'));
  });

  it('la política de seguridad deja pasar lo que la web pide con fetch', () => {
    const conecta = leer('electron/main.cjs').match(/connect-src ([^;]+);/)[1].split(' ');
    // blob: las matrices pintadas aparte, que la vista WebGL lee como imagen (instantaneaPanel.js);
    // wss: los servidores donde se encuentran los aparatos de una sala
    for (const origen of ["'self'", 'blob:', 'wss:']) assert.ok(conecta.includes(origen), `falta ${origen}`);
    const tipos = leer('electron/main.cjs');
    for (const ext of ['webp', 'jpg', 'png', 'svg', 'woff2', 'css', 'js']) assert.match(tipos, new RegExp(`'\\.${ext}': `), ext);
  });

  it('cada canal de preload.cjs tiene quien lo atienda en main.cjs, y al revés', () => {
    const canales = (texto, re) => new Set([...texto.matchAll(re)].map(m => m[1]));
    const pide = canales(leer('electron/preload.cjs'), /ipcRenderer\.(?:send|sendSync|invoke)\('([^']+)'/g);
    const atiende = canales(leer('electron/main.cjs'), /ipcMain\.(?:on|handle)\('([^']+)'/g);
    assert.deepEqual([...pide].sort(), [...atiende].sort());
  });

  it('si nada cambia no se manda nada: montar el menú lo cerraría en la cara', async () => {
    const antes = enviados.estado;
    for (let i = 0; i < 5; i++) await contar('synth:settingChanged', { key: 'nada' });
    assert.equal(enviados.estado, antes);
    const montajes = nativo.montajes;
    document.dispatchEvent(new CustomEvent('synth:muteChanged', { detail: { muted: true } }));
    document.dispatchEvent(new CustomEvent('synth:recordingChanged', { detail: { recording: true } }));
    await esperar();
    assert.equal(nativo.montajes, montajes + 1, 'dos cambios seguidos, un solo montaje');
    document.dispatchEvent(new CustomEvent('synth:muteChanged', { detail: { muted: false } }));
    await contar('synth:recordingChanged', { recording: false });
  });
});

describe('Menú de escritorio: recargar, salir y enlaces', () => {
  it('recargar y salir preguntan antes', async () => {
    await pulsar('recargar');
    await pulsar('salir');
    assert.equal(nativo.dialogos.length, 2);
    assert.ok(nativo.dialogos.every(d => d.cancelId === 1 && d.buttons[1] === i18n.t('common.cancel')));
    assert.deepEqual([nativo.recargas, nativo.salidas, electronMenu.isQuitConfirmed()], [0, 0, false]);
    nativo.respuesta = 0;
    await pulsar('recargar');
    await pulsar('salir');
    assert.deepEqual([nativo.recargas, nativo.salidas, electronMenu.isQuitConfirmed()], [1, 1, true]);
    electronMenu.setQuitConfirmed(false);
  });

  it('la X de la ventana usa la misma pregunta', async () => {
    assert.equal(await electronMenu.confirmarSalida(), false);
    assert.match(leer('electron/main.cjs'), /preventDefault\(\);\s+if \(await confirmarSalida\(\)\)/);
  });

  it('los enlaces se abren fuera', async () => {
    for (const id of ['repositorio', 'fallo', 'versiones']) await pulsar(id);
    assert.equal(nativo.urls.length, 3);
    assert.ok(nativo.urls.every(u => u.startsWith('https://github.com/mesjetiu/SynthiGME-web')));
  });
});
