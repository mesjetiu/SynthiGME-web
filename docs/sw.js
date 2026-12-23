const CACHE_VERSION = '0.10.0-20261223.225753';
const PREFIJO_CACHE = 'synthigme-cache-';
const CACHE_NAME = `${PREFIJO_CACHE}v${CACHE_VERSION}`;
// Los módulos de audio: los pone el build (scripts/build.mjs) leyendo la carpeta
const WORKLETS = ['./assets/js/worklets/cvSoftClip.worklet.js', './assets/js/worklets/cvThermalSlew.worklet.js', './assets/js/worklets/dcBlocker.worklet.js', './assets/js/worklets/echoADL.worklet.js', './assets/js/worklets/envelopeFollower.worklet.js', './assets/js/worklets/envelopeShaper.worklet.js', './assets/js/worklets/frequencyMeter.worklet.js', './assets/js/worklets/keyboard.worklet.js', './assets/js/worklets/multichannelCapture.worklet.js', './assets/js/worklets/multichannelPlayback.worklet.js', './assets/js/worklets/noiseGenerator.worklet.js', './assets/js/worklets/outputFilter.worklet.js', './assets/js/worklets/pitchToVoltageConverter.worklet.js', './assets/js/worklets/randomCV.worklet.js', './assets/js/worklets/recordingCapture.worklet.js', './assets/js/worklets/ringModulator.worklet.js', './assets/js/worklets/scopeCapture.worklet.js', './assets/js/worklets/sequencer.worklet.js', './assets/js/worklets/slewLimiter.worklet.js', './assets/js/worklets/springReverb.worklet.js', './assets/js/worklets/synthOscillator.worklet.js', './assets/js/worklets/synthiFilter.worklet.js', './assets/js/worklets/vcaProcessor.worklet.js'];
// Sin esto no hay Synthi: si algo no llega, la instalación falla entera y sigue la versión
// anterior (o la red), en vez de quedarse una versión a medias. El navegador lo reintenta
const ESENCIALES = [
  './index.html',
  './assets/css/main.css',
  './assets/js/arranque.js',
  './assets/js/app.js',
  ...WORKLETS
];
const CORE_ASSETS = [
  './',
  './index.html',
  './assets/css/main.css',
  './assets/js/app.js',
  './assets/knobs/knob-ring.png',
  './assets/knobs/knob-ring-bipolar.png',
  './assets/icons/ui-sprite.svg',
  './assets/panels/panel1_bg.svg',
  './assets/panels/panel2_bg.svg',
  './assets/panels/panel3_bg.svg',
  './assets/panels/panel4_bg.svg',
  './assets/panels/panel5_bg.svg',
  './assets/panels/panel6_bg.svg',
  './assets/panels/panel7_bg.svg',
  './assets/panels/panel7_asa.svg',
  './assets/panels/panel7_tecla.svg',
  './assets/panels/panel7_tecla_pulsada.svg',
  './assets/panels/panel7_dial_faldon.svg',
  './assets/panels/panel7_dial_escala.svg',
  './assets/panels/panel7_dial_capuchon.svg',
  './manifest.webmanifest',
  './assets/pwa/icons/app-icon-192.png',
  './assets/pwa/icons/app-icon-512.png'
];

// Saltándose la caché del navegador: GitHub Pages deja guardar diez minutos, y al cambiar de
// versión se colarían ficheros de la anterior, que se quedarían en la caché nueva para siempre
async function traer(cache, url) {
  const response = await fetch(new Request(url, { cache: 'reload' }));
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  await cache.put(url, response);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(ESENCIALES.map(url => traer(cache, url)));
    // El resto se guarda al usarse, así que si falla alguno no pasa nada
    await Promise.allSettled(CORE_ASSETS.filter(url => !ESENCIALES.includes(url)).map(url =>
      traer(cache, url).catch(e => console.warn(`[SW] Failed to cache: ${url}`, e))
    ));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      // Solo las propias: en el mismo dominio de GitHub Pages hay otras aplicaciones
      Promise.all(keys
        .filter(key => key.startsWith(PREFIJO_CACHE) && key !== CACHE_NAME)
        .map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

async function responder(request) {
  const cache = await caches.open(CACHE_NAME);
  const guardada = await cache.match(request, { ignoreVary: true });
  if (guardada) return guardada;

  const propia = new URL(request.url).origin === self.location.origin;
  const navegacion = request.mode === 'navigate';
  try {
    const response = await (propia && !navegacion ? fetch(request, { cache: 'no-cache' }) : fetch(request));
    if (propia && response.status === 200) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (e) {
    // La página sí puede abrirse sin red; un script o una imagen que falta, que falle de verdad
    const inicio = navegacion && await cache.match('./index.html');
    if (inicio) return inicio;
    throw e;
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }
  // Las páginas de prueba (pruebas/) no son de la aplicación: ni se guardan ni se sirven
  // de la caché, para que lo publicado sea siempre lo que se prueba
  if (new URL(request.url).pathname.includes('/pruebas/')) {
    return;
  }

  event.respondWith(responder(request));
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  // Lo que la página cargó en la primera visita, antes de que esto existiera
  if (event.data?.type === 'GUARDAR') {
    event.waitUntil(caches.open(CACHE_NAME).then(cache => Promise.allSettled(
      event.data.urls
        .filter(url => url.startsWith(self.registration.scope) && !url.includes('/pruebas/'))
        .map(async url => await cache.match(url) || traer(cache, url))
    )));
  }
});
