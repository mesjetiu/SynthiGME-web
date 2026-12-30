// Lo que le puede pasar a un tutorial a medias: salir, empezar otro, deshacer, abrir un sonido, girar la llave, cerrar una
// ventana, recargar, o tener una sesión o una demo en marcha. En todo, lo de quien tocaba tiene que volver igual.
//   node design/tutoriales/interrumpir.mjs [escenarios] [raíz]     p. ej.: salir,otro   (sin nada, todos)
import { abrir } from './servir.mjs';
import es from '../../src/assets/js/tutoriales/textos/es.js';

const { ui } = es;
const [cuales = '', web] = process.argv.slice(2);
const quiere = (n) => !cuales || cuales.split(',').includes(n);
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que}${ok ? '' : ` ${detalle}`}`); };

async function escenario(nombre, hacer, opciones = {}) {
  if (!quiere(nombre)) return;
  console.log(`— ${nombre}`);
  const s = await abrir({ ...(web && { web }), ancho: 1440, alto: 810, ...opciones });
  const { page, espera, montada, errores } = s;
  const faltan = [];
  page.on('response', r => { if (r.status() >= 400 && !/\/(favicon\.ico|package\.json)$/.test(r.url())) faltan.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  const boton = (texto) => page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) }).first();
  const h = {
    ...s, boton,
    pulsar: async (texto) => { await boton(texto).click({ timeout: 15000 }); await espera(400); },
    dialogo: async (que) => { await page.locator(`.confirm-dialog__btn--${que}`).first().click({ timeout: 15000 }); await espera(800); },
    /** Lo que hay puesto, sin contar por dónde va el secuenciador. */
    leer: () => page.evaluate(() => JSON.stringify(window._synthApp._serializeCurrentState().modules)),
    guardado: (k) => page.evaluate(k => localStorage.getItem(k), k),
    pedir: async (id) => { await page.evaluate(id => document.dispatchEvent(new CustomEvent('synth:aprender', { detail: { id } })), id); await espera(800); },
    suceso: async (e, detail) => { await page.evaluate(([e, detail]) => document.dispatchEvent(new CustomEvent(e, { detail })), [e, detail]); await espera(900); },
    empezar: async (id) => { await h.pedir(id); await h.pulsar(ui.empezar); await page.locator('.tutorial-luz__aro').first().waitFor({ state: 'attached' }); },
    paso: async () => { await boton(ui.siguiente).and(page.locator(':enabled')).waitFor({ timeout: 1500 }).catch(() => h.pulsar(ui.hazlo)); await boton(ui.siguiente).and(page.locator(':enabled')).waitFor({ timeout: 40000 }); await h.pulsar(ui.siguiente); },
    enPaso: () => page.locator('.tutorial-tarjeta').innerText(),
    /** Algo suyo, que no es de fábrica: mandos, pines de los dos paneles y un canal. */
    loSuyo: async () => {
      await page.evaluate(async () => {
        const app = window._synthApp;
        await app.ensureAudio();
        const { mandosDe } = await import('./assets/js/sala/mandos.js');
        const m = mandosDe(app);
        for (const [k, v] of [['osc/3/frequency', 3.3], ['osc/3/sineLevel', 0.4], ['salida/2/level', 4], ['salida/2/power', true], ['lp/2/frequency', 7]]) m.get(k).poner(v);
        app.largeMatrixAudio.ponerPin(5, 37, 'WHITE');
        app.largeMatrixControl.ponerPin(10, 20, 'GREEN');
        document.dispatchEvent(new CustomEvent('synth:userInteraction'));
      });
      await espera(500);
      return h.leer();
    },
    recargar: async () => { await page.reload(); await montada(); await espera(1500); }
  };
  try { await hacer(h); } catch (e) { mal++; console.log(`MAL  ${nombre}: ${e.message.split('\n').slice(0, 3).join(' ')}`); await page.screenshot({ path: `${process.env.SALIDA ?? '/tmp'}/${nombre}.png` }); }
  // Aquí no hay service worker (servir.mjs), y se queja; sirviendo src/ faltan el icono y package.json; los demás ficheros que faltan se dicen con su nombre
  const suyos = [...errores.filter(e => !/^\[ServiceWorker\]|Failed to load resource/.test(e)), ...faltan];
  comprobar(`${nombre}: sin errores en la consola`, !suyos.length, suyos.slice(0, 3).join('\n'));
  await s.cerrar();
}

const COPIA = 'synthigme-tutorial-copia';
const PROGRESO = 'synthigme-tutorial-progreso';
const progreso = async (h, id) => JSON.parse(await h.guardado(PROGRESO) ?? '{}')[id] ?? {};

await escenario('salir', async (h) => {
  const suyo = await h.loSuyo();
  await h.empezar('primer-sonido');
  comprobar('lo suyo no se queda puesto', await h.leer() !== suyo);
  await h.paso(); await h.paso();
  await h.pulsar(ui.salir);
  await h.espera(500);
  comprobar('al salir a la mitad vuelve lo suyo', await h.leer() === suyo);
  comprobar('y no queda copia', await h.guardado(COPIA) === null);
  await h.suceso('synth:undo');
  comprobar('deshacer no trae nada del tutorial', await h.leer() === suyo);
  await h.page.evaluate(async () => {
    const { mandosDe } = await import('./assets/js/sala/mandos.js');
    mandosDe(window._synthApp).get('osc/3/frequency').poner(5);
    document.dispatchEvent(new CustomEvent('synth:userInteraction'));
  });
  await h.espera(400);
  await h.suceso('synth:undo');
  comprobar('y deshace lo que se toque luego', await h.leer() === suyo);
});

await escenario('otro', async (h) => {
  const suyo = await h.loSuyo();
  await h.empezar('primer-sonido');
  await h.paso();
  await h.suceso('synth:aprender');
  await h.page.getByText(es.tutoriales['el-ruido'].titulo, { exact: true }).first().click({ timeout: 8000 });
  await h.espera(900);
  comprobar('sin acabar el primero, sale la portada del otro', (await h.enPaso()).includes(es.tutoriales['el-ruido'].titulo));
  await h.pulsar(ui.empezar);
  comprobar('la copia es la suya, no la del tutorial', JSON.stringify(JSON.parse(await h.guardado(COPIA)).estado.modules) === suyo);
  await h.paso();
  await h.pulsar(ui.salir);
  await h.espera(500);
  comprobar('y vuelve lo suyo', await h.leer() === suyo);
  comprobar('el primero sigue a medias', !!(await progreso(h, 'primer-sonido')).paso);
});

await escenario('recargar', async (h) => {
  const suyo = await h.loSuyo();
  await h.empezar('dos-matrices');
  await h.paso(); await h.paso();
  const [antes, iba] = [await h.leer(), await progreso(h, 'dos-matrices')];
  await h.recargar();
  await h.dialogo('confirm');
  await h.espera(1500);
  comprobar('sigue por el mismo paso', (await progreso(h, 'dos-matrices')).paso === iba.paso, `${iba.paso} ${(await progreso(h, 'dos-matrices')).paso}`);
  comprobar('con el Synthi igual', await h.leer() === antes);
  await h.paso();
  await h.recargar();
  await h.dialogo('cancel');
  await h.espera(1200);
  comprobar('o devuelve lo suyo', await h.leer() === suyo);
  comprobar('y no queda copia', await h.guardado(COPIA) === null);
  await h.page.reload(); await h.montada(); await h.espera(1500);
  comprobar('que queda autoguardado: al volver se ofrece', await h.page.locator('.confirm-dialog__btn--confirm').first().isVisible());
  await h.dialogo('confirm');
  await h.espera(1200);
  comprobar('y es lo suyo', await h.leer() === suyo);
});

await escenario('deshacer', async (h) => {
  const suyo = await h.loSuyo();
  await h.empezar('primer-sonido');
  await h.paso(); await h.paso(); await h.paso();
  for (let i = 0; i < 12; i++) await h.suceso('synth:undo');
  const texto = await h.enPaso();
  comprobar('deshecho todo, la tarjeta lo dice', texto.includes(ui.reponer), texto.slice(0, 200));
  await h.pulsar(ui.reponer);
  comprobar('y lo repone', !(await h.enPaso()).includes(ui.reponer));
  await h.suceso('synth:undo'); await h.suceso('synth:redo');
  await h.pulsar(ui.atras);
  await h.paso();
  await h.pulsar(ui.salir);
  await h.espera(500);
  comprobar('vuelve lo suyo', await h.leer() === suyo);
});

await escenario('sonido', async (h) => {
  const suyo = await h.loSuyo();
  await h.empezar('primer-sonido');
  await h.paso();
  const iba = await h.leer();
  const abrirSonido = async () => { h.page.evaluate(() => import('./assets/js/sonidos/index.js').then(m => { window.__abierto = m.abrir(window._synthApp, 'grillos'); })); await h.espera(1500); };
  await abrirSonido();
  await h.dialogo('cancel');
  comprobar('si no se carga, el tutorial sigue igual', await h.leer() === iba && await h.boton(ui.salir).isVisible());
  await abrirSonido();
  await h.dialogo('confirm');
  await h.espera(3000);
  comprobar('si se carga, el tutorial se cierra', await h.page.locator('.tutorial-luz__aro').count() === 0);
  comprobar('suena el sonido y no hay copia', ![suyo, iba].includes(await h.leer()) && await h.guardado(COPIA) === null);
  comprobar('y el tutorial queda por donde iba', !!(await progreso(h, 'primer-sonido')).paso);
  await h.pedir('primer-sonido');
  await h.pulsar(ui.continuar);
  comprobar('y se sigue con lo suyo', await h.leer() === iba);
});

await escenario('llave', async (h) => {
  const suyo = await h.loSuyo();
  const llave = (encendido) => h.suceso('synth:alternarEncendido', { encendido });
  await h.empezar('primer-sonido');
  await h.paso();
  await llave(false);
  comprobar('apagado, pide la llave', (await h.enPaso()).includes(ui.llave));
  await llave(true);
  await h.espera(1500);
  await h.paso();
  h.boton(ui.hazlo).click().catch(() => {});
  await h.espera(500);
  await llave(false); await llave(true);
  await h.espera(1500);
  await h.paso();
  await llave(false);
  await h.recargar();
  await h.dialogo('cancel');
  await h.espera(1500);
  comprobar('recuperado con todo de por medio', await h.leer() === suyo);
});

await escenario('salir-apagado', async (h) => {
  const suyo = await h.loSuyo();
  await h.empezar('primer-sonido');
  await h.paso();
  await h.suceso('synth:alternarEncendido', { encendido: false });
  await h.pulsar(ui.salir);
  await h.espera(1500);
  comprobar('con la llave quitada también se sale', await h.leer() === suyo && await h.guardado(COPIA) === null);
});

await escenario('ventanas', async (h) => {
  const suyo = await h.loSuyo();
  await h.empezar('primer-sonido');
  await h.espera(1200);
  const abiertas = () => h.page.locator('.pip-container').count();
  comprobar('el panel sale en su ventana', await abiertas() > 0);
  await h.page.evaluate(async () => (await import('./assets/js/ui/pipManager.js')).closePip(document.querySelector('.pip-container').dataset.panelId ?? document.querySelector('.pip-container .panel').id));
  await h.espera(1200);
  comprobar('cerrada a mano, no la vuelve a abrir sola', await abiertas() === 0);
  await h.paso(); await h.paso();
  await h.pulsar(ui.salir);
  await h.espera(900);
  comprobar('al salir se recogen las que abrió', await abiertas() === 0, String(await abiertas()));
  comprobar('y vuelve lo suyo', await h.leer() === suyo);
}, { almacen: { 'synthigme-modo-trabajo': 'pip' } });

await escenario('sesion', async (h) => {
  // Una sesión sin patch de partida, como las de un .seq: mueve un mando cada 100 ms
  await h.loSuyo();
  await h.page.evaluate(async () => {
    const { reproductor } = window._synthApp.sesiones;
    window._synthApp.sesiones._guardada = true;
    reproductor.cargar({ nombre: 'prueba', duracion: 60000, claves: ['osc/7/frequency'], eventos: Array.from({ length: 600 }, (_, i) => [i * 100, 0, 1 + (i % 80) / 10]) });
    await reproductor.tocar();
  });
  await h.espera(700);
  const estado = () => h.page.evaluate(() => window._synthApp.sesiones.reproductor.estado);
  comprobar('la sesión suena', await estado() === 'sonando', await estado());
  await h.empezar('primer-sonido');
  comprobar('al empezar un tutorial, se para', await estado() === 'parado', await estado());
  const uno = await h.leer(); await h.espera(600);
  comprobar('y no mueve nada', uno === await h.leer());
});

await escenario('final', async (h) => {
  const suyo = await h.loSuyo();
  await h.empezar('primer-sonido');
  for (let i = 0; i < 4; i++) await h.paso();
  await h.boton(ui.hazlo).click(); await h.boton(ui.siguiente).and(h.page.locator(':enabled')).waitFor({ timeout: 20000 });
  // Se estropea lo de antes y se acaba sin arreglarlo
  await h.page.evaluate(async () => { (await import('./assets/js/sala/mandos.js')).mandosDe(window._synthApp).get('salida/1/power').poner(false); });
  await h.espera(500);
  await h.pulsar(ui.siguiente);
  const avisa = (await h.enPaso()).includes(ui.reponer);
  comprobar('al final también se avisa de lo estropeado', avisa);
  if (avisa) { await h.pulsar(ui.reponer); await h.espera(500); comprobar('y al reponerlo, el aviso se va', !(await h.enPaso()).includes(ui.reponer)); }
  await h.suceso('synth:aprender');
  await h.page.getByText(es.tutoriales['el-ruido'].titulo, { exact: true }).first().click({ timeout: 8000 });
  await h.espera(900);
  const p = await progreso(h, 'primer-sonido');
  comprobar('acabado y empezando otro desde el menú, queda hecho y no a medias', !!p.hecho && !p.paso, JSON.stringify({ ...p, foto: undefined }));
  comprobar('y vuelve lo suyo', await h.leer() === suyo);
});

await escenario('sitio', async (h) => {
  await h.empezar('graba-una-melodia');
  await h.paso(); await h.paso(); await h.paso();
  const [una, copia] = [JSON.stringify(await progreso(h, 'graba-una-melodia')).length, (await h.guardado(COPIA)).length];
  console.log(`     a medias, uno ocupa ${Math.round(una / 1024)} KB y la copia ${Math.round(copia / 1024)} KB; los 63, ${Math.round(63 * una / 1024)} KB`);
});

await escenario('enteros', async (h) => {
  const suyo = await h.loSuyo();
  for (const id of ['la-que-se-repite', 'graba-una-melodia', 'campana-y-gong']) {
    await h.empezar(id);
    for (let i = 0; i < 12 && !await h.boton(ui.recuperar).isVisible(); i++) await h.paso();
    comprobar(`«${id}», entero`, await h.boton(ui.recuperar).isVisible() && !(await h.enPaso()).includes(ui.reponer));
    await h.pulsar(ui.recuperar);
    await h.espera(500);
    const p = await progreso(h, id);
    comprobar('hecho, y vuelve lo suyo', !!p.hecho && !p.paso && await h.leer() === suyo);
  }
});

console.log(mal ? `${mal} MAL` : 'Todo bien');
process.exit(mal ? 1 : 0);
