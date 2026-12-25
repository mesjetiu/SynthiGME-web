# Qué le falta al instrumento

¿Qué le falta a esta emulación para ser el Synthi 100 de Cuenca entero? Las tareas sueltas del programa van en `TODO.md`. Al día el 24 de diciembre de 2026.

**Lo que ya está.** Ninguna fila ni columna rotulada de las dos matrices se ha quedado sin módulo, y cada módulo se ha comprobado contra sus planos en
diciembre de 2026: `module_research/<módulo>/comprobacion_2026-12.md` o `NOTAS.md`. Lo que sigue es lo que aún no.

---

## 1. Lo que falta

*(Los números 1.7 y 1.8 se conservan porque otros documentos los citan.)*

### 1.7 Los enchufes y los cables

**La regleta** (los enchufes entre los paneles de arriba y el pupitre) y la llave de encendido, pedidas por Carlos el 24-dic-2026: `design/regleta/DISENO.md`. Los paneles, la llave y las luces
están hechos (25-dic-2026); quedan las clavijas, la caja de conexiones y MIC AMP (R2 de la cadena).
Lo que sigue es la idea de antes, que para el osciloscopio y el frecuencímetro sigue aplazada.

El Synthi no se conecta solo con pines: tiene enchufes a la vista, y en la web son
decorado. Idea de Carlos (20-dic-2026), **aplazada por él**: que se puedan enchufar y
**dibujar cables** entre ellos, en todo el instrumento y no solo en el osciloscopio.

Lo que hay, y lo que se ganaría:

- **Osciloscopio (Gould OS300), en su frontal**: Ext Trig (disparar con una tercera
  señal: hoy sus botones funcionan, pero sin cable el disparo espera), las entradas CH1 y
  CH2, y la salida Cal 1V (cuadrada de 1 V y ~1 kHz).
- **Frecuencímetro**: RATIO INPUT, sin la que FREQUENCY RATIO y TIME INTERVAL no miden.
- **Regleta de conectores**, bajo los paneles 1 a 4: entradas, salidas individuales, envíos
  y retornos. Es la «regleta funcional» de `module_research/mueble/estudio.md`.

Propuesta, sin decidir: tocar un enchufe, elegir con qué se une y que el cable quede
dibujado encima del mueble, también de lejos; tocarlo otra vez lo quita; se guarda en el
patch. **Un solo sistema para todos los enchufes**, no un menú para cada uno. Por pensar
antes: qué enchufes hay de verdad en cada panel (manuales y fotos), qué une cada cable en
el motor de audio y cómo se dibuja en el lienzo de la vista general.

### 1.8 El Invertor/Buffer

Hecho: `module_research/invertor_buffer/NOTAS.md`.

### 1.9 «Option 1», del panel 4

Un mando dibujado que no hace nada. No tiene fila ni columna en las matrices, y no se ha encontrado para qué servía. Una pista: en la regleta, el enchufe OPTION 1 lleva
pegado «KEYBOARD B».

### 1.10 Los dos amplificadores de micrófono

Podían alimentar dos cualesquiera de las ocho entradas (`module_research/manual_ems_1971/NOTAS.md`). La máquina de Cuenca los tiene: MIC AMP 1 y 2, en la regleta
(`module_research/mueble/fotos/05_regleta_input_amplifiers.jpg`).

---

## 2. Lo que solo puede decir la máquina de Cuenca

Donde los papeles callan se ha puesto lo más razonable. Se resuelve delante del aparato:

| Módulo | Qué no se sabe |
|---|---|
| Eco | a qué nivel recorta, y si una tensión positiva en Mix **quita** eco, como dice el plano |
| Limitadores de pendiente | qué hace el mando a tope: el plano congela la salida y el Handbook habla de 3 s por octava |
| Reverberación | cómo son los muelles: el plano solo trae su dibujo |
| Filtros | dónde dejaron el ajuste de fábrica de la frecuencia |
| Secuenciador | el tope exacto del reloj, y si Master Reset borra lo grabado |
| Teclados | cuánto cae el disparo al volver a disparar |
| Convertidor de altura | dos ajustes de la placa, hallados aquí por ordenador |

El detalle de cada una, en la carpeta del módulo.

---

## 3. Lo que se podría añadir

- **Pines con diodos y condensadores.** Convierten la matriz de un conmutador en un procesador. Son del manual de Belgrado, que es otra máquina: tomar Belgrado por
  Cuenca ya costó errores.
- **Que el «equipo externo» de los envíos y retornos sea otro programa**: un `AudioWorklet` de quien lo usa, u otra pestaña. Hoy son los canales de la tarjeta de sonido.

**Descartado:** la segunda reverberación y el tercer generador de ruido, que salen en papeles de otras versiones y esta máquina no tiene; y la intermodulación entre las
ondas de un mismo oscilador, que con los valores del plano no ocurre.

### Más adelante: ver por dentro cada módulo

Idea de Carlos (24-dic-2026), **para cuando se quiera hacer algo nuevo; ahora no**. Con el botón derecho en un módulo, abrir su **panel de ayuda**:

- **Un esquema de lo que hace, muy gráfico**, que cualquiera entienda sin saber electrónica: qué hace cada mando y por dónde pasa la señal.
- **Vivo**: con los valores que tiene ese módulo en ese momento. Si el oscilador 1 está sonando, se ve la corriente que le llega, la onda que se forma, el cable que la lleva y lo que cambia al girar cada rueda.
  Es un esquema de lo que pasa de verdad dentro del analógico.
- **Los planos de 1982**, detrás, para quien los sepa leer. Son los del Gabinete, y están en los dos libros de Datanomics que se conservan. Ojo: tienen derechos de autor y este repo es público; o se
  redibujan, o se pide permiso.

De qué partir: las hojas de comprobación de cada módulo contra sus planos (`CADENA-2026-12.md`), que ya dicen qué hace cada pieza y con qué voltios; el resaltado del flujo de señal; y los dibujos de los tutoriales
(`tutoriales/dibujos.js`). Empezar por uno, el oscilador.

---

## Fuentes

**Manda el manual técnico de Datanomics de 1982** (planos D100), que es el de esta máquina. El folleto de EMS de 1971 describe la misma arquitectura con **otra
electrónica**: vale para entender para qué está cada módulo, **no para fijar valores**; tres recomendaciones sacadas de él eran erróneas (los voltios por
octava, el banco de octavas y el tercer ruido). El *Handbook for Synthi 100* manda para el uso:
es la edición de Datanomics, con texto de EMS, y sus números de pin no son los de Cuenca.

Los manuales tienen derechos de autor y no están en este repositorio; lo sacado de ellos, en `module_research/` (índice en su `README.md`).
