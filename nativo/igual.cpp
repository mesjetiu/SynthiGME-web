// La voz, fuera del programa y con todo a la vista: lee órdenes («muestra que valor», una por línea) y vuelca lo que da cada módulo.
//   igual <muestras> <trozo> [medir]      sin trozo 128, solo la salida. Las órdenes de cada momento entran al empezar un trozo, como en el programa.
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
#include <vector>
#include "voz.h"

struct Orden { long cuando; char que[16]; double a; };
static voz::Voz v;
int main(int c, char** arg) {
  if (c < 3) { std::fputs("igual <muestras> <trozo> [medir]\n", stderr); return 2; }
#ifdef _WIN32
  _setmode(_fileno(stdout), _O_BINARY);
#endif
  const long total = std::atol(arg[1]), trozo = std::atol(arg[2]);
  std::vector<Orden> ordenes; Orden o;
  while (std::scanf("%ld %15s %lf", &o.cuando, o.que, &o.a) == 3) ordenes.push_back(o);
  v.nuevo(48000);
  std::vector<double> fuera; size_t k = 0; const auto antes = std::chrono::steady_clock::now();
  for (long m = 0; m < total; m += trozo) {
    for (; k < ordenes.size() && ordenes[k].cuando <= m; k++) {
      const Orden& x = ordenes[k]; const auto es = [&](const char* q) { return !std::strcmp(x.que, q); };
      if (es("baja")) v.teclado.pulsa(int(x.a)); else if (es("sube")) v.teclado.suelta(int(x.a));
      else if (es("corte")) v.ponCorte(x.a); else if (es("resonancia")) v.ponResonancia(x.a); else if (es("onda")) v.onda(int(x.a));
      else if (es("ataque")) v.ponAtaque(x.a); else if (es("caida")) v.ponCaida(x.a);
      else { std::fprintf(stderr, "no entiendo «%s»\n", x.que); return 2; }
    }
    if (trozo != voz::N) { for (long i = m; i < m + trozo && i < total; i++) fuera.push_back(v.una()); continue; }
    v.bloque();
    const double etapa = v.env.nudo + 2 * v.env.subiendo + 4 * v.env.enDelay;
    for (int i = 0; i < voz::N; i++) for (double x : {double(v.tono[i]), double(v.puerta[i]), double(v.a[i]), double(v.b[i]), double(v.corte[i]), double(v.resp), double(v.filtrado[i]), etapa, v.env.curva[i], double(v.sale[i])}) fuera.push_back(x);
  }
  if (c > 3) std::printf("%.2f\n", std::chrono::duration<double, std::micro>(std::chrono::steady_clock::now() - antes).count() / (total / 128.));
  else std::fwrite(fuera.data(), sizeof(double), fuera.size(), stdout);
}
