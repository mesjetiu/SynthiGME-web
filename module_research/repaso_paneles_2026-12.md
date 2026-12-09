# Repaso de todos los paneles con el mismo listón (diciembre 2026)

Encargo de Carlos (8-dic): aplicar a todos los fondos lo aprendido en los
últimos (el 4 y el 1), y revisar los mandos de `design/knobs/` contra las
fotos y su uso en la web. Primero el inventario (este documento); después,
rehacer lo necesario, panel a panel. **Los mandos del osciloscopio del 2 no
se tocan**: Carlos decidió que serán los del Gould OS300 y va aparte
(`module_research/panel2/fondo_vectorial.md`).

## El listón (lo que tienen el 4 y el 1)

1. `text-rendering="geometricPrecision"` en la raíz del SVG: sin él Chrome
   separa las letras pequeñas de la Microgramma más de lo que dicen sus
   métricas (hasta 1,5 px en una palabra) y los rótulos se salen de la tinta
   medida.
2. **Flechas grabadas curvas** (`flecha_grabada()`): tallo Bézier cuadrático
   y punta cóncava con las barbas separadas, **medidas** ajustando el modelo a
   la plantilla promediada de todas las flechas de su tipo. Cada panel tiene
   las suyas (las del 4 tienen la punta de ~8 px; las del 1, de ~3,7).
3. **▼ medidos** con un modelo desenfocado sobre la plantilla, no a ojo.
4. Adornos de cada mando como **`<use>` en el centro del mando del
   blueprint**, más el desplazamiento de su serigrafía medido por
   correlación (tablas `AJUSTE_*`), y un test que los ata al blueprint.
5. **Grueso de letra decidido en la mezcla con la foto**: rótulos en Medium
   engordada 0,32; Bold donde la foto es más gruesa; sin engordar donde es más
   fina (INVERTOR/BUFFER en el 4; ENVELOPE LEVEL y el DELAY/FEEDBACK del eco
   en el 1).
6. Rótulos que no son Microgramma, **a trazos y estirados a la tinta medida**.
7. Líneas de los marcos por su recta medida (el 1) o por la media (el 4),
   con el grosor medido (2 px en el 4, 1 px en el 1).

Las herramientas para medir todo esto están en `design/panels/medir/`.

## Inventario, panel a panel

| | geometricPrecision | Flechas | ▼ | Adornos atados al blueprint | Letras | Otros |
|---|---|---|---|---|---|---|
| **1** | sí | grabadas, medidas | medidos | sí, con test | medidas en la mezcla | — |
| **4** | sí | grabadas, medidas | medidos | sí, con test | medidas en la mezcla | — |
| **7** (hecho el 9-dic; antes:) | **no** | **viejas** (`flecha_curva`: tallo fino curvado hacia fuera y punta pequeña; en la foto la punta es larga y cóncava, como en el 4) y `flecha_recta` dobles en los joysticks | a ojo (6,0 de ancho) | no: un canal y siete clones a 85,5 px | low/high/left/right/OFF en **Bold**; en la foto parecen más finas | mezclado con la foto, FILTER y su ▼ salen ~1 px corridos |
| **2** (hecho el 9-dic; antes:) | **no** | puntas sueltas (`punta()`): resultaron ser del Gould; el frecuencímetro no tiene flechas | a ojo | parcial (`<use>` por columna) | Medium engordada | osciloscopio: no tocar |
| **3** (hecho el 9-dic; antes:) | **no** | no dibujaba ninguna; faltaban las de la fila de abajo | dibujados a mano | no (SVG hecho a mano en Inkscape, sin generador) | Microgramma Bold en `<text>` | dibuja los «quesitos» (el segmento negro de la escala) en el fondo; los demás paneles no (se quedan: son de la chapa) |
| **5** (matriz de audio; hecho el 9-dic, antes:) | **no** | — | — | — | 434 `<text>` en **Nubolts Rounded Free**, que la web **no carga**: se ven en la sans-serif del sistema | pines: no se mueven (decisión del 26-nov) |
| **6** (matriz de control; hecho el 9-dic, antes:) | **no** | — | — | — | rótulos a trazos | pines: no se mueven |
| Teclados | — | — | — | — | sin texto | — |

Pendiente de inventariar con lupa (no se ha mirado aún):
- Los mandos de `design/knobs/` (`toggle-switch.svg`, `rotary-switch.svg`,
  `knob*.svg`, `toggle-preview.html`) contra las fotos y contra lo que pinta
  la web.
- Los colores: todos usan el marrón casi negro del 3 (`#28170b`) para los
  rótulos y negro para marcos y barras; el 4 añade los grises de la placa.

## Progreso

- **Matrices (5 y 6): hechas** (9-dic). Generador
  (`design/panels/Matrices/generar_matrices.py`) desde una tabla de rótulos:
  Roboto Regular a trazos (`<defs>` + `<use>`), verticales apilados de pie,
  título en Microgramma, `geometricPrecision`, numeración al centro de su
  casilla; las líneas, exactamente las de antes (el lienzo del 6 estaba
  desplazado y se corrigió). Mezcla, test (`matricesBackground.test.js`) y
  referencia visual. Para Carlos: el 6 sin foto (apilados por analogía) y las
  licencias de `design/fonts/`. Detalle en `module_research/matrices/fuente.md`.
  Siguiente: el **5 del orden, todos los mandos**.
- Matrices, antes: investigado y decidido (9-dic). Los
  números y rótulos no iban en Nubolts sino en la `sans-serif` de cada
  máquina (el 5) o convertidos a curvas desde DejaVu Sans Bold (el 6); la
  chapa lleva una palo seco neogrotesca ligera y muy espaciada, con los
  verticales en letras apiladas, y «AUDIO SIGNALS» en Microgramma. Se hará
  con **Roboto (OFL) a trazos** desde un generador. Detalle, medidas y lo que
  queda: `module_research/matrices/fuente.md`.
- **Panel 3: hecho** (9-dic): pasa a generador (`generar_panel3.py`,
  `panel3_bg.svg`), normalizado como los planos: los 12 osciladores son el
  mismo dibujo con `<use>` en su mando 1 y un desplazamiento común; la fila
  de abajo, a una sola altura. ▼, quesitos, flechas (las que faltaban) y
  gruesos medidos; comprobado por correlación (≤ 0,25 px de media) y
  mezcla; test y referencia visual. Quedan tres preguntas para Carlos
  (paso y altura de los mandos de la web, fotos sueltas): detalle en
  `module_research/panel3/fondo_vectorial.md`. Siguiente: **las
  matrices**, con una pregunta antes para Carlos: los números van en
  Nubolts Rounded Free, que la web no carga (se ven en la sans-serif del
  sistema): ¿a trazos, cargar la fuente o la de la foto?
- **Panel 2: hecho** (9-dic): ▼ medidos, ▼ y cifras con `<use>` en cada
  mando y su `AJUSTE`, gruesos comprobados (se quedan) y tres rótulos del
  frecuencímetro corregidos. Detalle en `module_research/panel2/fondo_vectorial.md`,
  «Repaso de diciembre». Siguiente: el **panel 3**.
- **Panel 7: hecho** (medido el 8-dic, generador, mezcla, test y
  referencia visual el 9). Detalle en `module_research/panel7/fondo_vectorial.md`,
  «Hecho en el generador». Siguiente: el **panel 2**.
- Panel 7, lo medido el 8-dic: Plantillas,
  ▼, flechas (sencillas y dobles), rótulos, gruesos y el desplazamiento de
  cada parte de cada mando: `module_research/panel7/fondo_vectorial.md`,
  sección «Repaso de diciembre». Lo que más pesa: la serigrafía de los
  canales 5–8 va ~1,7 px a la izquierda del paso de 85,5 (los agujeros no);
  las minúsculas no son más finas sino más pequeñas (x 2,6, no 3,1) y siguen
  en Bold; las flechas son como las del 4. Siguiente: el generador, la
  mezcla, el test y la referencia visual del 7.

## Orden propuesto

1. **Panel 7**: `geometricPrecision`; flechas grabadas medidas (low/high y
   left/right, y las dobles de los joysticks); ▼ medidos; adornos con `<use>`
   en cada mando y su `AJUSTE`; grueso de las minúsculas. Es lo que más se
   nota.
2. **Panel 2**: `geometricPrecision`; ▼ y puntas medidos; repaso de gruesos.
   Sin tocar el osciloscopio.
3. **Panel 3**: comparar con la foto; decidir con Carlos si se pasa a
   generador (como los demás) o se retoca el SVG a mano.
4. **Matrices**: la fuente de los números (Nubolts no se carga): o se pasa a
   trazos, o se carga la fuente, o se cambia a la de la foto. Preguntar.
5. **Todos los mandos** (encargo de Carlos, 9-dic): knobs, verniers,
   faders, conmutadores, botones… (`design/knobs/` y lo que pinte la web),
   contra las fotos y su uso. Los hizo a mano, con ayuda de IA, y se pueden
   mejorar: que toda la interfaz quede dibujada de la forma más correcta y
   uniforme posible, ya como versión final.
6. **Normalización de todo, «como los planos del constructor»** (Carlos,
   9-dic). Las fotos están hechas con el móvil, de cerca: tienen
   perspectiva y deformaciones, y Carlos las rectificó a mano para que los
   bordes quedaran rectos. Las derivas de un píxel arriba o abajo, los
   rótulos que «suben hacia la derecha», los canales corridos… son de la
   foto (o, alguna, de fabricación), no del diseño. Al terminar el repaso:
   cada panel en una rejilla regular (pasos, filas y columnas como los
   dibujaría el constructor), con la misma apariencia pero sin calcar esas
   derivas. Las tablas `AJUSTE_*` medidas quedan como documentación de la
   foto, no como dibujo. Si para eso hay que mover algún mando de la web
   (aunque sea poco), o los pines de las matrices (decisión del 26-nov: no
   se mueven), preguntar antes.

Cada paso, con su referencia visual regenerada solo para el panel que
cambia y un test que lo fije.
