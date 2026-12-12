// Capturas de los siete paneles de la web, para la maqueta del mueble
// (design/mueble/maqueta/img/). Estudio: module_research/mueble/estudio.md
//
// Uso: servir docs/ (p. ej. `python3 -m http.server 8765` dentro de docs/) y
//   node design/mueble/capturar_paneles.js [url] [carpeta]
// Si Playwright no encuentra su navegador, CHROMIUM=/ruta/al/chrome.
const { chromium } = require('playwright');

(async () => {
  const url = process.argv[2] || 'http://localhost:8765/';
  const dir = process.argv[3] || `${__dirname}/maqueta/img`;
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const p = await b.newPage({ viewport: { width: 3400, height: 1700 }, deviceScaleFactor: 2 });
  await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(5000);
  const no = p.getByText('No, gracias');            // aviso de reportes anónimos
  if (await no.count()) await no.first().click();
  await p.waitForTimeout(1000);
  const ids = await p.$$eval('#viewportInner > .panel', els => els.map(e => e.id));
  await p.evaluate(() => { document.getElementById('viewportInner').style.transform = 'none'; });
  await p.waitForTimeout(800);
  for (const id of ids) await p.locator('#' + id).screenshot({ path: `${dir}/${id}.png` });
  await b.close();
  console.log(`${ids.length} paneles en ${dir} (pasarlos a .webp para la maqueta)`);
})();
