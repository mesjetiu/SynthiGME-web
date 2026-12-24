/**
 * Lo que un sonido de ejemplo cambia y no va en las fotos del historial: la grabación del secuenciador, por dónde va, y
 * la nota que retiene cada teclado.
 *
 * @module sonidos/loGrabado
 */

export function leerLoGrabado(app) {
  const sec = app._sequencerModule;
  return {
    memoria: sec?.getMemoria() ?? '',
    marcha: sec?.marcha,
    retenidas: Object.fromEntries(Object.entries(app._keyboardModules ?? {}).map(([lado, m]) => [lado, m.retenida]))
  };
}

export function ponerLoGrabado(app, { memoria, marcha, retenidas = {} }) {
  app._sequencerModule?.setMemoria(memoria);
  app._sequencerModule?.ponerMarcha(marcha);
  for (const [lado, nota] of Object.entries(retenidas)) app._keyboardModules?.[lado]?.ponerRetenida(nota);
}
