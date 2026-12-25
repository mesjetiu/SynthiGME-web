# Archivos fuente SVG

Archivos de diseño editables en Inkscape. Estos son los **archivos fuente** que se procesan para generar los SVG optimizados en `src/assets/panels/`.

## Estructura

```
Panel1/   → panel1_source.svg (archivo Inkscape editable)
Panel2/   → panel2_source.svg
Panel4/   → panel4_source.svg
...
Panel6/   → panel6_source.svg
```

## Flujo de trabajo

1. **Editar** en Inkscape: `design/panels/PanelN/panelN_source.svg`
2. **Optimizar** con el script:
   ```bash
   npm run optimize:svg -- design/panels/Panel3/panel3_source.svg src/assets/panels/panel3_bg.svg
   ```
3. **Verificar** el resultado en la app

## Convenciones

- Usar guiones bajos en nombres de archivo: `panel3_source.svg`
- Sin espacios en nombres de carpetas
- Archivos fuente con sufijo `_source` para distinguirlos de los optimizados

## Paneles generados por script

- `Panel7/panel7_source.svg` lo genera `Panel7/generar_panel7.py` (medidas
  sobre la foto, en px del panel 760×760; necesita `fontTools`). El SVG sigue
  siendo el fuente: se puede retocar en Inkscape, y entonces el script deja de
  ser la referencia. Cómo se midió y por qué cada cosa:
  `module_research/panel7/fondo_vectorial.md`.
- `Panel2/panel2_source.svg` lo genera `Panel2/generar_panel2.py`, igual:
  `module_research/panel2/fondo_vectorial.md`.
- `Panel4/panel4_source.svg` lo genera `Panel4/generar_panel4.py`, igual:
  `module_research/panel4/fondo_vectorial.md`.
- `Panel1/panel1_source.svg` lo genera `Panel1/generar_panel1.py`, igual:
  `module_research/panel1/fondo_vectorial.md`.
- `Panel5/panel5_source.svg` y `Panel6/panel6_source.svg`: los rótulos (capa
  «rótulos (generado)») los pone `Matrices/generar_matrices.py` desde la tabla
  `Matrices/rotulos_panelN.json`; la foto y las líneas siguen siendo de
  Inkscape. Se pueden retocar a mano, pero los rótulos, mejor en la tabla:
  `module_research/matrices/fuente.md`. Al optimizar, las letras sueltas se
  juntan en un solo trazado (`scripts/tools/juntar-letras.mjs`): 1400 dibujos aparte
  eran casi todo lo que tardaba la tarjeta en pintar el panel.
- Las piezas que comparten los generadores (fuentes con fontTools, rótulos en
  Microgramma como `<text>` y en otras fuentes a trazos, líneas, ▼, flechas,
  tornillos, barras con el título calado, capas) están en `piezas_svg.py`.

Al optimizar, la salida ha de llamarse como el fondo (`src/assets/panels/panelN_bg.svg`): `optimize-svg.mjs` saca
de ese nombre el prefijo de las clases, y con otro los estilos de un panel alcanzan a los demás.

    node scripts/tools/optimize-svg.mjs design/panels/Panel4/panel4_source.svg src/assets/panels/panel4_bg.svg
