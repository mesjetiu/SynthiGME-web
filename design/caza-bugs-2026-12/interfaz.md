# Caza de fallos, diciembre de 2026: interfaz y usabilidad

Zona: `src/assets/js/ui/` (salvo matriz, colores de pin, audio y grabación),
`src/assets/js/navigation/`, `src/assets/css/`, `index.html` y los textos.
Se ha mirado con la web compilada en Chromium, a 1280×800 (tableta), ventana de
escritorio, 764×324 (móvil apaisado) y 360×764 (móvil de pie).

## Arreglado

| Qué pasaba | Causa | Arreglo |
|---|---|---|
| Se veían claves en crudo (`settings.shortcuts.undo`, `osc.log.empty`…) | Textos usados en el código que no estaban en `translations.yaml` | Añadidos en los siete idiomas; `tests/i18n/locales.test.js` cruza el código con los textos |
| Al cambiar de idioma, media ventana de Ajustes seguía en el anterior hasta recargar | Cada rótulo tenía que refrescarse a mano y faltaban decenas | `rotular()` marca el elemento y `setLocale` retraduce todo lo marcado; `tests/ui/idiomaEnCaliente.test.js` |
| «Borrar todas» de MIDI usaba el `confirm()` del navegador, y los fallos de importar no lo parecían | Restos de antes de tener diálogos propios | `ConfirmDialog` y aviso de error; `tests/ui/ajustesMidi.test.js` |
| Había una sección de latencia que no se montaba nunca | Código muerto | Quitada con sus textos |
| Ajustes recomendaba «Ventanas», que no es el modo por defecto | Texto antiguo | «(recomendado)» pasa a «General con zoom» |

## Localizado y pendiente

- [ ] A 360 px, el ✕ del aviso de girar el móvil queda medio fuera.
- [ ] A 360 px, los campos de los atajos y «Añadir destino» de OSC se salen.
- [ ] A 764×324, la cabecera y el desplegable de Ajustes dejan unos 110 px útiles.
- [ ] En «Acerca de», rótulo y nombre salen pegados en algún idioma (checo).
- [ ] Escape con un diálogo encima de Ajustes o de Patches cierra los dos.
- [ ] Los atajos de teclado actúan con un diálogo abierto; una tecla mantenida
      repite el conmutador; los dígitos no van en teclados checo y francés.
- [ ] `ConfirmDialog` hereda los textos de los botones y la casilla del anterior;
      el foco se escapa del diálogo y no vuelve a donde estaba.
- [ ] Barra rápida: `visible` siempre sale verdadero, el silencio flotante no
      actualiza su etiqueta y el menú de ventanas no se cierra con Escape.
- [ ] Textos fijos: `app.js` («Error crítico al iniciar»), la pista del huevo de
      pascua, `Shortcut: …` en los rótulos de panel, `aria-label` de los canales
      de salida, `Clear` en Ajustes.
- [ ] `patchBrowser.js`: el aviso de error al cargar no lleva nivel de error.
- [ ] «Atrás» de Android cierra la app instalada.
- [ ] Prefijo OSC: se normaliza a `/…/` y el valor por defecto no lleva barras.
- [ ] De otras zonas: un pin que no se puede conectar sigue dibujado; el diálogo
      suelto de grabación no se puede abrir; Audio y Grabación no se retraducen.

## Visto y no tocado

- **Pines: un solo toque.** Es un ajuste nuevo, no un fallo: se queda en `TODO.md`.
