/**
 * Un programa de WebGL: sus dos sombreadores, compilados y enlazados. Si algo no compila, lo dice la
 * excepción; con el contexto perdido no se queja, porque todo falla y volverá a prepararse.
 * @param {WebGLRenderingContext} gl
 * @param {{vertices:string, fragmentos:string, atributos:string[], uniformes:string[]}} o los
 *   atributos, en el orden de su número
 * @returns {{programa: WebGLProgram, uniformes: Record<string, WebGLUniformLocation>}}
 */
export function crearPrograma(gl, { vertices, fragmentos, atributos, uniformes }) {
  const programa = gl.createProgram();
  for (const [tipo, fuente] of [[gl.VERTEX_SHADER, vertices], [gl.FRAGMENT_SHADER, fragmentos]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fuente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getShaderInfoLog(s) || 'el sombreador no compila');
    }
    gl.attachShader(programa, s);
  }
  atributos.forEach((n, i) => gl.bindAttribLocation(programa, i, n));
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(gl.getProgramInfoLog(programa) || 'el programa no enlaza');
  }
  return { programa, uniformes: Object.fromEntries(uniformes.map(n => [n, gl.getUniformLocation(programa, n)])) };
}
