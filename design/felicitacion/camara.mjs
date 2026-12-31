// La cámara, los rótulos y las luces de la felicitación, dentro de la página. Se le da la lista de planos (guion.mjs) y va con la música.

/** Lo que hay que mirar por dentro de la aplicación, sin tocar src/: se sirve cambiado (`parches` de servir.mjs). */
export const PARCHES = {
  'viewportNavigation.js': (s) => s
    .replace(/offsetX = Math\.round\(offsetX \* dpr\) \/ dpr;\s*offsetY = Math\.round\(offsetY \* dpr\) \/ dpr;/, '')   // que lo lento no ande a saltos de un punto
    .replace('  window.__synthNavState = {', `  window.__camara = {
    medidas() { if (metricsDirty) refreshMetrics(); return { w: metrics.outerWidth, h: metrics.outerHeight, abrir: vistaDeAbrir(), scale, offsetX, offsetY }; },
    en(a, b, t) { return crearViaje(a, b, { w: metrics.outerWidth, h: metrics.outerHeight }, maneraDeViajar()).en(t); },
    aplanar(plano, duracion, curva) { cancelRasterize(); this.va = { desde: getAplanado(), plano, curva }; if (this.va.desde !== plano) empezarTransicionAplanado(plano, { duracion, inicio: performance.now(), curva, pasos: APLANADO.pasosDeViaje }); },
    poner(v, t) {
      clampDisabled = true; if (metricsDirty) refreshMetrics();
      ({ scale, offsetX, offsetY } = v);
      if (this.va && this.va.desde !== this.va.plano) { if (t < 1) moverAplanado(aplanadoEnCurso(this.va.desde, this.va.plano, t, APLANADO.pasosDeViaje, this.va.curva), null); else { setAplanado(this.va.plano); this.va.desde = this.va.plano; } }
      ({ scale, offsetX, offsetY } = v);
      render();
    },
    plano(p) { setAplanado(p); render(); }
  };
  window.__synthNavState = {`),
  'mandos.js': (s) => s.replace("    leer: () => knob.getValue(),", '    leer: () => knob.getValue(), knob,')
};

/**
 * Lo que llevan los rótulos: `dibujo`, lo de la aplicación con los cuatro interruptores de Ajustes puestos; `valor`, el nombre y la cifra, en grande;
 * `mezcla`, con dibujo solo el módulo que diga cada plano (`dibujo` en CAMARA), y los demás, el valor.
 */
export const ROTULOS = Object.fromEntries(['mezcla', 'dibujo', 'valor'].map(r => [r, Object.fromEntries(
  Object.entries({ 'show-position': true, 'show-voltage': r !== 'valor', 'show-audio-values': r !== 'valor', drawings: r !== 'valor' }).map(([k, v]) => [`synthigme-tooltip-${k}`, String(v)]))]));

/** Pone `window.C`: medir, ir a un plano, filmar. `abajo`: hasta dónde se encuadra; `tope`: de ahí para abajo, los subtítulos, y ningún rótulo. `reserva`: el rincón del plano pequeño, donde tampoco van rótulos si no se ve el entero. `directo`: los viajes, sin alejarse por el camino. */
export const ponerCamara = (page, planos, { abajo = 0.86, tope = 880, rotulos = 'mezcla', reserva = null, directo = false } = {}) => page.evaluate(async ({ planos, abajo, tope, rotulos, reserva, directo }) => {
  const { celdaDe } = await import('./assets/js/tutoriales/filas.js');
  const { mandosDe } = await import('./assets/js/sala/mandos.js');
  const { getSharedTooltip } = await import('./assets/js/ui/matrixTooltip.js');
  const { proyeccionDe } = await import('./assets/js/ui/proyeccionPanel.js');
  const { cajaDe, cajaEnPanel } = await import('./assets/js/tutoriales/sitio.js');
  const { ID_TECLADO } = await import('./assets/js/tutoriales/aparte.js');
  const { cajaDeTecla } = await import('./assets/js/utils/volumenTeclado.js');
  const app = window._synthApp, mandos = mandosDe(app);
  const cam = window.__camara;
  const matriz = (m) => app[m === 'audio' ? 'largeMatrixAudio' : 'largeMatrixControl'];
  const junta = (cajas) => { const x = Math.min(...cajas.map(c => c.x)), y = Math.min(...cajas.map(c => c.y)); return { x, y, w: Math.max(...cajas.map(c => c.x + c.w)) - x, h: Math.max(...cajas.map(c => c.y + c.h)) - y }; };
  // Todo se busca en su panel, en los puntos del panel, y de ahí a la pantalla por la cuenta del propio lienzo: vale de cerca, de lejos y en marcha.
  const cajas = new WeakMap();
  const deElemento = (el) => {
    if (!cajas.has(el)) { const panel = el.closest('[id^="panel-"]'); cajas.set(el, { panel: panel.id, caja: cajaEnPanel(panel, el) }); }
    return cajas.get(el);
  };
  const dePin = (pin) => { const c = celdaDe(pin); return { panel: pin[0] === 'audio' ? 'panel-5' : 'panel-6', caja: matriz(pin[0]).celdaEnPanel(c.r, c.c) }; };
  const deTeclas = (lado, a, b = a) => ({ panel: ID_TECLADO, caja: junta([cajaDeTecla(lado, a), cajaDeTecla(lado, b)]) });
  /** Las cosas de un nombre: un mando, los de un módulo, un panel, un pin, unas teclas («teclas:upper:60-72») o un trozo de un panel («caja:panel-4:x,y,w,h»; mide 760). */
  const queEs = (n) => {
    if (n.startsWith('pin:')) return [dePin(n.slice(4).split(':'))];
    if (n.startsWith('teclas:')) { const [, lado, r] = n.split(':'); return [deTeclas(lado, ...r.split('-').map(Number))]; }
    if (n.startsWith('caja:')) { const [, panel, r] = n.split(':'), [x, y, w, h] = r.split(',').map(Number); return [{ panel, caja: { x, y, w, h } }]; }
    if (n.startsWith('panel-')) return [{ panel: n, caja: { x: 0, y: 0, w: 760, h: 760 } }];
    const els = mandos.has(n) ? [mandos.get(n).el()] : [...mandos].filter(([k]) => k.startsWith(n + '/')).map(([, m]) => m.el());
    return els.filter(Boolean).map(deElemento).filter(x => x.caja?.w);
  };
  /** Su caja en la pantalla, ahora mismo. */
  const enPantalla = ({ panel, caja }) => cajaDe(proyeccionDe(panel).de(caja));
  /** Dónde está algo en el Synthi, en sus puntos (no en los de la pantalla). */
  const sitio = (n) => {
    const { scale, offsetX, offsetY } = window.__synthViewTransform, cosas = queEs(n);
    if (!cosas.length) throw new Error('no encuentro ' + n);
    const c = junta(cosas.map(enPantalla));
    return { x: (c.x - offsetX) / scale, y: (c.y - offsetY) / scale, w: c.w / scale, h: c.h / scale };
  };
  const curva = (t) => t * t * t * (t * (6 * t - 15) + 10);
  const DERIVA = { acerca: [0, 0, 0.022], aleja: [0, 0, -0.018], izquierda: [-0.016, 0, 0.006], derecha: [0.016, 0, 0.006], arriba: [0, -0.02, 0.006], abajo: [0, 0.02, 0.006], quieta: [0, 0, 0] };
  const C = window.C = { sitio, mandos, planos: [], ahora: () => performance.now() };
  /** Mide todos los planos (hasta 6 aumentos, lo que da la vista): los que van en perspectiva (`plano: 0`), en perspectiva; los demás, con el Synthi plano. */
  C.medir = async () => {
    const bases = [];
    for (const plano of [0, 1]) {
      cam.plano(plano); await S.espera(600);
      const m = cam.medidas();
      planos.forEach((p, k) => {
        const todo = p.mira[0] === 'todo';
        if ((todo ? 0 : p.plano ?? 1) !== plano) return;
        if (todo) {
          const a = m.abrir;
          bases[k] = { s: a.scale / p.aire, x: (m.w / 2 - a.offsetX) / a.scale, y: (m.h / 2 - a.offsetY) / a.scale, cx: m.w / 2, cy: m.h * (p.alto ?? 0.5), plano };
        } else {
          const c = junta(p.mira.map(sitio)), alto = m.h * abajo;
          bases[k] = { s: Math.min(6, m.w / (c.w * p.aire), alto / (c.h * p.aire)), x: c.x + c.w / 2, y: c.y + c.h / 2, cx: m.w * (0.5 + (p.dx ?? 0)), cy: alto / 2 + m.h * (0.02 + (p.dy ?? 0)), plano };
        }
      });
    }
    C.planos = planos.map((p, k) => ({ ...p, base: bases[k] }));
    return C.planos.map(p => [p.b, +p.base.s.toFixed(2)]);
  };
  /** La vista de un plano `seg` segundos después de llegar. */
  const vista = (p, seg) => {
    const { base: v } = p, [dx, dy, z] = DERIVA[p.deriva ?? 'quieta'], ritmo = p.ritmo ?? 1;
    const s = v.s * Math.exp(z * ritmo * seg), w = innerWidth;
    return { scale: s, offsetX: v.cx - (v.x + dx * ritmo * seg * w / v.s) * s, offsetY: v.cy - (v.y + dy * ritmo * seg * w / v.s) * s };
  };
  /** Qué parte del instrumento entero se ve en cada plano: [x, y, ancho, alto], de 0 a 1 en la imagen del entero; null, si es el entero. */
  C.zonas = async () => {
    const todo = C.planos.findIndex(p => p.mira[0] === 'todo'), W = innerWidth, H = innerHeight, casa = C.planos[todo].base;
    const puntos = []; for (const n of [1, 2, 3, 4, 5, 6, 'output']) for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) puntos.push({ panel: 'panel-' + n, caja: { x: i * 19 - 1, y: j * 19 - 1, w: 2, h: 2 } });
    const donde = () => puntos.map(p => { const c = enPantalla(p); return [c.x + c.w / 2, c.y + c.h / 2]; });
    await C.ir(todo, 0); await S.espera(300); const lejos = donde(), zonas = [];
    for (const [k, p] of C.planos.entries()) {
      if (p.mira[0] === 'todo') { zonas.push(null); continue; }
      let x0, y0, x1, y1;
      if (p.base.plano === 0) {   // en perspectiva, como el entero: es la misma imagen, más grande
        const v = p.base, f = (x, y) => [casa.cx + ((x - v.cx) / v.s + v.x - casa.x) * casa.s, casa.cy + ((y - v.cy) / v.s + v.y - casa.y) * casa.s];
        [[x0, y0], [x1, y1]] = [f(0, 0), f(W, H)];
      } else {
        await C.ir(k, 0); await S.espera(300);
        const cerca = donde(), ve = lejos.filter((_, i) => { const [x, y] = cerca[i]; return x >= 0 && x <= W && y >= 0 && y <= H; });
        [x0, y0, x1, y1] = [Math.min(...ve.map(q => q[0])), Math.min(...ve.map(q => q[1])), Math.max(...ve.map(q => q[0])), Math.max(...ve.map(q => q[1]))];
      }
      zonas.push([x0 / W, y0 / H, (x1 - x0) / W, (y1 - y0) / H].map(x => +x.toFixed(4)));
    }
    await C.ir(0, 0);   // si no, la película empezaría con el Synthi plano, como en el último que se ha mirado
    return zonas;
  };
  /** De una vista a otra en línea recta: el tamaño cambia en proporción, siempre igual de deprisa, y el sitio con él, como si se ampliara desde un punto fijo. */
  const recto = (a, b, x) => {
    const e = curva(x), s = a.scale * (b.scale / a.scale) ** e, u = Math.abs(b.scale / a.scale - 1) < 1e-3 ? e : (s - a.scale) / (b.scale - a.scale);
    return { scale: s, offsetX: a.offsetX + (b.offsetX - a.offsetX) * u, offsetY: a.offsetY + (b.offsetY - a.offsetY) * u };
  };
  let va = -1;
  /** Pone la cámara donde toca en el segundo `t`. `C.t0` da el segundo de cada plano. */
  C.en = (t) => {
    let k = 0; while (k + 1 < C.planos.length && t >= C.planos[k + 1].t - C.planos[k + 1].viaje) k++;
    const p = C.planos[k], q = C.planos[k - 1];
    C.plano = p;
    if (k !== va) { va = k; if (q) cam.aplanar(p.base.plano, p.viaje * 1000, curva); }
    const x = q && p.viaje ? Math.min(1, (t - (p.t - p.viaje)) / p.viaje) : 1;
    const b = vista(p, t - p.t);
    C.esquina = p.mira[0] !== 'todo' || x < 1 && q.mira[0] !== 'todo';
    cam.poner(x < 1 ? (directo ? recto : cam.en)(vista(q, t - q.t), b, x) : b, x);
    return k;
  };
  /** Para mirar: un plano parado. */
  C.ir = async (k, seg = 0.5) => { const p = C.plano = C.planos[k]; cam.plano(p.base.plano); cam.va = null; cam.poner(vista(p, seg), 1); await S.espera(50); cam.poner(vista(p, seg), 1); };

  // ── Rótulos y luces ───────────────────────────────────────────────────────
  const capa = document.createElement('div'); capa.id = 'capa-video'; document.body.append(capa);
  const vivos = new Map();
  const num = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const luz = (clase) => { const d = document.createElement('div'); d.className = 'luz ' + clase; capa.append(d); return d; };
  const texto = (html) => { const d = document.createElement('div'); d.className = 'dicho'; d.innerHTML = `<div>${html}</div>`; capa.append(d); return d; };
  const SVG = 'http://www.w3.org/2000/svg';
  /** El dibujo de ahora, en el rótulo: las piezas son siempre las mismas, y solo se toca lo que cambia. */
  const dibujar = (v) => {
    const { clase, ancho, alto, piezas } = v.m.knob.getDibujo();
    if (!v.svg) { v.svg = document.createElementNS(SVG, 'svg'); v.svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`); v.piezas = piezas.map(([e]) => v.svg.appendChild(document.createElementNS(SVG, e))); v.dicho.append(v.svg); v.mide = true; }
    const pon = (el, a, x) => { if (el.getAttribute(a) !== String(x)) el.setAttribute(a, x); };
    pon(v.svg, 'class', `rotulo-dibujo rotulo-dibujo--${clase}`);
    piezas.forEach(([, suya, atributos, letra], i) => { const el = v.piezas[i]; pon(el, 'class', suya); for (const a in atributos) pon(el, a, atributos[a]); if (el.textContent !== (letra ?? '')) el.textContent = letra ?? ''; });
  };
  const lineasDe = (nombre, m, conInfo = true) => {
    const canal = /^salida\/(\d+)\/level/.exec(nombre);
    if (canal) return `<b>Canal ${canal[1]}</b><i>${num(m.leer())}</i>`;
    const l = m.knob?._lineas?.(); if (!l) return '';
    const [, quien, cuanto] = /^(.*?):?\s*(-?[\d.,]+)?$/.exec(String(l.principal ?? '')) ?? [];
    return `<b>${quien ?? ''}</b>${cuanto ? `<i>${cuanto.replace('.', ',')}</i>` : ''}${l.info && conInfo ? `<u>${l.info}</u>` : ''}`;
  };
  C.lineasDe = lineasDe;
  const rutaDe = (pin) => { const c = celdaDe(pin), tt = getSharedTooltip(); return tt._getTooltipText(c.r, c.c, tt._getMapsForTable(matriz(pin[0]).table))?.text ?? ''; };
  C.rutaDe = rutaDe;
  /** Un gesto: se enciende lo que se toca y sale lo que marca. */
  C.gesto = (s) => {
    const ahora = C.ahora();
    if (s.que === 'nota') {
      const id = s.lado + s.n; vivos.get(id)?.fuera();
      const l = luz('tecla');
      vivos.set(id, { que: deTeclas(s.lado, s.n), l, tecla: true, hasta: ahora + Math.max(120, s.d * 60000 / 165), fuera() { l.remove(); vivos.delete(id); } });
    } else if (s.que === 'pin' || s.que === 'quita') {
      const id = s.pin.join(':');
      vivos.get(id)?.fuera(); 
      for (const v of vivos.values()) if (v.pin) v.dicho?.remove();
      const l = luz(s.que), d = texto(`<b>${rutaDe(s.pin)}</b>`); d.classList.add('pin');
      vivos.set(id, { que: dePin(s.pin), l, dicho: d, pin: true, desde: ahora, hasta: ahora + 1100, fuera() { l.remove(); d.remove(); vivos.delete(id); } });
    } else if (s.que === 'mando') {
      if (s.mando.endsWith('clockRate')) return;
      const m = mandos.get(s.mando), el = m.el() ?? null; if (!el) return;
      vivos.get(s.mando)?.fuera();
      const palanca = typeof s.a === 'boolean';
      // En la mezcla manda el plano en que nace el rótulo, y así se queda hasta que se va
      const conDibujo = rotulos !== 'valor' && !!m.knob?.getDibujo && (rotulos === 'dibujo' || !!C.plano?.dibujo && s.mando.startsWith(C.plano.dibujo + '/')), conInfo = rotulos !== 'mezcla' || conDibujo;
      const l = luz(palanca ? 'pin' : 'mando'), d = palanca ? null : texto(lineasDe(s.mando, m, conInfo));
      vivos.set(s.mando, { que: deElemento(el), l, dicho: d, m, nombre: s.mando, desde: ahora, conDibujo, conInfo, hasta: ahora + (s.dura ? s.dura * 60000 / 165 + 700 : 900), fuera() { l.remove(); d?.remove(); vivos.delete(s.mando); } });
    }
  };
  // Dónde cabe un rótulo: encima, a un lado o debajo de lo suyo, sin pisar a otro ni taparle a nadie lo que se está tocando
  const LADOS = ['arriba', 'derecha', 'izquierda', 'abajo'];
  const seTocan = (a, b, m = 8) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
  const alLado = (v, lado) => {
    const { x, y, w, h } = v.aro, { w: an, h: al } = v.talla, mx = x + w / 2, my = y + h / 2, W = innerWidth;
    const entre = (n, a, b) => Math.max(a, Math.min(b, n));
    const c = { w: an, h: al, x: entre(mx - an / 2, 24, W - 24 - an), y: entre(my - al / 2, 24, tope - al) };
    if (lado === 'arriba') c.y = Math.min(y - al - 14, tope - al); else if (lado === 'abajo') c.y = y + h + 14; else if (lado === 'derecha') c.x = x + w + 16; else c.x = x - an - 16;
    return c.x >= 20 && c.x + an <= W - 20 && c.y >= 16 && c.y + al <= tope && !seTocan(c, v.aro, 2) ? c : null;
  };
  /** Los coloca del más viejo al más nuevo; cada uno, si puede, donde estaba. Devuelve null si alguno no cabe. */
  const colocar = (lista, aros) => {
    const puestos = new Map();
    for (const v of lista) {
      const sitio = [...new Set([v.lado, ...LADOS])].filter(Boolean).map(lado => ({ lado, c: alLado(v, lado) }))
        .find(({ c }) => c && ![...puestos.values()].some(o => seTocan(c, o.c)) && !aros.some(a => a !== v.aro && seTocan(c, a, 0)) && !(reserva && (C.esquina ?? C.plano?.mira[0] !== 'todo') && seTocan(c, reserva)));
      if (!sitio) return null;
      puestos.set(v, sitio);
    }
    return puestos;
  };
  const LEJOS = 34, MINIMO_MS = 900;
  let deLejos = null;
  /** En cada fotograma: las luces y los rótulos, con lo suyo. Solo se ven si se ve lo que se toca. */
  C.seguir = () => {
    const ahora = C.ahora(), W = innerWidth; let dichos = [];
    for (const v of [...vivos.values()]) {
      if (ahora > v.hasta) { v.l.classList.add('fuera'); v.dicho?.classList.add('fuera'); if (ahora > v.hasta + 250) { v.fuera(); continue; } }
      const r = enPantalla(v.que), x = r.x + r.w / 2, y = r.y + r.h / 2;
      v.seVe = x > 0 && x < W && y > 0 && y < innerHeight && r.w > (v.pin ? 5 : v.tecla ? 3 : 14);
      v.l.style.display = v.seVe ? '' : 'none';
      if (!v.seVe) continue;
      if (v.tecla) { v.l.style.cssText += `;width:${r.w}px;height:${r.h}px;transform:translate(${r.x}px,${r.y}px)`; continue; }
      const canal = v.nombre?.startsWith('salida');
      const R = Math.max(26, Math.max(r.w, canal ? 0 : r.h) * (v.pin ? 2.2 : 1.25)), alto = canal ? Math.max(R, r.h * 1.1) : R;
      v.aro = { x: x - R / 2, y: y - alto / 2, w: R, h: alto };
      v.l.style.cssText += `;width:${R}px;height:${alto}px;transform:translate(${v.aro.x}px,${v.aro.y}px)`;
      v.lejos = !v.pin && (C.plano?.uno || !canal && r.w < LEJOS);
      if (v.dicho?.isConnected && !v.callado) dichos.push(v);
    }
    // De lejos, o si el plano lo pide (`uno`), uno solo y sin dibujo: el último, y el que está se queda lo bastante para leerlo
    const lejanos = dichos.filter(v => v.lejos), queda = (v) => v.hasta - ahora;
    if (!lejanos.includes(deLejos) || ahora - deLejos.salio > MINIMO_MS) {
      const nuevo = lejanos.filter(v => v === deLejos || queda(v) > MINIMO_MS * 0.6).at(-1) ?? null;
      if (nuevo !== deLejos) { deLejos = nuevo; if (nuevo) nuevo.salio = ahora; }
    }
    dichos = dichos.filter(v => !v.lejos || v === deLejos);
    // El dibujo es el del módulo: si se mueven dos mandos suyos, va en el último
    const modulo = (v) => v.nombre.replace(/\/[^/]*$/, ''), ultimo = new Map();
    for (const v of dichos) if (v.conDibujo) ultimo.set(modulo(v), v);
    for (const v of dichos) {
      const dibujado = !!v.conDibujo && !v.sin && !v.lejos && ultimo.get(modulo(v)) === v;
      if (dibujado) dibujar(v); else if (v.svg) { v.svg.remove(); v.svg = null; v.mide = true; }
      v.dicho.classList.toggle('dibujado', dibujado);
      if (v.m) { const h = lineasDe(v.nombre, v.m, v.conInfo); if (h !== v.h) { v.dicho.firstChild.innerHTML = v.h = h; v.mide = true; } }
      v.dicho.style.display = '';
      if (v.mide !== false) { const w = v.dicho.offsetWidth, h = v.dicho.offsetHeight; v.talla = { w: h === v.talla?.h ? Math.max(w, v.talla.w) : w, h }; v.mide = false; }
    }
    // Si no caben todos: primero se calla el que comparte módulo con uno dibujado; luego se quita el dibujo del más viejo; sin dibujos ya, se calla el más viejo
    const aros = dichos.map(v => v.aro);
    let puestos;
    while (!(puestos = colocar(dichos, aros)) && dichos.length) {
      const con = dichos.find(v => v.svg), sobra = dichos.findIndex(v => v.m && !v.svg && dichos.some(o => o.svg && modulo(o) === modulo(v)));
      if (sobra >= 0) dichos.splice(sobra, 1);
      else if (con) { con.sin = true; con.svg.remove(); con.svg = null; con.dicho.classList.remove('dibujado'); con.talla = { w: con.dicho.offsetWidth, h: con.dicho.offsetHeight }; }
      else dichos.shift().callado = true;
    }
    for (const v of vivos.values()) {
      if (!v.dicho) continue;
      const p = puestos?.get(v);
      if (!p) { v.dicho.style.display = 'none'; continue; }
      v.lado = p.lado;
      v.caja = { ...p.c };
      v.dicho.style.transform = `translate(${v.caja.x}px,${v.caja.y}px)`;
    }
    C.puestos = [...puestos?.keys() ?? []];
  };
}, { planos, abajo, tope, rotulos, reserva, directo });

/** Lo que no ha de salir en la película, y cómo se ven los rótulos y las luces. */
export const ESTILO = `   /* la capa se queda con el ratón: si no, al pasarle los módulos por debajo se iluminan solos */
  * { cursor: none !important; }
  #capa-video { position: fixed; inset: 0; z-index: 99999; overflow: hidden; }
  #capa-video .luz { position: absolute; left: 0; top: 0; border-radius: 999px; box-sizing: border-box; border: 4px solid #ffc94d; box-shadow: 0 0 22px 5px #ffb52099, inset 0 0 14px 2px #ffb52066; transition: opacity .22s; }
  #capa-video .luz.quita { border-color: #ff7a5c; box-shadow: 0 0 22px 5px #ff5c3c88; }
  #capa-video .luz.tecla { border: 0; border-radius: 0 0 5px 5px; background: linear-gradient(#ffb52000 25%, #ffb520a0); box-shadow: 0 6px 20px 2px #ffb52077; transition: opacity .06s; }
  #capa-video .fuera { opacity: 0; }
  #capa-video .dicho { position: absolute; left: 0; top: 0; padding: 10px 20px 11px; border-radius: 14px; background: #14110ee6; color: #fff; font: 600 33px/1.15 'Inter', 'Noto Sans', system-ui, sans-serif; white-space: nowrap; box-shadow: 0 6px 24px #0009; transition: opacity .22s; text-align: center; }
  #capa-video .dicho i { font-style: normal; font-size: 48px; font-weight: 700; color: #ffc94d; margin-left: 16px; font-variant-numeric: tabular-nums; vertical-align: -3px; }
  #capa-video .dicho u { display: block; text-decoration: none; font-size: 25px; font-weight: 500; color: #ddd3c4; font-variant-numeric: tabular-nums; margin-top: 2px; }
  #capa-video .dicho.pin { font-size: 28px; }
  #capa-video .dicho.dibujado { padding: 14px 22px 16px; }
  #capa-video .rotulo-dibujo { width: 500px; margin: 12px auto 0; }
  #capa-video .rotulo-dibujo .cifra { font-size: 10px; fill: #fffc; }
  #capa-video .rotulo-dibujo .cifra--marca, #capa-video .rotulo-dibujo .cifra--realce { font-size: 12.5px; }
  #capa-video .rotulo-dibujo .cifra--marca { fill: #ffeb3b; }
  #capa-video .rotulo-dibujo .cifra--realce { fill: #ff9d5c; }
  .matriz-cabeceras__boton, .minimapa, .mobile-quickbar, .knob-tooltip, .matrix-tooltip { display: none !important; }
`;
