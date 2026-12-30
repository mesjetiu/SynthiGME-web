/**
 * Ajustes → Audio: la grabadora. El formato, la calidad o las pistas, y qué se graba en cada una.
 *
 * El nombre viene de cuando era una ventana aparte. Lo que se ve lo coloca SettingsModal.
 */

import { t, onLocaleChange } from '../i18n/index.js';
import { OUTPUT_CHANNELS, MAX_RECORDING_TRACKS } from '../utils/constants.js';
import { RecordingEngine } from '../core/recordingEngine.js';
import { RECORDING_BITRATES } from '../state/storage.js';
import { MEZCLAS } from './audioSettingsModal.js';
import { el, grupo, desplegable, filaSigue, subpagina, parrafo, detalleDe, escribir } from './ajustes/piezas.js';
import { crearMatriz } from './ajustes/matrizConexiones.js';

const NOMBRE_DE_FORMATO = { wav: 'wav', 'webm-opus': 'webmOpus' };

export class RecordingSettingsModal {
  /**
   * @param {Object} options
   * @param {RecordingEngine} options.recordingEngine
   * @param {number} [options.outputCount] - Canales de salida del Synthi
   */
  constructor({ recordingEngine, outputCount = OUTPUT_CHANNELS } = {}) {
    this.recordingEngine = recordingEngine;
    this.outputCount = outputCount;
    this._unsubscribeLocale = onLocaleChange(() => this._refrescar());
  }

  createEmbeddableContent() {
    const motor = this.recordingEngine;
    const formato = desplegable({
      id: 'recording-format',
      nombre: 'recording.format.label',
      opciones: Object.keys(RecordingEngine.FORMATS).map(f => [f, `recording.format.${NOMBRE_DE_FORMATO[f]}`])
    });
    const calidad = desplegable({
      id: 'recording-bitrate',
      nombre: 'recording.bitrate.label',
      opciones: RECORDING_BITRATES.map(bps => [String(bps), ''])
    });
    const pistas = desplegable({
      id: 'recording-track-count',
      nombre: 'recording.tracks.label',
      opciones: Array.from({ length: MAX_RECORDING_TRACKS }, (_, i) => [String(i + 1), ''])
    });
    // El formato manda en las pistas: con pérdida, como mucho dos
    formato.control.addEventListener('change', () => { motor.format = formato.control.value; this._refrescar(); });
    calidad.control.addEventListener('change', () => { motor.bitrate = Number(calidad.control.value); });
    pistas.control.addEventListener('change', () => { motor.trackCount = Number(pistas.control.value); this._refrescar(); });

    const irPistas = filaSigue({ nombre: 'recording.routing.title', subpagina: 'pistas' });
    this.matrixContainer = el('div', 'settings-connections');
    this._vista = { formato, calidad, pistas, irPistas };
    const contenido = el('div', 'recording-settings-content',
      grupo('recording.title', formato.fila, calidad.fila, pistas.fila, irPistas),
      subpagina('pistas', 'recording.routing.title', parrafo('recording.routing.description'), this.matrixContainer));
    this._refrescar();
    return contenido;
  }

  _refrescar() {
    const v = this._vista;
    if (!v) return;
    const motor = this.recordingEngine;
    const { lossy, maxTracks } = motor.formatInfo;
    v.formato.control.value = motor.format;
    const n = motor.pistasQueNoCaben;
    escribir(detalleDe(v.formato.fila), n
      ? t('recording.format.webmOpusTracks', { n })
      : t(`recording.format.${NOMBRE_DE_FORMATO[motor.format]}Desc`));
    for (const o of v.calidad.control.options) escribir(o, `${o.value / 1000} kbps`);
    escribir(detalleDe(v.calidad.fila), t('settings.display.porDefecto', { valor: '192 kbps' }));
    v.calidad.control.value = String(motor.bitrate);
    v.calidad.fila.hidden = !lossy;
    for (const o of v.pistas.control.options) {
      const n = Number(o.value);
      escribir(o, n === 1 ? t('recording.tracks.mono') : n === 2 ? t('recording.tracks.stereo') : String(n));
      o.disabled = n > maxTracks;
    }
    v.pistas.control.value = String(motor.trackCount);
    v.pistas.fila.hidden = lossy;

    const { tabla } = crearMatriz({
      filas: [
        { titulo: 'audio.matrix.mixes', nombres: MEZCLAS },
        { titulo: 'audio.matrix.outs', nombres: Array.from({ length: this.outputCount }, (_, i) => `Out ${i + 1}`) }
      ],
      columnas: [{ nombres: Array.from({ length: motor.trackCount }, (_, i) => `T${i + 1}`) }],
      puesta: (fuente, pista) => motor.getRouting(fuente, pista) === 1,
      alPulsar: (fuente, pista) => {
        const queda = motor.getRouting(fuente, pista) !== 1;
        motor.setRouting(fuente, pista, queda);
        return queda;
      }
    });
    this.matrixContainer.replaceChildren(tabla);
  }

  destroy() {
    this._unsubscribeLocale?.();
  }
}
