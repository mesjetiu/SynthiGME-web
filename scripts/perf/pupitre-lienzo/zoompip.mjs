import { abrir } from './abrir.mjs';
const { page, cerrar } = await abrir();
for (const ronda of [1, 2]) {
const r = await page.evaluate(async () => {
  const { getLienzoPupitre } = await import('./assets/js/ui/muebleView.js');
  const l = getLienzoPupitre();
  let mo = 0;
  const obs = new MutationObserver(rs => { mo += rs.length; });
  obs.observe(document.getElementById('panel-5'), { subtree: true, attributes: true, childList: true });
  window.__synthPipDebug.open('panel-5');
  await window.__synthPerf.wait(800);
  const a = l.estadisticas.pintadas;
  const res = await window.__synthPerf.runPipViewportWheelScenario({ panelId: 'panel-5', name: 'z', mode: 'zoom', steps: 80, deltaX: 0, deltaY: -120, intervalMs: 10 });
  const out = { fps: res?.fps ?? res, pintadas: l.estadisticas.pintadas - a, mutaciones: mo, clase: document.body.classList.contains('pupitre-en-lienzo') };
  obs.disconnect();
  window.__synthPipDebug.closeAll?.();
  return out;
});
console.log(ronda, JSON.stringify(r).slice(0, 300));
await page.waitForTimeout(1500);
}
await cerrar();
