/**
 * La ventana «Cómo está el Synthi»: se crea la primera vez que se pide (`estado:ventana`), y hasta entonces no gasta nada.
 *
 * @module estado
 */

export function initEstado(app) {
  let ventana = null;
  document.addEventListener('estado:ventana', async () => {
    ventana ??= import('./ventana.js').then(m => m.crearVentanaEstado(app));
    (await ventana).abrir();
  });
}
