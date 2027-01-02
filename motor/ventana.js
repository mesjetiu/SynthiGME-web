// La ventana de la aplicación de escritorio con el motor en C++ (electron/motor.cjs): pone el contexto de mentira en el sitio del navegador antes que nada de
// la web, y une sus dos cabos con el programa. Va como texto detrás de contexto.js. Deja window.__motor, para mirar desde la consola:
//   await __motor.cuentas()    los huecos, el gasto y la espera (nativo/LEEME.md);  __motor.faltan, los módulos sin hacer que deberían oírse

/** @param {Object} api - lo de electron/preload.cjs: lo que ha dicho el programa al abrir ({ hz, bloque, bloques, canales } o { error }), mandar, alDecir y alCaer */
export function VENTANA(CONTEXTO, api) {
  const { hz = 48000, bloque = 256, bloques = 2, canales = 2 } = api;
  let b = 0, esperan = [], abriendo = false, guardado = null; const contestan = { tomas: [], entradas: [] }; const M = window.__motor = { faltan: [], caido: null };

  const cartel = (id, texto, fondo) => {
    const c = document.getElementById(id) ?? document.body.appendChild(document.createElement('div'));
    c.id = id; c.setAttribute('role', 'alert'); c.textContent = texto;
    c.style.cssText = `position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:12px 16px;background:${fondo};color:#fff;font:15px sans-serif;text-align:center`;
    return c;
  };
  // Algo que no ha podido ser, y el motor sigue: se quita solo
  let quitar = null;
  const letrero = (texto) => { clearTimeout(quitar); const c = cartel('motor-aviso', `${texto}.`, '#7a4b00'); quitar = setTimeout(() => c.remove(), 12000); };
  // La tarjeta que se va sonando: en estéreo lo cuenta el programa, y con las dieciséis, quien lleva sus cables (electron/patchbay.cjs). Callado, se queda puesto hasta que se oiga
  const faltas = { programa: false, tomas: false };
  const tarjeta = ({ esta, callado, nombre }, quien) => {
    const cual = nombre ? `«${nombre}»` : 'la tarjeta', calla = document.getElementById('motor-tarjeta');
    faltas[quien] = !esta && callado;
    if (faltas[quien]) { const t = nombre ? `${cual} ya no está, y el Synthi no se oye. Cuando vuelva, sonará otra vez por donde sonaba.` : 'El Synthi no está unido a ninguna tarjeta, y no se oye.'; console.warn('[Motor]', t); cartel('motor-tarjeta', t, '#7a4b00'); return; }
    if (!faltas.programa && !faltas.tomas) calla?.remove();
    letrero(esta ? `El Synthi vuelve a sonar por ${cual}` : `${cual} ya no está, y lo que iba a ella no se oye. Cuando vuelva, sonará otra vez por donde sonaba`);
  };
  /** A las dieciséis, o de vuelta: lo que dijera el otro ya no vale, y el que queda dirá lo suyo */
  const olvidar = (quien) => { if (!faltas[quien]) return; faltas[quien] = false; if (!faltas.programa && !faltas.tomas) document.getElementById('motor-tarjeta')?.remove(); };
  // Sin motor no suena nada, y se dice y se queda puesto. No se vuelve al del navegador: quien ha pedido este creería que oye este
  const caer = (motivo) => {
    M.caido = motivo; console.error('[Motor]', motivo);
    const pon = () => cartel('motor-caido', `El motor de sonido nuevo no está en marcha, y no suena nada: ${motivo}. Hay que cerrar la aplicación y volver a abrirla.`, '#8b1a1a');
    if (document.body) pon(); else document.addEventListener('DOMContentLoaded', pon);
    for (const { mal } of esperan.splice(0)) mal(new Error(motivo));
  };

  const echar = (l) => api.mandar(`${l.join('\n')}\n! ya\n`);
  /** Lo guardado, al programa. Abrir o cerrar entradas da la tanda por entera y sube el sonido: aquí va lo último */
  const echarGuardado = (l) => { const de = (x) => x.startsWith('! entradas'); echar([...l.filter(x => !de(x)), ...l.filter(de)]); };
  // La hora es la última que ha dicho el programa. No va hacia atrás: el lector lo rechazaría
  const c = M.contexto = CONTEXTO({
    hora: () => b * 128 / hz, frecuencia: hz, canales, latencia: bloque / hz, hastaSonar: bloque * bloques / hz,
    mandar: (l) => {
      if (M.caido) return;
      // Camino de las dieciséis, el destino sigue siendo el de dos hasta que esté todo
      if (abriendo && (l = l.filter(x => !x.startsWith('v 0 '))).length < 2) return;
      // Con el sonido abajo, nada puede subirlo antes de tiempo: va todo en una tanda, con un solo «@»
      if (guardado) { guardado.push(...(guardado.length ? l.slice(1) : l)); if (abriendo) return; l = guardado; guardado = null; echarGuardado(l); return; }
      echar(l);
    }
  });
  M.cuentas = () => (M.caido ? Promise.reject(new Error(M.caido)) : new Promise((bien, mal) => { esperan.push({ bien, mal }); api.mandar('! cuentas\n'); }));
  api.alDecir((dichos) => {
    for (const d of dichos) {
      if (d.hora !== undefined) b = Math.max(b, d.hora);
      else if (d.id !== undefined) { const { id, ...datos } = d; c.aviso(id, datos); }
      else if (d.faltan) { M.faltan = d.faltan; console.warn(`[Motor] Sin hacer todavía, y callan: ${d.faltan.join(', ')}`); }
      else if (d.graba) acabada(d.graba);
      else if (d.letrero) letrero(d.letrero);
      else if (d.aviso) console.warn('[Motor]', d.aviso);
      else if (d.frecuencia) letrero(`La tarjeta ha cambiado de frecuencia, a ${d.frecuencia.tarjeta} Hz, y el Synthi sigue sonando, igual de afinado`);
      else if (d.tarjeta) tarjeta(d.tarjeta, d.deLasTomas ? 'tomas' : 'programa');
      else if (d.tomas !== undefined) { olvidar(d.tomas ? 'programa' : 'tomas'); contestan.tomas.shift()?.(d.tomas); }
      else if (d.entradas !== undefined) contestan.entradas.shift()?.(d);
      else if (d.cuentas) esperan.shift()?.bien(d.cuentas);
    }
  });
  api.alCaer(caer);
  if (api.error) caer(api.error);
  if (api.letrero) { const pon = () => letrero(api.letrero); if (document.body) pon(); else document.addEventListener('DOMContentLoaded', pon); }

  // Grabar (src/assets/js/core/recordingEngine.js, que no sabe nada de esto). El sonido no pasa por la página: lo escribe el programa, y quien pone el fichero
  // y el diálogo es electron/grabarMotor.cjs. La web, si no le llega nada, no guarda: se le da una muestra muda, y su descarga se cambia por ese fichero.
  // Sin MediaRecorder graba en WAV, que es lo que escribe el programa: con WebM elegido, de dos pistas
  const ESPERA = 1200;   // ms: menos de lo que espera la web (ESPERA_PARADA), y más de lo que tarda el programa en cerrar un fichero vacío
  let grabando = null, van = 0;
  const acabada = ({ hay, cual }) => {
    const g = grabando; if (!g || g.cual !== cual || g.hay !== null) return;
    g.hay = hay; if (g.parando) g.da(hay); else window._synthApp?._recordingEngine?.stopRecording();   // se ha acabado sola: que la web también pare
  };
  const grabadora = (ctx, o) => {
    const nodo = new c.clases.AudioWorkletNode(ctx, 'recording-capture-processor', o), { port } = nodo, manda = port.postMessage.bind(port), pistas = o.processorOptions.channelCount;
    const dice = (data) => port.dispatchEvent(new MessageEvent('message', { data }));
    port.postMessage = (m) => {
      if (m.command === 'start') {
        const g = grabando = { cual: ++van, hay: null, parando: false, plazo: 0, da: (hay) => {
          clearTimeout(g.plazo); if (grabando !== g) return; grabando = null;
          if (hay) dice({ type: 'samples', channels: Array.from({ length: pistas }, () => new Float32Array(1)) });
          dice({ type: 'stopped' });
        } };
        api.graba(pistas, g.cual);
      }
      manda(m);
      if (m.command !== 'stop' || !grabando) return;
      const g = grabando; g.parando = true;
      if (g.hay !== null) { setTimeout(() => g.da(g.hay)); return; }
      c.orden('! graba no'); g.plazo = setTimeout(() => g.da(true), ESPERA);   // si el disco se retrasa, le espera quien pone el diálogo
    };
    return nodo;
  };
  if (api.graba) window.MediaRecorder = undefined;

  // Las dieciséis salidas (src/assets/js/multicanal.js, que no sabe nada de esto). La web busca dos tarjetas, pone el contexto en una, abre otro para la
  // segunda y los une con «cruce». Aquí las tarjetas son de mentira, las dieciséis van por el mismo programa y «cruce» es una ganancia de dieciséis canales.
  // Lo último que la web espera antes de montarlo es el módulo de la segunda: ahí se le piden al programa, y si dice que no, la web vuelve a estéreo y avisa
  const CANALES = 'synthigme-motor-canales', MEZCLAS = 'synthigme-motor-mezclas', PLAZO = 3000;
  /** Lo que conteste a lo último pedido. En orden, y cada orden con su cola: la que llegue tarde no es la de la siguiente. Lo que está guardado aún no se ha pedido */
  const respuesta = (cola, guardada = () => false) => new Promise((bien, mal) => {
    let plazo; const mira = () => { plazo = setTimeout(() => (guardada() ? mira() : mal(new Error('el programa de sonido no contesta'))), PLAZO); }; mira();
    cola.push((dicho) => { clearTimeout(plazo); bien(dicho); });
  });
  const tomas = () => respuesta(contestan.tomas);
  const abrirTomas = async () => {
    if (M.caido) throw new Error(M.caido);
    c.vaciar(); guardado = [];
    const dicho = tomas(); api.mandar('! tomas si\n');            // sin «! ya»: callado hasta que llegue lo que se monta
    try { if (!await dicho) throw new Error('el programa de sonido no puede abrir las dieciséis salidas'); }
    catch (e) { api.mandar('! tomas no\n! ya\n'); contestan.tomas.push(() => {}); dejar(); throw e; }
  };
  /** Ya no se va a las dieciséis: lo guardado, fuera */
  const dejar = () => { abriendo = false; const l = guardado; guardado = null; if (l?.length) echarGuardado(l); };
  // En estéreo, la web tiene que ver lo mismo que sin las dieciséis: su latencia, sus tarjetas y nada con que cambiarlas. Que se quieren lo dice lo guardado, que
  // Ajustes escribe antes de llamar a quien las pone. Y se siguen dando por puestas hasta que se ha vuelto a la tarjeta, que es lo último que hace la web
  let dado = false, puestas = false, fallado = false;
  const elegidas = () => localStorage.getItem('synthigme-output-mode') === 'multichannel';
  const activo = () => { if (fallado) return false; if (dado && elegidas()) puestas = true; return puestas || elegidas(); };
  const irA = async ({ destination }, id) => {
    if (id === CANALES) { c.vaciar(); abriendo = true;   // lo de antes, con su destino
      destination.maxChannelCount = 8; return; }
    // De vuelta, cualquiera es la del sistema: en estéreo no se ha podido elegir otra
    if (!elegidas()) puestas = false;
    else if (id !== '') throw new DOMException('el motor suena por la tarjeta del sistema', 'NotFoundError');
    destination.maxChannelCount = canales;
  };
  class Muda extends EventTarget { port = { postMessage() {} }; connect() {} disconnect() {} }
  class Otro extends EventTarget {
    state = 'suspended'; sampleRate = hz; destination = { maxChannelCount: 8 }; audioWorklet = { addModule: abrirTomas };
    async resume() { this.state = 'running'; } async suspend() { this.state = 'suspended'; }
    async close() { this.state = 'closed'; if (abriendo) dejar(); }
  }
  const cruce = (ctx) => {
    const { destination } = ctx, dieciseis = { channelCount: 16, channelCountMode: 'explicit', channelInterpretation: 'discrete' };
    abriendo = false; destination.channelCount = 16; destination.channelInterpretation = 'discrete';
    const sale = new c.clases.GainNode(ctx, dieciseis);
    sale.port = { postMessage: () => {                            // «parar»: lo que la web deshace va detrás, en la misma tanda
      c.orden('! tomas no'); destination.maxChannelCount = canales;
      tomas().then((si) => { if (si) throw new Error('siguen puestas'); }).catch((e) => console.error('[Motor] Al volver a estéreo:', e.message));
    } };
    return sale;
  };
  if (api.tomas) Object.defineProperty(window.multicanalAPI, 'activo', { configurable: true, enumerable: true, get: activo, set: (si) => { fallado = !si; } });
  if (api.tomas && globalThis.navigator?.mediaDevices) {
    const { mediaDevices } = navigator, lista = mediaDevices.enumerateDevices.bind(mediaDevices);
    const nuestras = [[CANALES, 'SynthiGME Out 1-8'], [MEZCLAS, 'SynthiGME Pan+Send']].map(([deviceId, label]) => ({ kind: 'audiooutput', deviceId, label, groupId: 'synthigme' }));
    mediaDevices.enumerateDevices = async () => { const van = activo(), suyas = await lista(); return van ? [...suyas, ...nuestras] : suyas; };
  }

  // Lo que entra de fuera. El programa tiene unas entradas o las otras: las catorce mandan, y el micrófono, si sigue ahí, vuelve al quitarlas. Así da igual en
  // qué orden los ponga y los suelte la web, que al abrir las catorce suelta el micrófono cuando ya están, y puede recibirlo mientras se abren
  let catorce = false, micro = null, pedidas = '! entradas 0', puesto = null;   // `puesto`, el que tiene puesto el sistema, si se sabe
  /** El que ha entrado de verdad, si no es el elegido o no es seguro. Un programa que no lo diga, como hasta ahora */
  const comprobar = ({ nombre, orden, delSistema }, { de, iguales, orden: cual }) => {
    if (de === undefined) return;
    const dice = (x) => { console.warn('[Motor]', x); letrero(x); };
    if (!de) dice(`El micrófono no entra: no se encuentra ${nombre ? `«${nombre}»` : 'el de por defecto'}`);
    else if (!nombre) dice(`No se sabe qué micrófono ${delSistema ? 'tiene puesto el sistema' : 'se ha elegido'}: entra «${de}»`);
    else if (!iguales) dice(`No se encuentra el micrófono «${nombre}»: entra «${de}»`);
    else if (orden || iguales > 1) dice(`Hay ${Math.max(iguales, 2)} micrófonos que se llaman «${nombre}», y no es seguro cuál es cuál: entra el ${cual}.º. Si no es ese, hay que elegir otro`);
  };
  const pedirEntradas = async () => {
    const n = catorce ? 14 : micro ? 2 : 0, orden = `! entradas ${n}${n === 2 && micro.nombre ? `${micro.orden ? `:${micro.orden}` : ''} ${micro.nombre}` : ''}`, suyo = n === 2 ? micro : null, pedido = { ...suyo };
    if (orden === pedidas) return;
    if (M.caido) throw new Error(M.caido);
    pedidas = orden; c.orden(orden);
    try {
      const dicho = await respuesta(contestan.entradas, () => !!guardado);
      if (dicho.entradas === n) { if (suyo && micro === suyo && pedidas === orden) comprobar(pedido, dicho); return; }
      if (suyo && dicho.sigue) throw new Error(`no se ha podido abrir ${pedido.nombre ? `«${pedido.nombre}»` : 'el de por defecto'}, y sigue el de antes, «${dicho.sigue}»`);
      throw new Error(`el programa de sonido no puede ${n === 14 ? 'abrir las catorce entradas' : n ? 'abrirlo' : 'cerrarlas'}`);
    }
    catch (e) { if (pedidas === orden) pedidas = null; throw e; }   // no se sabe qué ha quedado: la próxima, aunque sea la misma, se pide
  };
  /** Cuando la web no espera a saber si ha podido ser, se dice aquí. Con el motor caído ya está dicho */
  const ponerEntradas = () => { const que = micro && !catorce ? 'El micrófono no entra' : 'Al cerrar las entradas'; pedirEntradas().catch((e) => { if (M.caido) return; console.error(`[Motor] ${que}:`, e.message); letrero(`${que}: ${e.message}`); }); };
  // El de por defecto sigue al del sistema. Aunque se llame igual, puede ser otro, o el mismo vuelto a enchufar: se pide otra vez
  api.alCambiarMicro?.((el) => { puesto = el; if (!micro?.delSistema) return; Object.assign(micro, el ?? { nombre: '', orden: 0 }); if (!catorce) pedidas = null; ponerEntradas(); });
  if (api.tomas) Object.assign(window.multicanalAPI, {
    abrirEntradas: async () => {
      catorce = true;
      try { await pedirEntradas(); } catch (e) { catorce = false; ponerEntradas(); throw e; }
      return [{ canales: 14 }];                                   // todas juntas, y sin puerto: el sonido no pasa por la página
    },
    cerrarEntradas: () => { catorce = false; ponerEntradas(); }
  });
  const fuente = (ctx, mediaStream) => new c.clases.MediaStreamAudioSourceNode(ctx, { mediaStream });
  const lasCatorce = (ctx) => Object.assign(fuente(ctx, { getAudioTracks: () => [{ getSettings: () => ({ channelCount: 14 }) }] }), { port: { postMessage() {} } });
  // Al programa solo le sirve el nombre: los identificadores de Chromium son suyos. Cuál es de dos que se llaman igual lo dice el orden de la lista
  // del navegador, que hay que esperar. Quién hay detrás del de por defecto no lo dice, ni por el grupo (medido): se le
  // pregunta al sistema (electron/microDelSistema.cjs), y si no se sabe, se pide sin nombre. La lista se mira al dar el micrófono, antes de que la web haga su fuente
  const limpio = (x) => (x ?? '').replace(/\s+/g, ' ').trim(), elegidos = new WeakMap(), { mediaDevices: aparatos } = globalThis.navigator ?? {};
  const quien = async (pista) => {
    const id = pista.getSettings().deviceId; if (id === 'default') { puesto = await api.microDelSistema?.() ?? null; return null; }
    const hay = (await aparatos.enumerateDevices()).filter(x => x.kind === 'audioinput'), suyos = hay.filter(x => x.deviceId !== 'default');
    const el = hay.find(x => x.deviceId === id); if (!el) return null;
    const nombre = limpio(el.label), iguales = suyos.filter(x => limpio(x.label) === nombre); return { nombre, orden: iguales.length > 1 ? iguales.indexOf(el) + 1 : 0 };
  };
  if (aparatos?.getUserMedia) {
    const pide = aparatos.getUserMedia.bind(aparatos);
    aparatos.getUserMedia = async (...a) => {
      const s = await pide(...a), pista = s.getAudioTracks()[0];
      try { const el = pista && await quien(pista); if (el) elegidos.set(s, el); } catch (e) { console.warn('[Motor] Sin la lista de micrófonos:', e.message); }
      return s;
    };
  }
  const microfono = (ctx, mediaStream) => {
    const pista = mediaStream?.getAudioTracks()[0], delSistema = pista?.getSettings?.().deviceId === 'default';
    const yo = delSistema ? { nombre: '', ...puesto, delSistema } : { ...(elegidos.get(mediaStream) ?? { nombre: limpio(pista?.label) }) };
    micro = yo; ponerEntradas(); const nodo = fuente(ctx, mediaStream);   // se pide delante: la que nace ya enchufada no sale en «faltan»
    nodo.disconnect = function (...a) { c.clases.MediaStreamAudioSourceNode.prototype.disconnect.apply(this, a); if (!a.length && micro === yo) { micro = null; ponerEntradas(); } };
    return nodo;
  };

  // El del Synthi es el nuestro, y es el que se pide con su colchón y nada más (core/engine.js). El de la prueba de latencia, que llega después, el de las
  // entradas multicanal y el del huevo de Pascua, el del navegador; y las piezas, según de qué contexto sean
  const suyas = Object.fromEntries(Object.keys(c.clases).map(k => [k, window[k]])), { AudioContext } = c.clases;
  c.poner(window);
  const abrir = { construct(C, [o = {}]) {
    if (api.tomas && o.sinkId === MEZCLAS) return new Otro();
    if (dado || !('latencyHint' in o) || 'sinkId' in o || 'sampleRate' in o) return new suyas.AudioContext(o);
    dado = true; const ctx = new C(o), pon = (id) => irA(ctx, id);
    ctx.createMediaStreamSource = (mediaStream) => microfono(ctx, mediaStream);
    if (api.tomas) Object.defineProperty(ctx, 'setSinkId', { configurable: true, get: () => (activo() || puestas ? pon : undefined) });
    return ctx;
  } };
  const segunCual = (k) => ({ construct(C, a) {
    if (k === 'AudioWorkletNode' && a[0] instanceof Otro) return new Muda();
    if (k === 'AudioWorkletNode' && api.graba && a[1] === 'recording-capture-processor' && a[0] instanceof AudioContext) return grabadora(a[0], a[2]);
    if (k === 'AudioWorkletNode' && a[1] === 'cruce-sale' && a[0] instanceof AudioContext) return cruce(a[0]);
    if (k === 'AudioWorkletNode' && a[1] === 'entradas-multicanal' && a[0] instanceof AudioContext) return lasCatorce(a[0]);
    if (k === 'MediaStreamAudioSourceNode' && a[0] instanceof AudioContext) return microfono(a[0], a[1]?.mediaStream);
    return a[0] instanceof AudioContext || !suyas[k] ? new C(...a) : new suyas[k](...a);
  } });
  window.AudioContext = window.webkitAudioContext = new Proxy(AudioContext, abrir);
  for (const k of Object.keys(c.clases)) if (/Node$|^AudioBuffer$|^PeriodicWave$/.test(k) && k !== 'AudioNode') window[k] = new Proxy(c.clases[k], segunCual(k));
}
