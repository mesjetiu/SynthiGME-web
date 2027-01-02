// Grabar lo que suena: lo de recordingCapture.worklet.js. Lo grabado no va a la ventana: se deja en una cola sin cerrojos, y quien escribe en el disco es otro
// hilo (nativo/grabar.h). Aquí no se espera a nadie: si no cabe, se cuenta, y en su sitio irá silencio, para que lo de después siga a su hora.
#pragma once
#include <atomic>
#include "ficha.h"

#ifndef CABEN_GRABANDO   // los tests, con menos
#define CABEN_GRABANDO (1u << 23)
#endif

namespace grafo {

/** Lo que va del hilo del sonido al que escribe. Las cuentas solo suben; las muestras, entrelazadas */
struct Grabadora {
  static constexpr uint64_t CABEN = CABEN_GRABANDO;              // 11 s de dieciséis pistas a 48.000, o 87 de dos
  static constexpr uint32_t HUECOS = 64;
  struct Hueco { uint64_t donde, tramas; };
  float* a = nullptr; int canales = 0;                      // los pone quien escribe, antes de abrir
  std::atomic<bool> abierta{false}, acabada{false};
  alignas(64) std::atomic<uint64_t> puestas{0}; std::atomic<uint64_t> faltan{0}; std::atomic<uint32_t> huecosPuestos{0};
  alignas(64) std::atomic<uint64_t> sacadas{0}; std::atomic<uint32_t> huecosSacados{0};
  Hueco hueco[HUECOS] = {};
  uint64_t debe = 0;                                        // del hilo del sonido: lo que falta desde la última vez que cupo

  void meter(const Bus& b) {
    if (!abierta.load(std::memory_order_acquire)) return;
    const uint64_t p = puestas.load(std::memory_order_relaxed), libres = CABEN - (p - sacadas.load(std::memory_order_acquire));
    // Una vez que falta, no se vuelve hasta que haya medio sitio: un hueco largo y no cien cortos
    if (libres < uint64_t(canales) * N || (debe && (libres < CABEN / 2 || !apuntar(p)))) { debe += N; faltan.fetch_add(N, std::memory_order_relaxed); return; }
    for (int c = 0; c < canales; c++) {
      const float* de = c < b.canales ? b.c[c] : nullptr;
      for (int i = 0; i < N; i++) a[(p + uint64_t(i) * canales + c) % CABEN] = de ? de[i] : 0;
    }
    puestas.store(p + uint64_t(canales) * N, std::memory_order_release);
  }
  void acabar() { if (debe) apuntar(puestas.load(std::memory_order_relaxed)); acabada.store(true, std::memory_order_release); }

 private:
  bool apuntar(uint64_t donde) {
    const uint32_t k = huecosPuestos.load(std::memory_order_relaxed); if (k - huecosSacados.load(std::memory_order_acquire) == HUECOS) return false;
    hueco[k % HUECOS] = {donde, debe}; huecosPuestos.store(k + 1, std::memory_order_release); debe = 0; return true;
  }
};

struct Captura : Modulo {
  enum { EMPEZAR, PARAR };
  Grabadora* g = nullptr; bool graba = false, va = false;   // va: ha empezado a dejar
  bool montar(Taller& t, const Campos&) { g = t.grabadora; return true; }
  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("command", "start")) { m.que = EMPEZAR; return true; }
    if (c.es("command", "stop") || c.es("command", "dispose")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == EMPEZAR) { graba = g; va = false; }
    else if (graba) { graba = false; if (va) g->acabar(); }
  }
  void tocar(const Reloj&) override {
    if (!graba) return;
    if (!va) { if (!g->abierta.load(std::memory_order_acquire)) return; va = true; g->debe = 0; }   // el fichero puede abrirse después
    g->meter(*entra[0].ve);
  }
};
static const Ficha CAPTURA = {"recording-capture-processor", nullptr, 0, nullptr, 0, nacer<Captura>, Captura::entender};

}  // namespace grafo
