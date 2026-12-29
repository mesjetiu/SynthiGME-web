/**
 * El programa de sonido (nativo/) para los instaladores de Linux: package.json, en build.linux.extraResources, lo coge
 * de nativo/salida. electron-builder solo avisa si ese fichero no está, y saldría un instalador sin él: por eso se
 * compila siempre antes de empaquetar, y si no se puede, no se construye nada.
 */

import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Si con esas opciones de electron-builder sale algo para Linux. Sin decir sistema, es el del propio ordenador. */
export function esParaLinux(args, plataforma = process.platform) {
  const sistemas = args.filter(a => /^--(linux|win|windows|mac|macos)\b/.test(a) || /^-[mwlo]+$/.test(a));
  return sistemas.length ? sistemas.some(a => a.startsWith('--linux') || /^-[mwo]*l/.test(a)) : plataforma === 'linux';
}

export function compilarSonido(args, { plataforma = process.platform, arch = process.arch, spawn = spawnSync } = {}) {
  if (!esParaLinux(args, plataforma)) return false;
  const falla = (por) => { throw new Error(`Sin el programa de sonido no se construye el instalador de Linux: ${por}`); };
  if (plataforma !== 'linux') falla('solo se compila desde Linux');
  const otra = args.find(a => /^--(x64|arm64|armv7l|ia32|universal)$/.test(a) && a !== `--${arch}`);
  if (otra) falla(`se compila para ${arch}, el procesador de este ordenador, y se ha pedido ${otra}`);
  if (spawn('g++', ['--version']).status !== 0) falla('no hay g++ (en Debian y Ubuntu, el paquete g++)');
  if (spawn('bash', ['nativo/compilar.sh', 'linux'], { cwd: RAIZ, stdio: 'inherit' }).status !== 0) falla('no se ha podido compilar; el porqué, justo encima');
  return true;
}
