/**
 * Que la web valga dentro de la aplicación de Android (capacitor/), que se hace con lo mismo que se publica.
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buscarApk, masNueva } from '../../src/assets/js/utils/apkNuevo.js';
import { enlaceDe } from '../../src/assets/js/sonidos/lista.js';

const leer = (f) => readFileSync(f, 'utf8');
const codigo = readdirSync('src/assets/js', { recursive: true })
  .filter(f => f.endsWith('.js') && !f.startsWith('i18n/')).map(f => [f, leer(`src/assets/js/${f}`)]);

describe('la web, dentro de la aplicación de Android', () => {
  /** Lo que el WebView no tiene o no atiende. Quien lo use ha de saber qué hace allí: preguntar por él, o por enAndroid(). */
  const NO_VALE = [
    ['pantalla completa', /requestFullscreen\(/, /enAndroid|isNativePlatform/,
      ['ui/electronMenuBridge.js']], // el menú del escritorio
    ['service worker', /navigator\.serviceWorker/, /enAndroid|isNativePlatform/, []],
    ['compartir desde la página', /navigator\.(share|canShare)\b/, /utils\/entorno/, []],
    ['instalar', /beforeinstallprompt|getInstalledRelatedApps/, /utils\/entorno/, []],
    ['imprimir', /window\.print\(/, /utils\/entorno/, []],
    ['avisos del sistema', /new Notification\(|Notification\.requestPermission/, /utils\/entorno/, []]
  ];
  for (const [que, re, sabe, menos] of NO_VALE) {
    it(`${que}: solo donde se sabe qué pasa allí`, () => {
      assert.deepEqual(codigo.filter(([f, s]) => re.test(s) && !sabe.test(s) && !menos.includes(f)).map(([f]) => f), []);
    });
  }

  it('la página no carga nada de fuera: dentro ha de abrir sin red', () => {
    const html = leer('src/index.html');
    for (const [, url] of html.matchAll(/<(?:script|link|img)[^>]*?(?:src|href)="([^"]+)"/g)) assert.match(url, /^\.\//, url);
  });

  it('todo lo que la página pide a Android existe allí', () => {
    const java = leer('capacitor/nativo/SynthiPlugin.java');
    const hay = new Set([...java.matchAll(/@PluginMethod\s+public void (\w+)/g)].map(m => m[1]));
    const pedido = codigo.flatMap(([, s]) => [...s.matchAll(/(?:nativo\(|nativePromise\('Synthi', )'(\w+)'/g)].map(m => m[1]));
    assert.ok(pedido.length >= 5);
    assert.deepEqual(pedido.filter(p => !hay.has(p)), []);
  });

  it('el APK sale de lo que se publica', () => {
    const sh = leer('capacitor/apk.sh');
    assert.match(sh, /WEB="\$\{WEB:-\.\.\/docs\}"/);
    assert.doesNotMatch(sh.replace(/^#.*$/gm, ''), /build\.mjs/);
  });

  it('pinta también junto a la cámara, y el gesto de «atrás» vale a pantalla entera', () => {
    // apk.sh lo añade a esta etiqueta: si cambia, se entera al compilar y aquí
    assert.match(leer('src/index.html'), /<meta name="viewport" content="[^"]*"/);
    assert.match(leer('capacitor/apk.sh'), /viewport-fit=cover/);
    const java = leer('capacitor/nativo/MainActivity.java');
    assert.match(java, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS/);
    assert.match(java, /setSystemBarsBehavior\(WindowInsetsControllerCompat\.BEHAVIOR_DEFAULT\)/);
  });

  it('el enlace de un sonido se puede mandar: no es el de dentro de la aplicación', () => {
    assert.match(enlaceDe('viento', new URL('https://localhost/')), /^https:\/\/mesjetiu\.github\.io\/.*\?sonido=viento$/);
  });
});

describe('si hay un APK más nuevo', () => {
  const antes = globalThis.fetch;
  afterEach(() => { globalThis.fetch = antes; });
  const publicadas = (...nombres) => {
    globalThis.fetch = async () => ({ ok: true, json: async () => nombres.map((name, i) => ({ html_url: `u${i}`, assets: [{ name }] })) });
  };
  const YO = '0.10.0-20261225.142044';

  it('compara por números, y no por letras', () => {
    assert.ok(masNueva('0.10.0-20261225.1', '0.9.0-20261231.1'));
    assert.ok(masNueva('0.10.0-20261226.000001', YO));
    assert.ok(!masNueva(YO, YO));
    assert.ok(!masNueva('0.9.9-20270101.1', YO));
  });

  it('la más nueva de las publicadas; lo de escritorio no cuenta', async () => {
    publicadas('SynthiGME-0.11.0.AppImage', 'synthigme-0.10.0-20261226.100000.apk', 'synthigme-0.10.1-20261228.100000.apk');
    assert.deepEqual(await buscarApk(YO), { version: '0.10.1-20261228.100000', url: 'u2' });
    publicadas('SynthiGME-0.11.0.AppImage', `synthigme-${YO}.apk`);
    assert.equal(await buscarApk(YO), null);
  });

  it('si no se puede mirar, falla y se dice', async () => {
    globalThis.fetch = async () => ({ ok: false, status: 403 });
    await assert.rejects(buscarApk(YO), /403/);
  });
});
