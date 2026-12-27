/**
 * El micrófono en los tutoriales: cuáles lo usan, y qué pasa si no llega. El pin de una entrada se queda puesto aunque se
 * niegue el permiso, así que el paso sale hecho sin que suene nada: por eso se avisa.
 */
import { metasDe, pinDe } from './metas.js';

const deEntrada = (meta) => /^entrada\//.test(pinDe(meta)?.[1] ?? '');

/** ¿Pone, o trae puesto, algún pin de una entrada? */
export const usaMicrofono = ({ monta = [], pasos }) => [...monta, ...pasos.flatMap(p => [...(p.monta ?? []), ...metasDe(p)])].some(deEntrada);

/** Por qué no llega el micrófono: 'negado', 'falta' o null, si llega o si aún no se ha pedido. */
export function falloDelMicrofono(app) {
  if (app._systemAudioConnected || app._multichannelInputActive) return null;
  if (app.audioSettingsModal?.isMicrophonePermissionDenied()) return 'negado';
  return app._entradaFallida ? 'falta' : null;
}

/** Lo que se cuenta de un paso ya hecho: sin micrófono, «esa voz es la tuya» sería mentira, y se dice que falta. */
export const loHecho = (texto, fallo, ui) => (fallo ? ui.micro.sinVoz : texto);
