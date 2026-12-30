/**
 * audioSetup.js
 *
 * Funciones de configuración de audio extraídas de app.js.
 * Gestiona la inicialización del AudioContext, salida/entrada multicanal
 * y la entrada de audio del sistema.
 *
 * Cada función recibe `app` como último parámetro en lugar de usar `this`.
 */

import { createLogger } from './utils/logger.js';
import { setParamSmooth } from './core/engine.js';
import { attachProcessorErrorHandler, estaParado, latenciaElegida, reanudar } from './utils/audio.js';
import { STORAGE_KEYS } from './utils/constants.js';
import { isEncendido } from './utils/corriente.js';
import { showToast } from './ui/toast.js';
import { TOMAS, abrirEntradas, activarSalidas, pararEntradas, pararSalidas } from './multicanal.js';
import { t } from './i18n/index.js';

const log = createLogger('App');

// ─────────────────────────────────────────────────────────────────────────────
// EXPORTED FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Inicializa el motor de audio, espera a que el worklet esté listo y activa
 * el modo multicanal si estaba guardado en preferencias.
 *
 * @param {object} app - Instancia de la aplicación
 * @returns {Promise<boolean>} true si el worklet está listo
 */
export async function ensureAudio(app) {
  // Si DSP está deshabilitado, no iniciar audio
  if (!app.engine.dspEnabled) {
    return false;
  }

  // Evitar llamadas concurrentes - si ya hay una en progreso, esperar
  if (app._ensureAudioPromise) {
    return app._ensureAudioPromise;
  }

  app._ensureAudioPromise = (async () => {
    try {
      app.engine.start({ latencyHint: latenciaElegida() });

      // Esperar a que el worklet esté listo (crucial para móviles)
      await app.engine.ensureWorkletReady();

      // Han quitado el motor en Ajustes mientras llegaban
      if (!app.engine.dspEnabled) return false;

      // Con la llave quitada, todo se monta igual, pero parado (encendido.js). Con ella, se reanuda
      // si el navegador lo tenía suspendido, y hace falta un gesto para que tenga efecto
      if (!isEncendido()) {
        if (app.engine.audioCtx?.state === 'running') await app.engine.audioCtx.suspend();
      } else if (estaParado(app.engine.audioCtx)) {
        await reanudar(app.engine.audioCtx);
      }

      // Prevenir suspensión del sistema mientras hay audio activo (Electron)
      // Respeta la preferencia del usuario (misma que Wake Lock web)
      const sleepPref = localStorage.getItem(STORAGE_KEYS.WAKE_LOCK_ENABLED);
      if (isEncendido() && (sleepPref === null || sleepPref === 'true')) {
        window.powerAPI?.preventSleep();
      }

      // Sin worklets no hay con qué crear los módulos: se arrancarán cuando se recuperen.
      // Ni el multicanal: quien llama lo daría por fallido y se quedaría a medias, encendido
      if (!app.engine.workletReady) {
        app._faltanWorklets?.();
        return false;
      }

      // Activar multicanal si estaba guardado (necesita AudioContext listo)
      if (isEncendido()) await restoreMultichannelIfSaved(app);

      // Iniciar osciloscopio cuando haya audio
      app._ensurePanel2ScopeStarted();

      // Iniciar envelope shapers (siempre activos, como el hardware real)
      for (const esModule of app._envelopeShaperModules) {
        if (!esModule.isStarted) esModule.start();
      }

      // Iniciar secuenciador digital (siempre activo para recibir transport)
      if (app._sequencerModule && !app._sequencerModule.isStarted) {
        app._sequencerModule.start();
      }

      return app.engine.workletReady;
    } finally {
      // Limpiar la promesa para permitir futuras llamadas
      app._ensureAudioPromise = null;
    }
  })();

  return app._ensureAudioPromise;
}

/**
 * Si los worklets no se han podido descargar, avisa y queda pendiente de que lleguen: se
 * vuelve a intentar con cada toque de un mando o cuando el aparato recupera la red, y
 * entonces se rehace el patch, que se montó sin ellos.
 *
 * @param {object} app - Instancia de la aplicación
 * @param {{alFallar: Function, alRecuperar: Function}} avisos
 */
export function vigilarWorklets(app, { alFallar, alRecuperar }) {
  const { engine } = app;
  let mudo = false;
  // También la llama ensureAudio: el motor se puede poner en Ajustes con la página ya abierta
  app._faltanWorklets = () => {
    if (mudo) return;
    mudo = true;
    alFallar();
  };
  engine.onWorkletsReady(async () => {
    if (!mudo) return;
    mudo = false;
    try {
      const estado = app._serializeCurrentState();
      if (estado) await app._applyPatch(estado);
      alRecuperar();
    } catch (err) {
      log.error('Error al rehacer el patch tras recuperar los worklets:', err);
    }
  });
  window.addEventListener('online', () => { if (mudo) ensureAudio(app).catch(() => {}); });

  if (!engine.dspEnabled) return;
  engine.ensureWorkletReady().then(listo => {
    if (!listo) app._faltanWorklets();
  }, () => {});
}

/**
 * Restaura la salida multicanal si estaba guardada en preferencias.
 * Debe llamarse después de que el AudioContext esté listo.
 *
 * @param {object} app - Instancia de la aplicación
 */
export async function restoreMultichannelIfSaved(app) {
  if (app._multichannelRestored) return; // Solo una vez
  app._multichannelRestored = true; // Marcar antes de async para evitar race conditions

  const savedMode = app.audioSettingsModal?.savedOutputMode ?? app.audioSettingsModal?.outputMode;

  if (savedMode === 'multichannel') await ponerMulticanal(app);
}

/**
 * Pone en marcha las salidas y las entradas multicanal. Si no se puede, vuelve a estéreo y lo dice.
 *
 * @param {object} app - Instancia de la aplicación
 * @returns {Promise<boolean>} Si las salidas están en marcha
 */
export function ponerMulticanal(app) {
  return porTurno(app, () => abrirMulticanal(app));
}

async function abrirMulticanal(app) {
  const modal = app.audioSettingsModal;
  const { success, error } = await activateMultichannelOutput(app);
  if (!success) {
    log.error('🔊 Failed to activate multichannel:', error);
    // Sin avisar al que escucha: si no, daría vueltas
    modal.setOutputMode('stereo', false);
    await volverALaTarjeta(app);
    showToast(t('toast.multichannelFailed'), { level: 'warning', duration: 6000 });
    return false;
  }
  // Elegido con el Synthi apagado: queda puesto, y suena al girar la llave
  if (!isEncendido()) app._multicanal?.otro.suspend().catch(() => {});
  modal.updatePhysicalChannels(TOMAS.salidas.length, TOMAS.salidas, true);
  // La salida se ha montado de nuevo: sin esto se queda sin ruteo
  app._applyAllRoutingToEngine();

  const entrada = await activateMultichannelInput(app);
  if (!entrada.success) {
    log.warn('🎤 Multichannel input failed (output still active):', entrada.error);
    showToast(t('toast.multichannelInputFailed'), { level: 'warning', duration: 6000 });
  }
  return true;
}

/**
 * Que vuelva a sonar por la tarjeta elegida en Ajustes, al dejar las del multicanal. Si ya no está, por la de por defecto,
 * y se dice: si no, se quedaba en las del multicanal, con el selector en estéreo y sin que se oyera nada.
 *
 * @param {object} app - Instancia de la aplicación
 */
export async function volverALaTarjeta(app) {
  const elegida = app.audioSettingsModal.selectedOutputDevice || 'default';
  if ((await app.engine.setOutputDevice(elegida))?.success) { app._salidaPerdida = false; return; }
  if (elegida === 'default' || !(await app.engine.setOutputDevice('default'))?.success) return;
  app._salidaPerdida = true;
  showToast(t('toast.outputDeviceMissing'), { level: 'warning', duration: 5000 });
}

/**
 * Abrir y cerrar las tomas lleva su tiempo, y se hace de una en una: volver a estéreo mientras se abrían las dejaba puestas,
 * con el selector diciendo otra cosa.
 */
function porTurno(app, hacer) {
  const turno = Promise.resolve(app._turnoMulticanal).then(hacer);
  app._turnoMulticanal = turno.catch(() => {});
  return turno;
}

/**
 * Pone cada salida del Synthi en su toma. Solo en la aplicación de escritorio, en Linux.
 *
 * @param {object} app - Instancia de la aplicación
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export async function activateMultichannelOutput(app) {
  if (app._multichannelActive) return { success: true };
  if (!app.engine.audioCtx) return { success: false, error: 'el audio no está en marcha' };
  return activarSalidas(app);
}

/**
 * Desactiva la salida multicanal y restaura la salida normal.
 *
 * @param {object} app - Instancia de la aplicación
 */
export function deactivateMultichannelOutput(app) {
  return porTurno(app, () => cerrarSalidas(app));
}

async function cerrarSalidas(app) {
  if (!app._multichannelActive) return;

  log.info('🎛️ Deactivating multichannel output...');
  await pararSalidas(app);

  // Restaurar conexión normal al destination
  if (app.engine.merger && app.engine.audioCtx) {
    app.engine._skipDestinationConnect = false;
    app.engine._conectarAlDestino();
  }

  app._multichannelActive = false;
  log.info('🎛️ Multichannel output deactivated, normal audio restored');
}

/**
 * Abre las catorce entradas. Van con las salidas: sin ellas no hay tarjetas de donde leer.
 *
 * @param {object} app - Instancia de la aplicación
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export async function activateMultichannelInput(app) {
  if (app._multichannelInputActive) return { success: true };
  if (!app._multicanal) return { success: false, error: 'las salidas no están en marcha' };

  // Al abrir la aplicación aún no los ha arrancado nadie
  if (!app.inputAmplifiers.isStarted) app.inputAmplifiers.start();
  try {
    const { splitter, nodos } = await abrirEntradas(app.engine.audioCtx);
    // Después de abrirlas: el micrófono puede haber llegado mientras, y si fallan, se sigue con él
    app._disconnectSystemAudioInput();
    app._multicanal.entradas = nodos;
    conectarTomasDeEntrada(app, splitter);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Tomas de entrada → matriz → Input Amplifiers y retornos. Cada ganancia nace con el ruteo de
 * Ajustes de Audio.
 *
 * @param {object} app - Instancia de la aplicación
 * @param {ChannelSplitterNode} splitter - Una salida por toma
 */
function conectarTomasDeEntrada(app, splitter) {
  const cuantas = TOMAS.entradas.length;
  const ctx = app.engine.audioCtx;
  const routing = app.audioSettingsModal?.inputMultichannelRouting;
  app._inputMcRoutingGains = Array.from({ length: cuantas }, (_, port) =>
    Array.from({ length: 8 }, (_, ch) => {
      const gainNode = ctx.createGain();
      const routed = routing ? routing[port]?.[ch] === true : port === ch;
      gainNode.gain.value = routed ? 1 : 0;
      splitter.connect(gainNode, port);
      const inputNode = app.inputAmplifiers.getInputNode(ch);
      if (inputNode) gainNode.connect(inputNode);
      return gainNode;
    })
  );

  app._treatmentReturnMcGains = createTreatmentReturnGains(app, ctx, splitter, cuantas);

  app._micMcGains = createMicGains(app, ctx, splitter, cuantas);

  app._multichannelInputSplitter = splitter;
  app._multichannelInputActive = true;
  app.audioSettingsModal?.applyTreatmentReturnMultichannelRoutingToEngine?.();
  app.audioSettingsModal?.applyMicRoutingToEngine?.(true);
}

/**
 * Desactiva la entrada multicanal.
 *
 * @param {object} app - Instancia de la aplicación
 */
export async function deactivateMultichannelInput(app) {
  if (!await porTurno(app, () => cerrarEntradas(app))) return;
  // Volver a la entrada del sistema, si algo la usaba: si no, salir del multicanal
  // encendía el micrófono sin que nadie lo hubiera pedido
  if (app._entradaPedida) await ensureSystemAudioInput(app);
}

/** @returns {boolean} si estaban abiertas */
function cerrarEntradas(app) {
  if (!app._multichannelInputActive) return false;

  log.info('🎤 Deactivating multichannel input...');

  pararEntradas(app);
  if (app._multichannelInputSplitter) {
    try { app._multichannelInputSplitter.disconnect(); } catch (e) {}
    app._multichannelInputSplitter = null;
  }
  disconnectRoutingGains(app, '_inputMcRoutingGains');
  disconnectRoutingGains(app, '_treatmentReturnMcGains');
  disconnectRoutingGains(app, '_micMcGains');

  app._multichannelInputActive = false;

  log.info('🎤 Multichannel input deactivated');
  return true;
}

/**
 * Crea la matriz de GainNodes entrada física → retorno externo:
 * gains[entrada][retorno], todos a 0 hasta que se aplique el ruteo.
 *
 * @param {object} app - Instancia de la aplicación (_treatmentReturnModules)
 * @param {AudioContext} ctx
 * @param {ChannelSplitterNode} splitter - Un canal por entrada física
 * @param {number} channelCount - Entradas físicas
 * @returns {GainNode[][]}
 */
export function createTreatmentReturnGains(app, ctx, splitter, channelCount) {
  const returns = app._treatmentReturnModules || [];
  return Array.from({ length: channelCount }, (_, inIdx) =>
    returns.map((retModule) => {
      const gainNode = ctx.createGain();
      gainNode.gain.value = 0;
      splitter.connect(gainNode, inIdx);
      const cannon = retModule?.getInputNode?.();
      if (cannon) gainNode.connect(cannon);
      return gainNode;
    })
  );
}

/** Lo mismo hacia los dos amplificadores de MIC AMP: gains[entrada][micro]. */
export function createMicGains(app, ctx, splitter, channelCount) {
  const amplis = app.microphoneAmps;
  return Array.from({ length: channelCount }, (_, inIdx) =>
    (amplis?.destinos ?? []).map((_, micro) => {
      const gainNode = ctx.createGain();
      gainNode.gain.value = 0;
      splitter.connect(gainNode, inIdx);
      const ampli = amplis.getInputNode(micro);
      if (ampli) gainNode.connect(ampli);
      return gainNode;
    })
  );
}

/**
 * Aplica una fila de ruteo de entrada (hacia los Input Amplifiers o hacia los
 * retornos) con un suavizado de 30 ms.
 * @param {AudioContext} ctx
 * @param {GainNode[]} rowGains
 * @param {number[]} gains
 */
export function setRoutingRowGains(ctx, rowGains, gains) {
  gains.forEach((gain, i) => setParamSmooth(rowGains[i]?.gain, gain, ctx, { ramp: 0.03, cancelar: true }));
}

/**
 * Desconecta y olvida una matriz de ruteo de entrada guardada en `app[key]`.
 * @param {object} app
 * @param {string} key - '_inputMcRoutingGains', '_treatmentReturnRoutingGains',
 *   '_treatmentReturnMcGains', '_micRoutingGains' o '_micMcGains'
 */
export function disconnectRoutingGains(app, key) {
  app[key]?.forEach(row => row.forEach(g => { try { g.disconnect(); } catch (e) {} }));
  app[key] = null;
}

/**
 * Asegura que el audio del sistema esté conectado a los Input Amplifiers.
 * Solicita permiso de micrófono si es necesario.
 *
 * @param {object} app - Instancia de la aplicación
 * @param {string|null} [deviceId] - ID del dispositivo de entrada (opcional)
 */
export async function ensureSystemAudioInput(app, deviceId = null) {
  app._entradaPedida = true;
  // Un patch con varios pines de entrada llama varias veces antes de que se conteste al
  // permiso: sin esperar a la primera, cada una abría el micrófono y se sumaban
  while (app._systemAudioPendiente) {
    await app._systemAudioPendiente;
    if (!deviceId) return;
  }
  // Recorriendo la lista deprisa, el anterior acaba de llegar y se quedaría abierto debajo del nuevo
  if (deviceId && app._systemAudioConnected) app._disconnectSystemAudioInput();
  app._systemAudioPendiente = conectarEntradaDelSistema(app, deviceId);
  try {
    await app._systemAudioPendiente;
  } finally {
    app._systemAudioPendiente = null;
    // Los tutoriales del micrófono avisan si no llega
    document.dispatchEvent(new CustomEvent('synth:entradaDelSistema'));
  }
}

/**
 * Vuelve a mirar los dispositivos cuando el sistema avisa de que han cambiado: si falta el
 * elegido se sigue por el de por defecto, y si vuelve, se vuelve a él.
 *
 * @param {object} app - Instancia de la aplicación
 */
export async function atenderCambioDeDispositivos(app) {
  const modal = app.audioSettingsModal;
  const dispositivos = await navigator.mediaDevices.enumerateDevices();
  // Sin permiso los identificadores vienen vacíos y no se puede saber quién está
  const esta = (kind, id) => {
    const suyos = dispositivos.filter(d => d.kind === kind && d.deviceId);
    return suyos.length ? suyos.some(d => d.deviceId === id) : null;
  };
  modal.refreshDevices();

  const salida = modal.selectedOutputDevice;
  if (salida && salida !== 'default' && app.engine.audioCtx && !app._multichannelActive) {
    const presente = esta('audiooutput', salida);
    if (presente === false && !app._salidaPerdida) {
      app._salidaPerdida = true;
      await app.engine.setOutputDevice('default');
      showToast(t('toast.outputDeviceMissing'), { level: 'warning', duration: 5000 });
    } else if (presente && app._salidaPerdida) {
      const { success } = await app.engine.setOutputDevice(salida);
      if (success) app._salidaPerdida = false;
    }
  }

  const entrada = modal.selectedInputDevice;
  if (app._entradaPerdida && entrada !== 'default' && esta('audioinput', entrada)) {
    await app._reconnectSystemAudioInput(entrada);
  } else if (app._entradaPedida && !app._systemAudioConnected && dispositivos.some(d => d.kind === 'audioinput')) {
    await ensureSystemAudioInput(app);
  }
}

async function conectarEntradaDelSistema(app, deviceId) {
  // En multicanal las entradas tienen sus tomas: sin esto, pinchar un Input
  // Amplifier le sumaba además el micrófono del sistema
  if (app._multichannelInputActive) return;

  // Evitar reconectar si ya está conectado con el mismo dispositivo
  if (app._systemAudioConnected && !deviceId) return;
  deviceId ??= app.audioSettingsModal?.selectedInputDevice;

  // Verificar si el permiso fue denegado previamente (evita bucle en Chrome móvil)
  if (app.audioSettingsModal?.isMicrophonePermissionDenied?.()) {
    log.info(' Microphone permission previously denied, skipping getUserMedia');
    return;
  }

  if (!app.inputAmplifiers?.isStarted) {
    log.warn(' Input amplifiers not ready for system audio');
    return;
  }

  const ctx = app.engine.audioCtx;
  if (!ctx) return;

  try {
    // Configurar constraints para getUserMedia
    const audioConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false
    };

    // Si se especifica un dispositivo, usarlo
    if (deviceId && deviceId !== 'default') {
      audioConstraints.deviceId = { exact: deviceId };
    }

    // Solicitar acceso al micrófono/entrada de línea
    let stream;
    app._entradaPerdida = false;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    } catch (err) {
      // El elegido ya no está (desenchufado, o guardado en otra sesión): por el de por defecto
      if (!audioConstraints.deviceId || !['OverconstrainedError', 'NotFoundError'].includes(err.name)) throw err;
      app._entradaPerdida = true;
      delete audioConstraints.deviceId;
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      showToast(t('toast.inputDeviceMissing'), { level: 'warning', duration: 5000 });
    }

    // Mientras se contestaba al permiso se han abierto las tomas del multicanal
    if (app._multichannelInputActive) {
      stream.getTracks().forEach(p => p.stop());
      return;
    }

    // Permiso concedido - limpiar flag si existía
    if (app.audioSettingsModal?.clearMicrophonePermissionDenied) {
      app.audioSettingsModal.clearMicrophonePermissionDenied();
    }

    // Crear nodo fuente desde el stream
    const sourceNode = ctx.createMediaStreamSource(stream);
    // Lo dice la pista: channelCount del nodo es siempre 2, sea el micrófono como sea
    const pista = stream.getAudioTracks?.()[0];
    const channelCount = pista?.getSettings?.().channelCount || sourceNode.channelCount || 2;

    log.info(` System audio input: ${channelCount} channels`);

    // Crear splitter para separar los canales de entrada
    const splitter = ctx.createChannelSplitter(Math.max(channelCount, 2));
    sourceNode.connect(splitter);

    // Crear matriz de GainNodes: inputRoutingGains[sysInput][synthChannel]
    // Esto permite controlar el ruteo de cada entrada del sistema a cada Input Amplifier
    app._inputRoutingGains = [];

    for (let sysIdx = 0; sysIdx < channelCount; sysIdx++) {
      const rowGains = [];

      for (let chIdx = 0; chIdx < 8; chIdx++) {
        const gainNode = ctx.createGain();
        gainNode.gain.value = 0; // Empiezan en silencio, se aplica ruteo después

        // Conectar: splitter canal sysIdx → gainNode → Input Amplifier chIdx
        splitter.connect(gainNode, sysIdx);
        const inputNode = app.inputAmplifiers.getInputNode(chIdx);
        if (inputNode) {
          gainNode.connect(inputNode);
        }

        rowGains.push(gainNode);
      }

      app._inputRoutingGains.push(rowGains);
    }

    // Entradas del sistema → retornos externos (por defecto, ninguno: silencio)
    app._treatmentReturnRoutingGains = createTreatmentReturnGains(app, ctx, splitter, channelCount);
    // Y hacia MIC AMP
    app._micRoutingGains = createMicGains(app, ctx, splitter, channelCount);

    app._systemAudioStream = stream;
    app._systemAudioSource = sourceNode;
    app._systemAudioSplitter = splitter;
    app._systemAudioChannelCount = channelCount;
    app._systemAudioConnected = true;
    app._entradaFallida = false;

    // Si se desenchufa, la pista se acaba sin más: se suelta y se sigue por la que quede
    pista?.addEventListener?.('ended', () => {
      if (app._systemAudioStream !== stream) return;
      app._reconnectSystemAudioInput(null);
    });

    // Actualizar el modal con el número de canales detectados
    const labels = app._generateInputLabels(channelCount);
    if (app.audioSettingsModal) {
      // Las conexiones se guardan por tarjeta: las de la que ha contestado, no las de la elegida
      app.audioSettingsModal.ponerTarjetaEntrada?.(app._entradaPerdida ? 'default' : deviceId);
      app.audioSettingsModal.updatePhysicalInputChannels(channelCount, labels);
      // Aplicar el ruteo guardado
      app.audioSettingsModal.applyInputRoutingToEngine();
      app.audioSettingsModal.applyTreatmentReturnRoutingToEngine?.();
      app.audioSettingsModal.applyMicRoutingToEngine?.();
    }

    log.info(` Input routing matrix created: ${channelCount}×8`);

  } catch (err) {
    log.warn(' Could not access system audio input:', err.message);
    app._entradaFallida = true;

    // Marcar permiso como denegado para evitar bucle en Chrome móvil
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      app.audioSettingsModal?.markMicrophonePermissionDenied?.();
      showToast(t('audio.permission.denied.message'), { level: 'warning', duration: 6000 });
      log.info(' Microphone permission denied, not asking again in this session');
    } else {
      showToast(t('toast.inputDeviceNone'), { level: 'warning', duration: 5000 });
    }
    // No es crítico, los Input Amplifiers simplemente no tendrán entrada del sistema
  }
}
