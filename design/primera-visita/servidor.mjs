// Sirve una carpeta como lo hace GitHub Pages (subcarpeta /SynthiGME-web/, gzip, max-age=600,
// 404 de verdad) y deja estropear la red a propósito. Uso desde otro script:
//   const s = await servir('docs'); s.cortada = true; s.carpeta = '…'; s.falla = /worklet/; await s.cerrar();
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json', '.wav': 'audio/wav', '.mp3': 'audio/mpeg'
};
const COMPRIMIBLES = new Set(['.html', '.js', '.css', '.svg', '.webmanifest', '.json']);
export const BASE = '/SynthiGME-web/';

export async function servir(carpeta, { puerto = 0 } = {}) {
  const estado = { carpeta, cortada: false, falla: null, colgada: null, peticiones: [] };
  const servidor = http.createServer(async (req, res) => {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    estado.peticiones.push(ruta);
    if (estado.cortada || estado.falla?.test(ruta)) return req.socket.destroy();
    if (estado.colgada?.test(ruta)) return; // ni contesta ni cuelga
    let rel = ruta.startsWith(BASE) ? ruta.slice(BASE.length) : null;
    if (rel === '') rel = 'index.html';
    try {
      if (rel === null) throw new Error('fuera');
      const ext = path.extname(rel);
      let datos = await fs.readFile(path.join(estado.carpeta, path.normalize('/' + rel)));
      const cab = { 'content-type': TIPOS[ext] || 'application/octet-stream', 'cache-control': 'max-age=600' };
      if (COMPRIMIBLES.has(ext) && /gzip/.test(req.headers['accept-encoding'] || '')) {
        datos = zlib.gzipSync(datos); cab['content-encoding'] = 'gzip';
      }
      cab['content-length'] = datos.length;
      res.writeHead(200, cab).end(datos);
    } catch {
      res.writeHead(404, { 'content-type': 'text/html' }).end('<h1>404</h1>');
    }
  });
  await new Promise(r => servidor.listen(puerto, '127.0.0.1', r));
  estado.url = `http://127.0.0.1:${servidor.address().port}${BASE}`;
  estado.cerrar = () => { servidor.closeAllConnections(); return new Promise(r => servidor.close(r)); };
  return estado;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const s = await servir(process.argv[2] || 'docs', { puerto: Number(process.argv[3]) || 8123 });
  console.log(s.url);
}
