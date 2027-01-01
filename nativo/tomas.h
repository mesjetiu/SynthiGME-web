// Las tomas del Synthi: dieciséis que salen y catorce que entran, con los nombres y en el orden de src/assets/js/multicanal.js (TOMAS). Lo comprueba tests/nativo/tomas.test.js
#pragma once
#include <string>
#include "../motor/entrada.h"

static constexpr int SALEN = 16, ENTRAN = 14;
static const char* const TOMAS_SALEN[SALEN] = {"Pan 1-4 L", "Pan 1-4 R", "Pan 5-8 L", "Pan 5-8 R", "Out 1", "Out 2", "Out 3", "Out 4", "Out 5", "Out 6", "Out 7", "Out 8", "Send 1", "Send 2", "Send 3", "Send 4"};
static const char* const TOMAS_ENTRAN[ENTRAN] = {"input_amp_1", "input_amp_2", "input_amp_3", "input_amp_4", "input_amp_5", "input_amp_6", "input_amp_7", "input_amp_8", "Return_1", "Return_2", "Return_3", "Return_4", "Mic_1", "Mic_2"};

/** Lo que una tarjeta con puertos sueltos sabe hacer mientras suena. Se le pide desde el hilo del taller, que puede esperar; las que contestan, vacío si va bien. */
struct Tomas {
  virtual ~Tomas() = default;
  virtual std::string crea() = 0;                          // las dieciséis, calladas todavía
  virtual void quita() = 0;
  virtual void reparte(bool cadaUna) = 0;                  // por cuáles sale: las dieciséis, o las dos de siempre. Al volver, ya es así
  /** Lo que entra, a esta cola, y la de antes se suelta; sin cola, nada. `de`: trozo del nombre del aparato; vacío, el de por defecto */
  virtual std::string mete(grafo::ColaDeEntrada* cola, const std::string& de) = 0;
};
