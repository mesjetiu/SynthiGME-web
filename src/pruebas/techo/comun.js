// Lo común de las dos páginas de prueba de techo (design/zoom-general/ESTUDIO.md):
// el pellizco y el arrastre, el contador de fotogramas, la prueba automática y
// cuándo se cambia de nivel de detalle. Cada página pone su «pintor»: quién
// mueve y amplía el mueble (HTML con transform, o un lienzo WebGL).
//
// La regla de las dos: mientras dura un gesto no se carga ni se cambia ninguna
// imagen; solo se mueve lo que ya hay. Al soltar se afina (se piden las
// imágenes del tamaño que toca para lo que se ve), como hacen los mapas.
import {
  centro, encaje, estadoCentrado, estadoDeEncaje, estadoIntermedio, limitar, lineaDeResumen,
  mediana, nivelPara, resumirFotogramas, zoomEnPunto, ZOOM_MAX
} from './nucleo.js';

const ESPERA_AFINAR_MS = 140;
const HISTORIA = 5;

/**
 * @param {Object} o
 * @param {string} o.nombre nombre corto de la página («HTML», «WebGL»): va en el contador y en lo guardado
 * @param {Function} o.crearPintor async ({ escena, escenario }) → {
 *     info: string,
 *     redimensionar(vista, dpr),
 *     pintar(est),
 *     cargar(pieza, nivel) → Promise<{ aplicar() }>   // aplicar: barato y síncrono
 *   }
 */
export async function montar({ nombre, crearPintor }) {
  const escenario = document.getElementById('escenario');
  const hud = document.getElementById('contador');
  const parametros = new URLSearchParams(location.search);
  const escena = await (await fetch('escena.json')).json();
  const dpr = Math.min(window.devicePixelRatio || 1, Number(parametros.get('dpr')) || Infinity);
  const clave = `techo-${nombre.toLowerCase()}`;

  let vista = { w: escenario.clientWidth, h: escenario.clientHeight };
  let est = estadoDeEncaje(vista, escena);
  let sucio = true;
  let periodo = 0;                     // el de la pantalla, medido en reposo (ms)
  let gesto = null;                    // { tipo, de, tiempos, movido }
  let automatica = false;
  let fpsAhora = 0;
  let ultimoAfinado = '';
  const niveles = new Map();           // id de pieza → nivel que enseña
  const pedidos = new Map();           // id de pieza → nivel pedido (cargando)
  let pendientes = [];                 // imágenes ya cargadas que esperan a que acabe el gesto
  let temporizadorAfinar = 0;
  let historia = leerHistoria();

  const pintor = await crearPintor({ escena, escenario, parametros, dpr });
  pintor.redimensionar(vista, dpr);

  // ── Imágenes: todas al nivel más pequeño antes de enseñar nada ──
  hud.textContent = 'Cargando imágenes…';
  await Promise.all(escena.piezas.map(async (p) => {
    (await pintor.cargar(p, 0)).aplicar();
    niveles.set(p.id, 0);
  }));

  const relativa = () => est.s / encaje(vista, escena);

  // ── Niveles de detalle: solo en reposo ──
  let porAfinar = false;
  function programarAfinado() {
    clearTimeout(temporizadorAfinar);
    porAfinar = true;
    temporizadorAfinar = setTimeout(afinar, ESPERA_AFINAR_MS);
  }

  /** Pide, para lo que se ve, la imagen del tamaño que toca; devuelve una promesa que acaba cuando están puestas. */
  function afinar() {
    clearTimeout(temporizadorAfinar);
    porAfinar = false;
    if (gesto) return Promise.resolve();
    const t0 = performance.now();
    const cargas = [];
    for (const pieza of escena.piezas) {
      const quiere = nivelPara(escena, pieza, est, vista, dpr);
      if (pedidos.get(pieza.id) === quiere) continue;
      if (quiere === niveles.get(pieza.id)) {
        // Ya lo enseña: lo que estuviera pedido para otra escala, sobra
        pedidos.delete(pieza.id);
        continue;
      }
      pedidos.set(pieza.id, quiere);
      cargas.push(pintor.cargar(pieza, quiere).then((lista) => {
        // Si mientras tanto se pidió otro nivel, esta ya no vale
        if (pedidos.get(pieza.id) !== quiere) return null;
        return { pieza, nivel: quiere, lista };
      }));
    }
    if (!cargas.length) return Promise.resolve();
    return Promise.all(cargas).then((listas) => {
      pendientes.push(...listas.filter(Boolean));
      if (!gesto) aplicarPendientes(t0);
    }).catch((e) => avisar(`No se pudo cargar una imagen: ${e.message}`));
  }

  /** Pone las imágenes ya cargadas: nunca con un gesto en marcha. */
  function aplicarPendientes(t0 = performance.now()) {
    if (!pendientes.length) return;
    const ta = performance.now();
    let n = 0;
    for (const { pieza, nivel, lista } of pendientes) {
      if (pedidos.get(pieza.id) !== nivel) continue;
      lista.aplicar();
      niveles.set(pieza.id, nivel);
      pedidos.delete(pieza.id);
      n++;
    }
    pendientes = [];
    if (!n) return;
    sucio = true;
    const tb = performance.now();
    ultimoAfinado = `afinado: ${n} img · ${Math.round(tb - t0)} ms (ponerlas, ${Math.round(tb - ta)} ms)`;
    pedirFotograma();
  }

  // ── El bucle de fotogramas: pinta si hace falta y cuenta mientras hay gesto ──
  let raf = 0;
  let antes = 0;
  const reposo = [];
  function pedirFotograma() {
    if (!raf) raf = requestAnimationFrame(fotograma);
  }
  function fotograma(t) {
    raf = 0;
    if (automatica) automatica(t);
    if (gesto) {
      gesto.tiempos.push(t);
      if (antes) fpsAhora = 1000 / (t - antes);
    } else if (antes && reposo.length < 90) {
      // Sin gesto: el periodo de la pantalla (la mediana de fotogramas seguidos)
      reposo.push(t - antes);
      if (reposo.length >= 20) periodo = mediana(reposo);
    }
    antes = t;
    if (sucio) {
      sucio = false;
      pintor.pintar(est);
    }
    const sigue = gesto || automatica || sucio || reposo.length < 90;
    // Al parar el bucle, el contador se queda con lo último
    escribirContador(!sigue);
    if (sigue) pedirFotograma();
    else antes = 0;
  }

  function mover(nuevo) {
    const l = limitar(nuevo, vista, escena);
    if (l.x === est.x && l.y === est.y && l.s === est.s) return;
    est = l;
    sucio = true;
    if (gesto) gesto.movido = true;
    pedirFotograma();
  }

  function empezarGesto(tipo) {
    clearTimeout(temporizadorAfinar);
    porAfinar = false;
    // Marcas para las trazas (design/zoom-general/techo/trazar_techo.mjs): qué pasa con el gesto en marcha
    performance.mark('techo:gesto');
    gesto = { tipo, de: relativa(), tiempos: [], movido: false };
    antes = 0;
    pedirFotograma();
  }

  function acabarGesto() {
    if (!gesto) return null;
    const g = gesto;
    gesto = null;
    fpsAhora = 0;
    performance.mark('techo:reposo');
    let resumen = null;
    if (g.movido) {
      const r = resumirFotogramas(g.tiempos, periodo);
      if (r) {
        resumen = { ...r, tipo: g.tipo, de: g.de, a: relativa() };
        if (g.tipo !== 'auto') apuntar(resumen);
      }
    }
    aplicarPendientes();
    programarAfinado();
    pedirFotograma();
    return resumen;
  }

  // ── Dedos (y ratón): un puntero arrastra, dos amplían en su punto medio y arrastran ──
  const punteros = new Map();
  let distAntes = 0;
  let medioAntes = null;

  const local = (ev) => {
    const r = escenario.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const reiniciarPar = () => {
    distAntes = 0;
    medioAntes = null;
  };

  escenario.addEventListener('pointerdown', (ev) => {
    if (automatica) return;
    ev.preventDefault();
    try { escenario.setPointerCapture(ev.pointerId); } catch { /* da igual */ }
    punteros.set(ev.pointerId, local(ev));
    reiniciarPar();
    if (punteros.size === 1) empezarGesto('dedos');
  });

  escenario.addEventListener('pointermove', (ev) => {
    if (!punteros.has(ev.pointerId)) return;
    ev.preventDefault();
    const p = local(ev);
    const previo = punteros.get(ev.pointerId);
    punteros.set(ev.pointerId, p);
    if (punteros.size === 1) {
      mover({ x: est.x + p.x - previo.x, y: est.y + p.y - previo.y, s: est.s });
      return;
    }
    const [a, b] = [...punteros.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (distAntes > 0 && medioAntes) {
      const min = encaje(vista, escena);
      let nuevo = { x: est.x + medio.x - medioAntes.x, y: est.y + medio.y - medioAntes.y, s: est.s };
      const escala = Math.min(min * ZOOM_MAX, Math.max(min, est.s * (dist / distAntes)));
      nuevo = zoomEnPunto(nuevo, medio.x, medio.y, escala);
      mover(nuevo);
    }
    distAntes = dist;
    medioAntes = medio;
  }, { passive: false });

  const soltar = (ev) => {
    if (!punteros.delete(ev.pointerId)) return;
    reiniciarPar();
    if (punteros.size === 0) acabarGesto();
  };
  escenario.addEventListener('pointerup', soltar);
  escenario.addEventListener('pointercancel', soltar);
  escenario.addEventListener('contextmenu', (ev) => ev.preventDefault());

  // La rueda (en un ordenador): amplía en el puntero; no se mide
  escenario.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    if (automatica || gesto) return;
    const p = local(ev);
    mover(zoomEnPunto(est, p.x, p.y, est.s * Math.exp(-ev.deltaY * 0.0015)));
    programarAfinado();
  }, { passive: false });

  // ── La prueba automática: el mismo recorrido siempre, por tiempo ──
  const suave = (t) => t * t * (3 - 2 * t);
  const pieza = (id) => escena.piezas.find(p => p.id === id);
  const pausa = (ms) => new Promise(r => setTimeout(r, ms));

  function tramo(hasta, ms) {
    return new Promise((resolve) => {
      const desde = est;
      let t0 = 0;
      empezarGesto('auto');
      automatica = (t) => {
        if (!t0) t0 = t;
        const f = Math.min(1, (t - t0) / ms);
        mover(estadoIntermedio(desde, hasta, suave(f), vista));
        if (f >= 1) {
          automatica = false;
          resolve(acabarGesto());
        }
      };
      pedirFotograma();
    });
  }

  async function pruebaAutomatica() {
    if (automatica || gesto) return;
    hud.classList.add('ocupado');
    const en = (id, veces) => {
      const c = centro(escena, pieza(id));
      return estadoCentrado(vista, escena, c.x, c.y, veces);
    };
    const recorrido = [
      ['acercar al panel 3', en('panel-3', 6), 2000],
      ['recorrer hasta el panel 1', en('panel-1', 6), 2000],
      ['alejar', estadoDeEncaje(vista, escena), 2000],
      ['acercar a la matriz 5', en('panel-5', 4), 1600],
      ['recorrer hasta el panel 7', en('panel-output', 4), 1600],
      ['alejar', estadoDeEncaje(vista, escena), 1600]
    ];
    mover(estadoDeEncaje(vista, escena));
    await afinar();
    await pausa(300);
    const tramos = [];
    for (const [que, hasta, ms] of recorrido) {
      const r = await tramo(hasta, ms);
      if (r) tramos.push({ ...r, que });
      // Entre tramo y tramo, como al soltar: se afina y se espera a que esté
      await afinar();
      await pausa(350);
    }
    hud.classList.remove('ocupado');
    if (!tramos.length) return;
    const n = tramos.reduce((s, r) => s + r.n, 0);
    const dur = tramos.reduce((s, r) => s + r.dur, 0);
    apuntar({
      tipo: 'auto', de: 1, a: 1, n, dur,
      fps: (n * 1000) / dur,
      peor: Math.max(...tramos.map(r => r.peor)),
      p95: Math.max(...tramos.map(r => r.p95)),
      largos: tramos.reduce((s, r) => s + r.largos, 0),
      periodo: Math.min(...tramos.map(r => r.periodo)),
      tramos: tramos.map(r => `${r.que}: ${lineaDeResumen(r)}`)
    });
  }

  // ── El contador, a la vista, y lo guardado ──
  function leerHistoria() {
    try { return JSON.parse(localStorage.getItem(clave)) || []; } catch { return []; }
  }
  function apuntar(r) {
    historia.unshift({ ...r, cuando: Date.now() });
    historia = historia.slice(0, HISTORIA);
    try { localStorage.setItem(clave, JSON.stringify(historia)); } catch { /* sin almacenamiento */ }
    window.__techo.ultimo = r;
    escribirContador(true);
  }
  let aviso = '';
  function avisar(texto) {
    aviso = texto;
    escribirContador(true);
  }

  const cabecera = () => {
    const hz = periodo ? `${Math.round(1000 / periodo)} Hz` : '… Hz';
    return `Techo ${nombre} · ${vista.w}×${vista.h} @${Math.round(dpr * 100) / 100} · ${hz}`;
  };
  const lineaNiveles = () => {
    const cuenta = {};
    for (const p of escena.piezas) {
      const px = p.niveles[niveles.get(p.id) ?? 0].px;
      cuenta[px] = (cuenta[px] || 0) + 1;
    }
    return Object.entries(cuenta).map(([px, n]) => `${n}×${px}`).join(' ');
  };

  const elCab = document.createElement('div');
  let plegado = false;
  try { plegado = localStorage.getItem('techo-plegado') === '1'; } catch { /* sin almacenamiento */ }
  let textoAntes = '';
  let ultimaEscritura = 0;
  function escribirContador(ya = false) {
    const ahora = performance.now();
    // Mientras hay gesto, cuatro veces por segundo: escribir en el DOM también cuesta
    if (!ya && ahora - ultimaEscritura < 250) return;
    ultimaEscritura = ahora;
    const ahoraMismo = `×${relativa().toFixed(2).replace('.', ',')}${gesto ? ` · ${Math.round(fpsAhora)} fps` : ''}`;
    const lineas = [];
    if (plegado) {
      // Plegado: una línea con lo de ahora y otra con el último gesto
      lineas.push(`${nombre} · ${ahoraMismo}`);
    } else {
      lineas.push(cabecera(), pintor.info, `${ahoraMismo} · imágenes ${lineaNiveles()}`);
      if (ultimoAfinado) lineas.push(ultimoAfinado);
    }
    if (aviso) lineas.push(`⚠ ${aviso}`);
    historia.slice(0, plegado ? 1 : HISTORIA).forEach((r, i) => lineas.push(`${i === 0 ? '▶' : ' '} ${lineaDeResumen(r)}`));
    const texto = lineas.join('\n');
    if (texto === textoAntes) return;
    textoAntes = texto;
    elCab.textContent = texto;
  }

  function textoParaCopiar() {
    const lineas = [cabecera(), pintor.info, navigator.userAgent, ''];
    for (const r of historia) {
      lineas.push(lineaDeResumen(r));
      for (const t of r.tramos || []) lineas.push(`   ${t}`);
    }
    return lineas.join('\n');
  }

  // ── Montaje del contador ──
  hud.textContent = '';
  elCab.className = 'cab';
  hud.appendChild(elCab);
  const botones = document.createElement('div');
  botones.className = 'botones';
  const boton = (texto, accion) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = texto;
    b.addEventListener('click', accion);
    botones.appendChild(b);
    return b;
  };
  boton('Auto', () => pruebaAutomatica());
  const bCopiar = boton('Copiar', async () => {
    try {
      await navigator.clipboard.writeText(textoParaCopiar());
      bCopiar.textContent = 'Copiado';
    } catch {
      bCopiar.textContent = 'No se pudo';
    }
    setTimeout(() => { bCopiar.textContent = 'Copiar'; }, 1500);
  });
  boton('Borrar', () => {
    historia = [];
    try { localStorage.removeItem(clave); } catch { /* sin almacenamiento */ }
    ultimoAfinado = '';
    aviso = '';
    escribirContador(true);
  });
  boton('Encajar', () => {
    if (automatica || gesto) return;
    mover(estadoDeEncaje(vista, escena));
    programarAfinado();
  });
  const bPlegar = boton(plegado ? 'Más' : 'Menos', () => {
    plegado = !plegado;
    bPlegar.textContent = plegado ? 'Más' : 'Menos';
    try { localStorage.setItem('techo-plegado', plegado ? '1' : '0'); } catch { /* sin almacenamiento */ }
    escribirContador(true);
  });
  hud.appendChild(botones);
  for (const tipo of ['pointerdown', 'pointerup', 'pointermove', 'wheel']) {
    hud.addEventListener(tipo, (ev) => ev.stopPropagation());
  }

  // ── Cambios de tamaño (girar el móvil) ──
  const alCambiarTamano = () => {
    const nueva = { w: escenario.clientWidth, h: escenario.clientHeight };
    if (nueva.w === vista.w && nueva.h === vista.h) return;
    const enEncaje = relativa() < 1.001;
    vista = nueva;
    pintor.redimensionar(vista, dpr);
    est = enEncaje ? estadoDeEncaje(vista, escena) : limitar(est, vista, escena);
    sucio = true;
    reposo.length = 0;
    pedirFotograma();
    programarAfinado();
  };
  window.addEventListener('resize', alCambiarTamano);
  new ResizeObserver(alCambiarTamano).observe(escenario);

  // Para medir desde fuera (design/zoom-general/techo/medir_techo.mjs)
  window.__techo = {
    nombre, escena, ultimo: null,
    get estado() { return { ...est, relativa: relativa(), vista, dpr, periodo }; },
    get niveles() { return Object.fromEntries(niveles); },
    get historia() { return historia; },
    get ocupado() { return !!(automatica || gesto || porAfinar || pedidos.size || pendientes.length); },
    auto: pruebaAutomatica,
    afinar,
    texto: textoParaCopiar
  };

  sucio = true;
  pedirFotograma();
  programarAfinado();
  document.body.classList.add('listo');
}
