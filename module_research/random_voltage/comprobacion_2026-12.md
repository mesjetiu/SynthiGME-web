# El generador de tensión aleatoria, comprobado (diciembre de 2026)

El del panel 3. Las páginas son las del PDF, en el repo de los manuales; lo citado está allí afinado a vista.

- **C**: el circuito, D100-21 C1 (PDF 51). **L**: la placa (PDF 76). **W**: los mandos (PDF 100). **HB**: Handbook (PDF 67 a 70).
- 1 unidad digital son 4 V. El circuito, resuelto aparte desde las piezas y comparado con lo que sale: `node design/aleatorio/circuito.mjs`.

## De cada cosa

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Mean** | Tempo exponencial hasta que la corriente se acaba: 2 por segundo a 0, 10,6 a +2 y 53 a +5. Por abajo, uno cada 5 s | C: Q11, Q12, C4, Q13; HB da de 0,2 a 20 «aproximadamente» | exponencial de 0,2 a 20 | ***la curva del circuito***, con el suelo del HB |
| **Variance** | Se suma al tempo **antes** de la exponencial: alarga y acorta en la misma proporción. A tope y con Mean a 0, de uno cada 5 s a 30 por segundo | C: R17; HB | alargaba y acortaba en segundos: como mucho, el doble de largo | ***por octavas*** |
| **Voltage 1 y 2** | De −2,5 a +2,5 V, todos igual de probables | HB; C: PR4, PR5 | igual | igual |
| **Cómo cambian** | **No saltan, resbalan**: unos 7 ms para 2,5 V | C: R44, R45 y 5 µF | de golpe | ***resbalan*** |
| **Key, lo que dura** | Un tercio de milésima | C: C14, Q14 | 5 ms | ***0,36 ms*** |
| **Key, hasta dónde llega** | A +5, 9,3 V | C: Q15 a Q17; D100-15 | 5 V | ***9,3 V*** |
| **Key entre pulsos** | **No descansa en 0**: con el mando a +5 se queda en −3,2 V, y a −5 en +1,3 | C: 27K a −12 V; HB lo dibuja así | 0 V | ***igual que el de verdad*** |
| **Niveles** | 10K logarítmicos los dos de Voltage; Key, recto y en los dos sentidos | W | igual | igual |

Las tres filas, probadas en la aplicación entera. Key dispara las envolventes, como cuenta el Handbook: para eso se ha bajado su Delay mínimo de 1 ms a 0,1, porque un pulso tan corto se perdía.

## Lo que no consta o es estimado

- **Dónde dejaron los ajustes de la placa.** El de Mean (PR2) se ha puesto para que a la mitad salgan 2 por segundo, que es el medio de lo que dice el Handbook. Se cambia con `reloj.centro`, en
  `configs/modules/randomVoltage.config.js`.
- **Por debajo de −2,6, Mean ya no hace nada**: ha llegado al suelo de 5 s. En el circuito, con tan poca corriente, el reloj podría incluso pararse; se ha seguido el Handbook.
- **Voltage 1 y Voltage 2, independientes.** Salen de dos rampas distintas paradas a la vez. Podrían parecerse algo entre sí; no se ha encontrado de dónde sacarlo.
- **La tensión de control de Mean y la lámpara** están en la placa, pero en Cuenca no van a ningún sitio (patas 23 y 19). No se han puesto.
- En el plano, la línea de R62 lleva un punto en los −12 V que no puede ser: con él, el pulso no saldría.

## Lo que cuesta

En un PC: 0,18 % de un núcleo; sin enchufar, nada. Todos juntos, y con el procesador frenado, en `../../design/coste/LEEME.md`.
