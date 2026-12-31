// Filma la felicitación, o deja mirar sus planos.
//   node design/felicitacion/filmar.mjs mirar <carpeta> [planos: 0,5,12 o todos]     fotos de los planos parados
//   node design/felicitacion/filmar.mjs ensayo <carpeta> <desde> <hasta> <fotos por segundo>   la película a pasos, sin sonido: por dónde va la cámara y si se pisan los rótulos
//   node design/felicitacion/filmar.mjs toma <carpeta> [hasta qué negra]              la película: imagen (ffmpeg, de la pantalla) y sonido (por dentro)
// Con --version 2 (de fábrica: la cámara quieta) o 1, y --rotulos mezcla (de fábrica), dibujo o valor. La toma abre una ventana a pantalla completa, en silencio. PANTALLA: el rincón que se graba (:0.0+0,0); TARJETA: la que codifica.
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';
import * as P from './partitura.mjs';
import { CAMARAS, ENTERO } from './guion.mjs';
import { preparar } from './tocar.mjs';
import { ESTILO, PARCHES, ROTULOS, ponerCamara } from './camara.mjs';

const args = process.argv.slice(2);
const opcion = (n, si) => { const k = args.indexOf('--' + n); return k < 0 ? si : args.splice(k, 2)[1]; };
const rotulos = opcion('rotulos', 'mezcla'), version = opcion('version', '3'), CAMARA = CAMARAS[version];
if (!ROTULOS[rotulos]) throw new Error('--rotulos mezcla, dibujo o valor');
if (!CAMARA) throw new Error('--version 1, 2 o 3');
const [modo, carpeta, cuales, hastaSeg, porSegundo] = args;
await mkdir(carpeta, { recursive: true });
const { PANTALLA = ':0.0+0,0', TARJETA = '/dev/dri/renderD128' } = process.env;
const toma = modo === 'toma';
const rincon = PANTALLA.split('+')[1];
const { page, errores, cerrar } = await abrir({ ancho: 1920, alto: 1080, almacen: { ...P.AJUSTES, ...ROTULOS[rotulos] }, parches: PARCHES,
  ...toma && { ventana: true, args: ['--kiosk', `--window-position=${rincon}`, '--window-size=1920,1080', '--mute-audio', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-infobars', '--hide-scrollbars', '--disable-features=CalculateNativeWinOcclusion'] } });
if (toma) {   // a pantalla completa de verdad, sin barras del escritorio
  const cdp = await page.context().newCDPSession(page), { windowId } = await cdp.send('Browser.getWindowForTarget');
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { left: +rincon.split(',')[0], top: +rincon.split(',')[1], width: 1280, height: 720 } });
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
  await page.waitForFunction(() => innerWidth === 1920 && innerHeight === 1080, null, { timeout: 10000 });
  await page.waitForTimeout(1500);
}
await preparar(page);
await page.addStyleTag({ content: ESTILO });
await ponerCamara(page, CAMARA.map(p => ({ ...p, t: P.segundos(p.b) })), { rotulos, reserva: version === '1' ? null : ENTERO, directo: version === '3' });
console.log(JSON.stringify(await page.evaluate(() => C.medir())));
const zonas = version === '1' ? null : await page.evaluate(() => C.zonas());
console.log('zonas', JSON.stringify(zonas));
await ({ toma: filmar, mirar, ensayo }[modo])();
console.log('errores', errores.length, errores.slice(0, 2).join(' | ').slice(0, 300));
await cerrar();

async function mirar() {
  const lista = !cuales || cuales === 'todos' ? CAMARA.map((_, k) => k) : cuales.split(',').map(Number);
  for (const k of lista) {
    const [desde, hasta] = [CAMARA[k].b - 1, (CAMARA[k + 1]?.b ?? 189) - 1];
    await page.evaluate(async ({ k, gestos, teclas }) => { for (const s of teclas) S.on(s.lado, s.n); await C.ir(k); [...gestos, ...teclas].forEach(C.gesto); C.seguir(); await S.espera(900); C.seguir(); },
      { k, teclas: P.SUCESOS.filter(s => s.que === 'nota' && s.b <= desde + 1 && s.b + s.d > desde + 1), gestos: P.SUCESOS.filter(s => s.b >= desde && s.b < hasta && s.que !== 'nota' && s.que !== 'boton').slice(0, 3) });
    await page.screenshot({ path: path.join(carpeta, `p${String(k).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 80 });
    await page.evaluate(() => { for (let n = 36; n < 97; n++) { S.off('upper', n); S.off('lower', n); } });
  }
}

/** Pasa por la película a pasos de un treintavo, en cuanto da la máquina, y dice qué rótulos se pisan o bajan a los subtítulos. */
async function ensayo() {
  const [desde, hasta, cada] = [+cuales, +hastaSeg, 1 / porSegundo], paso = 1 / 30, malos = [];
  await page.evaluate(({ sucesos }) => {
    let i = 0, ahora = 0; const vivos = new Set(); C.ahora = () => ahora;
    window.pasa = (t) => {
      ahora = t * 1000 + 1e5;
      for (; i < sucesos.length && sucesos[i].t <= t; i++) {
        const s = sucesos[i];
        if (s.que === 'mando') { if (s.dura) vivos.add(s); else S.m(s.mando, s.a); } else if (s.que === 'pin') S.pin(...s.pin);
        if (s.que !== 'boton') C.gesto(s);
      }
      for (const s of vivos) { const x = Math.min(1, (t - s.t) / (s.fin - s.t)); S.m(s.mando, s.de + (s.a - s.de) * x); if (x === 1) vivos.delete(s); }
      C.en(t); C.seguir();
      const c = C.puestos.map(v => ({ n: v.nombre ?? 'pin', d: !!v.svg, ...v.caja })), mal = [];
      c.forEach((a, k) => { if (a.y + a.h > 900 || a.y < 0) mal.push('fuera ' + a.n); for (const b of c.slice(k + 1)) if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) mal.push(a.n + ' x ' + b.n); });
      return { mal, van: c.map(a => a.n + (a.d ? '*' : '')) };
    };
  }, { sucesos: P.SUCESOS.map(s => ({ ...s, t: P.segundos(s.b), fin: P.segundos(s.b + (s.dura ?? 0)) })) });
  let foto = desde;
  for (let t = Math.max(-0.3, desde - 4); t < hasta; t += paso) {
    const { mal, van } = await page.evaluate((t) => pasa(t), t);
    if (mal.length) malos.push(t.toFixed(2) + ' ' + mal.join(', '));
    if (t >= foto - 1e-6) { await page.waitForTimeout(60); await page.screenshot({ path: path.join(carpeta, `e${t.toFixed(2).padStart(6, '0').replace('.', ',')}.jpg`), type: 'jpeg', quality: 80 }); foto += cada; if (process.env.DICE) console.log(t.toFixed(1), van.join(' ')); }
  }
  console.log('mal', malos.length, malos.slice(0, 12).join(' | '));
}

async function filmar() {
  console.log(JSON.stringify(await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl'); const e = gl?.getExtension('WEBGL_debug_renderer_info'); return { ancho: innerWidth, alto: innerHeight, dpr: devicePixelRatio, gpu: e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL) }; })));
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'warning', '-stats_period', '5', '-thread_queue_size', '64', '-f', 'x11grab', '-draw_mouse', '0', '-framerate', '60', '-video_size', '1920x1080', '-i', PANTALLA,
    '-vaapi_device', TARJETA, '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=nv12,hwupload', '-c:v', 'h264_vaapi', '-qp', '14', '-g', '60', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', path.join(carpeta, 'bruto.mkv')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const acabado = new Promise(r => ff.on('exit', r));
  await new Promise(r => setTimeout(r, 1500));
  const paso = 0.25, tabla = []; for (let b = P.TEMPO[0][0]; b <= P.VUELTAS.fin; b += paso) tabla.push(P.segundos(b));
  const r = await page.evaluate(async ({ tabla, paso, b0, hasta, fin }) => {
    const { audioCtx: ctx, masterGains } = S.app.engine;
    const seg = (b) => { const x = Math.max(0, Math.min(tabla.length - 1.001, (b - b0) / paso)), i = Math.floor(x); return tabla[i] + (tabla[i + 1] - tabla[i]) * (x - i); };
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('dos', class extends AudioWorkletProcessor {
      constructor() { super(); this.b = new Float32Array(19200); this.n = 0; this.de = null; }
      process(e) { this.de ??= currentFrame; for (let k = 0; k < 2; k++) { const c = e[k]?.[0]; if (c) for (let i = 0; i < 128; i++) this.b[(this.n + i) * 2 + k] = c[i]; }
        this.n += 128; if (this.n === 9600) { this.port.postMessage({ b: this.b, de: this.de }, [this.b.buffer]); this.b = new Float32Array(19200); this.n = 0; } return true; } })`], { type: 'text/javascript' })));
    const g = new AudioWorkletNode(ctx, 'dos', { numberOfInputs: 2, numberOfOutputs: 0 });
    const onda = []; let de;
    g.port.onmessage = ({ data }) => { onda.push(data.b); de ??= data.de; };
    masterGains.slice(0, 2).forEach((n, k) => n.connect(g, 0, k));
    const blanco = document.createElement('div'); blanco.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:999999;display:none'; document.body.append(blanco);
    const foto = () => new Promise(requestAnimationFrame);
    const relojes = []; const mira = setInterval(() => relojes.push([performance.now(), ctx.currentTime]), 50);
    const destello = async () => { blanco.style.display = ''; const t = await foto(); await S.espera(250); blanco.style.display = 'none'; await foto(); return t; };
    C.en(0); await S.espera(1500);
    const marcas = [await destello()];
    await S.espera(1200);
    // El reloj de la cámara: el suyo, que se arrima despacio al de la música
    let [t, antes, libre, sigue] = [-0.3, performance.now(), false, true];
    const cuadros = [], camino = [], hechos = [], cambios = [];
    const anda = (ahora) => {
      const dt = Math.min(0.1, (ahora - antes) / 1000); antes = ahora; cuadros.push(ahora);
      const b = window.dondeVa?.() ?? b0; if (b >= hasta - 0.3) libre = true;
      if (libre || b <= b0 + 0.001) t += dt; else { const falta = seg(b) - t; t += Math.abs(falta) > 0.5 ? falta : dt * (1 + Math.max(-0.25, Math.min(0.25, falta * 2))); }
      const k = C.en(t); if (k !== cambios.at(-1)?.[0]) cambios.push([k, ahora]);
      C.seguir();
      if (cuadros.length % 6 === 0) camino.push([ahora, t, b]);
      if (sigue) requestAnimationFrame(anda);
    };
    antes = performance.now(); requestAnimationFrame(anda);
    await tocar(hasta, (s) => { hechos.push([s.b, performance.now(), s.que]); if (s.que !== 'boton') C.gesto(s); });
    libre = true;
    const cola = hasta < 170 ? 0.5 : fin - t; await S.espera(cola * 1000);
    sigue = false; marcas.push(await destello()); await S.espera(400);
    clearInterval(mira); g.disconnect(); await S.espera(300);
    window.ONDA = new Blob(onda);
    const o = [...retrasos].sort((a, b) => a - b);
    return { sr: ctx.sampleRate, de, marcas, relojes, cuadros, camino, hechos, cambios, retraso: o[o.length >> 1], peor: o.at(-1) };
  }, { tabla, paso, b0: P.TEMPO[0][0], hasta: +(cuales ?? 185.2), fin: P.segundos(P.VUELTAS.fin) + 3 });
  ff.stdin.write('q'); console.log('ffmpeg', await acabado);
  const trozos = []; const largo = await page.evaluate(() => ONDA.size);
  for (let i = 0; i < largo; i += 3e6) trozos.push(Buffer.from(await page.evaluate(async (i) => { const u = new Uint8Array(await ONDA.slice(i, i + 3e6).arrayBuffer()); let s = ''; for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode.apply(null, u.subarray(k, k + 32768)); return btoa(s); }, i), 'base64'));
  await writeFile(path.join(carpeta, 'bruto.f32'), Buffer.concat(trozos));
  await writeFile(path.join(carpeta, 'bruto.json'), JSON.stringify({ ...r, version, zonas, viajes: CAMARA.map(p => p.viaje) }));
  const huecos = r.cuadros.slice(1).map((x, i) => x - r.cuadros[i]);
  console.log(JSON.stringify({ cuadros: r.cuadros.length, perdidos: huecos.reduce((s, h) => s + Math.max(0, Math.round(h / 16.667) - 1), 0), peor: Math.max(...huecos), retraso: r.retraso, peorRetraso: r.peor }));
}
