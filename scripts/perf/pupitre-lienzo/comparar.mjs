// Lienzo del pupitre contra el panel vivo. Deja en OUT: <id>.lienzo.png y <id>.vivo.png
import { abrir } from './abrir.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../test-results/pupitre-lienzo');
await mkdir(OUT, { recursive: true });
const { page, cerrar } = await abrir({ vista: 'mueble' });
await page.waitForTimeout(1500);
const datos = await page.evaluate(async () => {
  const { getLienzoPupitre } = await import('./assets/js/ui/muebleView.js');
  const { geometriaLienzo } = await import('./assets/js/ui/pupitreCanvas.js');
  const l = getLienzoPupitre();
  const t0 = performance.now(); l.pintarAhora(); const ms = performance.now() - t0;
  await new Promise(r => setTimeout(r, 800)); l.pintarAhora();
  const g = geometriaLienzo();
  const out = { ms, est: { ...l.estadisticas }, clase: document.body.className, paneles: {} };
  for (const [id, h] of Object.entries(g.huecos)) {
    const c = document.createElement('canvas');
    c.width = Math.round(h.ancho * g.r); c.height = Math.round(h.alto * g.r);
    c.getContext('2d').drawImage(l.canvas, h.x * g.r, h.y * g.r, h.ancho * g.r, h.alto * g.r, 0, 0, c.width, c.height);
    out.paneles[id] = c.toDataURL('image/png');
  }
  const t1 = performance.now(); for (let i = 0; i < 5; i++) l.pintarAhora(); out.msRepintar = (performance.now() - t1) / 5;
  return out;
});
console.log('pintada', datos.ms.toFixed(1), 'ms; repintada', datos.msRepintar.toFixed(1), 'ms', JSON.stringify(datos.est), datos.clase);
for (const [id, url] of Object.entries(datos.paneles)) await writeFile(`${OUT}/${id}.lienzo.png`, Buffer.from(url.split(',')[1], 'base64'));
// Toda la vista del mueble, como se ve
await page.screenshot({ path: `${OUT}/mueble.png` });
// Los vivos, de frente: vista plana
await page.evaluate(() => { localStorage.setItem('synthigme-vista-general', 'plana'); document.dispatchEvent(new CustomEvent('synth:vistaChange', { detail: { vista: 'plana' } })); });
await page.waitForTimeout(1000);
await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });
for (const id of Object.keys(datos.paneles)) {
  const pos = await page.evaluate((id) => {
    const inner = document.getElementById('viewportInner');
    inner.style.transform = 'none';
    const p = document.getElementById(id);
    const r = p.getBoundingClientRect();
    inner.style.transformOrigin = '0 0';
    inner.style.transform = `translate(${-r.left}px, ${-r.top}px)`;
    const r2 = p.getBoundingClientRect();
    return { x: r2.left, y: r2.top, w: p.offsetWidth, h: p.offsetHeight };
  }, id);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${id}.vivo.png`, clip: { x: pos.x, y: pos.y, width: pos.w, height: pos.h } });
}
await cerrar();
