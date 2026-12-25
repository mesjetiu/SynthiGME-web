import { createRequire } from 'node:module'; import { execSync, spawn } from 'node:child_process'; import fs from 'node:fs';
const W = process.env.W; const require = createRequire(W + '/x.js'); const { _electron } = require('playwright');
const pw = (c) => { try { return execSync(c, { env: { ...process.env, LD_LIBRARY_PATH: process.env.LDP } }).toString().trim(); } catch (e) { return 'ERR ' + e.stderr; } };
const app = await _electron.launch({ args: [W, '--no-sandbox', `--user-data-dir=${process.env.DATOS}`], executablePath: process.env.ELECTRON || W + '/node_modules/electron/dist/electron' }); // ELECTRON: con otra versión, para comparar
let salio = false; app.process().on('exit', () => { salio = true; }); app.process().stderr.on('data', d => /ulticanal|pipewire/i.test(d) && process.stderr.write(d));
const p = await app.firstWindow(); p.on('dialog', () => {});
p.on('console', m => /multicanal|error|cruce|ultichannel/i.test(m.text()) && console.log('  >', m.text().slice(0, 250)));
await p.waitForFunction(() => window._synthApp?.audioSettingsModal, null, { timeout: 60000 });
// Con un perfil nuevo no hay modo guardado, y abriría en estéreo; y apagado, sin poner las tarjetas
if (await p.evaluate(() => { const k = 'synthigme-output-mode', falta = localStorage[k] !== 'multichannel'; localStorage[k] = 'multichannel'; localStorage['synthigme-encender-al-abrir'] = 'true'; return falta; })) { await p.reload(); await p.waitForFunction(() => window._synthApp?.audioSettingsModal, null, { timeout: 60000 }); }
const t0 = Date.now(); await p.evaluate(() => window._synthApp.ensureAudio()); console.log('ensureAudio', Date.now() - t0, 'ms');
await p.waitForTimeout(3000);
const estado = () => p.evaluate(async () => { const a = window._synthApp, m = a.audioSettingsModal, c = a._multicanal; const e = c && await new Promise(f => { c.entra.port.onmessage = x => f(x.data); c.entra.port.postMessage('estado'); });
  return { activo: multicanalAPI.activo, modo: m.outputMode, canales: a.engine.physicalChannels, et: m.channelLabels.join(), entradas: !!a._multichannelInputActive, cruce: e, ch: [a.engine.audioCtx.destination.channelCount, c?.otro.destination.channelCount], lat: [a.engine.audioCtx.baseLatency, a.engine.audioCtx.outputLatency], envios: m.treatmentSendRouting.map(r => r.indexOf(true)), retornos: m.treatmentReturnMultichannelRouting.map(r => r.indexOf(true)), toasts: [...document.querySelectorAll('.toast')].map(x => x.textContent) }; });
console.log(JSON.stringify(await estado()));
console.log(pw('pw-link -o | grep Synthi; echo; pw-link -i | grep Synthi; echo; pw-link -l | head -80'));
if (process.env.MAS) { const f = await import(process.env.MAS); await f.default({ app, p, pw, estado, spawn, fs }); }
await app.evaluate(({ dialog, BrowserWindow }) => { dialog.showMessageBox = async () => ({ response: 0 }); BrowserWindow.getAllWindows()[0].close(); });
await new Promise(r => setTimeout(r, 4000)); console.log('sale', salio); if (!salio) app.process().kill('SIGKILL');
await new Promise(r => setTimeout(r, 800)); console.log('quedan:', pw('pw-link -o | grep -c Synthi; ls $XDG_RUNTIME_DIR | grep synthigme; pgrep -fa pulse.conf')); process.exit();
