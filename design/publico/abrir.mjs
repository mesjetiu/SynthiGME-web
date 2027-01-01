// Abre el Synthi entero a 1920×1080, como en la pantalla del concierto.
import * as playwright from 'playwright';

export const dormir = (ms) => new Promise(r => setTimeout(r, ms));
export async function abrir({ web = process.env.WEB, brillo, navegador: cual = 'chromium', encendido = false, vista, sinLuz = false } = {}) {
  const navegador = await playwright[cual].launch(process.env.WEBKIT && cual === 'webkit' ? { executablePath: process.env.WEBKIT } : {});
  const p = await navegador.newPage({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  // El mismo programa, sin la luz
  if (sinLuz) await p.route('**/ui/luzEscenario.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const iniciarLuzEscenario = () => {};' }));
  p.on('pageerror', e => console.log('ERROR', e.message));
  const guardado = { 'invitacion-vista': 'true', 'telemetry-enabled': 'false', language: 'es', ...(encendido ? { 'encender-al-abrir': 'true' } : {}), ...(vista ? { 'vista-general': vista } : {}), ...(brillo ? { 'glow-preset': brillo } : {}) };
  await p.addInitScript((g) => { for (const k in g) localStorage.setItem(`synthigme-${k}`, g[k]); }, guardado);
  await p.goto(`${web}index.html`, { waitUntil: 'load' });
  await p.waitForFunction(() => window._synthApp?.sesiones, null, { timeout: 120000 });
  if (encendido) await p.mouse.click(5, 1075);
  await dormir(12000);
  return { navegador, p };
}
