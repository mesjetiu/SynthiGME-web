# Lo que el proyecto cuenta hacia fuera

Estudio del 30 de diciembre de 2026: quién llega, qué encuentra, qué se hace con cada documento y cuáles faltan. **Es una propuesta**: solo están escritos el `README.md` y una primera `AYUDA.md`, que es el manual del README de antes, sin rehacer. No se ha movido ni borrado nada más.

## En pocas palabras

- **Lo mejor está dentro de la web y desde fuera no se ve.** 63 tutoriales, 14 sonidos de ejemplo y la historia del Gabinete; el README de antes los nombraba de pasada y sin un enlace directo, aunque cada uno lo tiene.
- **El README quería ser portada, manual y ficha técnica a la vez.** 225 líneas sin una imagen del instrumento, y las primeras instrucciones después de hablar de instaladores que no hay.
- **De los 26 documentos de la raíz, solo cuatro eran para quien usa el Synthi** (el README, el multicanal, OSC y la lista de cambios). El resto son para quien programa o cuadernos de trabajo, y nada los distingue en la lista de GitHub.
- **GitHub no dice nada del proyecto**: sin descripción, sin temas y sin enlace a la web.
- **La fidelidad, que es lo más valioso, no se cuenta en ningún sitio que se pueda leer de una vez.** Está repartida en hojas de comprobación por módulo, escritas para quien las hizo.

## Quién llega y qué busca

| Quién | Qué quiere | Qué encontraba | Qué le falta |
|---|---|---|---|
| **El curioso**, con el enlace en el móvil | Ver qué es y que suene | En la web, bien: la llave y la invitación. En GitHub, un muro de texto | Una imagen, una frase y un botón. *Está en el README nuevo* |
| **El músico** | Tocar, guardar, MIDI, grabar, llevarlo a su programa | Tablas con todo, sin orden de importancia | Una ayuda por tareas («quiero grabar», «quiero usar mi teclado»), y descargas |
| **El profesor y su clase** | Por dónde empezar, cuánto dura, cómo tocan varios | Nada pensado para él | Una página de clase: los cursos con su duración, los enlaces de cada tutorial, la sala y qué aparatos valen |
| **Quien estudia el Gabinete o el Synthi 100** | De dónde sale cada cosa, qué es seguro y qué no, y cómo citarlo | Notas internas en `module_research/` | La historia con sus fuentes, la fidelidad de cada módulo en una tabla, y la cita |
| **Fuzzy Gab y la Universidad** | Verse, y ver bien contado su trabajo | Dos líneas arriba y los logos abajo | El rescate y la restauración contados, con enlaces a lo suyo. *Está en el README nuevo* |
| **Quien programa** | Compilar, entenderlo y saber en qué ayudar | Mucho y bueno, pero la puerta es un documento de 197 KB | Un `CONTRIBUTING.md` de una página que diga por dónde se entra |
| **Quien no lee español** | Lo mismo | La web en siete idiomas, y fuera de ella, nada | README y ayuda en inglés. *Un párrafo, en el README nuevo* |

## Lo que hay, y qué se hace con cada cosa

**Para fuera**

| Documento | Cómo está | Qué se hace |
|---|---|---|
| `README.md` | Rehecho en esta rama | Leerlo y decidir |
| `AYUDA.md` | Nuevo, con el manual de antes tal cual | **Rehacer** por tareas |
| `MULTICHANNEL.md` | Vigente; mitad uso, mitad cómo está hecho | **Partir**: el uso, a la ayuda; el resto, fundido con `MULTICANAL-WEB.md` |
| `OSC.md` | Las direcciones valen; el estado que da («en desarrollo») es viejo | **Rehacer la entrada**; lo demás, dejar |
| `CHANGELOG.md` | Al día, pero largo y con detalle de taller | **Dejar**. Al publicar una versión, escribir aparte un resumen de diez líneas para quien la usa |
| `LICENSE` | Bien | Dejar |

**Para quien programa**

| Documento | Cómo está | Qué se hace |
|---|---|---|
| `DEVELOPMENT.md` | Vigente | Dejar en la raíz |
| `ARCHITECTURE.md` | Vigente, repasado hoy; demasiado grande para empezar | Dejar, con una página delante: qué es cada pieza y a dónde ir |
| `MODULE-CREATION-GUIDE.md` | Vigente | Mover a la carpeta técnica |
| `module_research/` | Vigente; su `README.md` es viejo: dice que faltan por hacer módulos que ya están | **Rehacer el índice**, que es lo que abrirá quien venga por las fuentes |
| `capacitor/LEEME.md`, `nativo/LEEME.md`, `tests/audio/README.md`, `scripts/*/README.md` | Vigentes | Dejar donde están, junto a su código |
| `.github/copilot-instructions.md` | Vieja, y repite otras | Reducir a un enlace, o quitar |

**De trabajo interno**

| Documento | Cómo está | Qué se hace |
|---|---|---|
| `HOJA-DE-RUTA.md`, `QUE-FALTA.md`, `TODO.md`, `REFACTORING.md` | Vigentes | Los dos primeros, en la raíz: el README los enlaza. Los otros, a la carpeta interna |
| `CADENA-2.md` | En marcha | A la carpeta interna, **cuando acabe** |
| `TUTORIALES.md`, `SALA-DISTRIBUIDA.md`, `MULTICANAL-WEB.md`, `APLICACION-NATIVA.md`, `ESTRATEGIA-PLATAFORMAS.md` | Vigentes: diseño y decisiones | Mover a la carpeta interna |
| `CADENA-2026-12.md`, `AUDITORIA-2026-09.md`, `REVISION-VISUAL-2026-09.md`, `REVISION-PRIMERA-VISITA-2026-12.md`, `TELEMETRY-PLAN.md` | Terminados; aún se citan | Mover al archivo |
| `MOBILE-RESEARCH.md`, `OSC-BROWSER-RESEARCH.md`, `MULTICHANNEL-RESEARCH.md`, `REVERB-PLAN.md` | Superados por lo que se hizo | Mover al archivo, con una línea que diga qué los sustituye |
| `design/**` | Cuadernos de medidas y capturas | Dejar |
| `CLAUDE.md` | Vigente | Dejar; hay que corregir sus rutas al mover |

Las carpetas serían `documentacion/tecnica/`, `documentacion/interna/` y `documentacion/archivo/`; `docs/` no puede ser, porque es la web publicada. **Mover cuesta**: rutas citadas en el código, los tests y otros documentos. Se hace al final, de una vez, sin otras ramas abiertas y con `tests/tools/documentos.test.js` ampliado.

## El mapa nuevo

En el orden en que se escribirían:

| | Documento | Para quién | Qué cuenta |
|---|---|---|---|
| 1 | `README.md` *(hecho)* | Todos | Qué es, tocarlo, aprender, de dónde viene, cuánto se parece, cómo ayudar |
| 2 | `AYUDA.md` | Quien lo usa | **Por tareas**: empezar, moverse, conectar, los tutoriales, los sonidos, guardar, grabar el sonido, grabar la sesión, MIDI, «no suena» (y ahí, «Cómo está el Synthi»), la sala, clase, concierto, escritorio y Android, atajos. Cada parte enlaza al tutorial que lo enseña. No repite lo que un tutorial ya cuenta |
| 3 | `README.en.md` | Quien no lee español | El README entero, en inglés, y no traducido palabra por palabra |
| 4 | `FUENTES.md` | Quien estudia, y quien duda | Cada fuente y qué se ha tomado de ella; y una tabla con los módulos: de qué plano sale, qué se ha comprobado, qué se ha supuesto y qué falta por oír en la máquina |
| 5 | `HISTORIA.md` | Quien estudia, Fuzzy Gab | EMS y Datanomics, el Gabinete, el rescate y la restauración, y este programa, de 2019 a hoy. De `module_research/gabinete/NOTAS.md`, con las fuentes al pie |
| 6 | `CITATION.cff` | Quien estudia | La cita, en el formato que GitHub convierte en un botón «Cite this repository» |
| 7 | `CONTRIBUTING.md` y plantillas de incidencias | Quien colabora | Cómo avisar de un fallo sin saber de programas; cómo proponer un cambio; qué es fiel y no se toca |
| 8 | La ayuda en inglés | | Cuando la española esté asentada |
| 9 | La mudanza a carpetas | Quien programa | Lo de arriba |

**Y una puerta desde dentro.** La ayuda debería abrirse desde ☰ y desde el menú Ayuda del escritorio: quien está tocando no va a buscarla a GitHub. Toca `src/`, así que va en otro encargo.

### En qué idiomas

- **README y ayuda, en español e inglés.** Son los dos en los que se va a buscar un Synthi 100. Otros cinco idiomas se quedarían viejos con cada cambio.
- **Historia y fuentes, en español**, con un resumen en inglés arriba.
- **Lo técnico y lo interno, solo en español**, como hasta ahora.
- Si los tutoriales llegan a los siete idiomas, se vuelve a pensar la ayuda.

### Lo que enseña GitHub

Propuesto, sin cambiar nada:

- **Descripción**: «El Synthi 100 de Cuenca, en el navegador. Emulación libre del último sintetizador EMS Synthi 100, con tutoriales. · EMS Synthi 100 emulator in your browser.»
- **Web**: `https://mesjetiu.github.io/SynthiGME-web/`
- **Temas**: `synthesizer`, `modular-synth`, `ems-synthi-100`, `synthi-100`, `emulator`, `web-audio`, `audioworklet`, `electroacoustic-music`, `music-education`, `digital-preservation`, `sound-design`, `pwa`, `javascript`.
- **Imagen al compartir**: `src/assets/pwa/vista-previa.jpg`, que ya usa la web.

## Apuntado para Carlos

1. **Hay páginas de un manual en este repo, que es público.** `module_research/manual_ems_1971/spec_pag03.jpg` a `spec_pag07.jpg` son cinco páginas enteras del folleto de EMS de 1971. Va contra la norma de citar los manuales sin publicarlos. Y hay recortes de esquemas en otras carpetas de módulos. Quitarlos del repo es fácil; de la historia de git, no.
2. **La foto del instrumento** que lleva el README (`module_research/mueble/fotos/00_conjunto.jpg`, de 2019) ya era pública, pero no consta de quién es. En una portada debería llevar el nombre.
3. **La financiación** se ha dejado tal cual. No nombra el proyecto subvencionado; en la página de Fuzzy Gab consta «Synthi100. Fondos Históricos Música Electroacústica y su App». Conviene mirar si la ayuda obliga a citarlo con un texto concreto.
4. **El nombre se escribe de tres maneras**: SynthiGME-web, Synthi GME y SynthiGME. El README usa **SynthiGME**, que es el del proyecto de 2019 y el de Android. Lo mismo tendría que decir la web.
5. **«Acerca de», dentro de la web, y la descripción de `package.json`** («Prototype EMS Synthi interface…») hablan aún de un prototipo o de un «port». Se cambian cuando se dé por bueno el README.
6. **Los reportes anónimos**: el README ya no los nombra, porque la web no envía nada. Siguen en la ayuda, al final.
7. **Que lo lea Fuzzy Gab antes de darlo a conocer**, sobre todo la parte del Gabinete.

## De dónde sale lo que afirma el README

| Lo que dice | De dónde |
|---|---|
| El último Synthi 100 que se construyó, hecho para Cuenca; unos treinta en los años setenta | Tesis de Frances Morgan (Royal College of Art, 2020) |
| La historia del Gabinete, el rescate y la restauración | `module_research/gabinete/NOTAS.md`, con cada enlace |
| El comienzo en noviembre de 2019, el máster y el nombre que se contiene a sí mismo | README e historia de git del SynthiGME de SuperCollider |
| «A finales de 2025 se empezó de nuevo» | Primer commit de este repo, 29 de noviembre de 2025 |
| Más de sesenta tutoriales, casi todos con sus fuentes | `src/assets/js/tutoriales/catalogo.js`: 63, y 53 las citan |
| Las comprobaciones contra los planos y lo que no se sabe | `module_research/*/comprobacion_2026-12.md` y `NOTAS.md`; `QUE-FALTA.md` |

Los enlaces a ficheros, tutoriales, sonidos y demostraciones los vigila `tests/tools/documentos.test.js`. Las capturas se rehacen con `node design/portada/capturas.mjs`.
