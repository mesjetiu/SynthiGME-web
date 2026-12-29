# Guía de Desarrollo de SynthiGME-web

Este documento contiene toda la información necesaria para desarrolladores que quieran compilar, probar o contribuir al proyecto.

> **Importante**: SynthiGME-web es un proyecto "Vanilla JS" que utiliza ES Modules nativos. No usamos frameworks como React, Vue o Angular.

## ⚠️ Carpetas de salida - NO MODIFICAR MANUALMENTE

| Carpeta | Propósito | Comando que la genera |
|---------|-----------|----------------------|
| `docs/` | PWA para GitHub Pages | `npm run build:web` |
| `dist-app/` | App compilada para Electron | `npm run build:electron:*` |
| `dist-electron/` | Instaladores (AppImage, `.deb`, exe) | `npm run build:electron:*` |

**Importante**: Cada flujo de build es independiente:
- `build:web` → `src/` → `docs/` (web/PWA)
- `build:electron:*` → `src/` → `dist-app/` → `dist-electron/` (escritorio)

`docs/` **NUNCA** es un paso intermedio para Electron. Ambos flujos compilan directamente desde `src/`.

**Páginas de prueba** (`src/pruebas/`): páginas sueltas y autocontenidas para probar algo en un
aparato de verdad desde GitHub Pages (por ejemplo `pruebas/techo/`, las dos pruebas de techo del
zoom: `design/zoom-general/ESTUDIO.md`). `build:web` las copia tal cual a `docs/pruebas/`; no van
a la aplicación de escritorio ni entran en la PWA (el service worker no las guarda ni las sirve
de la caché, para que lo publicado sea siempre lo que se prueba).

## Materiales previos por módulo

La carpeta `module_research/` agrupa notas, manuales, imágenes de referencia y materiales de investigación usados antes de implementar cada módulo.

Hay una carpeta por módulo. `NOTAS.md` cuenta de dónde sale y `comprobacion_2026-12.md`, el repaso
contra sus planos. Los manuales tienen derechos de autor y no están aquí.

Convención de uso:

- Crear una subcarpeta por módulo o subsistema
- Guardar aquí solo materiales previos a la implementación, no código fuente ni builds
- Mantener los nombres orientados al módulo para que la investigación sea localizable

## Requisitos previos

- **Node.js**: 22.12 o superior (lo pide Electron; para la web basta la 18)
- **npm**: incluido con Node.js

Para el audio multicanal en Linux basta con **PipeWire**: no hay nada que compilar.

Verifica tus versiones:
```bash
node -v
npm -v
```

## Instalación

Desde la raíz del repositorio:
```bash
npm install
npx install-electron   # solo para el escritorio: Electron ya no se baja solo al instalar
```

## Flujo de trabajo

### Desarrollo diario

Para desarrollo iterativo, usa los comandos rápidos (sin tests):

```bash
# Desarrollo Electron (OSC, IPC, multicanal)
npm run dev

# Desarrollo PWA web (compila y muestra instrucciones)
npm run dev:web
```

En Ubuntu 23.10 o posterior, `npm run dev -- --no-sandbox`: el Electron de `node_modules` no tiene
perfil de AppArmor y se niega a arrancar.

### Compilación Web (PWA)

Genera la versión web en `docs/` para GitHub Pages:

```bash
# Sin tests (desarrollo rápido)
npm run build:web

# Con tests (antes de commit)
npm run build:web:test
```

### Compilación Electron (Escritorio)

Genera instaladores en `dist-electron/`:

```bash
# Plataforma actual (detecta automáticamente)
npm run build:electron

# Linux específico (AppImage y .deb)
npm run build:electron:linux

# Windows específico (exe + instalador NSIS)
npm run build:electron:win

# Ambas plataformas
npm run build:electron:all

# Con tests previos
npm run build:electron:test
```

**El instalador de Windows desde Linux necesita Wine.** Sin instalarlo, con la
imagen de electron-builder (4,8 GB):
```bash
podman run --rm -v "$PWD":/project -w /project docker.io/electronuserland/builder:wine npm run build:electron:win
```

**Los de Linux llevan el programa de sonido** (`nativo/`), y la construcción lo compila antes de
empaquetar (`scripts/compilar-sonido.mjs`). Pide `g++` y, la primera vez, red para bajar miniaudio;
si no se puede, falla y dice por qué. Solo sale para el procesador del ordenador que construye.

Para empaquetar, `node_modules` tiene que ser una carpeta de verdad, no un enlace a otra.
Los de Windows no van firmados: `design/electron/FIRMA-WINDOWS.md`.

#### Los dos paquetes de Linux

La página corre encerrada en el *sandbox* de Chromium. Desde la 23.10, Ubuntu solo deja
montarlo a los programas que tienen un perfil de AppArmor, y eso decide cuál conviene:

| | AppImage | `.deb` |
|---|---|---|
| Se instala | no: se hace ejecutable y se abre | `sudo apt install ./SynthiGME-….deb` |
| Sandbox | donde el sistema deje; si no, abre sin él | siempre: instala su perfil |
| Menú de aplicaciones | no | sí |

El perfil del `.deb` lo escribe electron-builder; aquí solo se elige el nombre del ejecutable
(`synthigme`). La fecha de la compilación va en la versión del paquete, para que uno nuevo
actualice al anterior. El AppImage no necesita `libfuse2` (`toolsets.appimage` en `package.json`).

#### Probar la aplicación de verdad

`design/electron/probar_escritorio.mjs` pulsa el menú nativo opción por opción y mira la vista
WebGL, un patch con secuenciador, la grabación y la sesión. Vale para la de otro ordenador, por un
túnel. La sala entre el escritorio y la web: `design/sala/probar_sala.mjs` con `ESCRITORIO=1`.

El `.deb`, sin tocar el sistema propio, en un contenedor:
```bash
podman run -d --name synthi --network host --security-opt seccomp=unconfined --shm-size 1g \
  -v "$PWD/dist-electron":/paquetes:ro docker.io/library/ubuntu:24.04 sleep infinity
podman exec synthi bash -c 'apt-get update && apt-get install -y xvfb xauth /paquetes/*.deb && useradd -m prueba'
podman exec -u prueba synthi xvfb-run -a synthigme --inspect=9229 --remote-debugging-port=9222 \
  --enable-unsafe-swiftshader --user-data-dir=/tmp/datos &
node design/electron/probar_escritorio.mjs
```
Ahí se ve si se instala y si abre con el sandbox. El perfil de AppArmor no: lo carga el núcleo del
ordenador, y solo se comprueba instalándolo en un Ubuntu de verdad.

### Build completo (para releases)

Compila todo (web + Electron) con tests:
```bash
npm run build:all
```

## Tests

### Tests unitarios (Node.js)
```bash
npm test
```
Ejecuta tests rápidos de lógica usando el test runner nativo de Node.js (`node --test`).
Corre todo `tests/` salvo `tests/audio/` (Playwright). Un fichero nuevo en una
subcarpeta nueva hay que añadirlo al glob de `package.json`:
`tests/testSuiteHygiene.test.js` falla si queda alguno fuera, y también si un
test no carga código real (importar de `src/assets`, leer su fuente o
importarlo dinámicamente), para que no vuelvan los «tests espejo» que
reescribían la lógica dentro del test.

### Tests de audio (Playwright)
```bash
npm run test:audio
```
Ejecuta tests end-to-end en un navegador Chromium headless. Verifica que el motor de audio realmente produce sonido y que el DSP funciona (hard sync, aliasing, ruteo).

Ver reporte tras ejecución:
```bash
npx playwright show-report test-results/audio-report
```

Opciones avanzadas:
- `npm run test:audio:headed`: Ver el navegador mientras se ejecutan los tests.
- `npm run test:audio:ui`: Usar la interfaz gráfica de Playwright.

### Ejecutar todos los tests
```bash
npm run test:all
```

## Perfilado y medición de rendimiento UI

Para el sonido, el banco es `design/coste/` (qué gasta cada módulo y el Synthi entero). Para la interfaz:

### Activación en runtime

La app expone un monitor de rendimiento global cuando se abre con:

```bash
http://localhost:xxxx/docs/index.html?perf=1
```

Esto habilita `window.__synthPerf`, que permite:

- Capturar snapshots estructurales (`DOM`, `SVG`, memoria JS cuando el navegador la expone)
- Medir escenarios reproducibles con `requestAnimationFrame`
- Registrar `long tasks`
- Exportar un informe JSON descargable

APIs principales:

- `window.__synthPerf.captureSnapshot(label)`
- `window.__synthPerf.runIdleScenario(...)`
- `window.__synthPerf.runMainViewportWheelScenario(...)`
- `window.__synthPerf.runPipViewportWheelScenario(...)`
- `window.__synthPerf.exportSummary(...)`

Ayudas específicas para PiP:

- El canvas principal se mantiene en overview; usa estas ayudas para abrir el foco de trabajo en PiP.
- `window.__synthPipDebug.open(panelId)`
- `window.__synthPipDebug.close(panelId)`
- `window.__synthPipDebug.openAll()`
- `window.__synthPipDebug.closeAll()`
- `window.__synthPipDebug.list()`

### Script automatizado

Para obtener una línea base reproducible en Chromium sobre Linux:

```bash
npm run perf:ui
```

El script:

- levanta un servidor HTTP temporal sobre `docs/` (con `WEB=src`, sobre el código sin compilar)
- abre Chromium con Playwright (`npm run perf:ui -- firefox` o `-- ambos` para Firefox)
- ejecuta escenarios de `idle`, `pan` y `zoom` en viewport principal y en las PiP del panel 1 y de la matriz (panel 5)
- en Chromium recoge métricas CDP (`TaskDuration`, `LayoutDuration`, `RecalcStyleDuration`, `Nodes`, `JSHeapUsedSize`, etc.); en Firefox, solo los fps
- guarda un informe JSON por navegador en `test-results/perf/`

Con `--comprobar` falla (código 1) si algún escenario queda por debajo del mínimo de su navegador
(`scripts/perf/minimos.mjs`), para que una mejora de rendimiento no se pierda sin que nadie lo note:

```bash
npm run perf:ui -- ambos --comprobar
```

Los mínimos se fijaron sin pantalla en una máquina sin GPU; en otra puede hacer falta ajustarlos.

Archivo principal: [scripts/perf/measure-ui.mjs](scripts/perf/measure-ui.mjs)

Lo que gasta cada paso del dibujo y cómo se midió en móviles: `design/zoom-general/ESTUDIO.md`.

## Referencia rápida de comandos

### Desarrollo (sin tests, iteración rápida)

| Comando | Genera | Descripción |
|---------|--------|-------------|
| `npm run dev` | - | Electron en modo desarrollo |
| `npm run dev:web` | `docs/` | PWA web (compila y muestra instrucciones) |
| `npm run build:i18n` | - | Solo traducciones YAML → JS |

### Build Web/PWA

| Comando | Genera | Tests |
|---------|--------|-------|
| `npm run build:web` | `docs/` | No |
| `npm run build:web:test` | `docs/` | Sí |

### Build Electron

| Comando | Genera | Plataforma |
|---------|--------|------------|
| `npm run build:electron` | `dist-electron/` | Actual |
| `npm run build:electron:linux` | `dist-electron/` | Linux (AppImage y `.deb`) |
| `npm run build:electron:win` | `dist-electron/` | Windows (exe/NSIS) |
| `npm run build:electron:all` | `dist-electron/` | Linux + Windows |
| `npm run build:electron:test` | `dist-electron/` | Actual + Tests |

### Build completo

| Comando | Genera | Descripción |
|---------|--------|-------------|
| `npm run build:all` | `docs/` + `dist-electron/` | Web + Electron (Linux+Win) con tests |

### Releases

| Comando | Descripción |
|---------|-------------|
| `npm run release:patch` | Incrementa versión 0.0.x |
| `npm run release:minor` | Incrementa versión 0.x.0 |
| `npm run release:major` | Incrementa versión x.0.0 |

## Versionado y Releases

El proyecto sigue [Semantic Versioning](https://semver.org/lang/es/).

**Número y fecha, cada uno a lo suyo:**

- **La fecha** (`0.9.0-20261220.151057`) identifica cada compilación. La pone
  sola el build y basta para el día a día: publicar en Pages no pide subir el
  número.
- **El número** marca una etapa, con su etiqueta y su lista de cambios cerrada.
  Se sube (`release:minor`) al cerrar una etapa grande, sin calendario, y lo
  decide Carlos.
- **La 1.0** se guarda para cuando el instrumento esté completo y probado a
  mano, módulo por módulo.

1. Mantén `CHANGELOG.md` actualizado en la sección `Unreleased`.
2. Para publicar una nueva versión:
   - En `CHANGELOG.md`, pasa a mano lo de `Unreleased` a `[X.Y.Z] - fecha`. Puede
     quedar sin commitear: el script lo mete en el commit de la release.
   - Asegúrate de estar en `main` y, salvo eso, limpio.
   - Ejecuta `npm run release:patch` (o minor/major).
3. El script automáticamente:
   - Pasa los tests.
   - Actualiza `package.json` y compila la web (`npm run build:web`).
   - Crea un commit y un tag `vX.Y.Z`.
4. Haz push: `git push origin main && git push origin --tags`.

## Variables de entorno para builds

El sistema de build lee automáticamente un archivo `.env` en la raíz del proyecto (si existe). Esto permite configurar variables sin tener que escribirlas en cada comando.

### Configuración

1. Copia el archivo de ejemplo:
   ```bash
   cp .env.example .env
   ```
2. Edita `.env` con tus valores (no se commitea, está en `.gitignore`).

### Variables disponibles

| Variable | Propósito | Efecto si ausente |
|----------|-----------|-------------------|
| `TELEMETRY_URL` | URL del endpoint de telemetría (Google Apps Script) | Telemetría desactivada silenciosamente |

También puedes pasar variables directamente en el comando:
```bash
TELEMETRY_URL="https://..." npm run build:web
```

Las variables de `process.env` tienen prioridad sobre las de `.env`.

---

## Herramientas de desarrollo

### Optimización de SVG

El script `scripts/tools/optimize-svg.mjs` optimiza cualquier SVG de Inkscape para producción.
Siempre se ejecuta sobre archivos en `src/assets/`, **nunca** sobre los fuentes de `design/`.

```bash
# Optimizar in-place (sobreescribe el archivo)
npm run optimize:svg -- src/assets/knobs/knob.svg

# Optimizar con salida a otro archivo
npm run optimize:svg -- design/panels/Panel3/panel3_source.svg src/assets/panels/panel3_bg.svg

# Preservar imágenes embebidas
npm run optimize:svg -- src/assets/panels/panel_3.svg --keep-images
```

Lo que hace:
- Eliminación de metadatos de Inkscape y atributos innecesarios
- Eliminación de IDs no referenciados (preserva los usados por `url(#)`, `href`, `xlink:href`)
- Compactación de colores (`#ffffff` → `#fff`)
- Reducción de precisión en coordenadas
- Deduplicación de estilos inline → clases CSS
- Minificación de whitespace

### Pipeline de knobs rasterizados

Los mandos e interruptores son **PNG** sacados de su SVG, para no llenar la página de nodos.

SVGs fuente editables:

- `design/knobs/knob.svg`
- `design/knobs/knob-0-center.svg`
- `design/knobs/toggle-switch.svg`
- `design/knobs/knob-selector.svg`
- `design/knobs/generar_mandos_gould.py` (los del osciloscopio, que son SVG)
- `design/knobs/rotary-switch.svg`
- `design/knobs/knob multivuelta/spectrol-vernier-dial.svg`

PNGs runtime generados:

- `src/assets/knobs/knob-ring.png`
- `src/assets/knobs/knob-ring-bipolar.png`
- `src/assets/knobs/toggle-a.png`
- `src/assets/knobs/toggle-b.png`
- `src/assets/knobs/rotary-a.png`
- `src/assets/knobs/rotary-b.png`
- `src/assets/knobs/vernier-rotor.png`
- `src/assets/knobs/vernier-ring.png`

Regeneración:

```bash
./scripts/tools/gen-all-knob-pngs.sh
```

## Estructura del Proyecto

Para detalles sobre la arquitectura interna, módulos y flujo de audio, consulta **[ARCHITECTURE.md](ARCHITECTURE.md)**.

La estructura básica de código fuente en `src/`:
- `src/assets/js/`: Código fuente JS modular.
- `src/assets/css/`: Estilos.
- `src/assets/fonts/`: Fuentes tipográficas (Microgramma).
- `src/assets/knobs/`: los mandos e interruptores, en PNG y en SVG.
- `src/assets/panels/`: SVG de paneles optimizados (producción).
- `design/knobs/`: SVGs fuente editables de knobs y switches, usados para regenerar PNGs.
- `design/panels/`: SVG de paneles fuente y los guiones que los generan (`generar_panelN.py`).
- `design/`: además, los estudios y bancos de prueba (sala, zoom, escritorio, coste, sonidos…).
- `electron/`: la aplicación de escritorio.
- `scripts/`: Scripts de build y utilidades:
  - `build.mjs`: Build principal (esbuild, copia assets, inyecta versión). Lee `.env` automáticamente.
  - `build-i18n.mjs`: Genera locales JS desde `translations.yaml`.
  - `electron-build.mjs`: Wrapper de electron-builder con timestamp.
  - `run-tests.mjs`: Runner de tests unitarios.
  - `test-all.mjs`: Resumen estructurado de todos los tests.
  - `telemetry/`: Backend de telemetría (Apps Script + guía de despliegue).
  - `release/`: Scripts de versionado y generación de requisitos.
  - `tools/`: Herramientas de desarrollo (optimización SVG, generadores SVG→PNG de knobs, etc.).
- `.env.example`: Plantilla de variables de entorno (committed).
- `.env`: Variables de entorno locales (gitignored).
