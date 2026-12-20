/**
 * Tres aparatos o más en una sala de la web publicada, y por dónde se conectan.
 *   WEB=https://… [CDP=http://…] node design/sala/probar_tres.mjs
 * Uno es un Chromium, otro un Firefox y el tercero, el navegador de CDP (o un Chromium más).
 */
import { chromium, firefox } from 'playwright';

const sala = `prueba-${Math.random().toString(36).slice(2, 8)}`;
const navegadores = [
  await chromium.launch(),
  await firefox.launch(),
  process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch()
];
const ps = [];
for (const [i, n] of navegadores.entries()) {
  const ctx = await n.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(() => {
    const R = window.RTCPeerConnection; window.__pcs = [];
    window.RTCPeerConnection = class extends R { constructor(...a) { super(...a); window.__pcs.push(this); } };
  });
  const p = await ctx.newPage();
  await p.goto(process.env.WEB);
  await p.waitForFunction(() => window._synthApp?.largeMatrixControl && document.getElementById('btnSala'));
  await p.waitForTimeout(2500);
  await p.evaluate(([s, i]) => {
    document.dispatchEvent(new CustomEvent('sala:abrir'));
    document.querySelector('.sala-dialog input[name=sala]').value = s;
    document.querySelector('.sala-dialog input[name=aparato]').value = `Aparato ${i}`;
    document.querySelector('.sala-dialog button[type=submit]').click();
  }, [sala, i]);
  ps.push(p);
}
await Promise.all(ps.map(p => p.waitForFunction((n) => document.querySelector('.quickbar-sala-cuenta').textContent === String(n), ps.length, { timeout: 40000 }))).then(() => console.log('todos se ven'), () => console.log('NO se ven todos'));
for (const p of ps) console.log(await p.evaluate(() => document.querySelector('.sala-dialog').innerText.replace(/\n+/g, ' | ').slice(0, 400)), await p.evaluate(() => window.__pcs.map(x => `${x.connectionState}/${x.iceConnectionState}`).join(' ')));
for (const p of ps) {
  console.log(await p.evaluate(async () => {
    const r = [];
    for (const pc of window.__pcs.filter(x => x.connectionState === 'connected')) {
      const s = await pc.getStats(); const m = new Map(); s.forEach(v => m.set(v.id, v));
      for (const v of m.values()) if (v.type === 'candidate-pair' && v.nominated && v.state === 'succeeded') {
        const red = (c) => { const ip = c?.address ?? c?.ip ?? ''; return `${c?.candidateType}/${c?.protocol}/${/^100\./.test(ip) ? 'vpn' : /^(192|10|172)\./.test(ip) ? 'wifi' : /local$/.test(ip) ? 'mdns' : ip ? 'otra' : 'oculta'}`; };
        r.push(`${red(m.get(v.localCandidateId))} → ${red(m.get(v.remoteCandidateId))} ${((v.currentRoundTripTime ?? 0) * 1000).toFixed(1)} ms`);
      }
    }
    let permiso = '-'; try { permiso = (await navigator.permissions.query({ name: 'local-network-access' })).state; } catch { /* no lo conoce */ }
    return { caminos: r, permiso };
  }));
}
// Cada uno gira un mando y pone un pin a la vez
await Promise.all(ps.map((p, i) => p.evaluate((i) => { for (let k = 0; k < 40; k++) setTimeout(() => window._synthApp._oscillatorUIs[`panel3-osc-${i + 1}`].knobs[0].setValue(k / 40), k * 20); setTimeout(() => window._synthApp._oscillatorUIs['panel3-osc-12'].knobs[2].setValue(0.2 + i / 10), 900); window._synthApp.largeMatrixAudio.getPinElement(i, i)?.click(); }, i)));
await ps[0].waitForTimeout(4000);
const fotos = await Promise.all(ps.map(p => p.evaluate(() => JSON.stringify([Object.values(window._synthApp._oscillatorUIs).map(u => u.serialize()), window._synthApp.largeMatrixAudio.pinesPuestos().sort()]))));
console.log('iguales tras tocar los tres a la vez:', new Set(fotos).size === 1, JSON.parse(fotos[0])[1].length, 'pines');
for (const p of ps) await p.context().close();
for (const n of navegadores) await n.close();
process.exit(new Set(fotos).size === 1 ? 0 : 1);
