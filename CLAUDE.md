# SynthiGME-web — instrucciones de trabajo

Emulación web del **Synthi 100** del Gabinete de Música Electroacústica (GME) de
Cuenca: experimentación sonora, pedagogía y preservación digital de un
instrumento histórico. Se publica en
<https://mesjetiu.github.io/SynthiGME-web/> y como app de escritorio (Electron).

> **Vanilla JS con ES Modules nativos. No hay framework** —ni React, ni Vue, ni
> Angular— y no se introduce ninguno.

## Antes de tocar nada

La documentación está escrita y es buena. Leerla, no deducirla:

| Fichero | Para qué |
|---|---|
| `HOJA-DE-RUTA.md` | Dónde está el proyecto, qué sigue y qué documento manda en cada cosa |
| `DEVELOPMENT.md` | Compilar, probar, los flujos de build. **Empezar aquí.** |
| `ARCHITECTURE.md` | Cómo está montado por dentro |
| `MODULE-CREATION-GUIDE.md` | Añadir un módulo del sintetizador |
| `TODO.md`, `REFACTORING.md` | Tareas sueltas y fallos abiertos; los ficheros por partir |
| `AUDITORIA-2026-09.md` | Estado verificado del proyecto y **criterio de prioridades**: lo que manda es la web en el navegador |
| `REVISION-PRIMERA-VISITA-2026-12.md` | Qué se encuentra quien abre la web por primera vez, y lo que queda por decidir |
| `QUE-FALTA.md` | Qué le falta al **instrumento**, y lo que solo puede decir la máquina de Cuenca |
| `TUTORIALES.md` | Tutoriales guiados sobre el propio instrumento: diseño, lo publicado y el catálogo |
| `CADENA-2.md` | **Lo que se está haciendo ahora** (desde el 24-dic-2026), en conversaciones encadenadas: el coste del sonido, sonidos de ejemplo, cabos sueltos, la vista en el móvil y el resto de los tutoriales |
| `CADENA-2026-12.md` | La primera cadena: cada módulo comprobado contra sus planos, y las reglas que siguen valiendo |
| `ESTRATEGIA-PLATAFORMAS.md` | **Estudio, sin decidir**: motor único (C++ → WebAssembly y nativo), plugin, tablets en red y qué hacer con el quark de SuperCollider |
| `APLICACION-NATIVA.md` | El plan de la aplicación con motor y salida de sonido propios; el programa, en `nativo/` |
| `MOTOR-NATIVO.md` | **El motor de sonido en C++, en marcha** (desde el 30-dic-2026): por dónde se corta, el listón y los trozos con su estado |
| `SALA-DISTRIBUIDA.md` | Varios aparatos en la Wi-Fi compartiendo un mismo Synthi: diseño, fases y lo medido |
| `OSC.md`, `MULTICHANNEL.md` | OSC y el audio multicanal (16 salidas + 14 entradas) |
| `MULTICANAL-WEB.md` | Todos los canales del Synthi: cómo se ha hecho en Electron, lo medido, y qué falta en la web |
| `MOBILE-RESEARCH.md` | Rendimiento y limitaciones en móviles |
| `module_research/` | Manuales y material previo del Synthi real, por módulo |
| `capacitor/LEEME.md` | La aplicación de Android: cómo se compila, qué añade a la web, lo medido y lo que falta |
| `CHANGELOG.md` | Qué cambió en cada versión |

Cuando se investiga antes de implementar un módulo, el material va a
`module_research/<módulo>/`: notas, manuales e imágenes de referencia, nunca
código ni builds.

## Los manuales del Synthi 100: repo hermano

Los manuales, esquemas y hojas de datos (el manual técnico D100 de 1982, el
Handbook, los esquemas de 1977, los datasheets de los CEM…) **no están aquí**:
tienen derechos de autor y este repo es público. Viven en el repo privado
**`SynthiGME-investigacion`**, clonado **al lado de este**
(`../SynthiGME-investigacion`). Cuando se pregunte por un chip, un circuito o
lo que dice un manual, **ir allí primero**, no deducirlo ni buscarlo fuera:

- `README.md`: qué libro es cada uno y **cuál manda** (el D100 de 1982; el
  folleto de 1971 es otra máquina y ya indujo errores).
- `herramientas/buscar.sh <término>`: en qué libro y página del PDF está.
- `transcripciones/`: lo ya **afinado a vista** contra el escaneo, citable. El
  resto (`texto/`) es OCR y tiene erratas.

Si una respuesta depende de un dato exacto que aún no está afinado, **se afina
la página a vista y se deja marcada** en aquel repo, con su commit y su push,
siguiendo la sección «Afinar a vista» de su README. Hacer `git pull` allí antes:
se trabaja desde más de una máquina. Aquí, en `module_research/`, solo va lo
derivado (notas, recortes), nunca los manuales.

## Carpetas de salida: no se editan a mano

Las genera el build desde `src/`:

| Carpeta | Qué es | La genera |
|---|---|---|
| `docs/` | PWA que sirve GitHub Pages | `npm run build:web` |
| `dist-app/` | App empaquetada para Electron | `npm run build:electron:*` |
| `dist-electron/` | Instaladores (AppImage, `.deb`, exe) | `npm run build:electron:*` |

⚠️ **`docs/` sí se commitea**, al revés que el resto de salidas de build: es lo
que se publica. No "limpiarla" por parecer generada.

Y los dos flujos compilan **directamente desde `src/`**: `docs/` nunca es un paso
intermedio para Electron.

## La aplicación de escritorio no se queda atrás

Lo que se añada o cambie en la web (un menú, un ajuste, un atajo, una ventana) se lleva a Electron en el mismo trabajo: `electron/menuTemplate.cjs` y su puente,
`ui/electronMenuBridge.js`. `tests/electron/menuFrenteALaWeb.test.js` los compara; si algo nuevo se le escapa, se amplía.

En Android la aplicación es la propia web (`docs/`) en un APK. **Guardar o abrir un fichero, siempre por `utils/ficheros.js`**: allí una descarga corriente se pierde. `tests/utils/aplicacionAndroid.test.js` avisa de lo
que dentro no vale.

## Tests

Hay batería y se mantiene verde. Cada avance que se dé por bueno queda cubierto
por un test que lo fije, para que probar más casos sirva para mejorar y nunca
para retroceder.

    npm test           # node --test sobre tests/ (core, i18n, midi, osc, módulos…)
    npm run test:all
    npm run test:audio # Playwright; necesita navegador de verdad

Los `build:*:test` y los `release:*` pasan los tests antes de construir
(`run-tests.mjs --require-pass`): si fallan, no hay release. No saltarse eso.

## Git

- Commit al terminar un trabajo, **en español** y explicando el porqué; un commit
  por idea.
- Historia lineal: `pull --ff-only` o rebase, **nunca commits de merge**.
- **Dejar el repo cerrado**: `git status` limpio y la rama ni por delante ni por
  detrás de `origin`. Este repo se trabaja desde más de una máquina; lo que se
  queda sin commitear o sin subir es un conflicto esperando.
- `postversion` recuerda `git push origin main && git push origin --tags`. Las
  releases las decide Carlos, no se lanzan por iniciativa propia.

## Esto es un repo público

De los pocos que lo son. Nada de datos personales, rutas de casa ni nombres de
terceros en el código, los commits o los docs.

Lo que sea propio de **una máquina** (rutas locales, límites de memoria, que no
haya tarjeta de sonido) va en `CLAUDE.local.md`, que está ignorado y no se
publica. Claude Code carga los dos ficheros.
