// Regenera la imagen que sale al compartir el enlace (1200×630). node design/primera-visita/vista_previa.mjs
import { chromium } from 'playwright';
import { servir } from './servidor.mjs';
const s = await servir(process.argv[2] || 'docs'); const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 1200, height: 630 }, locale: 'es-ES' })).newPage();
await p.goto(s.url); await p.waitForFunction(() => !document.getElementById('splash')); await p.waitForTimeout(5000);
await p.addStyleTag({ content: '.confirm-dialog-overlay,.mobile-quickbar,#mobileQuickbar,.floating-mute-btn,.toast{display:none!important}' });
await p.waitForTimeout(500); await p.screenshot({ path: 'src/assets/pwa/vista-previa.jpg', type: 'jpeg', quality: 82 });
await nav.close(); await s.cerrar();
