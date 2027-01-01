// Lo guardado de verdad por la web publicada en el navegador de android_de_mentira.mjs, para comprobar que medir no lo toca.
//   node design/coste/android_datos.mjs planta|lee|pestañas <carpeta del Android de mentira>
import { readFileSync } from 'node:fs';
const [que, carpeta] = process.argv.slice(2), puerto = readFileSync(`${carpeta}/perfil/DevToolsActivePort`, 'utf8').split('\n')[0], de = `http://127.0.0.1:${puerto}/json`, lista = async () => (await (await fetch(`${de}/list`)).json()).filter(t => t.type === 'page');
if (que === 'pestañas') { console.log((await lista()).filter(t => /medida/.test(t.url)).length); process.exit(0); }
const p = await (await fetch(`${de}/new?${encodeURIComponent('https://mesjetiu.github.io/SynthiGME-web/otra.html')}`, { method: 'PUT' })).json(); await new Promise(r => setTimeout(r, 3000));
const ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
const hacer = { planta: `localStorage.setItem('synthigme-latency-mode', '0.2'); new Promise(r => { const q = indexedDB.open('synthigme-patches', 1); q.onupgradeneeded = () => q.result.createObjectStore('suyo').put('mi patch', 1); q.onsuccess = () => r('puesto'); })`,
  lee: `new Promise(r => { const q = indexedDB.open('synthigme-patches'); q.onsuccess = () => { q.result.transaction('suyo').objectStore('suyo').get(1).onsuccess = async (e) => r(JSON.stringify([{ ...localStorage }, e.target.result, q.result.version, (await indexedDB.databases()).map(b => b.name)])); }; })` };
ws.onmessage = async ({ data }) => { console.log(JSON.parse(data).result.result.value); await fetch(`${de}/close/${p.id}`); process.exit(0); };
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: hacer[que], awaitPromise: true } }));
