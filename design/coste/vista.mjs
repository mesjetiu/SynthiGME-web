// Mover la vista de la página con dos dedos de verdad, por el depurador: para android.mjs y para la prueba del motor en C++ (motor/android/medir.mjs).
const espera = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * Pellizcos y arrastres seguidos durante esos segundos, con dos dedos puestos por el depurador (los de `synthesizePinchGesture` no siempre acercan).
 * `sitio`, el centro de los gestos, si no es el de la ventana. `anchos`, lo que mide el panel 5 al acabar cada gesto: si no cambia, no se ha acercado nada.
 */
export async function moverLaVista(p, segundos, sitio) {
  const [w, h] = await p.evaluar(() => [innerWidth, innerHeight]), [x, y] = sitio ?? [Math.round(w / 2), Math.round(h / 2)], fin = Date.now() + 1000 * segundos;
  const toque = (type, ...puntos) => p.pag('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([a, b], id) => ({ x: a, y: b, id, radiusX: 8, radiusY: 8, force: 1 })) });
  // Sin esperar a que conteste cada uno: que la conexión no marque el compás
  const gesto = async (puntos, ms = 500) => {
    const van = [toque('touchStart', ...puntos(0))], n = Math.round(ms / 16);
    for (let i = 1; i <= n; i++) { await espera(16); van.push(toque('touchMove', ...puntos(i / n))); }
    van.push(toque('touchEnd')); await Promise.all(van);
  };
  const pellizco = (de, a) => gesto((k) => { const d = de * (a / de) ** k; return [[x - d * 0.6, y - d * 0.8], [x + d * 0.6, y + d * 0.8]]; });
  const arrastre = (d) => gesto((k) => [[x + d * k, y + d * k / 2]], 350);
  await p.evaluar(() => {
    window.__cuando = []; const s = window._synthApp?.engine?.audioCtx?.playbackStats ?? { underrunEvents: 0, underrunDuration: 0 }, t0 = performance.now(); let h = s.underrunEvents, d = s.underrunDuration;
    clearInterval(window.__mirando); window.__mirando = setInterval(() => { if (s.underrunEvents !== h) window.__cuando.push([Math.round(performance.now() - t0), Math.round(1000 * (s.underrunDuration - d)), window.__gesto]); h = s.underrunEvents; d = s.underrunDuration; }, 50);
  });
  let gestos = 0; const escalas = [];
  const mira = async () => escalas.push(await p.evaluar(() => +document.getElementById('panel-5').getBoundingClientRect().width.toFixed(0)));
  const VUELTA = { 'acercar ×3': () => pellizco(40, 120), 'arrastre a': () => arrastre(-110), 'acercar ×2': () => pellizco(50, 100), 'arrastre b': () => arrastre(110), 'alejar ×3': () => pellizco(120, 40), 'arrastre c': () => arrastre(-110), 'alejar ×2': () => pellizco(100, 50), 'arrastre d': () => arrastre(110) };
  while (Date.now() < fin) for (const [cual, g] of Object.entries(VUELTA)) { if (Date.now() > fin) break; await p.evaluar((q) => { window.__gesto = q; }, [cual]); await g(); await espera(150); gestos++; await mira(); }
  return { gestos, cuando: await p.evaluar(() => { clearInterval(window.__mirando); return window.__cuando; }), anchos: [Math.min(...escalas), Math.max(...escalas)] };
}
