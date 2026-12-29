/**
 * Inicialización de UI y modales (R7).
 *
 * Extraído de app.js — configuración de modales, grabación, dormancy,
 * patch browser, undo/redo y optimizaciones.
 *
 * @module uiInitializer
 */

import { createLogger } from './utils/logger.js';
import { sessionManager } from './state/sessionManager.js';
import { undoRedoManager } from './state/undoRedoManager.js';
import { completarConFabrica } from './stateSerializer.js';
import { leerLoGrabado, ponerLoGrabado } from './sonidos/loGrabado.js';
import { iniciarSonidos } from './sonidos/entrada.js';
import { DormancyManager } from './core/dormancyManager.js';
import { RecordingEngine } from './core/recordingEngine.js';
import { AudioSettingsModal } from './ui/audioSettingsModal.js';
import { RecordingSettingsModal } from './ui/recordingSettingsModal.js';
import { RecordingOverlay } from './ui/recordingOverlay.js';
import { SettingsModal } from './ui/settingsModal.js';
import { iniciarRegleta } from './ui/regleta.js';
import { Sistema } from './regleta/sistema.js';
import { PatchBrowser } from './ui/patchBrowser.js';
import { latenciaElegida } from './utils/audio.js';
import { atenderCambioDeDispositivos, ponerMulticanal } from './audioSetup.js';
import { hayMulticanal } from './multicanal.js';
import { SonidoNativo } from './sonidoNativo.js';
import { refrescarGananciaDePines } from './panelRouting.js';
import { WakeLockManager } from './utils/wakeLock.js';
import { STORAGE_KEYS } from './utils/constants.js';
import { isEncendido } from './utils/corriente.js';
import { showToast } from './ui/toast.js';
import { t } from './i18n/index.js';
import { initOSCLogWindow } from './ui/oscLogWindow.js';
import { oscBridge } from './osc/oscBridge.js';

const log = createLogger('UIInitializer');

// ─────────────────────────────────────────────────────────────────────────────

export function setupUI(app) {
    // Handler para toggle de DSP (motor de audio on/off)
    document.addEventListener('synth:toggleDSP', async (e) => {
      const forceEnabled = e.detail?.enabled;
      const newState = forceEnabled !== undefined ? forceEnabled : !app.engine.dspEnabled;
      
      if (newState) {
        // Activar DSP: reanudar o inicializar con patch actual
        await app.engine.resumeDSP();
        if (!app.engine.audioCtx) {
          await app.ensureAudio();
        }
        // Siempre re-aplicar patch para recrear conexiones de audio que
        // pudieron omitirse mientras DSP estaba off (los pines de la UI
        // se activan pero _handlePanel5AudioToggle retorna sin crear nodos
        // de audio cuando dspEnabled=false)
        const currentState = app._serializeCurrentState();
        if (currentState) {
          await app._applyPatch(currentState);
        }
        showToast(t('toast.dspEnabled'));
      } else {
        // Desactivar DSP: suspender AudioContext
        // Detener grabación si está activa
        if (app._recordingEngine?.isRecording) {
          await app._recordingEngine.toggle();
        }
        await app.engine.suspendDSP();
        showToast(t('toast.dspDisabled'));
      }
      
      // Notificar del cambio de estado
      document.dispatchEvent(new CustomEvent('synth:dspChanged', {
        detail: { enabled: app.engine.dspEnabled }
      }));
    });
    
    // Handler para mute global desde quickbar
    document.addEventListener('synth:toggleMute', () => {
      if (!app.engine.dspEnabled) return;
      app.ensureAudio();
      // Resumir AudioContext (estamos en un gesto del usuario)
      app.engine.despertar();
      app.engine.toggleMute();
      const muted = app.engine.muted;
      
      // Notificar a quickbar del nuevo estado
      document.dispatchEvent(new CustomEvent('synth:muteChanged', {
        detail: { muted }
      }));
      
      // Mostrar toast de feedback
      showToast(t(muted ? 'toast.mute' : 'toast.unmute'));
    });
    
    // Modal de configuración de audio (ruteo salidas → sistema L/R)
    setupAudioSettingsModal(app);
    // Los enchufes de los paneles A, B y C dicen a dónde va cada cosa, y se cambia ahí mismo
    const { cables } = window.multicanalAPI ?? {};
    app.regleta = iniciarRegleta(app, { sistema: cables ? new Sistema({ cables, historial: app.audioSettingsModal.historial }) : null });
  }


/**
 * El teclado superior por el programa de sonido aparte (Ajustes → Audio). Solo hay algo que hacer en la aplicación de
 * escritorio, y si el programa está.
 */
export function setupSonidoNativo(app) {
  if (!window.sonidoNativoAPI?.posible) return;
  const ajustes = app.audioSettingsModal;
  const alCaer = (motivo) => {
    ajustes.apagarSonidoNativo();
    showToast(t('toast.nativeSoundLost', { reason: motivo }), { level: 'error', duration: 10000 });
  };
  const sonido = app._sonidoNativo = new SonidoNativo({
    teclado: app._keyboardModules.upper,
    engine: app.engine,
    alCaer
  });
  ajustes.onSonidoNativoChange = (si) => {
    if (!si) return sonido.apagar();
    sonido.encender().catch((err) => {
      log.error(' Sonido nativo:', err);
      alCaer(err.message);
    });
  };
  if (ajustes.sonidoNativo) ajustes.onSonidoNativoChange(true);
}

/**
 * Conecta los voltímetros del panel 4 a la medida que hace el propio worklet del
 * canal: no se añaden nodos ni conexiones.
 */
function conectarVoltimetros(app) {
    const vms = app._panel4Data?.voltmeters;
    if (!vms) return;
    for (let i = 0; i < 8; i++) {
      const canal = app.engine.outputBuses[i]?.channelNode;
      const vm = vms[`voltmeter${i + 1}`];
      if (!canal || !vm) continue;
      canal.port.onmessage = (e) => {
        if (e.data?.type === 'meter' && isEncendido()) vm.updateMeter(e.data);
      };
      canal.port.postMessage({ type: 'enableMeter' });
    }
    log.info(' Voltmeters connected to the output channel worklets');
}


export function setupAudioSettingsModal(app) {
    // Obtener información de canales inicial del engine
    const channelInfo = app.engine.getPhysicalChannelInfo?.() || { count: 2, labels: ['L', 'R'] };
    
    app.audioSettingsModal = new AudioSettingsModal({
      contexto: () => app.engine.audioCtx,
      outputCount: app.engine.outputChannels,
      inputCount: 8,  // 8 Input Amplifiers del Synthi
      physicalChannels: channelInfo.count,
      channelLabels: channelInfo.labels,
      physicalInputChannels: 2,  // Por defecto estéreo, se actualiza al detectar dispositivo
      inputChannelLabels: ['L', 'R'],
      
      // ─────────────────────────────────────────────────────────────────────────
      // CALLBACK DE RUTEO DE SALIDA MULTICANAL
      // ─────────────────────────────────────────────────────────────────────────
      // Recibe: busIndex y array de ganancias por canal [ch0, ch1, ch2, ...]
      // El engine ignora canales que no existan en el hardware actual y
      // devuelve información sobre qué canales fueron aplicados/ignorados.
      // ─────────────────────────────────────────────────────────────────────────
      onRoutingChange: (busIndex, channelGains) => {
        const result = app.engine.setOutputRouting(busIndex, channelGains);
        // Si hay canales ignorados, el engine ya emite warning en consola
        return result;
      },
      
      // ─────────────────────────────────────────────────────────────────────────
      // CALLBACK DE RUTEO DE ENTRADA (Sistema → Input Amplifiers)
      // ─────────────────────────────────────────────────────────────────────────
      // Recibe: systemInputIndex y array de ganancias por Input Amplifier
      // Actualiza los GainNodes que conectan cada entrada del sistema con
      // los 8 canales de los Input Amplifiers.
      // ─────────────────────────────────────────────────────────────────────────
      onInputRoutingChange: (systemInputIndex, channelGains) => {
        app._applyInputRouting(systemInputIndex, channelGains);
      },
      
      // Lo mismo para la entrada multicanal: puerto PipeWire → Input Amplifiers
      onInputMultichannelRoutingChange: (pipeWirePort, channelGains) => {
        app._applyInputMultichannelRouting(pipeWirePort, channelGains);
      },
      
      // ─────────────────────────────────────────────────────────────────────────
      // CALLBACK DE CAMBIO DE DISPOSITIVO DE SALIDA
      // ─────────────────────────────────────────────────────────────────────────
      // El engine detecta automáticamente el número de canales del nuevo
      // dispositivo y notifica al modal para reconstruir la matriz.
      // Solo se llama en modo estéreo (en multicanal el selector está deshabilitado).
      // ─────────────────────────────────────────────────────────────────────────
      onOutputDeviceChange: async (deviceId) => {
        // Desactivar multicanal si estaba activo (por si acaso)
        await app._deactivateMultichannelOutput();
        
        const result = await app.engine.setOutputDevice(deviceId);
        if (result.success) {
          app._salidaPerdida = false;
          log.info(` Output device changed. Channels: ${result.channels}`);
          // La notificación de canales se hace a través del callback registrado abajo
        } else if (app.engine.audioCtx && deviceId !== 'default') {
          // Sigue sonando por donde estaba: que el selector no diga otra cosa
          app.audioSettingsModal.setSelectedOutputDevice('default');
          showToast(t(typeof app.engine.audioCtx.setSinkId === 'function'
            ? 'toast.outputDeviceMissing' : 'toast.outputDeviceUnsupported'), { level: 'warning', duration: 5000 });
        }
      },
      
      // ─────────────────────────────────────────────────────────────────────────
      // CALLBACK DE CAMBIO DE MODO DE SALIDA (estéreo/multicanal)
      // ─────────────────────────────────────────────────────────────────────────
      // Alterna entre salida estéreo (dispositivo seleccionado) y multicanal.
      // ─────────────────────────────────────────────────────────────────────────
      onOutputModeChange: async (mode) => {
        if (mode === 'multichannel') {
          // Las tarjetas del Synthi se ponen al abrir la aplicación
          if (hayMulticanal() && !window.multicanalAPI.activo) {
            if (!await window.multicanalAPI.pedir()) app.audioSettingsModal.setOutputMode('stereo', false);
            return;
          }
          // Asegurar que el audio esté inicializado antes de activar multicanal.
          // Si DSP está deshabilitado (ej: "Activar audio al iniciar" desactivado),
          // lo re-habilitamos automáticamente — el usuario quiere multicanal, necesita audio.
          const dspWasOff = !app.engine.dspEnabled;
          if (dspWasOff) {
            log.info('🔊 DSP disabled, enabling for multichannel activation...');
            await app.engine.resumeDSP();
          }
          const audioReady = await app.ensureAudio();
          if (!audioReady) {
            log.error('🔊 Cannot activate multichannel: audio engine failed to start');
            app.audioSettingsModal.setOutputMode('stereo', false);
            return;
          }
          // Si el audio se acaba de inicializar (estaba off), re-aplicar patch
          // para recrear conexiones de audio omitidas con DSP off
          if (dspWasOff) {
            const currentState = app._serializeCurrentState();
            if (currentState) {
              await app._applyPatch(currentState);
            }
            // Notificar del cambio de estado DSP (actualiza checkboxes, menú Electron, etc.)
            document.dispatchEvent(new CustomEvent('synth:dspChanged', {
              detail: { enabled: true }
            }));
          }
          // Al pasar a estéreo se dejó dicho que la próxima vez, sin ellas
          if (await ponerMulticanal(app)) window.multicanalAPI.seguir();
        } else {
          // Modo estéreo: desactivar multicanal y restaurar dispositivo
          await app._deactivateMultichannelInput();
          await app._deactivateMultichannelOutput();
          
          // Restaurar el dispositivo seleccionado en el modal
          const deviceId = app.audioSettingsModal.selectedOutputDevice;
          if (deviceId) {
            const result = await app.engine.setOutputDevice(deviceId);
            if (result.success) {
              log.info(`🔊 Stereo mode restored. Device: ${deviceId}, Channels: ${result.channels}`);
            }
          }
        }
      },
      
      // ─────────────────────────────────────────────────────────────────────────
      // CALLBACK DE CAMBIO DE DISPOSITIVO DE ENTRADA
      // ─────────────────────────────────────────────────────────────────────────
      // Reconecta el audio del sistema con el nuevo dispositivo seleccionado.
      // Detecta el número de canales de entrada y actualiza la matriz.
      // ─────────────────────────────────────────────────────────────────────────
      onInputDeviceChange: async (deviceId) => {
        log.info(' Input device selected:', deviceId);
        await app._reconnectSystemAudioInput(deviceId);
      },
      
      // Se ha concedido el micrófono desde Ajustes: si había pines esperándolo, que suenen
      onMicrophoneGranted: () => {
        if (app._entradaPedida && !app._systemAudioConnected) app._ensureSystemAudioInput();
      },
      
      // ─────────────────────────────────────────────────────────────────────────
      // CALLBACK DE RUTEO DE STEREO BUSES (Pan 1-4 L/R, Pan 5-8 L/R)
      // ─────────────────────────────────────────────────────────────────────────
      // Recibe: rowIdx (0=Pan1-4L, 1=Pan1-4R, 2=Pan5-8L, 3=Pan5-8R), channelGains[]
      // Permite rutear cada salida de stereo bus a múltiples canales físicos.
      // ─────────────────────────────────────────────────────────────────────────
      onStereoBusRoutingChange: (rowIdx, channelGains) => {
        app.engine.setStereoBusRouting(rowIdx, channelGains);
      },
      
      // ─────────────────────────────────────────────────────────────────────────
      // ENVÍOS Y RETORNOS PARA EQUIPO EXTERNO (panel 2)
      // ─────────────────────────────────────────────────────────────────────────
      // Envío N → canales físicos; entrada del sistema o puerto PipeWire →
      // retorno N. Sin ruteo, el envío no sale y el retorno queda en silencio.
      // ─────────────────────────────────────────────────────────────────────────
      onTreatmentSendRoutingChange: (sendIdx, channelGains) => {
        app.engine.setTreatmentSendRouting(sendIdx, channelGains);
      },
      onTreatmentReturnRoutingChange: (systemInputIndex, returnGains) => {
        app._applyTreatmentReturnRouting(systemInputIndex, returnGains);
      },
      onTreatmentReturnMultichannelRoutingChange: (pipeWirePort, returnGains) => {
        app._applyTreatmentReturnMultichannelRouting(pipeWirePort, returnGains);
      },
      
      // MIC AMP (regleta): entrada del sistema o toma → micrófono, y a qué INPUT va cada uno
      onMicRoutingChange: (entrada, gains) => app._applyMicRouting(entrada, gains),
      onMicMultichannelRoutingChange: (toma, gains) => app._applyMicRouting(toma, gains, true),
      onMicDestinationChange: (micro, entrada) => app.microphoneAmps?.setDestino(micro, entrada),
      
      // Lo que se cambia, en Ajustes o en los enchufes, se puede deshacer
      historial: undoRedoManager
    });
    
    // ─────────────────────────────────────────────────────────────────────────
    // INICIALIZAR ROUTING CON CANALES CORRECTOS
    // ─────────────────────────────────────────────────────────────────────────
    // El modal se crea con outputRouting=null para evitar guardar en clave incorrecta.
    // Llamamos updatePhysicalChannels para cargar el routing del modo actual.
    // ─────────────────────────────────────────────────────────────────────────
    app.audioSettingsModal.updatePhysicalChannels(channelInfo.count, channelInfo.labels);
    app.audioSettingsModal.applyMicDestinationsToEngine();
    
    // ─────────────────────────────────────────────────────────────────────────
    // REGISTRAR CALLBACK PARA CAMBIOS DE CANALES
    // ─────────────────────────────────────────────────────────────────────────
    // Cuando el engine detecta un cambio en el número de canales (ej: el usuario
    // cambia de auriculares estéreo a interfaz multicanal), notifica al modal
    // para que reconstruya la matriz de ruteo dinámicamente.
    // ─────────────────────────────────────────────────────────────────────────
    if (app.engine.onPhysicalChannelsChange) {
      app.engine.onPhysicalChannelsChange((channelCount, labels) => {
        log.info(` Physical channels changed: ${channelCount}`, labels);
        app.audioSettingsModal.updatePhysicalChannels(channelCount, labels, app.engine._skipDestinationConnect);
        // Re-aplicar routing tras reconstruir la arquitectura
        app._applyAllRoutingToEngine();
      });
    }
    // Las conexiones se guardan por tarjeta: las de la que suena, aunque la elegida no esté
    app.engine.onOutputDeviceChange?.((deviceId) => app.audioSettingsModal.ponerTarjetaSalida(deviceId));
    
    // ─────────────────────────────────────────────────────────────────────────
    // PONER EL ENGINE AL DÍA CUANDO ARRANCA
    // ─────────────────────────────────────────────────────────────────────────
    // start() se llama desde muchos sitios (cada mando, ensureWorkletReady…), casi
    // siempre sin opciones: la latencia elegida se pone aquí, o el contexto nacería
    // con la de serie. Y sólo la primera llamada crea el contexto: lo demás se hace
    // una vez por contexto, no con cada toque.
    // ─────────────────────────────────────────────────────────────────────────
    const originalStart = app.engine.start.bind(app.engine);
    let contextoAlDia = null;
    // Los voltímetros leen del worklet del filtro de salida, que no existe hasta
    // que se cargan los módulos
    app.engine.onWorkletsReady(() => conectarVoltimetros(app));
    app.engine.start = (options = {}) => {
      originalStart({ latencyHint: latenciaElegida(), ...options });
      
      const ctx = app.engine.audioCtx;
      if (!ctx || ctx === contextoAlDia) return;
      contextoAlDia = ctx;
      
      // Los switches de power se crean antes de que el engine inicie,
      // por lo que su estado inicial no se aplicó al engine. Lo hacemos ahora.
      app._outputChannelsPanel?.channels?.forEach((channel, idx) => {
        app.engine.setOutputMute(idx, !channel.values.power);
      });
      
      // Aplicar ruteo guardado
      log.info(' Applying saved audio routing to engine...');
      const result = app.audioSettingsModal.applyRoutingToEngine((busIndex, channelGains) => {
        return app.engine.setOutputRouting(busIndex, channelGains);
      });
      
      // Mostrar advertencias si hay canales configurados que no existen
      if (result.warnings && result.warnings.length > 0) {
        log.warn(' Routing warnings:', result.warnings);
      }
      
      app.audioSettingsModal.applyStereoBusRoutingToEngine((rowIdx, channelGains) => {
        app.engine.setStereoBusRouting(rowIdx, channelGains);
      });
      
      // Aplicar routing de los envíos a equipo externo
      app.audioSettingsModal.applyTreatmentSendRoutingToEngine();
      
      // Aplicar dispositivo de salida guardado (solo en modo estéreo)
      const savedOutputDevice = app.audioSettingsModal.selectedOutputDevice;
      // (en multicanal no: detectaría los 2 canales de los altavoces y desharía los 16)
      const isMultichannel = app.audioSettingsModal.outputMode === 'multichannel'
        || (app.audioSettingsModal.savedOutputMode === 'multichannel' && !!window.multicanalAPI?.activo);
      if (savedOutputDevice && savedOutputDevice !== 'default' && !isMultichannel) {
        app.engine.setOutputDevice(savedOutputDevice)?.then?.(({ success } = {}) => {
          if (success !== false || typeof ctx.setSinkId !== 'function') return;
          app._salidaPerdida = true;
          app.audioSettingsModal.ponerTarjetaSalida('default');
          showToast(t('toast.outputDeviceMissing'), { level: 'warning', duration: 5000 });
        });
      }
    };
    if (window.multicanalAPI?.activo) {
      // Nuestro servidor de sonido dice ocho canales de cualquier tarjeta: en estéreo, los dos de siempre
      app.engine.topeDeCanales = 2;
      window.multicanalAPI.alCaer(() => {
        app._tomasCaidas = true;
        showToast(t('toast.multichannelLost'), { level: 'error', duration: 10000 });
      });
    }
    setupSonidoNativo(app);
    navigator.mediaDevices?.addEventListener?.('devicechange', () => {
      atenderCambioDeDispositivos(app).catch(e => log.warn(' Device change:', e));
    });
    
    // Listener para resetear el sintetizador a valores por defecto
    document.addEventListener('synth:resetToDefaults', async () => {
      await app._resetToDefaults();
    });
    
    // Listener para reinicio contextual (panel, módulo o control individual)
    document.addEventListener('synth:resetContext', (e) => {
      app._handleContextReset(e.detail);
    });
    
    // Listener para marcar sesión como "dirty" cuando el usuario interactúa
    document.addEventListener('synth:userInteraction', () => {
      sessionManager.markDirty();
      // Registrar cambio en el historial de undo/redo
      undoRedoManager.commitInteraction();
      // Resumir AudioContext si está suspendido (requiere gesto del usuario)
      app.engine.despertar();
    });
    
    // Con OSC o MIDI llegando, lo que se haga aquí es otro paso del historial
    undoRedoManager.alCambiarDeFuera = () => sessionManager.markDirty();
    for (const gesto of ['pointerdown', 'keydown']) {
      document.addEventListener(gesto, () => undoRedoManager.empiezaGesto(), { capture: true, passive: true });
    }
    
    // Listeners de undo/redo (disparados desde quickbar o atajos de teclado)
    document.addEventListener('synth:undo', () => {
      if (undoRedoManager.undo()) sessionManager.markDirty();
    });
    document.addEventListener('synth:redo', () => {
      if (undoRedoManager.redo()) sessionManager.markDirty();
    });
    
    // ─────────────────────────────────────────────────────────────────────────
    // MODAL DE AJUSTES GENERALES (idioma, escala de renderizado, autoguardado)
    // Se crea después de _setupRecording para tener acceso a todos los modales
    // ─────────────────────────────────────────────────────────────────────────
    // (movido a después de _setupRecording)
    
    // ─────────────────────────────────────────────────────────────────────────
    // GRABACIÓN DE AUDIO WAV
    // ─────────────────────────────────────────────────────────────────────────
    setupRecording(app);
    
    // Ahora crear el settingsModal con acceso a todos los modales
    setupSettingsModal(app);
    
    // ─────────────────────────────────────────────────────────────────────────
    // DORMANCY MANAGER (optimización de rendimiento)
    // ─────────────────────────────────────────────────────────────────────────
    setupDormancyManager(app);
    
    // ─────────────────────────────────────────────────────────────────────────
    // OPTIMIZACIONES (avisos de depuración y tolerancia de los pines)
    // ─────────────────────────────────────────────────────────────────────────
    setupOptimizationListeners(app);
    
    // ─────────────────────────────────────────────────────────────────────────
    // PATCH BROWSER (guardar/cargar estados del sintetizador)
    // ─────────────────────────────────────────────────────────────────────────
    setupPatchBrowser(app);
    
    // ─────────────────────────────────────────────────────────────────────────
    // UNDO / REDO (historial de cambios del usuario)
    // ─────────────────────────────────────────────────────────────────────────
    setupUndoRedo(app);
  }


export function setupPatchBrowser(app) {
    app.patchBrowser = new PatchBrowser({
      onLoad: async (patchData) => {
        // Aplicar el patch cargado al sintetizador
        log.info(' Loading patch:', patchData);
        await app._applyPatch(completarConFabrica(patchData, app._estadoDeFabrica), { abrir: true });
        // Limpiar flag de autoguardado (el usuario cargó un patch explícitamente)
        sessionManager.clearLastState();
        // Limpiar historial de undo (nuevo punto de partida)
        undoRedoManager.clear();
      },
      onSave: () => {
        // Serializar el estado actual para guardarlo
        const state = app._serializeCurrentState();
        log.info(' Serialized state:', state);
        return state;
      },
      onSaved: () => {
        // Ya está guardado de verdad: el autoguardado sobra
        sessionManager.clearLastState();
      }
    });
    
    document.addEventListener('synth:togglePatches', () => {
      app.patchBrowser.toggle();
    });
    iniciarSonidos(app);
  }


export function setupUndoRedo(app) {
    undoRedoManager.init(
      () => app._serializeCurrentState({ grabacion: false }),
      // Deshacer un mando no ha de cortar el sonido quitando y poniendo los pines. Deshacer un sonido entero, sí:
      // se baja como al abrirlo, y vuelve lo que hubiera en el secuenciador
      async (state, aparte) => {
        await app._applyPatch(state, aparte ? {} : { soloDiferencias: true });
        if (aparte) ponerLoGrabado(app, aparte);
      },
      () => leerLoGrabado(app)
    );
    // Recién abierto, antes de restaurar nada: así sale de fábrica
    app._estadoDeFabrica = app._serializeCurrentState({ grabacion: false });
    log.info('Undo/redo system initialized');
  }


export function setupRecording(app) {
    // Crear motor de grabación
    app._recordingEngine = new RecordingEngine(app.engine);
    
    // Crear modal de configuración de grabación
    app._recordingSettingsModal = new RecordingSettingsModal({
      recordingEngine: app._recordingEngine,
      outputCount: app.engine.outputChannels
    });
    
    // Crear overlay visual de grabación (indicador REC pulsante)
    app._recordingOverlay = new RecordingOverlay();
    
    // Callbacks del motor de grabación
    app._recordingEngine.onRecordingStart = () => {
      document.dispatchEvent(new CustomEvent('synth:recordingChanged', {
        detail: { recording: true }
      }));
      const cabe = !app._recordingEngine.pistasQueNoCaben;
      showToast(t(cabe ? 'toast.recordingStarted' : 'toast.recordingStartedTwoTracks'), { level: 'success' });
    };
    
    app._recordingEngine.onRecordingStop = (filename) => {
      document.dispatchEvent(new CustomEvent('synth:recordingChanged', {
        detail: { recording: false }
      }));
      if (filename) {
        showToast(t('toast.recordingSaved', { filename }), { level: 'success' });
      } else {
        showToast(t('toast.recordingEmpty'), { level: 'warning' });
      }
    };
    
    // Cerrar o recargar a media grabación la perdía sin decir nada: que pregunte el navegador
    window.addEventListener('beforeunload', (e) => {
      if (!app._recordingEngine.isRecording) return;
      e.preventDefault();
      e.returnValue = '';
    });
    
    // Handler para toggle de grabación
    document.addEventListener('synth:toggleRecording', async () => {
      if (!app.engine.dspEnabled) {
        showToast(t('toast.dspRequired'), { level: 'warning' });
        return;
      }
      if (!isEncendido()) {
        showToast(t('toast.apagado'), { level: 'warning' });
        return;
      }
      app.ensureAudio();
      try {
        await app._recordingEngine.toggle();
      } catch (e) {
        log.error(' Recording error:', e);
        showToast(t('toast.recordingError'), { level: 'error' });
      }
    });
  }


export function setupSettingsModal(app) {
    // Inicializar WakeLockManager
    app.wakeLockManager = new WakeLockManager({
      storageKey: STORAGE_KEYS.WAKE_LOCK_ENABLED,
      onStateChange: (isActive) => {
        log.info(` Wake lock ${isActive ? 'acquired' : 'released'}`);
      }
    });
    
    app.settingsModal = new SettingsModal({
      onAutoSaveIntervalChange: (intervalMs, intervalKey) => {
        sessionManager.configureAutoSave(intervalMs);
        log.info(` Autosave interval changed: ${intervalKey} (${intervalMs}ms)`);
      },
      onSaveOnExitChange: (enabled) => {
        app._saveOnExit = enabled;
        log.info(` Save on exit: ${enabled}`);
      },
      onRestoreOnStartChange: (enabled) => {
        log.info(` Restore on start: ${enabled}`);
      },
      onWakeLockChange: (enabled) => {
        if (enabled) {
          app.wakeLockManager.enable();
          window.powerAPI?.preventSleep();
        } else {
          app.wakeLockManager.disable();
          window.powerAPI?.allowSleep();
        }
        // Notificar al menú Electron del cambio
        document.dispatchEvent(new CustomEvent('synth:wakeLockChange', {
          detail: { enabled }
        }));
        log.info(` Wake lock ${enabled ? 'enabled' : 'disabled'}`);
      },
      // Referencias a modales para integración en pestañas
      audioSettingsModal: app.audioSettingsModal,
      recordingSettingsModal: app._recordingSettingsModal
    });
    
    // Configurar estado inicial de autoguardado
    app._saveOnExit = app.settingsModal.getSaveOnExit();
    sessionManager.configureAutoSave(app.settingsModal.getAutoSaveIntervalMs());
    
    // Guardar al cerrar la página si está habilitado
    const guardarAlSalir = () => {
      if (app._saveOnExit) {
        sessionManager.saveOnExit();
      }
    };
    window.addEventListener('beforeunload', guardarAlSalir);
    // En el móvil casi nunca llega beforeunload: se cierra desde las recientes, ya escondida
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') guardarAlSalir();
    });

    // El navegador no deja sonar hasta el primer gesto, sea donde sea: un toque en la
    // pared, en un diálogo o en un mando. Sin esto solo contaba mover un mando.
    const despertarAudio = () => app.engine.despertar();
    // Al volver a la página, si el sistema lo paró mientras no se veía (una llamada, el
    // ahorro de batería), se intenta sin esperar a otro toque
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') despertarAudio();
    });
    for (const gesto of ['pointerup', 'touchend', 'keydown']) {
      document.addEventListener(gesto, despertarAudio, { capture: true, passive: true });
    }
    
    // NOTA: La restauración del estado previo se hace DESPUÉS del splash,
    // llamando a triggerRestoreLastState() desde el código de inicialización.
    
    // Toggle settings modal
    document.addEventListener('synth:toggleSettings', (e) => {
      const tabId = e.detail?.tabId;
      if (app.settingsModal.isOpen && !tabId) {
        app.settingsModal.close();
      } else {
        app.settingsModal.open(tabId, null, e.detail?.control);
      }
    });
    
    // ─────────────────────────────────────────────────────────────────────────
    // OSC LOG WINDOW Y TOGGLE
    // ─────────────────────────────────────────────────────────────────────────
    // Inicializar ventana de log OSC (se muestra si estaba visible antes)
    initOSCLogWindow();
    
    // Toggle OSC desde quickbar o settings
    document.addEventListener('osc:toggle', async () => {
      // Usar variable interna, OSC siempre empieza apagado
      const isEnabled = app._oscEnabled || false;
      const newState = !isEnabled;
      
      if (newState) {
        // Intentar conectar
        const success = await oscBridge.start();
        if (!success) {
          // Si falla, no cambiar estado y mostrar error
          showToast(t('quickbar.oscError', 'Error al activar OSC'), { level: 'error' });
          return;
        }
        app._oscEnabled = true;
        
        // Restaurar targets unicast guardados
        try {
          const targets = JSON.parse(localStorage.getItem(STORAGE_KEYS.OSC_UNICAST_TARGETS) || '[]');
          for (const target of targets) {
            await window.oscAPI.addTarget(target.ip, target.port);
          }
          
          // Restaurar SuperCollider si estaba activo
          const scSendEnabled = localStorage.getItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_SEND) === 'true';
          if (scSendEnabled) {
            const scPort = parseInt(localStorage.getItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_PORT) || '57120', 10);
            await window.oscAPI.addTarget('127.0.0.1', scPort);
          }
        } catch (err) {
          console.warn('[App] Error restaurando targets OSC:', err);
        }
        
        // Mostrar ventana de log si estaba marcada la opción
        const showLog = localStorage.getItem(STORAGE_KEYS.OSC_LOG_VISIBLE) === 'true';
        if (showLog) {
          window.dispatchEvent(new CustomEvent('osc:log-visibility', { 
            detail: { visible: true } 
          }));
        }
      } else {
        await oscBridge.stop();
        app._oscEnabled = false;
        
        // Ocultar ventana de log al apagar OSC (sin cambiar preferencia del usuario)
        window.dispatchEvent(new CustomEvent('osc:log-visibility', { 
          detail: { visible: false, updateCheckbox: false } 
        }));
      }
      
      // Notificar al quickbar y al settings modal del nuevo estado
      document.dispatchEvent(new CustomEvent('osc:statusChanged', { 
        detail: { enabled: app._oscEnabled } 
      }));
      
      // Toast de feedback
      showToast(t(app._oscEnabled ? 'quickbar.oscOn' : 'quickbar.oscOff'));
    });
    
    // OSC siempre empieza apagado (no leer de localStorage)
    app._oscEnabled = false;
    if (oscBridge.isAvailable()) {
      document.dispatchEvent(new CustomEvent('osc:statusChanged', { 
        detail: { enabled: false } 
      }));
    }
    
    // Escuchar cambios de estado OSC desde settings para mantener sincronizado
    document.addEventListener('osc:statusChanged', (e) => {
      app._oscEnabled = e.detail?.enabled ?? false;
    });
  }


export function setupDormancyManager(app) {
    app.dormancyManager = new DormancyManager(app);
    app.dormancyManager.updateOscilloscope();
    // Al encender se crean los canales y se ponen los worklets: que duerman ya, sin esperar al primer pin
    app.engine.onWorkletsReady(() => app.dormancyManager.onConnectionChange());
    
    // Escuchar cambios desde Settings
    document.addEventListener('synth:dormancyEnabledChange', (e) => {
      app.dormancyManager.setEnabled(e.detail.enabled);
      log.info(` Dormancy system ${e.detail.enabled ? 'enabled' : 'disabled'}`);
    });
    
    document.addEventListener('synth:dormancyDebugChange', (e) => {
      app.dormancyManager.setDebugIndicators(e.detail.enabled);
      log.info(` Dormancy debug indicators ${e.detail.enabled ? 'enabled' : 'disabled'}`);
    });
  }


export function setupOptimizationListeners(app) {
    document.addEventListener('synth:voltagePinToleranceChange', () => refrescarGananciaDePines(app));
  }

