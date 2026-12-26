/**
 * La pantalla de carga, en marcha antes que nada: va en index.html por delante de app.js, que es grande y tarda en leerse, y
 * esto es pequeño. Lo recoge ui/pantallaCarga.js; si no ha llegado, lo hace ella.
 */

import { prepararCarga } from './ui/lienzoDeCarga.js';

window.__synthCarga = prepararCarga(document);
