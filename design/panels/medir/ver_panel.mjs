// Recorte de paneles de verdad (fondo y controles, clonados): node ver2.mjs salida.png esc panel x y w h [...]
import { abrir } from '../../tutoriales/servir.mjs';
const [, , salida, esc, ...z] = process.argv; const zonas = []; for (let i = 0; i < z.length; i += 5) zonas.push([z[i], ...z.slice(i + 1, i + 5).map(Number)]);
const { page, espera, cerrar } = await abrir({ ancho: 1500, alto: 1000, dpr: 1, ...(process.env.WEB && { web: process.env.WEB }) });
await espera(2000);
const tam = await page.evaluate(([zonas, esc]) => {
  const d = document.createElement('div'); d.id = 'medida'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;overflow:hidden';
  let x = 0, alto = 0;
  for (const [id, zx, zy, w, h] of zonas) {
    const p = document.getElementById(id), svg = p.querySelector('.panel-inline-bg svg'), k = p.offsetWidth ? svg.getBoundingClientRect().width / 760 / (p.getBoundingClientRect().width / p.offsetWidth) : 1;
    const o = [(svg.getBoundingClientRect().left - p.getBoundingClientRect().left) / (p.getBoundingClientRect().width / p.offsetWidth), (svg.getBoundingClientRect().top - p.getBoundingClientRect().top) / (p.getBoundingClientRect().height / p.offsetHeight)];
    const v = document.createElement('div'); v.style.cssText = `position:absolute;left:${x}px;top:0;width:${w * esc}px;height:${h * esc}px;overflow:hidden`;
    const c = p.cloneNode(true); c.style.position = 'absolute'; c.style.width = p.offsetWidth + 'px'; c.style.height = p.offsetHeight + 'px'; c.style.margin = 0; c.style.opacity = 1; c.style.visibility = 'visible';
    const s = esc / k; c.style.transformOrigin = '0 0'; c.style.left = 0; c.style.top = 0; c.style.transform = `translate(${-zx * esc - o[0] * s}px,${-zy * esc - o[1] * s}px) scale(${s})`;
    v.append(c); d.append(v); x += w * esc + 6; alto = Math.max(alto, h * esc);
    const r = [...p.querySelectorAll('input')]; [...c.querySelectorAll('input')].forEach((e, i) => { e.value = r[i].value; });
  }
  document.body.append(d); return [x, alto];
}, [zonas, Number(esc)]);
await espera(1200);
await page.screenshot({ path: salida, clip: { x: 0, y: 0, width: Math.min(1500, tam[0]), height: Math.min(1000, tam[1]) } });
await cerrar();
