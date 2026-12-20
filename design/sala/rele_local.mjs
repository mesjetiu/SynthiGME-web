/**
 * Un relé de Nostr mínimo y un servidor de ficheros, para probar la sala sin
 * contactar con nadie de fuera. No comprueba firmas ni guarda nada en disco.
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { WebSocketServer } from 'ws';

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

export async function servir(carpeta, { puerto = 0, anfitrion = '127.0.0.1' } = {}) {
  const raiz = path.resolve(carpeta);
  const servidor = http.createServer(async (req, res) => {
    const ruta = path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const fichero = path.join(raiz, ruta.endsWith('/') ? ruta + 'index.html' : ruta);
    if (!fichero.startsWith(raiz)) { res.writeHead(403).end(); return; }
    try {
      const datos = await fs.readFile(fichero);
      res.writeHead(200, { 'content-type': TIPOS[path.extname(fichero)] ?? 'application/octet-stream' }).end(datos);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => servidor.listen(puerto, anfitrion, r));

  const clientes = new Map();
  const casa = (f, e) => (!f.kinds || f.kinds.includes(e.kind))
    && (!f.since || e.created_at >= f.since)
    && (!f['#x'] || e.tags.some(t => t[0] === 'x' && f['#x'].includes(t[1])));
  let eventos = 0;
  new WebSocketServer({ server: servidor }).on('connection', (ws) => {
    const subs = new Map();
    clientes.set(ws, subs);
    ws.on('close', () => clientes.delete(ws));
    ws.on('message', (crudo) => {
      const [tipo, a, ...resto] = JSON.parse(crudo);
      if (tipo === 'CLOSE') subs.delete(a);
      if (tipo === 'REQ') {
        subs.set(a, resto);
        // Trystero usa tipos efímeros (20000-29999), que un relé reparte y no guarda
        ws.send(JSON.stringify(['EOSE', a]));
      }
      if (tipo === 'EVENT') {
        eventos++;
        ws.send(JSON.stringify(['OK', a.id, true, '']));
        for (const [otro, s] of clientes) for (const [id, fs] of s) if (fs.some(f => casa(f, a))) otro.send(JSON.stringify(['EVENT', id, a]));
      }
    });
  });
  const dir = servidor.address();
  return { puerto: dir.port, web: `http://${anfitrion}:${dir.port}/`, rele: `ws://${anfitrion}:${dir.port}`, eventos: () => eventos, cerrar: () => { for (const c of clientes.keys()) c.terminate(); servidor.close(); } };
}
