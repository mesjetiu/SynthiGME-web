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

/** Pone `window.C`: medir, ir a un plano, filmar. */
export const ponerCamara = (page, planos, { abajo = 0.86 } = {}) => page.evaluate(async ({ planos, abajo }) => {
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
  const C = window.C = { sitio, mandos, planos: [] };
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
  let va = -1;
  /** Pone la cámara donde toca en el segundo `t`. `C.t0` da el segundo de cada plano. */
  C.en = (t) => {
    let k = 0; while (k + 1 < C.planos.length && t >= C.planos[k + 1].t - C.planos[k + 1].viaje) k++;
    const p = C.planos[k], q = C.planos[k - 1];
    if (k !== va) { va = k; if (q) cam.aplanar(p.base.plano, p.viaje * 1000, curva); }
    const x = q && p.viaje ? Math.min(1, (t - (p.t - p.viaje)) / p.viaje) : 1;
    const b = vista(p, t - p.t);
    cam.poner(x < 1 ? cam.en(vista(q, t - q.t), b, x) : b, x);
    return k;
  };
  /** Para mirar: un plano parado. */
  C.ir = async (k, seg = 0.5) => { const p = C.planos[k]; cam.plano(p.base.plano); cam.va = null; cam.poner(vista(p, seg), 1); await S.espera(50); cam.poner(vista(p, seg), 1); };

  // ── Rótulos y luces ───────────────────────────────────────────────────────
  const capa = document.createElement('div'); capa.id = 'capa-video'; document.body.append(capa);
  const vivos = new Map();
  const num = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const luz = (clase) => { const d = document.createElement('div'); d.className = 'luz ' + clase; capa.append(d); return d; };
  const texto = (html) => { const d = document.createElement('div'); d.className = 'dicho'; d.innerHTML = html; capa.append(d); return d; };
  const lineasDe = (nombre, m) => {
    const canal = /^salida\/(\d+)\/level/.exec(nombre);
    if (canal) return `<b>Canal ${canal[1]}</b><i>${num(m.leer())}</i>`;
    const l = m.knob?._lineas?.(); if (!l) return '';
    const [, quien, cuanto] = /^(.*?):?\s*(-?[\d.,]+)?$/.exec(String(l.principal ?? '')) ?? [];
    return `<b>${quien ?? ''}</b>${cuanto ? `<i>${cuanto.replace('.', ',')}</i>` : ''}${l.info ? `<u>${l.info}</u>` : ''}`;
  };
  C.lineasDe = lineasDe;
  const rutaDe = (pin) => { const c = celdaDe(pin), tt = getSharedTooltip(); return tt._getTooltipText(c.r, c.c, tt._getMapsForTable(matriz(pin[0]).table))?.text ?? ''; };
  C.rutaDe = rutaDe;
  /** Un gesto: se enciende lo que se toca y sale lo que marca. */
  C.gesto = (s) => {
    const ahora = performance.now();
    if (s.que === 'nota') {
      const id = s.lado + s.n; vivos.get(id)?.fuera();
      const l = luz('tecla');
      vivos.set(id, { que: deTeclas(s.lado, s.n), l, tecla: true, hasta: ahora + Math.max(120, s.d * 60000 / 165), fuera() { l.remove(); vivos.delete(id); } });
    } else if (s.que === 'pin' || s.que === 'quita') {
      const id = s.pin.join(':');
      vivos.get(id)?.fuera(); 
      for (const v of vivos.values()) if (v.pin) v.dicho?.remove();
      const l = luz(s.que), d = texto(`<b>${rutaDe(s.pin)}</b>`); d.classList.add('pin');
      vivos.set(id, { que: dePin(s.pin), l, dicho: d, pin: true, hasta: ahora + 1100, fuera() { l.remove(); d.remove(); vivos.delete(id); } });
    } else if (s.que === 'mando') {
      if (s.mando.endsWith('clockRate')) return;
      const m = mandos.get(s.mando), el = m.el() ?? null; if (!el) return;
      vivos.get(s.mando)?.fuera();
      const palanca = typeof s.a === 'boolean';
      const l = luz(palanca ? 'pin' : 'mando'), d = palanca ? null : texto(lineasDe(s.mando, m));
      vivos.set(s.mando, { que: deElemento(el), l, dicho: d, m, nombre: s.mando, hasta: ahora + (s.dura ? s.dura * 60000 / 165 + 700 : 900), fuera() { l.remove(); d?.remove(); vivos.delete(s.mando); } });
    }
  };
  /** En cada fotograma: las luces y los rótulos, con lo suyo. Solo se ven si se ve lo que se toca. */
  C.seguir = () => {
    const ahora = performance.now(), W = innerWidth, H = innerHeight * abajo, puestos = [];
    for (const v of [...vivos.values()]) {
      if (ahora > v.hasta) { v.l.classList.add('fuera'); v.dicho?.classList.add('fuera'); if (ahora > v.hasta + 250) v.fuera(); }
      const r = enPantalla(v.que), x = r.x + r.w / 2, y = r.y + r.h / 2;
      const se = x > 0 && x < W && y > 0 && y < innerHeight && r.w > (v.pin ? 5 : v.tecla ? 3 : 14);
      v.l.style.display = se ? '' : 'none'; if (v.dicho) v.dicho.style.display = se ? '' : 'none';
      if (!se) continue;
      if (v.tecla) { v.l.style.cssText += `;width:${r.w}px;height:${r.h}px;transform:translate(${r.x}px,${r.y}px)`; continue; }
      const R = Math.max(26, Math.max(r.w, v.nombre?.startsWith('salida') ? 0 : r.h) * (v.pin ? 2.2 : 1.25));
      const alto = v.nombre?.startsWith('salida') ? Math.max(R, r.h * 1.1) : R;
      v.l.style.cssText += `;width:${R}px;height:${alto}px;transform:translate(${x - R / 2}px,${y - alto / 2}px)`;
      if (!v.dicho) continue;
      if (v.m) { const h = lineasDe(v.nombre, v.m); if (h !== v.h) { v.dicho.innerHTML = v.h = h; } }
      v.w ??= v.dicho.offsetWidth; v.a ??= v.dicho.offsetHeight;
      const w = v.w = Math.max(v.w, v.dicho.offsetWidth), a = v.a;
      let [dx, dy] = [Math.min(W - w - 24, Math.max(24, x - w / 2)), y - alto / 2 - a - 14];
      if (dy < 20) { dy = Math.max(20, y - a / 2); dx = x + R / 2 + 14; if (dx + w > W - 24) dx = x - R / 2 - 14 - w; }   // si no cabe encima, al lado: debajo taparía el mando siguiente
      for (const o of puestos) if (dx < o.x + o.w && dx + w > o.x && dy < o.y + o.a && dy + a > o.y) dy = o.y - a - 8 > 10 ? o.y - a - 8 : o.y + o.a + 8;
      puestos.push({ x: dx, y: dy, w, a });
      v.dicho.style.transform = `translate(${dx}px,${dy}px)`;
    }
  };
}, { planos, abajo });

/** Lo que no ha de salir en la película, y cómo se ven los rótulos y las luces. */
export const ESTILO = `   /* la capa se queda con el ratón: si no, al pasarle los módulos por debajo se iluminan solos */
  * { cursor: none !important; }
  #capa-video { position: fixed; inset: 0; z-index: 99999; overflow: hidden; }
  #capa-video .luz { position: absolute; left: 0; top: 0; border-radius: 999px; box-sizing: border-box; border: 4px solid #ffc94d; box-shadow: 0 0 22px 5px #ffb52099, inset 0 0 14px 2px #ffb52066; transition: opacity .22s; }
  #capa-video .luz.quita { border-color: #ff7a5c; box-shadow: 0 0 22px 5px #ff5c3c88; }
  #capa-video .luz.tecla { border: 0; border-radius: 0 0 5px 5px; background: linear-gradient(#ffb52000 25%, #ffb520a0); box-shadow: 0 6px 20px 2px #ffb52077; }
  #capa-video .fuera { opacity: 0; }
  #capa-video .dicho { position: absolute; left: 0; top: 0; padding: 10px 20px 11px; border-radius: 14px; background: #14110ee6; color: #fff; font: 600 30px/1.15 'Inter', 'Noto Sans', system-ui, sans-serif; white-space: nowrap; box-shadow: 0 6px 24px #0009; transition: opacity .22s; text-align: center; }
  #capa-video .dicho i { font-style: normal; font-size: 42px; font-weight: 700; color: #ffc94d; margin-left: 16px; font-variant-numeric: tabular-nums; vertical-align: -3px; }
  #capa-video .dicho u { display: block; text-decoration: none; font-size: 22px; font-weight: 500; color: #ddd3c4; font-variant-numeric: tabular-nums; margin-top: 2px; }
  #capa-video .dicho.pin { font-size: 28px; }
  .matriz-cabeceras__boton, .minimapa, .mobile-quickbar, .knob-tooltip, .matrix-tooltip { display: none !important; }
`;
