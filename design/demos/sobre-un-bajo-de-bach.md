# «Sobre un bajo de Bach»: la forma

Música electroacústica para el Synthi 100 sobre la Passacaglia en do menor, BWV 582. El tema de ocho compases es el esqueleto: está
siempre, y nunca dos veces de la misma materia. Las variaciones no son de notas, son de timbre. Unos 2 min 30 s.

| | Cuándo | Qué se oye | El tema | De dónde a dónde |
|---|---|---|---|---|
| 1 | 0:00 | **El soplo.** Un golpe de metal, y de su cola cae un viento, muy agudo y a los dos lados, que se pone a cantar | Ruido por dos filtros que resuenan, con portamento, y otros dos que dejan pasar el aire de arriba; empieza aire y acaba silbido | Del ruido a la nota |
| 2 | 0:20 | **La campana.** Cada nota es un golpe de metal distinto: madera, campana, gong. Un cristal contesta con los suspiros de la primera variación | En el modulador en anillo, con muelle; la diferencia de los dos senos es la nota, afinada, y la suma, el metal, que cambia de golpe en golpe | De lo claro a lo torcido; las últimas se derriten. Un segundo de silencio |
| 3 | 0:36 | **El latido.** Un corazón; encima el bajo, a golpes, que habla como una boca | Pulso por el banco de octavas, que abren y cierran las manos; la modulación de frecuencia pasa de temblor a gruñido | Aprieta hasta que el reloj del secuenciador se funde en un tono |
| 4 | 0:53 | **La nube.** Los arpegios de la variación 15, de cristal, perdiéndose en el eco | Largo y grave, debajo | Se espesa, sube, y el sonido empieza a girar |
| 5 | 1:08 | **El rugido.** El clímax. Entra el tema casi solo, a los dos lados, y crece seis decibelios hasta el corte: más brillo, más ruido, más sitio. El tema en tres octavas, dos veces, acelerándose de 138 a 206; la tercera, a la mitad, se queda gritando en la sensible; los arpegios, por el anillo con el ruido; el eco, al borde de desbocarse | A gritos | Hasta un corte en seco, en la sensible |
| 6 | 1:30 | **Nada.** La cola del muelle, y nada | Falta la última nota: el do llega en el hielo | Lo más callado, detrás de lo más fuerte |
| 7 | 1:35 | **El hielo.** Las notas del tema a la vez, quietas; se deslizan una a una, cada una por su lado, hasta juntarse. Arriba, una luz que aparece y se va dos veces; la tercera es la del do mayor. Cruje | Congelado en un acorde | De la nube de alturas a un do mayor, el final que Bach guarda para la fuga |
| 8 | 2:03 | **El soplo, otra vez.** El silbido lo canta entero, despacio, y se le va el aire; la última nota es el golpe del principio | El de la 1, al revés: de la nota al ruido | Vuelve a donde empezó |

**La tensión**: sube de 1 a 3, respira en 4, llega arriba en 5 (1:29), se cae de golpe en 6 y no vuelve a subir.

**Los contrastes**: 1 es agudo y de aire; 2, metal con silencio entre golpes; 3, grave, seco y a compás; 4, agudo y sin suelo; 5, todo el
registro; 6, nada; 7, quieto. Ninguna empieza poniendo una capa encima de la anterior: lo de antes se ha ido, o se convierte en lo que viene.

## Las notas

El tema, los suspiros (variación 1, voz de arriba) y los arpegios (variación 15). De la edición de órgano de
[Mutopia](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=741), de dominio público, hecha sobre la de C. F. Peters (8656), y cotejadas una por una
con el MIDI de [jsbach.net](http://www.jsbach.net/midi/midi_organ.html).

## Lo medido

Con `sonar-partitura.mjs`, `partes-partitura.py` y `afinacion-partitura.py`, canal por canal:

- El rugido es lo más fuerte, unos 5 dB por encima de cualquier otra parte, en tramos de tres segundos y también por encima de 300 Hz.
- El tema, a menos de 10 cents donde canta; en el soplo del principio, tres notas se van a 12-14, que es ruido. **Torcido adrede**: la primera nota del soplo, que aún cae; la cola de cada campana y las tres últimas;
  el latido, que gruñe con la modulación; el bajo del rugido desde la segunda vuelta; y las cuatro últimas del soplo final, que se vuelven aire.

En la aplicación, con `entera.mjs`, `parecido.py` y `freno.mjs` (1-ene-2027), dos tomas en Chromium y dos en Firefox:

- Como lo tocado en Node a menos de 1,5 dB en todos los tramos de tres segundos, menos entre 90 y 102 s: ahí los crujidos del hielo, que van al azar, caen cada vez en un sitio. En dos de
  las cuatro tomas, uno cayó dentro del silencio de la parte 6.
- **El gasto**: el hilo de audio, del 26 % de un núcleo (partes 1 y 2) al 46 % (el rugido; el peor segundo, 47 %). «Del pulso a la nota», 13 %. **Con el procesador frenado 4 veces no cabe en tiempo real en
  ninguna parte**: el reloj del audio baja al 92-94 % en las dos primeras y al 51 % en el rugido, con cortes sin parar. La otra, al 100 %.
- En Firefox, en una máquina sin tarjeta, huecos cortos: 107 y 337 en las dos tomas; con «Del pulso a la nota», 142.
