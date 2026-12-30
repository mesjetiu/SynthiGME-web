// La ventana de la aplicación de escritorio con el motor en C++ (electron/motor.cjs): pone el contexto de mentira en el sitio del navegador antes que nada de
// la web, y une sus dos cabos con el programa. Va como texto detrás de contexto.js. Deja window.__motor, para mirar desde la consola:
//   await __motor.cuentas()    los huecos, el gasto y la espera (nativo/LEEME.md);  __motor.faltan, los módulos sin hacer que deberían oírse

/** @param {Object} api - lo de electron/preload.cjs: lo que ha dicho el programa al abrir ({ hz, bloque, bloques, canales } o { error }), mandar, alDecir y alCaer */
export function VENTANA(CONTEXTO, api) {
  const { hz = 48000, bloque = 256, bloques = 2, canales = 2 } = api;
  let b = 0, esperan = []; const M = window.__motor = { faltan: [], caido: null };

  // Sin motor no suena nada, y se dice y se queda puesto. No se vuelve al del navegador: quien ha pedido este creería que oye este
  const caer = (motivo) => {
    M.caido = motivo; console.error('[Motor]', motivo);
    const pon = () => {
      const c = document.getElementById('motor-caido') ?? document.body.appendChild(document.createElement('div'));
      c.id = 'motor-caido'; c.setAttribute('role', 'alert'); c.textContent = `El motor de sonido nuevo no está en marcha, y no suena nada: ${motivo}. Hay que cerrar la aplicación y volver a abrirla.`;
      c.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:12px 16px;background:#8b1a1a;color:#fff;font:15px sans-serif;text-align:center';
    };
    if (document.body) pon(); else document.addEventListener('DOMContentLoaded', pon);
    for (const { mal } of esperan.splice(0)) mal(new Error(motivo));
  };

  // La hora es la última que ha dicho el programa. No va hacia atrás: el lector lo rechazaría
  const c = M.contexto = CONTEXTO({
    hora: () => b * 128 / hz, frecuencia: hz, canales, latencia: bloque / hz, hastaSonar: bloque * bloques / hz,
    mandar: (l) => { if (!M.caido) api.mandar(`${l.join('\n')}\n! ya\n`); }
  });
  M.cuentas = () => (M.caido ? Promise.reject(new Error(M.caido)) : new Promise((bien, mal) => { esperan.push({ bien, mal }); api.mandar('! cuentas\n'); }));
  api.alDecir((dichos) => {
    for (const d of dichos) {
      if (d.hora !== undefined) b = Math.max(b, d.hora);
      else if (d.id !== undefined) { const { id, ...datos } = d; c.aviso(id, datos); }
      else if (d.faltan) { M.faltan = d.faltan; console.warn(`[Motor] Sin hacer todavía, y callan: ${d.faltan.join(', ')}`); }
      else if (d.aviso) console.warn('[Motor]', d.aviso);
      else if (d.cuentas) esperan.shift()?.bien(d.cuentas);
    }
  });
  api.alCaer(caer);
  if (api.error) caer(api.error);

  // El del Synthi es el nuestro, y es el que se pide con su colchón y nada más (core/engine.js). El de la prueba de latencia, que llega después, el de las
  // entradas multicanal y el del huevo de Pascua, el del navegador; y las piezas, según de qué contexto sean
  const suyas = Object.fromEntries(Object.keys(c.clases).map(k => [k, window[k]])), { AudioContext } = c.clases;
  c.poner(window);
  let dado = false;
  const abrir = { construct(C, [o = {}]) {
    if (dado || !('latencyHint' in o) || 'sinkId' in o || 'sampleRate' in o) return new suyas.AudioContext(o);
    dado = true; return new C(o);
  } };
  const segunCual = (k) => ({ construct(C, a) { return a[0] instanceof AudioContext || !suyas[k] ? new C(...a) : new suyas[k](...a); } });
  window.AudioContext = window.webkitAudioContext = new Proxy(AudioContext, abrir);
  for (const k of Object.keys(c.clases)) if (/Node$|^AudioBuffer$|^PeriodicWave$/.test(k) && k !== 'AudioNode') window[k] = new Proxy(c.clases[k], segunCual(k));
}
