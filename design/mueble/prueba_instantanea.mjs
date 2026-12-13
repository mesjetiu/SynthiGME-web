// Prototipo: instantánea de un panel vivo con SVG + foreignObject, en Chromium y Firefox.
import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const WEB = path.resolve('src');
const SAL = path.resolve(process.argv[2] || 'test-results/instantanea');
await mkdir(SAL, { recursive: true });
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.webmanifest':'application/manifest+json'};
const srv = createServer(async (q, r) => { const u = decodeURIComponent(new URL(q.url,'http://x').pathname); const f = path.join(WEB, u==='/'?'index.html':u); try { const b = await readFile(f); r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); r.end(b);} catch { r.writeHead(404).end(); } });
await new Promise(r => srv.listen(0,'127.0.0.1',r));

async function instantanea(ids) {
  const cache = new Map();
  const aDataUrl = async (url) => {
    const abs = new URL(url, location.href).href;
    if (!cache.has(abs)) cache.set(abs, fetch(abs).then(r => r.blob()).then(b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); })));
    return cache.get(abs);
  };
  const cssUrl = new URL('./assets/css/main.css', location.href).href;
  let css = await (await fetch(cssUrl)).text();
  const urls = [...new Set([...css.matchAll(/url\((['"]?)(?!data:)([^'")]+)\1\)/g)].map(m => m[2]))];
  for (const u of urls) css = css.split(u).join(await aDataUrl(new URL(u, cssUrl).href));
  const res = {};
  for (const id of ids) {
    const t0 = performance.now();
    const panel = document.getElementById(id);
    const w = panel.offsetWidth, h = panel.offsetHeight;
    const clon = panel.cloneNode(true);
    clon.style.transform = 'none'; clon.style.position = 'relative'; clon.style.left = '0'; clon.style.top = '0'; clon.style.margin = '0';
    const imgs = clon.querySelectorAll('img');
    await Promise.all([...imgs].map(async im => { const s = im.getAttribute('src'); if (s && !s.startsWith('data:')) im.setAttribute('src', await aDataUrl(s)); }));
    const t1 = performance.now();
    const envoltorio = document.createElement('div');
    envoltorio.className = document.body.className;
    envoltorio.appendChild(clon);
    const xhtml = new XMLSerializer().serializeToString(envoltorio);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>${css.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</style>${xhtml}</div></foreignObject></svg>`;
    const t2 = performance.now();
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await img.decode();
    const t3 = performance.now();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0);
    const t4 = performance.now();
    c.id = 'inst-' + id; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#000';
    document.body.appendChild(c);
    const data = 'ok';
    res[id] = { kb: Math.round(svg.length / 1024), clonar: Math.round(t1 - t0), serializar: Math.round(t2 - t1), decodificar: Math.round(t3 - t2), pintar: Math.round(t4 - t3), data };
  }
  return res;
}

for (const [nombre, tipo, exe] of [['chromium', chromium, '/usr/bin/chromium'], ...(process.env.SOLO_CHROMIUM ? [] : [['firefox', firefox, undefined]])]) {
  const b = await tipo.launch(exe ? { executablePath: exe } : {});
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.waitForTimeout(7000);
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    const r = await p.evaluate(instantanea, ['panel-output', 'panel-5', 'panel-6']);
    for (const [id, v] of Object.entries(r)) {
      const { data, ...t } = v;
      console.log(nombre, vuelta, id, JSON.stringify(t));
      await p.evaluate((id) => document.querySelectorAll('canvas[id^=inst-]').forEach(c => { c.style.display = c.id === 'inst-' + id ? '' : 'none'; }), id);
      if (vuelta === 1) await p.locator('#inst-' + id).last().screenshot({ path: path.join(SAL, `${nombre}-${id}.png`) });
      await p.evaluate((id) => document.querySelectorAll('#inst-' + id).forEach(c => c.remove()), id);

    }
  }
  await b.close();
}
srv.close();
