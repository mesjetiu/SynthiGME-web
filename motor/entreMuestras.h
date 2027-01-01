// Lo que vale una señal entre muestra y muestra: el seno cardinal, con ventana de Blackman.
#pragma once
#include <math.h>
#include <string.h>

namespace grafo {

typedef float F4 __attribute__((vector_size(16)));
typedef int I4 __attribute__((vector_size(16)));
static inline F4 carga(const float* p) { F4 x; memcpy(&x, p, sizeof x); return x; }

static constexpr int TOMAS = 16, MEDIAS = TOMAS / 2;
/** Por cuánto cuenta cada una de las 16 muestras de alrededor, `fase` (de 0 a 1) más allá de la octava. Exacto con la continua */
static inline void cardinal(double fase, float* c) {
  double f[TOMAS], suma = 0;
  for (int k = 0; k < TOMAS; k++) {
    const double x = k - (MEDIAS - 1) - fase, w = 0.42 + 0.5 * cos(M_PI * x / MEDIAS) + 0.08 * cos(2 * M_PI * x / MEDIAS);
    suma += f[k] = fabs(x) < 1e-9 ? 1 : fabs(x) >= MEDIAS ? 0 : w * sin(M_PI * x) / (M_PI * x);
  }
  for (int k = 0; k < TOMAS; k++) c[k] = (float)(f[k] / suma);
}

}  // namespace grafo
