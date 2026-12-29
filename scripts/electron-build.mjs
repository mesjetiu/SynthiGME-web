/**
 * Wrapper para electron-builder que incluye el build timestamp en el nombre del artifact
 * 
 * Genera el build de la aplicación en dist-app/ (separado de docs/).
 * docs/ es exclusivo para GitHub Pages.
 */

import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { compilarSonido } from './compilar-sonido.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

const APP_DIR = 'dist-app';
const buildInfoPath = join(projectRoot, APP_DIR, 'build-info.json');

// Leer versión desde build-info.json generado por el build
function getBuildVersion() {
  try {
    const buildInfo = JSON.parse(readFileSync(buildInfoPath, 'utf8'));
    return buildInfo.cacheVersion;
  } catch (err) {
    console.error('Error leyendo build-info.json:', err.message);
  }
  
  // Fallback: usar versión de package.json
  const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8'));
  return pkg.version;
}

// Obtener argumentos para electron-builder (--linux, --win, etc.)
const args = process.argv.slice(2).join(' ');

// Lo primero, y antes de lo que tarda: el programa de sonido de los instaladores de Linux
try {
  if (compilarSonido(process.argv.slice(2))) console.log('Programa de sonido compilado en nativo/salida/\n');
} catch (err) {
  console.error(`\n${err.message}`);
  process.exit(1);
}

// Hacer build a dist-app/ (separado de docs/)
console.log(`Ejecutando build de la aplicación en ${APP_DIR}/...\n`);
execSync(`node scripts/build.mjs --outdir=${APP_DIR}`, {
  cwd: projectRoot,
  stdio: 'inherit'
});
console.log('');

const buildVersion = getBuildVersion();
console.log(`Build version: ${buildVersion}`);

// Ejecutar electron-builder con la variable de entorno
try {
  // La fecha va también en la versión del .deb: sin ella, el sistema toma por ya instalada cualquier
  // compilación con el mismo número. Va repetida, porque esa opción solo la admite como lista
  const revision = buildVersion.split('-')[1];
  const deb = revision ? ` -c.deb.fpm=--iteration=${revision}`.repeat(2) : '';
  execSync(`npx electron-builder ${args}${deb}`, {
    cwd: projectRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      BUILD_VERSION: buildVersion
    }
  });
  
  // Ejecutar generate-requirements después
  execSync('node scripts/release/generate-requirements.mjs', {
    cwd: projectRoot,
    stdio: 'inherit'
  });
} catch (err) {
  process.exit(1);
}
