// Los módulos que hay, por el nombre de su worklet. Al añadir uno: su #include y su ficha, una línea cada cosa.
#pragma once
#include "ficha.h"
#include "analizador.h"
#include "echoADL.h"
#include "envelopeFollower.h"
#include "envelopeShaper.h"
#include "frequencyMeter.h"
#include "keyboard.h"
#include "noiseGenerator.h"
#include "outputChannel.h"
#include "pitchToVoltageConverter.h"
#include "randomCV.h"
#include "recordingCapture.h"
#include "ringModulator.h"
#include "scopeCapture.h"
#include "sequencer.h"
#include "slewLimiter.h"
#include "springReverb.h"
#include "synthiFilter.h"
#include "synthOscillator.h"

namespace grafo {

static const Ficha* const MODULOS[] = {
  &ECO,
  &SEGUIDOR,
  &ENVOLVENTE,
  &FRECUENCIMETRO,
  &TECLADO,
  &RUIDO,
  &CANAL_DE_SALIDA,
  &ALTURA_TENSION,
  &TENSION_ALEATORIA,
  &CAPTURA,
  &ANILLO,
  &OSCILOSCOPIO,
  &SECUENCIADOR,
  &PENDIENTE,
  &REVERBERACION,
  &FILTRO,
  &OSCILADOR,
  nullptr   // el final
};

static inline const Ficha* fichaDe(const char* nombre, const Ficha* const* lista = MODULOS) {
  for (; *lista; lista++) if (!strcmp((*lista)->nombre, nombre)) return *lista;
  return nullptr;
}

}  // namespace grafo
