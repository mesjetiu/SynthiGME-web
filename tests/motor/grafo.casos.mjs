// Los casos con los que el grafo en C++ (motor/) se compara con Chromium. Cada uno es un texto que leen los dos: grafo.grabar.mjs
// monta con él las piezas del navegador, y grafo.prueba.cpp, las de C++. Las órdenes, una por línea:
//   ganancia g | constante c | conformador w p0 p1… | biquad f alto|banda | retardo d máximo | repartir r n | juntar j n
//   ruido r canales | mentira m          (dos worklets de mentira: el primero da señal, el segundo prueba los parámetros)
//   a:1 > b:0 | a > b.0                  de la salida 1 a la entrada 0 | de la salida 0 al parámetro 0. El destino es «sale»
//   a:1 x b:0 | a x b.0 | a fuera        soltar ese cable | quitar la pieza, con todos los suyos
//   g.0 = x | g.0 pon x t | g.0 va x t tau | g.0 corta t | g.0 porbloque
//   c empieza t | c para | g canales 2 explicit|max speakers|discrete
//   bloque 3                             lo que sigue se ordena al llegar al bloque 3
const N = 128;
const RUIDO = ['ruido r 1'], ESTEREO = ['ruido r 2'];
const veces = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

/** Los casos fijos. Los tiempos se cuentan en muestras, para caer donde se quiere con cualquier frecuencia. */
export function casos(fs) {
  const s = muestras => muestras / fs, lista = [];
  const caso = (nombre, bloques, canales, ...ordenes) => lista.push({ nombre, bloques, canales, texto: ordenes.flat(Infinity).join('\n') });
  // Una constante a 1 por una ganancia: lo que sale es el parámetro, desnudo
  const parametro = (nombre, bloques, ...ordenes) => caso(`parámetro: ${nombre}`, bloques, 1, 'constante c', 'c empieza 0', 'ganancia g', 'c > g', 'g > sale', ...ordenes);

  parametro('su valor, puesto a golpes', 5, 'g.0 = 0.3', 'bloque 1', 'g.0 = 0', 'bloque 2', 'g.0 = 1', 'bloque 3', 'g.0 = -2.7');
  parametro('valores citados: a media muestra, justos, tres en un bloque, dos a la vez', 5, 'g.0 = 0.1', `g.0 pon 0.2 ${s(10.5)}`,
    `g.0 pon 0.3 ${s(50)}`, `g.0 pon 0.4 ${s(50.001)}`, `g.0 pon 0.5 ${s(128)}`, `g.0 pon 0.6 ${s(300)}`, `g.0 pon 0.7 ${s(300)}`, `g.0 pon 0.8 ${s(383.999)}`);
  parametro('una rampa entera, hasta que se da por acabada', 7, 'g.0 = 0.25', `g.0 va 0.75 ${s(20.3)} ${s(40)}`);
  parametro('una rampa a cero y otra que cambia de signo', 9, 'g.0 = 0.9', `g.0 va 0 0 ${s(30)}`, `g.0 va -0.6 ${s(500)} ${s(35)}`);
  parametro('rampas que se pisan', 6, 'g.0 = 0', `g.0 va 1 ${s(5)} ${s(200)}`, `g.0 va -1 ${s(100.7)} ${s(90)}`, `g.0 va 0.5 ${s(101)} ${s(300)}`, `g.0 pon 0.2 ${s(333)}`, `g.0 va 0.9 ${s(333)} ${s(50)}`);
  parametro('rampas muy cortas, muy largas y de constante cero', 8, 'g.0 = 0.5', `g.0 va 1 ${s(3)} ${s(0.2)}`, `g.0 va 0.25 ${s(200)} 0`, `g.0 va 100 ${s(400)} 30`);
  parametro('un mando que gira: cada bloque, una rampa desde ahora', 12, 'g.0 = 0.2',
    veces(9, i => [`bloque ${i + 1}`, `g.0 va ${0.3 + 0.07 * i} ${s((i + 1) * N)} 0.015`]));
  parametro('un mando que gira, con corte antes', 9, 'g.0 = 0.2', veces(6, i => [`bloque ${i + 1}`, `g.0 corta ${s((i + 1) * N)}`, `g.0 va ${0.9 - 0.1 * i} ${s((i + 1) * N)} 0.01`]));
  parametro('cortar y volver a citar en mitad de una rampa: lo que hace el Synthi', 9, 'g.0 = 0.2', `g.0 va 0.9 0 ${s(400)}`, 'bloque 2', `g.0 corta ${s(2 * N)}`, `g.0 pon 0.35 ${s(2 * N)}`, `g.0 va 0.7 ${s(2 * N)} 0.015`,
    'bloque 4', `g.0 corta ${s(4 * N)}`, `g.0 va -0.4 ${s(4 * N)} 0.005`, 'bloque 6', `g.0 corta ${s(6 * N)}`, `g.0 pon 0.1 ${s(6 * N)}`);
  parametro('citas que llegan tarde', 7, 'g.0 = 0.2', 'bloque 3', `g.0 pon 0.4 ${s(100)}`, `g.0 va 0.8 ${s(200)} ${s(60)}`, 'bloque 5', `g.0 va 0.1 0 ${s(20)}`);
  parametro('valor puesto en mitad de una rampa', 6, 'g.0 = 0', `g.0 va 1 0 ${s(100)}`, 'bloque 2', 'g.0 = 0.2', 'bloque 4', `g.0 va 1 ${s(4 * N + 30)} ${s(20)}`);
  parametro('cortar lo que está citado', 7, 'g.0 = 0.2', `g.0 va 1 0 ${s(300)}`, `g.0 pon 0.5 ${s(300)}`, `g.0 pon 0.6 ${s(500)}`, 'bloque 1', `g.0 corta ${s(400)}`, 'bloque 4', 'g.0 corta 0');
  parametro('ochenta citas en el mismo instante', 5, 'g.0 = 0.2', 'bloque 1', veces(80, i => i % 3 ? `g.0 va ${i / 80} ${s(N)} ${s(50 + i)}` : `g.0 pon ${i / 90} ${s(N)}`));
  parametro('ochenta citas en el mismo instante, y otra después', 5, 'g.0 = 0.2', 'bloque 1', `g.0 pon 0.05 ${s(300)}`, veces(80, i => `g.0 va ${i / 80} ${s(N)} ${s(50 + i)}`));
  parametro('por bloque, con citas', 7, 'g.0 porbloque', 'g.0 = 0.2', `g.0 pon 0.5 ${s(130)}`, `g.0 va 1 ${s(300)} ${s(200)}`);
  parametro('le entra señal', 3, RUIDO, 'r > g.0', 'g.0 = 0.3');
  parametro('le entra señal y además se mueve', 5, RUIDO, 'r > g.0', 'g.0 = 0.3', `g.0 va 0.8 ${s(40)} ${s(50)}`, `g.0 pon 0.1 ${s(400)}`);
  parametro('le entran dos señales, una en estéreo', 3, RUIDO, 'ruido q 2', 'r > g.0', 'q > g.0', 'g.0 = 0.1');
  parametro('por bloque, y le entra señal', 4, RUIDO, 'g.0 porbloque', 'r > g.0', 'g.0 = 0.3');

  caso('ganancia: con ruido, moviéndose y callando', 6, 1, RUIDO, 'ganancia g', 'r > g', 'g > sale', 'g.0 = 0.3', `g.0 va 0.9 ${s(100)} ${s(90)}`, 'bloque 3', 'g.0 corta 0', 'g.0 = 0', 'bloque 5', 'g.0 = 1');
  caso('ganancia: en estéreo, con señal en su parámetro', 3, 2, ESTEREO, 'ruido q 1', 'ganancia g', 'r > g', 'q > g.0', 'g > sale');

  caso('constante: empieza a media muestra', 3, 1, 'constante c', 'c.0 = 0.7', 'c > sale', `c empieza ${s(150.5)}`);
  caso('constante: empieza justo en una muestra, y se mueve', 4, 1, 'constante c', 'c.0 = 0.7', 'c > sale', `c empieza ${s(77)}`, `c.0 va -0.5 ${s(130)} ${s(60)}`);
  caso('constante: empieza tarde y se para', 7, 1, 'constante c', 'c.0 = 0.7', 'c > sale', 'bloque 2', 'c empieza 0', 'bloque 5', 'c para');
  caso('constante: sin empezar, se le amontonan las citas', 9, 1, 'constante c', 'c.0 = 0.7', 'c > sale',
    veces(4, b => [`bloque ${b + 1}`, veces(25, i => i % 7 ? `c.0 va ${(i + b) / 30} ${s((b + 1) * N)} ${s(40 + i)}` : `c.0 pon ${(i - b) / 30} ${s((b + 1) * N)}`)]), 'bloque 6', 'c empieza 0');
  caso('constante: le entra señal', 2, 1, RUIDO, 'constante c', 'c empieza 0', 'c.0 = 0.2', 'r > c.0', 'c > sale');

  const curva = veces(257, i => Math.fround(Math.tanh((i - 128) / 50)));
  caso('conformador: una curva, con señal que se sale', 3, 1, RUIDO, 'ganancia g', 'g.0 = 1.4', 'r > g', `conformador w ${curva.join(' ')}`, 'g > w', 'w > sale');
  caso('conformador: tres puntos, en estéreo', 2, 2, ESTEREO, 'conformador w -0.5 0 1', 'r > w', 'w > sale');
  caso('conformador: dos puntos, señal muy pequeña', 2, 1, RUIDO, 'ganancia g', 'g.0 = 0.0001', 'r > g', 'conformador w -1 1', 'g > w', 'w > sale');
  caso('conformador: sin nada que le entre y con cero da algo', 3, 1, 'ganancia g', 'conformador w 0.1 0.4 0.9 1', 'g > w', 'w > sale');
  caso('conformador: sin curva', 1, 1, RUIDO, 'conformador w', 'r > w', 'w > sale');

  for (const [tipo, hz, q] of [['alto', 20, -3], ['alto', 900, 6], ['banda', 1000, 0.7], ['banda', 5000, 12]])
    caso(`biquad: ${tipo} a ${hz} Hz, Q ${q}`, 4, 1, RUIDO, `biquad f ${tipo}`, `f.0 = ${hz}`, `f.1 = ${q}`, 'r > f', 'f > sale');
  for (const tipo of ['alto', 'banda']) {
    caso(`biquad: ${tipo}, se mueven el corte y la Q`, 7, 1, RUIDO, `biquad f ${tipo}`, 'f.0 = 300', 'f.1 = 1', 'r > f', 'f > sale', `f.0 va 4000 ${s(50)} ${s(100)}`, `f.1 pon 4 ${s(300)}`, 'bloque 5', 'f.0 = 800');
    caso(`biquad: ${tipo}, con señal en el corte y saliéndose de los topes`, 5, 1, RUIDO, 'ruido q 1', 'ganancia g', 'g.0 = 9000', 'q > g', `biquad f ${tipo}`, 'f.0 = 3000', 'g > f.0', 'r > f', 'f > sale');
    caso(`biquad: ${tipo}, el corte en sus topes`, 6, 1, RUIDO, `biquad f ${tipo}`, 'f.0 = 0', 'r > f', 'f > sale', 'bloque 2', `f.0 = ${fs}`, 'bloque 4', `f.0 pon -50 ${s(4 * N)}`);
    // Cola: suena, se calla del todo, sigue hasta que Chromium lo corta, y al volver la señal conserva la memoria
    caso(`biquad: ${tipo}, la cola y la vuelta`, 24, 1, RUIDO, 'ganancia g', 'r > g', `biquad f ${tipo}`, 'f.0 = 150', 'f.1 = 1', 'g > f', 'f > sale', 'bloque 2', 'g.0 = 0', 'bloque 22', 'g.0 = 1');
  }
  caso('biquad: en estéreo, quieto', 2, 2, ESTEREO, 'biquad f banda', 'f.0 = 2000', 'r > f', 'f > sale');
  caso('biquad: por bloque, moviéndose', 5, 1, RUIDO, 'biquad f banda', 'f.0 porbloque', 'f.1 porbloque', 'f.0 = 500', `f.0 va 3000 ${s(100)} ${s(200)}`, 'r > f', 'f > sale');

  caso('retardo: a cero, en estéreo, y se calla', 6, 2, ESTEREO, 'ganancia g', 'r > g', `retardo d ${s(200)}`, 'g > d', 'd > sale', 'bloque 2', 'g.0 = 0');
  caso('lazo: por un retardo a cero', 6, 1, RUIDO, 'ganancia g', 'g.0 = 0.6', 'retardo d 0.05', 'r > g', 'g > d', 'd > g', 'g > sale');
  caso('lazo: sin retardo, por un parámetro y con un worklet dentro', 6, 1, RUIDO, 'ganancia g', 'g.0 = 0.6', 'mentira m', 'r > g', 'g > m', 'm > g', 'g > sale', 'ganancia h', 'h.0 = 0.3', 'm > h', 'h > g.0');

  caso('canales: repartir y juntar, cruzados', 2, 2, ESTEREO, 'repartir p 2', 'juntar j 2', 'r > p', 'p:0 > j:1', 'p:1 > j:0', 'j > sale');
  caso('canales: repartir algo mono en tres; juntar algo estéreo', 2, 3, RUIDO, 'ruido q 2', 'repartir p 3', 'juntar j 3', 'r > p', 'p:0 > j:0', 'p:1 > j:1', 'q > j:2', 'j > sale', 'sale canales 3 explicit discrete');
  caso('canales: de mono a estéreo, sumado a otro', 2, 2, RUIDO, 'ruido q 2', 'ganancia g', 'g.0 = 0.5', 'r > g', 'q > g', 'g > sale');
  caso('canales: de estéreo a mono, a la fuerza', 2, 1, ESTEREO, 'ganancia g', 'g canales 1 explicit speakers', 'r > g', 'g > sale');
  caso('canales: de mono a estéreo, a la fuerza', 2, 2, RUIDO, 'ganancia g', 'g canales 2 explicit speakers', 'r > g', 'g > sale');
  caso('canales: discrete, de estéreo a mono y de mono a estéreo', 2, 2, ESTEREO, 'ruido q 1', 'ganancia g', 'g canales 1 explicit discrete', 'r > g', 'ganancia h', 'h canales 2 explicit discrete', 'q > h', 'g > h', 'h > sale');
  caso('canales: el destino en mono', 2, 1, ESTEREO, 'r > sale');

  const mentira = (nombre, bloques, ...o) => caso(`worklet: ${nombre}`, bloques, 3, 'mentira m', 'juntar j 3', 'repartir p 2', 'm:0 > j:0', 'm:1 > p', 'p:0 > j:1', 'p:1 > j:2', 'j > sale', 'sale canales 3 explicit discrete', ...o);
  mentira('parado, sin nada que le entre', 1);
  mentira('sus parámetros moviéndose', 7, 'm.0 = 0.1', `m.0 va 0.6 ${s(150)} ${s(30)}`, `m.1 pon 1.5 ${s(150)}`, `m.1 va 0.5 ${s(400)} ${s(200)}`, `m.2 pon 0.25 ${s(256)}`);
  mentira('fuera de los topes', 5, 'm.1 = 9', `m.2 pon 7 ${s(140)}`, 'bloque 3', `m.1 pon -8 ${s(3 * N)}`);
  mentira('señal en sus entradas y en sus parámetros', 3, RUIDO, 'ruido q 2', 'r > m:0', 'q > m:1', 'r > m.0', 'r > m.1', 'q > m.2', 'm.2 = 0.8');
  mentira('le entra algo callado', 4, RUIDO, 'ganancia g', 'r > g', 'g > m', 'bloque 2', 'g.0 = 0');
  // Lo que salió al cambiar sonando (N3c): un juntar vacío no da canales, y una ganancia recién callada y sin nada no adelanta sus citas
  const tuerce = ['conformador w -0.33 -0.64 0.03', 'repartir p 2', 'w > p', 'p:1 > sale'];
  caso('un juntar vacío no vuelve estéreo a lo de detrás', 8, 2, tuerce, 'bloque 2', 'juntar j 2', 'j > w', 'bloque 5', 'constante c', 'c empieza 0', 'c > j:1');
  caso('un juntar al que le entra algo callado, sí', 6, 2, tuerce, 'ganancia g', 'juntar j 2', 'g > j:1', 'bloque 2', 'j > w');
  // A lo que tiene cola le sueltan lo que entraba: cuando se le acaba, se apaga, y lo de detrás deja de verlo.
  // Chromium lo apaga desde el hilo de la ventana, sin bloque fijo: parando en todos, sí lo es
  const parando = (bloques, en) => veces(bloques - 1, i => [`bloque ${i + 1}`, ...(en[i + 1] ?? [])]);
  caso('un retardo que acaba su cola ya no da canales', 14, 2, 'ruido r 1', 'retardo d 0.01', 'mentira m', 'r > d', 'd > m:1', 'm:1 > sale', parando(14, { 3: ['r x d'] }));
  caso('las citas de detrás de un biquad que acaba su cola esperan', 40, 1, 'ruido r 1', 'biquad f alto', 'f.0 = 3000', 'ganancia g', 'g.0 = 0', 'r > f', 'f > g', 'g > sale',
    `g.0 va 1 0 ${s(2500)}`, parando(40, { 3: ['r x f'], 30: ['r > f'] }));
  caso('conformadores que se quedan sin nada: el que con cero da cero se apaga, y el otro no', 10, 2, 'ruido r 2', 'conformador w -1 0 1', 'conformador v -1 0.25 1', 'mentira m', 'r > w', 'r > v',
    'w > m:0', 'v > m:1', 'm:1 > sale', parando(10, { 3: ['r x w', 'r x v'], 7: ['r > w'] }));
  caso('un conformador al que le sueltan todo en el bloque en que nace', 6, 1, 'repartir p 2', 'bloque 1', 'constante c', 'c > p', 'bloque 3', 'conformador w -0.7 -0.3', 'p:1 > w', 'w > sale', 'c fuera');
  parametro('su valor, en cada bloque', 60, veces(59, i => [`bloque ${i + 1}`, `g.0 = ${(i % 7 + 1) / 8}`]));
  caso('las citas de una ganancia que se queda sin nada', 12, 2, 'juntar j 2', 'ganancia g', 'g.0 = 0', 'constante c', 'c empieza 0', 'j > g', 'c > g', 'g > sale', 'g.0 va 1 0 0.02', 'bloque 6', 'c x g:0', 'bloque 9', 'c > g');
  // La salida de un worklet que no va a nada no se llena: al cerrar con ella un lazo, el primer bloque lee silencio (N3h). Si ya iba a algo, lee el bloque anterior
  const giro = ['ruido r 1', 'mentira m', 'r > m:0', 'm:1 > sale'], cierra = ['ganancia g', 'g.0 = 0.3', 'm:0 > g', 'g > m.0'];
  caso('un lazo por la salida de un worklet que no iba a nada', 7, 2, ...giro, 'bloque 4', ...cierra);
  caso('un lazo por la salida de un worklet que ya iba a algo', 7, 2, ...giro, 'ganancia h', 'h.0 = 0', 'm:0 > h', 'h > sale', 'bloque 4', ...cierra);
  caso('un lazo por la salida de un worklet, soltada de otra cosa', 7, 2, ...giro, 'ganancia h', 'h.0 = 0', 'm:0 > h', 'h > sale', 'bloque 4', 'm:0 x h', ...cierra);
  return lista;
}

/** Un grafo al azar, con citas que llegan mientras suena. Sin lo que motor/LEEME.md dice que no se copia. */
export function alAzar(semilla, fs) {
  let x = semilla * 2654435761 >>> 0 || 1;
  const azar = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2 ** 32; };
  const entre = (a, b) => a + (b - a) * azar(), uno = l => l[Math.floor(azar() * l.length)];
  const bloques = 40, o = ['ruido n0 1', 'ruido n1 2', 'constante n2', `n2 empieza ${entre(0, 600) / fs}`];
  const salidas = ['n0', 'n1', 'n2'], mandos = [['n2.0', -1, 1]];
  const cuantas = 4 + Math.floor(azar() * 10);
  for (let i = 3; i < 3 + cuantas; i++) {
    const n = `n${i}`, tipo = uno(['ganancia', 'ganancia', 'ganancia', 'conformador', 'biquad', 'mentira', 'constante', 'cruce', 'retardo']);
    if (tipo === 'cruce') o.push(`repartir ${n}r 2`, `juntar ${n} 2`, `${n}r:0 > ${n}:1`, `${n}r:1 > ${n}:0`);
    else if (tipo === 'conformador') o.push(`conformador ${n} ${veces(uno([2, 3, 5, 64]), () => entre(-1, 1)).join(' ')}`);
    else if (tipo === 'biquad') { o.push(`biquad ${n} ${uno(['alto', 'banda'])}`, `${n} canales 1 explicit speakers`); mandos.push([`${n}.0`, 20, 9000], [`${n}.1`, -3, 9]); }
    else if (tipo === 'retardo') o.push(`retardo ${n} 0.01`);
    else o.push(`${tipo} ${n}`);
    if (tipo === 'ganancia') { mandos.push([`${n}.0`, -1, 1]); if (azar() < 0.3) o.push(`${n} canales ${uno([1, 2])} explicit ${uno(['speakers', 'discrete'])}`); }
        if (tipo === 'mentira') mandos.push([`${n}.0`, -1, 1], [`${n}.1`, 0, 2], [`${n}.2`, -1, 1]);
    if (tipo !== 'constante') for (let k = 0; k < 1 + azar() * 2; k++) o.push(`${uno(salidas)} > ${tipo === 'cruce' ? `${n}r` : n}`);
    const conSenal = azar() < 0.4 && !/cruce|conformador|retardo/.test(tipo);
    if (conSenal) o.push(`${uno(salidas)} > ${n}.0`);
    // Con señal en su parámetro, empieza ya: sin empezar, Chromium no calcula lo que solo va a ella
    if (tipo === 'constante') { mandos.push([`${n}.0`, -1, 1]); if (conSenal) o.push(`${n} empieza 0`); else if (azar() < 0.8) o.push(`${n} empieza ${entre(0, 3000) / fs}`); }
    salidas.push(n);
  }
  // Un lazo flojo, y a la salida, lo último y algo más
  if (azar() < 0.5) o.push('ganancia l', 'l.0 = 0.3', `n${2 + cuantas} > l`, 'retardo ld 0.01', 'l > ld', 'ld > l');
  o.push(`n${2 + cuantas} > sale`, `${uno(salidas)} > sale`);
  if (o.includes('ganancia l')) o.push('l > sale');
  for (const [m, a, b] of mandos) o.push(`${m} = ${entre(a, b)}`);
  for (let b = 1; b < bloques; b++) {
    if (azar() < 0.5) continue;
    o.push(`bloque ${b}`);
    for (let k = 0; k < 1 + azar() * 4; k++) {
      const [m, bajo, alto] = uno(mandos), v = uno([0, 1, entre(bajo, alto), entre(bajo, alto), entre(bajo, alto)]), t = (b * N + uno([0, 0, 0, -300, entre(0, 700)])) / fs;
      o.push(uno([`${m} = ${v}`, `${m} pon ${v} ${Math.max(0, t)}`, `${m} va ${v} ${Math.max(0, t)} ${uno([0.015, 0.03, entre(1, 300) / fs])}`, `${m} va ${v} ${Math.max(0, t)} 0.01`, `${m} corta ${Math.max(0, t)}`]));
    }
  }
  return { nombre: `al azar, ${semilla}`, bloques, canales: 2, texto: o.join('\n') };
}

/** Los que cambian sonando y se miran en cada `npm test`: de los que Chromium da siempre igual, y cortos, que son ruido y abultan */
export const vivosGrabados = fs => [7, 26].map(s => vivo(s, fs, 15, 'sinlazos'));

/**
 * Un grafo al azar que cambia sonando: nacen piezas, se conectan, se sueltan y se quitan, con lazos, citas y parámetros.
 * `solo`, para buscar qué falla, con comas: los cambios que se quieren (nacer, conectar, soltar, quitar, mover), «sinlazos», y «dos», que
 * es a lo más dos cables por entrada y uno por parámetro: así no hay orden que valga al sumar.
 */
export function vivo(semilla, fs, bloques = 100, solo = '') {
  const pedido = new Set(solo.split(',').filter(Boolean)), sinLazos = pedido.delete('sinlazos'), dos = pedido.delete('dos');
  const vale = que => !pedido.size || pedido.has(que);
  let x = semilla * 2654435761 >>> 0 || 1;
  const azar = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2 ** 32; };
  const entre = (a, b) => a + (b - a) * azar(), uno = l => l[Math.floor(azar() * l.length)];
  const o = [], piezas = new Map(), cables = [];   // cables: [de, salida, a, 'toma'], con la toma como se escribe
  let cuenta = 0, bloque = 0;
  const pon = (tipo, extra = '', mandos = []) => { const n = `n${cuenta++}`; o.push(`${tipo} ${n}${extra && ` ${extra}`}`); piezas.set(n, { tipo, mandos: mandos.map(([i, ...r]) => [`${n}.${i}`, ...r]) }); return n; };
  const salidas = n => ({ mentira: 2, repartir: 2 })[piezas.get(n).tipo] ?? 1;
  const llega = (de, a, vistos = new Set()) => de === a || (!vistos.has(de) && !!vistos.add(de) && cables.some(c => c[0] === de && llega(c[2], a, vistos)));
  const unir = (de, a, toma) => {
    const s = Math.floor(azar() * salidas(de));
    if (cables.some(c => c[0] === de && c[1] === s && c[3] === toma)) return;
    if (dos && cables.filter(c => c[3] === toma).length >= (toma.includes('.') ? 1 : 2)) return;
    cables.push([de, s, a, toma]); o.push(`${de}:${s} > ${toma}`);
  };
  const soltar = c => { cables.splice(cables.indexOf(c), 1); o.push(`${c[0]}:${c[1]} x ${c[3]}`); };
  /** Un cable cualquiera. Si cierra un lazo, por una ganancia floja y un conformador, para que no se dispare; a veces con su retardo */
  const conectar = (de, a) => {
    const { tipo } = piezas.get(a) ?? {}, aMando = /ganancia|biquad|mentira|constante/.test(tipo) && (tipo === 'constante' || azar() < 0.25);
    if (/ruido/.test(tipo)) return;
    const toma = aMando ? `${a}.0` : tipo === 'mentira' || tipo === 'juntar' ? `${a}:${Math.floor(azar() * 2)}` : `${a}:0`;
    if (!llega(a, de)) return unir(de, a, toma);
    if (sinLazos) return;
    const g = pon('ganancia'), w = pon('conformador', '-0.5 0 0.5');
    o.push(`${g}.0 = 0.3`); unir(de, g, `${g}:0`); unir(g, w, `${w}:0`);
    if (azar() < 0.5) { const d = pon('retardo', '0.01'); unir(w, d, `${d}:0`); unir(d, a, toma); } else unir(w, a, toma);
  };
  const crear = () => {
    const tipo = uno(['ganancia', 'ganancia', 'ganancia', 'conformador', 'biquad', 'mentira', 'constante', 'repartir', 'juntar', 'retardo', 'ruido']);
    let n;
    if (tipo === 'ganancia') { n = pon(tipo, '', [[0, -1, 1]]); if (azar() < 0.2) o.push(`${n} canales ${uno([1, 2])} explicit ${uno(['speakers', 'discrete'])}`); }
    else if (tipo === 'conformador') n = pon(tipo, veces(uno([2, 3, 5, 64]), () => entre(-1, 1)).join(' '));
    else if (tipo === 'biquad') { n = pon(tipo, uno(['alto', 'banda']), [[0, 20, 9000], [1, -3, 9]]); o.push(`${n} canales 1 explicit speakers`); }
    else if (tipo === 'mentira') n = pon(tipo, '', [[0, -1, 1], [1, 0, 2], [2, -1, 1]]);
    else if (tipo === 'constante') { n = pon(tipo, '', [[0, -1, 1]]); o.push(`${n} empieza ${bloque * N / fs}`); }   // sin empezar, Chromium no calcula lo que solo va a ella
    else if (tipo === 'retardo') n = pon(tipo, '0.01');
    else if (tipo === 'ruido') n = pon(tipo, uno([1, 2]));
    else n = pon(tipo, '2');
    for (const [m, a, b] of piezas.get(n).mandos) o.push(`${m} = ${entre(a, b)}`);
    return n;
  };
  const alguna = () => uno([...piezas.keys()]);
  const meter = () => { const n = crear(), de = alguna(); if (de !== n) conectar(de, n); if (azar() < 0.4) conectar(alguna(), n); if (azar() < 0.4) unir(n, 'sale', 'sale:0'); else conectar(n, alguna()); };
  const mover = () => {
    const mandos = [...piezas.values()].flatMap(p => p.mandos);
    if (!mandos.length) return;
    const [m, a, b] = uno(mandos), v = uno([0, entre(a, b), entre(a, b), entre(a, b)]), t = Math.max(0, (bloque * N + uno([0, 0, 0, -300, entre(0, 700)])) / fs);
    o.push(uno([`${m} = ${v}`, `${m} pon ${v} ${t}`, `${m} va ${v} ${t} ${uno([0.015, 0.03, entre(1, 300) / fs])}`, `${m} va ${v} ${t} 0.01`, `${m} corta ${t}`]));
  };
  unir(pon('ruido', '1'), 'sale', 'sale:0'); pon('ruido', '2');
  for (let i = 0; i < (vale('nacer') ? 6 : 12); i++) meter();
  for (bloque = 1; bloque < bloques; bloque++) {
    if (azar() < 0.6) continue;
    o.push(`bloque ${bloque}`);
    for (let k = 0; k < 1 + azar() * 5; k++) {
      const que = azar();
      if (que < 0.2 && piezas.size < 40) { if (vale('nacer')) meter(); }
      else if (que < 0.4) { if (vale('conectar')) conectar(alguna(), alguna()); }
      else if (que < 0.62 && cables.length > 3) { if (vale('soltar')) soltar(uno(cables)); }
      else if (que < 0.68 && piezas.size > 6) {
        if (!vale('quitar')) continue;
        const n = alguna();
        for (const c of cables.filter(c => c[0] === n || c[2] === n)) cables.splice(cables.indexOf(c), 1);
        piezas.delete(n); o.push(`${n} fuera`);
      } else if (vale('mover')) mover();
    }
  }
  return { nombre: `vivo, ${semilla}`, bloques, canales: 2, texto: o.join('\n') };
}
