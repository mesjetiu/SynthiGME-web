/**
 * La ventana «Cómo está el Synthi»: se crea la primera vez que se pide (`estado:ventana`), y hasta entonces no hay ni ventana ni
 * reloj. Lo que se toca sí se oye desde el principio (oido.js), que si no, al abrirla no habría nada que contar.
 *
 * @module estado
 */

/** Para no estorbar al arranque */
const MS_OIDO = 2000;

export function initEstado(app) {
  let ventana = null;
  let oido = null;
  const oir = () => (oido ??= import('./oido.js').then(m => new m.Oido(app)));
  setTimeout(oir, MS_OIDO);
  document.addEventListener('estado:ventana', async () => {
    ventana ??= Promise.all([import('./ventana.js'), oir()]).then(([m, { ordenes }]) => m.crearVentanaEstado(app, ordenes));
    (await ventana).abrir();
  });
}
