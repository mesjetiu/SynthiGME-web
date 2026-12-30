// Las imágenes del README, sacadas de la web compilada: node design/portada/capturas.mjs [general|tutorial]
// Van a design/portada/. Con el navegador callado y sin tarjeta.
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir } from '../tutoriales/servir.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const FUERA = '.confirm-dialog-overlay,.mobile-quickbar,#mobileQuickbar,.floating-mute-btn,.toast,.minimapa{display:none!important}';
const TARJETA = '.invitacion{display:none!important}';

const TOMAS = {
  // El mueble entero, con un sonido de ejemplo sonando
  general: { busqueda: '?sonido=ritmo', sonido: 'ritmo', css: FUERA + TARJETA },
  // Un tutorial, por su primer paso
  tutorial: { busqueda: '?tutorial=primer-sonido', css: FUERA },
};

const pedidas = process.argv.slice(2);
for (const [nombre, toma] of Object.entries(TOMAS)) {
  if (pedidas.length && !pedidas.includes(nombre)) continue;
  const { page, espera, cerrar } = await abrir({ web: '../../docs', ancho: 1440, alto: 900, dpr: 2, busqueda: toma.busqueda });
  await espera(3000);
  if (toma.sonido) {
    await page.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })), toma.sonido);
    await espera(3000);
  } else {
    await page.getByRole('button', { name: 'Empezar', exact: true }).click();
    await espera(4000);
  }
  await page.addStyleTag({ content: toma.css });
  await espera(500);
  await page.screenshot({ path: `${AQUI}/${nombre}.jpg`, type: 'jpeg', quality: 80 });
  console.log(nombre, 'hecha');
  await cerrar();
}
