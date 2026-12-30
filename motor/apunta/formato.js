// El formato de las órdenes (LEEME.md, «El formato»): leerlo, comprobarlo y contar lo que hay dentro.

export const PIEZAS = ['GainNode', 'WaveShaperNode', 'ConstantSourceNode', 'BiquadFilterNode', 'DelayNode', 'ChannelSplitterNode', 'ChannelMergerNode', 'AnalyserNode'];
export const CITAS = ['setValueAtTime', 'setTargetAtTime', 'cancelScheduledValues'];
export const PROPIEDADES = ['channelCount', 'channelCountMode', 'channelInterpretation', 'curve', 'oversample', 'type', 'fftSize', 'smoothingTimeConstant'];
const TIPOS = { f32: Float32Array, f64: Float64Array, u8: Uint8Array, i32: Int32Array, u32: Uint32Array };

const valor = (s, datos) => (s[0] === '#' ? datos.get(+s.slice(1)) : s[0] === '"' ? JSON.parse(s) : s === 'undefined' ? undefined : s === 'NaN' ? NaN
  : s.endsWith('Infinity') ? (s[0] === '-' ? -Infinity : Infinity) : s === '[]' ? [] : s === '{}' ? {} : JSON.parse(s));

/** clave.subclave=valor … → el objeto. Los tramos que son un número, una lista. */
export function deshacerPlano(trozos, datos) {
  let raiz = {};
  for (const t of trozos) {
    const i = t.indexOf('='), ruta = t.slice(0, i), v = valor(t.slice(i + 1), datos);
    if (ruta === '.') return v;
    const claves = ruta.split('.'); let o = raiz;
    claves.forEach((k, j) => { if (j === claves.length - 1) o[k] = v; else o = o[k] ??= /^\d+$/.test(claves[j + 1]) ? [] : {}; });
  }
  return raiz;
}

/** Texto → { version, sampleRate, bloques, tandas: [{ bloque, ordenes: [{ que, … }] }] }. Lo que no conoce, error con su línea. */
export function leer(texto) {
  const lineas = texto.split('\n').filter(Boolean), [marca, version, sampleRate, bloques] = lineas[0].split(' ');
  if (marca !== 'motor' || version !== '1') throw new Error(`no es una grabación de órdenes: ${lineas[0].slice(0, 40)}`);
  const datos = new Map(), tandas = [], nodos = new Map([[0, 'salida']]), vivos = new Set([0]);
  const mal = (i, que) => { throw new Error(`línea ${i + 1}: ${que}: ${lineas[i].slice(0, 120)}`); };
  const nodo = (i, s) => { if (!vivos.has(+s)) mal(i, 'nodo que no ha nacido'); return +s; };
  const param = (i, s) => { const j = s.indexOf('.'); if (j < 0) mal(i, 'falta el parámetro'); return { id: nodo(i, s.slice(0, j)), param: s.slice(j + 1) }; };
  for (let i = 1; i < lineas.length; i++) {
    const [que, a, b, c, ...r] = lineas[i].split(' ');
    if (que === '@') { if (tandas.length && +a < tandas.at(-1).bloque) mal(i, 'la hora va hacia atrás'); tandas.push({ bloque: +a, ordenes: [] }); continue; }
    if (!tandas.length) mal(i, 'orden fuera de tanda');
    const pon = (o) => tandas.at(-1).ordenes.push({ que, ...o });
    if (que !== 'd' && lineas[i].split(' ').some(x => /(^|=)\?/.test(x))) mal(i, 'algo que el formato no sabe decir');
    switch (que) {
      case 'd': { if (!TIPOS[b]) mal(i, 'tipo de datos'); const x = Uint8Array.from(atob(c), y => y.charCodeAt(0)); datos.set(+a, new TIPOS[b](x.buffer)); break; }
      case 'n':
        if (b === 'worklet') pon({ id: +a, pieza: b, nombre: c, entradas: +r[0], salidas: +r[1], canales: r[2] === '-' ? null : r[2].split(',').map(Number), opciones: deshacerPlano(r.slice(3), datos) });
        else { if (!PIEZAS.includes(b)) mal(i, 'pieza fuera de la lista'); pon({ id: +a, pieza: b, opciones: deshacerPlano(c ? [c, ...r] : [], datos) }); }
        nodos.set(+a, b === 'worklet' ? c : b); vivos.add(+a); break;
      case 'v': if (!PROPIEDADES.includes(b)) mal(i, 'propiedad fuera de la lista'); pon({ id: nodo(i, a), propiedad: b, valor: valor(c, datos) }); break;
      case 'p': pon({ ...param(i, a), valor: valor(b, datos) }); break;
      case 'e': if (!CITAS.includes(b)) mal(i, 'cita fuera de la lista'); pon({ ...param(i, a), cita: b, args: [c, ...r].map(x => valor(x, datos)) }); break;
      case '+': case '-': pon({ de: nodo(i, a), salida: +b, ...(c.includes('.') ? { a: param(i, c) } : { a: { id: nodo(i, c), entrada: +r[0] } }) }); break;
      case 's': pon({ id: nodo(i, a), cuando: b, t: valor(c, datos) }); break;
      case 'm': pon({ id: nodo(i, a), mensaje: deshacerPlano([b, c, ...r].filter(x => x !== undefined), datos) }); break;
      case 'k': pon({ estado: a }); break;
      case 'x': if (!nodo(i, a)) mal(i, 'la salida no se tira'); pon({ id: +a }); vivos.delete(+a); break;
      default: mal(i, 'orden desconocida');
    }
  }
  return { version: +version, sampleRate: +sampleRate, bloques: +bloques, tandas, nodos };
}
