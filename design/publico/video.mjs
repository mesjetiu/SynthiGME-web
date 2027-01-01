// Un vídeo de la pieza de prueba tocándose sola, con el Synthi entero. Los fotogramas, los que da el navegador, a su hora.
// Uso: WEB=http://127.0.0.1:9753/src/ node design/publico/video.mjs <salida.mp4> [brillo]
import { mkdirSync, writeFileSync, rmSync } from 'fs';
import { execFileSync } from 'child_process';
import { abrir, dormir } from './abrir.mjs';
import { pieza } from './pieza.mjs';

const [salida, brillo = 'audience'] = process.argv.slice(2);
const trozos = `${salida}.fotogramas`;
mkdirSync(trozos, { recursive: true });
const { navegador, p } = await abrir({ brillo });
await p.addStyleTag({ content: '.ventana--sesion { opacity: 0 !important }' });
const cdp = await p.context().newCDPSession(p);
const fotos = [];
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  fotos.push(metadata.timestamp);
  writeFileSync(`${trozos}/${String(fotos.length).padStart(5, '0')}.jpg`, Buffer.from(data, 'base64'));
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
const s = pieza();
await p.evaluate((d) => { window._synthApp.sesiones.ponerDemo(d); }, s);
await dormir(700);
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await dormir(s.duracion - 500);
await cdp.send('Page.stopScreencast');
await navegador.close();
const lista = fotos.map((t, i) => `file '${trozos}/${String(i + 1).padStart(5, '0')}.jpg'\nduration ${((fotos[i + 1] ?? t + 0.5) - t).toFixed(4)}`).join('\n');
writeFileSync(`${trozos}/lista.txt`, lista);
console.log('fotogramas', fotos.length, 'por segundo', (fotos.length / (fotos.at(-1) - fotos[0])).toFixed(1));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${trozos}/lista.txt`, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', salida]);
if (!process.argv.includes('--guardar')) rmSync(trozos, { recursive: true });
