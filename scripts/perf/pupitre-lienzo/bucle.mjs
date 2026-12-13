import { abrir } from './abrir.mjs';
const { page, cerrar } = await abrir();
const r = await page.evaluate(async () => {
  const { getLienzoPupitre } = await import('./assets/js/ui/muebleView.js');
  const l = getLienzoPupitre();
  const a = l.estadisticas.pintadas;
  const muts = [];
  const mo = new MutationObserver(rs => { for (const x of rs) if (muts.length < 15) muts.push(x.type + ' ' + (x.attributeName || '') + ' ' + (x.target.className?.baseVal ?? x.target.className ?? x.target.nodeName).toString().slice(0, 50) + ' in ' + x.target.closest?.('.panel')?.id); });
  for (const id of ['panel-5', 'panel-6', 'panel-output']) mo.observe(document.getElementById(id), { subtree: true, attributes: true, childList: true, characterData: true });
  await new Promise(r => setTimeout(r, 3000));
  return { pintadas3s: l.estadisticas.pintadas - a, ms: l.estadisticas.ms, muts };
});
console.log(JSON.stringify(r, null, 1));
await cerrar();
