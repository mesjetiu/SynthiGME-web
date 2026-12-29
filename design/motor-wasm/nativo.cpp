// Lo que cuesta fuera del navegador: tandas de 400 bloques, ya calientes. Los números del circuito llegan de medir.mjs.
#include "motor.cpp"
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <algorithm>
#include <vector>
static double us() { timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e6 + t.tv_nsec / 1e3; }
template <class F> static void medir(const char* nombre, F bloque) {
  std::vector<double> medias, uno;
  for (int t = -5; t < 25; t++) {
    const double t0 = us(); double antes = t0;
    for (int b = 0; b < 400; b++) { bloque(b); const double y = us(); if (t >= 0) uno.push(y - antes); antes = y; }
    if (t >= 0) medias.push((antes - t0) / 400);
  }
  std::sort(medias.begin(), medias.end()); std::sort(uno.begin(), uno.end());
  printf("%-24s%8.1f   p99 %6.1f\n", nombre, medias[medias.size() / 2], uno[uno.size() * 99 / 100]);
}
int main(int n, char** v) {
  double c[24];
  for (int i = 0; i < 24; i++) c[i] = atof(v[i + 1]);
  tablas();
  static float entra[400][128], quieto[128], mueve[400][128], uno = 1, a[128], b[128];
  for (int k = 0; k < 400 * 128; k++) { entra[0][k] = azar() - 0.5; mueve[0][k] = 1.2 * sin(2 * M_PI * 0.7 * k / 48000); }
  Filtro* f = filtro_nuevo((ConfiguracionDelFiltro*)c, 48000);
  medir("ruido", [&](int k) { filtro_bloque(f, entra[k], quieto, 128, 5, &uno, 1, a, 128); });
  medir("barrido del corte", [&](int k) { filtro_bloque(f, entra[k], mueve[k], 128, 4, &uno, 1, a, 128); });
  Oscilador* o = oscilador_nuevo(48000, 440);
  static float x[] = { 440, 1, 20000, 0.5 }, medio[128];
  for (float& y : medio) y = 0.5;
  Parametros p = { { x, 1 }, { x + 1, 1 }, { x + 2, 1 }, { quieto, 128 }, { medio, 128 }, { x + 3, 1 }, { &uno, 1 }, { &uno, 1 }, { &uno, 1 }, { &uno, 1 }, { &uno, 1 } };
  medir("cuatro ondas", [&](int) { oscilador_bloque(o, nullptr, &p, a, b, 128); });
  medir("cuatro ondas, vibrato", [&](int k) { p.detune.v = mueve[k]; oscilador_bloque(o, nullptr, &p, a, b, 128); });
}
