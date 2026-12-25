# Las demos

Una demo es una sesión (`sesion/fichero.js`) que se abre y se toca sola: `src/assets/demos/<id>.sesion.json`, con su renglón
en `demos/catalogo.js` y sus textos en `translations.yaml` (`demos.<id>.name`, `.hear`, `.1`, `.2`…).

Hacer una: `<id>.mjs` es su partitura, con lo de `partitura.mjs`. Luego:

| Guion | Qué hace |
|---|---|
| `hacer.mjs` | De la partitura al fichero de `src/assets/demos/` |
| `medir.mjs` | La toca en Node: cuánto suena cada parte, si topa y si se calla |
| `ver.mjs` | La abre por su enlace en el navegador: que suene, que diga por qué parte va, que se pare y se deshaga |
| `lista.mjs` | Cómo se llega: ☰ → Demos, la pestaña de Patches y `?demo` |
| `escritorio.mjs` | Lo mismo, desde el menú de la aplicación de escritorio |
| `gasto.mjs` | Cuánto procesador gasta |

Lo que haga falta para cada guion, en su primera línea. Los del navegador van sobre lo compilado (`npm run build:web`), servido por http.
