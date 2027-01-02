// grabar <órdenes.txt> <canales> <sale.f32>: las toca a pasos, sin tarjeta ni grabar nada, y guarda lo que llega a la salida, entrelazado
#include <stdio.h>
#include <stdlib.h>
#include <string>
#include "../../motor/lector.h"
using namespace grafo;
int main(int, char** v) {
  std::string s; { FILE* f = fopen(v[1], "rb"); char b[65536]; for (size_t k; (k = fread(b, 1, sizeof b, f)) > 0;) s.append(b, k); fclose(f); }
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
