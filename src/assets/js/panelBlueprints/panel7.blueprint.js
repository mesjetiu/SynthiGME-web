// ═══════════════════════════════════════════════════════════════════════════
// Panel 7 (Output Channels) Blueprint
// ═══════════════════════════════════════════════════════════════════════════
//
// Este archivo define la ESTRUCTURA VISUAL del Panel 7 del Synthi 100.
// Para PARÁMETROS de audio (rangos, curvas, calibración), ver los configs por módulo:
//   - configs/modules/outputChannel.config.js
//
// ─────────────────────────────────────────────────────────────────────────────
// SEPARACIÓN BLUEPRINT vs CONFIG
// ─────────────────────────────────────────────────────────────────────────────
//
// Los archivos de panelBlueprints siguen una convención de dos archivos:
//
// 1. *.blueprint.js — ESTRUCTURA (este archivo)
//    - Layout visual (posiciones, tamaños, grid)
//    - Slots y distribución de módulos
//    - NO contiene valores numéricos de parámetros de audio
//    - NO contiene channelCount (eso va en outputChannel.config.js)
//    - NO contiene listas de controles (eso va en el config de cada módulo)
//    - NO contiene mapeo a filas/columnas de matriz (eso va en panel5/panel6 blueprints)
//    - NO contiene routing (eso va en los configs de cada módulo)
//
// 2. configs/modules/*.config.js — PARÁMETROS (uno por tipo de módulo)
//    - Rangos de frecuencia, ganancia, etc.
//    - Curvas de respuesta (linear, exponential)
//    - Valores iniciales de knobs/faders
//    - Número de instancias (count)
//    - Calibración por módulo
//
// ─────────────────────────────────────────────────────────────────────────────
// CONTENIDO DEL PANEL 7 (Synthi 100)
// ─────────────────────────────────────────────────────────────────────────────
//
// Fila superior (placeholders con controles visuales, sin audio aún):
//   - Joystick Left  (knobs: Range Horizontal, Range Vertical + pad joystick)
//   - Sequencer Operational Control (8 switches + 8 botones + knob Clock Rate)
//   - Joystick Right (knobs: Range Horizontal, Range Vertical + pad joystick)
//
// Fila inferior:
//   - 8 Output Channels (cada uno con Filter, Pan, Switch y Level Fader)
//
// Para conexiones a matrices de audio (Panel 5) y control (Panel 6),
// ver la referencia cruzada al final de este archivo.
//
// ═══════════════════════════════════════════════════════════════════════════

import { p7y, p7h, p7hueco } from '../utils/panel7Geometry.js';

export default {
  schemaVersion: 2,
  panelId: 'panel-7',

  // Mostrar/ocultar marcos de todos los módulos del panel.
  // true  → marcos visibles (útil para posicionar contra imagen de fondo)
  // false → marcos invisibles (aspecto final limpio)
  showFrames: false,

  // ─────────────────────────────────────────────────────────────────────────
  // CONFIGURACIÓN DEL LAYOUT VISUAL
  // ─────────────────────────────────────────────────────────────────────────

  // Cada módulo se coloca con una caja absoluta box: { x, y, w, h } en px
  // del panel (760 × 814: P7.alto). Mover o redimensionar un módulo no
  // mueve ningún otro. Ver utils/panelBox.js y REVISION-VISUAL-2026-09.md.
  //
  // Las medidas se tomaron en el panel cuadrado (760 × 760, la foto
  // recortada, que estiraba el contenido en vertical) y van tal cual,
  // llevadas al panel real con utils/panel7Geometry.js: p7y para las
  // posiciones (y' = 60 + 0,952·y), p7h para los altos de las cajas y
  // p7hueco para los huecos entre piezas, que no se encogen: así los
  // centros de los mandos caen en p7y de los de antes, donde los pone el
  // fondo (fase B de module_research/mueble/pupitre-foto.md).
  //

  layout: {
    // ── Fila superior: Joystick Left | Sequencer | Joystick Right ───────
    // Joystick Left: 2 columnas (knobs | pad)
    joystickLeft: {
      box: { x: 37, y: p7y(89), w: 215, h: p7h(240) },

      knobs: ['Range Horizontal', 'Range Vertical'],
      knobColors: ['yellow', 'yellow'],  // Ambos knobs amarillos (Synthi 100 original)
      knobTypes: ['normal', 'normal'],
      // 65 genera la clase knob--65, que no existe: se ve a 60 px (el tamaño
      // por defecto). Se conserva así (REVISION-VISUAL-2026-09.md).
      knobSize: 65,
      padSize: 120,

      // Ajuste fino interno del joystick izquierdo
      layoutGap: 6,                 // gap entre columna de knobs y joystick pad
      knobsGap: p7hueco(23, 60),     // gap vertical entre knobs (de 60 px)
      // Offsets de la columna de knobs y del pad. Los dos van centrados en
      // la caja, y su centro quedaba 7 px por encima del de la caja más el
      // offset (40): K·(40 − 7) + 7 lo deja en p7y del de antes.
      knobsOffset: { x: 15, y: p7hueco(40, -7) },
      padOffset: { x: 13, y: p7hueco(40, -7) },
      knobOffsets: [                // offsets por knob [RangeY, RangeX]
        { x: 0, y: 0 },
        { x: 0, y: 0 }
      ]
    },

    // Sequencer Operational Control
    sequencer: {
      box: { x: 254, y: p7y(89), w: 252, h: p7h(240) },

      switches: [// 'Record when down' serigrafiado en Synthi 100
        'A/B+ Key 1', 'B', 'C+ Key 2', 'D',
        'E+ Key 3', 'F', 'Key 4', 'Run Clock / Stop Clock' 
      ],
      buttons: [
        'Master Reset', 'Run Forward', 'Run Reverse', 'Stop',
        'Reset Sequence', 'Step Forward', 'Step Reverse', 'Test O/P'
      ],

      // Cada mando en su sitio de la foto, en px del panel (medido en
      // module_research/panel7/mandos.md). Las columnas son las del fondo
      // (generar_panel7.py, COL_SEQ): rótulos, interruptores y teclas van
      // en x = x0 + step·i.
      columns: { x0: 269.3, step: 31.43 },
      // Interruptores: centro de la tuerca en y 152,5. La caja es la del
      // dibujo del interruptor (toggle-switch.svg, que es tan ancho como su
      // tuerca): 13 px, la tuerca de la foto.
      switchRow: { y: p7y(152.5), width: 13, height: 23.25 },
      // Teclas: canto de arriba, ancho y alto. De frente son cuadradas: el
      // pie de las de la foto, que apoya en la chapa y no se desplaza con la
      // perspectiva (27,5 de ancho, abajo en y 237,3). Imagen:
      // src/assets/panels/panel7_tecla.svg (generar_mandos.py). La tecla
      // no se encoge: se apoya por el pie, que es lo que está en la chapa
      // (237,3 → p7y), y sube sus 27,5.
      keyRow: { top: p7y(237.3) - 27.5, width: 27.5, height: 27.5 },
      clockRateKnobColor: 'white',      // color del knob Clock Rate
      clockRateKnobType: 'slowMotion',  // en el Synthi 100, dial de cámara lenta (cromado, 0–9)

      // Retoques finos por mando (8 + 8), en px; se suman a su sitio
      switchOffsets: [
        { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
        { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }
      ],
      buttonOffsets: [
        { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
        { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }
      ],

      // Dial Clock Rate (de cámara lenta, ui/slowMotionDial.js), bajo RESET
      // SEQUENCE y a la derecha de CLOCK RATE: centro y diámetro del de la foto
      clockRate: {
        label: 'Clock Rate',
        cx: 380,
        cy: p7y(289.5),
        size: 55
      }
    },

    // Joystick Right: 2 columnas invertidas por CSS (pad | knobs)
    joystickRight: {
      box: { x: 508, y: p7y(89), w: 215, h: p7h(240) },

      knobs: ['Range Horizontal', 'Range Vertical'],
      knobColors: ['yellow', 'yellow'],  // Ambos knobs amarillos (Synthi 100 original)
      knobTypes: ['normal', 'normal'],
      // 65 genera la clase knob--65, que no existe: se ve a 60 px (el tamaño
      // por defecto). Se conserva así (REVISION-VISUAL-2026-09.md).
      knobSize: 65,
      padSize: 120,

      // Ajuste fino interno del joystick derecho
      layoutGap: 6,
      knobsGap: p7hueco(23, 60),
      knobsOffset: { x: -15, y: p7hueco(40, -7) },
      padOffset: { x: -13, y: p7hueco(40, -7) },
      knobOffsets: [
        { x: 0, y: 0 },
        { x: 0, y: 0 }
      ]
    },

    // ── Fila inferior: 8 Output Channels, una caja por canal ────────────
    outputChannels: {
      boxes: [
        { x: 38.25, y: p7y(329), w: 85, h: p7h(425) },  // 1
        { x: 123.75, y: p7y(329), w: 85, h: p7h(425) },  // 2
        { x: 209.25, y: p7y(329), w: 85, h: p7h(425) },  // 3
        { x: 294.75, y: p7y(329), w: 85, h: p7h(425) },  // 4
        { x: 380.25, y: p7y(329), w: 85, h: p7h(425) },  // 5
        { x: 465.75, y: p7y(329), w: 85, h: p7h(425) },  // 6
        { x: 551.25, y: p7y(329), w: 85, h: p7h(425) },  // 7
        { x: 636.75, y: p7y(329), w: 85, h: p7h(425) }   // 8
      ]
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // CONFIGURACIÓN VISUAL INTERIOR DE CADA OUTPUT CHANNEL (defaults)
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Valores generales que aplican a todos los output channels.
  // Cada canal puede sobrescribir cualquier propiedad en su módulo
  // (ver modules.oc1.ui, etc.). Se hace merge shallow: lo que el módulo
  // defina gana sobre estos defaults.
  //
  outputChannelUI: {
    // Knobs (filter, pan)
    knobSize: 60,            // px — diámetro del knob
    knobInnerPct: 76,        // % — círculo interior respecto al exterior
    knobGap: p7hueco(23, 60), // px — gap vertical entre los 2 knobs (Filter y Pan)
    knobRowOffsetX: 0,       // px — desplazamiento horizontal de la fila de knobs
    // px — desplazamiento vertical de la fila de knobs: 20 en el panel
    // cuadrado, del relleno de arriba (7) y medio knob (30), que no se encogen
    knobRowOffsetY: p7hueco(20, 37),
    
    // Colores del centro de cada knob (2 knobs, Synthi 100 original)
    knobColors: [
      'blue',    // 0: Filter
      'white'    // 1: Pan
    ],

    // Tipos de knob para Output Channels
    knobTypes: [
      'bipolar', // 0: Filter (-5 a +5)
      'bipolar'  // 1: Pan (-5 a +5)
    ],

    // Fader de nivel (Level). Va en su sitio exacto, en px del panel, fuera
    // del flujo de los mandos de arriba. Medido en la foto
    // (module_research/panel7/mandos.md): el borde de arriba del asa es el
    // índice y recorre la escala serigrafiada del fondo, de la raya del 10 a
    // la del 0. A cero, el pie del asa queda al final de la ranura (723,3),
    // como en la foto; a 10 su canto llega a la raya del 10 sin tapar LEVEL.
    fader: {
      scaleTop: p7y(583.7),        // raya del 10
      scaleBottom: p7y(697.2),     // raya del 0
      // Imagen del asa (src/assets/panels/panel7_asa.svg, de
      // design/panels/Panel7/generar_mandos.py): 26,1 px de asa centrada en
      // el eje del canal, más el sitio de su sombra. Si se regenera con
      // otro tamaño, cambiarlo aquí (lo comprueba un test).
      capWidth: 36,
      capHeight: 30.1
    },

    // Espaciado vertical entre los knobs y el botón on/off: 30 en el panel
    // cuadrado; 84 = relleno de arriba (7) + primer knob (60) + medio
    // interruptor (17), lo que no se encoge hasta el centro del interruptor
    knobButtonGap: p7hueco(30, 84),

    // Botón On/Off (vertical)
    // Arriba = ON, abajo = OFF
    buttonSize: {
      width: 18,
      height: 30,
      indicator: 8,
      scale: 0.85             // factor de escala uniforme del toggle (ej: 1.5 = 50% más grande)
    },

    // Padding interno del contenido (espacio entre borde del marco y controles)
    contentPadding: { top: 6, right: 4, bottom: 8, left: 4 }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // OVERRIDES VISUALES POR MÓDULO
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Permite ajustar la apariencia visual de cada módulo individual respecto
  // a los defaults de su tipo (outputChannelUI).
  //
  // Los datos de identidad (id, title), parámetros de audio (knobs, rangos,
  // curvas) y ruteo están en configs/modules/outputChannel.config.js.
  //
  modules: {
    // ── Fila superior (placeholders sin funcionalidad) ──────────────────
    joystickLeft: {
      visible: true,
      // ui: { }  — overrides visuales del joystick izquierdo.
      // Soporta: knobSize, padSize, layoutGap, knobsGap, knobsOffset, padOffset, knobOffsets
    },

    // visible: false → módulo oculto (ocupa espacio pero invisible y no interactivo)
    sequencer: {
      visible: true,
      // ui: { }  — overrides visuales del sequencer.
      // Soporta: columns, switchRow, keyRow, switchOffsets, buttonOffsets,
      //          clockRate { label, cx, cy, size }
    },

    joystickRight: {
      visible: true,
      // ui: { }  — overrides visuales del joystick derecho.
      // Soporta: knobSize, padSize, layoutGap, knobsGap, knobsOffset, padOffset, knobOffsets
    },

    // ── Fila inferior: Output Channels 1-8 ──────────────────────────────
    oc1: { visible: true },
    oc2: { visible: true },
    oc3: { visible: true },
    oc4: { visible: true },
    oc5: { visible: true },
    oc6: { visible: true },
    oc7: { visible: true },
    oc8: { visible: true }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CONEXIONES A MATRICES (Panel 5 y Panel 6)
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Las conexiones de los módulos del Panel 7 a las matrices de audio y
  // control se declaran en los blueprints de cada matriz (fuente única de verdad):
  //
  //   - panel5.audio.blueprint.js
  //     · destinations: output channels 1-8 (columnas 42-49)
  //
  //   - configs/modules/outputChannel.config.js — parámetros de audio por canal
  //
  // Routing: Los Output Channels reciben señal de los Output Buses (1-8)
  // de la matriz y la envían a las salidas físicas del sistema de audio.
  //
};
