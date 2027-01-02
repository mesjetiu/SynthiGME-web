// grabar <órdenes.txt> <canales> <sale.f32>: las toca a pasos, sin tarjeta ni grabar nada, y guarda lo que llega a la salida, entrelazado
// grabar <órdenes.txt> gasto <veces>: los µs por bloque de 128, grabando de verdad en la cola si las órdenes lo piden, lo menos de esas veces. Quien escribe, otro: aquí solo se vacía
#include <stdio.h>
#include <stdlib.h>
#include <string>
#include <time.h>
#include "../../motor/lector.h"
using namespace grafo;
static double procesador() { timespec x; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &x); return x.tv_sec + x.tv_nsec * 1e-9; }
static double gasto(const std::string& s) {
  size_t i = s.find('\n'); double fs, lleva = 0; int64_t bloques, va = 0; if (!Lector::cabecera(s.data(), i, fs, bloques)) exit(2);
  Grafo* g = new Grafo; g->reloj.fs = fs; static Grabadora cola; if (!cola.a) cola.a = (float*)calloc(Grabadora::CABEN, 4);
  cola.canales = CANALES; cola.acabada = false; cola.abierta = true; Taller t(*g); t.grabadora = &cola; Lector l(t, 2);
  const auto hasta = [&](int64_t b) { for (; va < b; va++) { l.enviar(); const double de = procesador(); g->bloque(); if (va > 400) lleva += procesador() - de; cola.sacadas = cola.puestas.load(); } };
  for (size_t j; ++i < s.size(); i = j) { j = s.find('\n', i); if (s[i] == '@') hasta(atoll(&s[i + 2])); if (s[i] != '!' && l.linea(&s[i], j - i) == Lector::MAL) { fprintf(stderr, "%s\n", l.fallo); exit(1); } }
  hasta(bloques); return lleva / (bloques - 401) * 1e6;
}
int main(int, char** v) {
  std::string s; { FILE* f = fopen(v[1], "rb"); char b[65536]; for (size_t k; (k = fread(b, 1, sizeof b, f)) > 0;) s.append(b, k); fclose(f); }
  if (!strcmp(v[2], "gasto")) { double m = 1e9; for (int i = atoi(v[3]); i--;) m = fmin(m, gasto(s)); printf("%.2f\n", m); return 0; }
  const int canales = atoi(v[2]); FILE* sale = fopen(v[3], "wb"); double fs; int64_t bloques; size_t i = s.find('\n');
  if (!Lector::cabecera(s.data(), i, fs, bloques)) return 2;
  static Grafo g; g.reloj.fs = fs; Taller t(g); Lector l(t, canales); l.enviar(); int64_t va = 0;
  const auto hasta = [&](int64_t b) {
    l.enviar();
    for (; va < b; va++) { g.bloque(); l.enviar(); const Bus& x = *g.destino->entra[0].ve; for (int n = 0; n < N; n++) for (int c = 0; c < canales; c++) { const float y = c < x.canales ? x.c[c][n] : 0; fwrite(&y, 4, 1, sale); } }
  };
  for (size_t j; ++i < s.size(); i = j) {
    j = s.find('\n', i);
    if (s[i] == '@') hasta(atoll(&s[i + 2]));
    if (l.linea(&s[i], j - i) == Lector::MAL) { fprintf(stderr, "%s\n", l.fallo); return 1; }
  }
  hasta(bloques); fclose(sale); return 0;
}
