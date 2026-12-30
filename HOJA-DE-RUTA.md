# Hoja de ruta

Documento de entrada: dónde está el proyecto y qué sigue. El detalle vive en los documentos que se
citan. Al día el 24 de diciembre de 2026.

## Dónde estamos

- **El instrumento está entero.** Suenan todos los módulos que tienen fila o columna en las matrices. Solo queda dibujado, sin
  función, «Option 1», del panel 4 (`QUE-FALTA.md`).
- **Cada módulo, comprobado contra sus planos** de 1982 en diciembre: `module_research/<módulo>/comprobacion_2026-12.md`.
- **Los siete paneles, los teclados y el mueble**, dibujados y cuadrados. La vista general es el mueble entero, con zoom.
- **Para aprender y para empezar**: tutoriales guiados (☰ → Aprender) y catorce sonidos de ejemplo.
- **La sala**: varios aparatos en la misma Wi-Fi tocan un solo Synthi.
- **El escritorio** (Linux y Windows) hace lo mismo que la web, y además OSC y el audio multicanal.
- **Lo que falta es tocarlo.** Está medido y tiene tests, pero mucho no lo ha oído nadie todavía: las listas «Para que Carlos lo
  escuche o lo pruebe» de `CADENA-2026-12.md` y `CADENA-2.md`.

Versiones: la 0.8.0 (marzo de 2026), la 0.9.0 (20-dic: el mueble y la sala) y la 0.10.0 (20-dic: la primera visita). Todavía no hay
ningún instalador para descargar.

## Qué sigue

1. **Lo que está en marcha**, en `CADENA-2.md`: el resto de los tutoriales, los otros seis idiomas y un repaso final con una hoja de escucha.
2. **Que se toque**: lo que salga de escuchar y probar manda sobre lo demás.
3. **Las descargas del escritorio**, cuando se decida publicar una versión. Antes conviene decidir la firma de Windows
   (`design/electron/FIRMA-WINDOWS.md`).
4. **La 1.0**, cuando el instrumento esté probado a mano, módulo por módulo.

Aplazado o sin decidir: los cables entre enchufes (`QUE-FALTA.md`, 1.7) y el motor único, el plugin y SuperCollider (`ESTRATEGIA-PLATAFORMAS.md`).

## Decisiones que siguen valiendo

- **Lo que manda es la web en el navegador** (`AUDITORIA-2026-09.md`).
- **Fondos: solo vectoriales.** Las fotos quedan en `design/` como referencia. El mueble y la sala de detrás sí llevan texturas pequeñas sacadas de ellas.
- **Matrices: como están.** No se recolocan los pines.
- **Los paneles se colocan por cajas absolutas**, con `left/top` o `translate` según quepan en 1/64 px: `REVISION-VISUAL-2026-09.md`.
- **El manual de 1982 manda** sobre cualquier otra fuente (`QUE-FALTA.md`, «Fuentes»).

## Qué documento manda en cada cosa

| Pregunta | Documento |
|---|---|
| ¿Por dónde sigo? | este, y `CADENA-2.md` para lo que está en marcha |
| ¿Qué le falta al instrumento? | `QUE-FALTA.md` |
| ¿Qué tareas sueltas y fallos hay? | `TODO.md` |
| ¿Cómo está hecho por dentro? | `ARCHITECTURE.md` |
| ¿Cómo se compila, se prueba y se publica? | `DEVELOPMENT.md` |
| ¿Cómo se añade un módulo? | `MODULE-CREATION-GUIDE.md` |
| ¿De dónde sale el circuito de un módulo? | `module_research/<módulo>/` |
| ¿Cómo aprende a usarlo quien no sabe? | `TUTORIALES.md` |
| ¿Cómo se colocan los paneles? | `REVISION-VISUAL-2026-09.md` |
| ¿El mueble, la perspectiva y la sala de detrás? | `module_research/mueble/estudio.md` |
| ¿Por qué va fluido, y cuánto? | `design/zoom-general/ESTUDIO.md` (la vista) y `design/coste/LEEME.md` (el sonido) |
| ¿Varios aparatos tocando un mismo Synthi? | `SALA-DISTRIBUIDA.md` |
| ¿OSC y multicanal? | `OSC.md`, `MULTICHANNEL.md`, `MULTICANAL-WEB.md` |
| ¿Plugin, aplicación nativa, SuperCollider? | `ESTRATEGIA-PLATAFORMAS.md` (estudio, sin decidir); la aplicación con sonido propio, `APLICACION-NATIVA.md`; **el motor en C++, decidido el 30-dic-2026 y en marcha**, `MOTOR-NATIVO.md` |
| ¿Está sano el código? | `AUDITORIA-2026-09.md`, y `npm test` |
