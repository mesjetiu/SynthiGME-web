# La reverberación de muelle, comprobada (diciembre de 2026)

La del panel 1. Las páginas son las del PDF, en el repo de los manuales; lo citado está allí afinado a vista. Donde choque con `NOTAS.md`, que es de septiembre, vale esto.

- **C**: el circuito, D100-16 C1 (PDF 46). **L**: la placa, «issue 2» (PDF 71). **W**: los mandos (PDF 97). **HB**: Handbook (PDF 51 y 52).
- 1 unidad digital son 4 V. El circuito, resuelto aparte desde las piezas y comparado con lo que suena: `node design/reverb/circuito.mjs`.

## De cada cosa

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Los dos muelles** | **En paralelo**: uno de 35 ms y otro de 40 | HB; C: un solo excitador | uno detrás del otro: un eco cada 75 ms | ***en paralelo*** |
| **Cómo suena un muelle** | Lo agudo tarda más que lo grave, y cada vuelta lo separa más: de ahí el chasquido que se estira | estudios publicados (abajo) | dos retardos sin más | ***se separa***: a 4400 Hz, unos 8 ms más que a 500 en el primer viaje |
| **Lo que dura** | 2,4 s, como mucho | HB | 2,4 s | igual en lo grave; lo agudo se va antes |
| **La mezcla** | Dos 3080, uno para la directa y otro para los muelles. La directa, sola hasta 2,2 del mando y apagada desde 7,9; en medio, las dos | C: IC2 a IC5, TR3, TR4; L: R14 | un cruce en línea recta de 0 a 10 | ***la de los 3080*** |
| **Tensión en la matriz** (panel 6, 1) | Suma con el mando, que da de −12 a +12 V. Positiva, más reverberación. De una punta a otra hacen falta unos 14 V | C: R8, R9; W | con ±2 V, entera (es de la hoja de 1971, otra máquina) | ***la del circuito*** |
| **Entrada** | ×0,68, con tope a unos 9,3 V | C: R1, IC1, TR1, TR2 | una saturación suave, inventada | ***la del circuito*** |
| **Los 3080** | Redondean lo fuerte: con 4 V de entrada ya se nota | C: R5, R6 | — | ***redondean*** |
| **Lo grave** | A los muelles les llega de 48 Hz para arriba | C: C3, R31 | todo | ***desde 48 Hz*** |
| **Lo agudo** | La directa, hasta 12,4 kHz | C: C8, R23 | todo | ***hasta 12,4 kHz*** |
| **Salida** | ×4,3 detrás del mando, con tope en 10,5 V. A tope, la directa gana ×5,8 y sale **invertida** | C: R26, R27, IC8 | ×1, sin tope, sin invertir | ***las tres cosas*** |
| **Level** | 10K logarítmico, delante del ×4,3 | W | logarítmico, al final | ***en su sitio*** |

La entrada, la salida y la columna de control, probadas en la aplicación entera.

## Lo que no consta o no es exacto

- **R14**: el plano dice 27K, y la placa, que es posterior, 2K7. Con 27K los muelles estarían siempre a tope o apagados; con 2K7 las dos mitades del mando salen iguales. Se ha tomado 2K7.
- **Los muelles no están en el plano.** De ellos solo se sabe lo que tardan y lo que dura la cola. Son estimados, y están juntos en `muelles`, en `configs/modules/reverberation.config.js`:
  - cuánto separan lo agudo de lo grave (`dispersion`) y dónde dejan de llevar sonido (`corte`, 4500 Hz);
  - lo que pierden de agudos en cada vuelta (`agudos`);
  - lo fuerte que suenan (`ganancia`): los muelles solos, igual que la directa sola.
- El dibujo es una guía de ondas con pasa-todos, como en los trabajos de Välimäki, Parker y Abel sobre muelles. El muelle se calcula a la cuarta parte de velocidad, porque no lleva nada más arriba.
- El choque de los muelles al moverles el mueble no está hecho.

## Lo que cuesta

En un PC, 1,6 % de un núcleo, suene o no. Todos juntos, y con el procesador frenado, en `../../design/coste/LEEME.md`. Sin una pizca de continua en el lazo subía a 46 % en el silencio: la cola baja hasta números tan pequeños que el procesador
los calcula muy despacio. Un test lo vigila.
