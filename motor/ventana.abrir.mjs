// Abre la aplicación de escritorio de verdad con el motor nuevo, para los guiones que la prueban (ventana.probar.mjs y dieciseis.probar.mjs).
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** @param {string} carpeta - donde queda todo; el programa de sonido se compila allí si no está */
export function abridor(carpeta) {
  const en = (f) => path.join(carpeta, f), dormir = (ms) => new Promise(r => setTimeout(r, ms)); mkdirSync(carpeta, { recursive: true });
  const haz = (...a) => { const r = spawnSync(a[0], a.slice(1), { cwd: raiz, encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
  if (!existsSync(en('synthigme-sonido'))) haz('bash', 'nativo/compilar.sh', 'linux', carpeta);

  /** Abre la aplicación, encendida, y la deja lista. `compas`, por el JACK de mentira; si no, por `salida`. Con `perfil`, lo guardado se queda allí para la siguiente. */
  async function abrir({ compas = false, opciones = '', env = {}, salida = compas ? 'jack' : 'nada', perfil } = {}) {
    const datos = perfil ?? mkdtempSync(path.join(tmpdir(), 'synthi-ventana-')); let programa = en('synthigme-sonido');
    if (compas) {
      mkdirSync(en('jack'), { recursive: true }); haz('g++', '-std=c++17', '-shared', '-fPIC', '-pthread', 'tests/nativo/jackDeMentira.cpp', '-o', en('jack/libjack.so.0'));
      writeFileSync(en('acompasado.sh'), `#!/bin/sh\nLD_LIBRARY_PATH='${en('jack')}' JACK_BLOQUE=256 exec '${programa}' "$@"\n`); chmodSync(programa = en('acompasado.sh'), 0o755);
    }
    // La aplicación le quita LD_LIBRARY_PATH al programa, y un PipeWire que no es el del sistema va por ahí
    else if (salida === 'jack' && process.env.LD_LIBRARY_PATH) {
      writeFileSync(en('aparte.sh'), `#!/bin/sh\nLD_LIBRARY_PATH='${process.env.LD_LIBRARY_PATH}' exec '${programa}' "$@"\n`); chmodSync(programa = en('aparte.sh'), 0o755);
    }
    const app = await _electron.launch({ cwd: raiz, args: ['.', '--no-sandbox', `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', '--mute-audio'],
      env: { ...process.env, SYNTHIGME_MOTOR: '1', SYNTHIGME_SONIDO: programa, SYNTHIGME_SONIDO_OPCIONES: `--salida ${salida} --bloque 256 ${opciones}`, ...env } });
    const proceso = app.process();
    const page = await app.firstWindow(), consola = []; page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) consola.push(m.text()); }); page.on('pageerror', (e) => consola.push(String(e.stack)));
    // La aplicación lleva la web en un solo fichero: los módulos que piden los gestos, de src/
    await page.route('**/assets/js/**', (r) => { const f = path.join(raiz, 'src', new URL(r.request().url()).pathname); return existsSync(path.join(raiz, 'dist-app', new URL(r.request().url()).pathname)) || !existsSync(f) ? r.continue() : r.fulfill({ path: f, contentType: 'text/javascript' }); });
    const lista = () => page.waitForFunction(() => window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)'), null, { timeout: 90000 });
    await lista();
    await page.evaluate(() => { for (const [k, v] of [['encender-al-abrir', 'true'], ['efectos-forzados', 'performance'], ['ask-before-restore', 'false']]) localStorage.setItem(`synthigme-${k}`, v); });
    consola.length = 0; await page.reload(); await lista(); await page.evaluate(() => window._synthApp.engine.ensureWorkletReady()); await dormir(4000);   // la segunda página, con su programa nuevo
    const pid = () => +spawnSync('pgrep', ['-n', '-f', `^${en('synthigme-sonido')} --grafo`], { encoding: 'utf8' }).stdout;
    const cerrar = async () => {
      await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); dialog.showMessageBoxSync = () => 0; }).catch(() => {});
      // Mientras el inspector siga unido, el proceso no acaba de irse: basta con que haya soltado el programa por las buenas
      const suyo = pid(); await app.evaluate(({ app }) => { app.quit(); }).catch(() => {});
      for (let i = 0; suyo && existsSync(`/proc/${suyo}`); i++) { if (i > 100) throw new Error('al cerrar la aplicación, el programa sigue'); await dormir(100); }
      proceso.kill('SIGKILL'); await dormir(500); if (!perfil) rmSync(datos, { recursive: true, force: true, maxRetries: 5 });
    };
    return { app, page, consola, cerrar, pid, cuentas: () => page.evaluate(() => window.__motor.cuentas()) };
  }

  return { en, haz, dormir, abrir };
}
