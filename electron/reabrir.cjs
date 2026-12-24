/**
 * Volver a abrir un AppImage al salir. Todo lo suyo, también el relanzador de Electron
 * (app.relaunch), vive en una carpeta montada que desaparece al cerrarse: quien espera ha de estar fuera.
 */
const { spawn } = require('child_process');

/** Abre `programa` cuando el proceso `pid` haya terminado del todo: antes, chocaría con «una sola copia» */
function abrirAlSalir(programa, args, pid = process.pid) {
  const espera = 'while kill -0 "$0" 2>/dev/null; do sleep 0.2; done; exec "$@"';
  spawn('/bin/sh', ['-c', espera, String(pid), programa, ...args], { detached: true, stdio: 'ignore', cwd: '/' }).unref();
}

module.exports = { abrirAlSalir };
