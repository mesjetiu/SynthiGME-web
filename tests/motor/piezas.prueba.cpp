// Lo que gasta cada clase de pieza en un trozo de una grabación, para saber qué es lo más caro en un aparato (motor/android/LEEME.md).
//   piezas <grabación.txt> [desde [hasta]]     en JSON, los µs de procesador por bloque de cada clase, y cuántas hay de media
// Mirar el reloj en cada pieza también gasta: va descontado, y aparte se dice cuánto era.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <algorithm>
#include <vector>
namespace grafo { struct Pieza; struct Reloj; }
static void contar(grafo::Pieza* p, const grafo::Reloj& r);
#define PROCESAR(p, reloj) contar(p, reloj)
#include "../../motor/lector.h"
using namespace grafo;

static inline int64_t ya() { timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000000000LL + t.tv_nsec; }
struct Clase { void* tabla; const char* nombre; int64_t ns, veces; };   // por su tabla de métodos: una por clase
static std::vector<Clase> clases; static bool midiendo = false;
static Clase& deQue(Pieza* p) {
  void* t = *(void**)p;
  for (Clase& c : clases) if (c.tabla == t) return c;
  clases.push_back({t, nullptr, 0, 0}); return clases.back();
}
static void contar(Pieza* p, const Reloj& r) {
  if (!midiendo) { p->procesar(r); return; }
  const int64_t de = ya(); p->procesar(r); const int64_t d = ya() - de;
  Clase& c = deQue(p); c.ns += d; c.veces++;
}
/** Una de cada, en un grafo que no suena, para saber cómo se llama cada tabla */
static void nombres(const char* s, size_t n) {
  static Grafo g; Taller t(g);
  const auto pon = [](Pieza* p, const char* nombre) { if (p) deQue(p).nombre = nombre; };
  pon(ganancia(t), "ganancia"); pon(constante(t), "constante"); pon(conformador(t), "conformador"); pon(biquad(t, Biquad::Tipo(0)), "biquad");
  pon(retardo(t, 1), "retardo"); pon(repartir(t, 2), "repartir"); pon(juntar(t, 2), "juntar"); pon(destino(t, 2), "salida"); pon(analizador(t), "analizador");
  // Los módulos, de sus propias líneas: con las opciones que pidan
  Lector l(t); l.linea("@ 0", 3); const char* fin = s + n; std::vector<const char*> vistos;
  for (const Forma& f : FORMAS) {
    char busca[80]; snprintf(busca, sizeof busca, " worklet %s ", f.nombre);
    for (const char* a = s; a < fin;) {
      const char* b = (const char*)memchr(a, '\n', fin - a); if (!b) b = fin;
      const char* k = *a == 'n' ? (const char*)memmem(a, b - a, busca, strlen(busca)) : nullptr;
      if (k) {
        int id = atoi(a + 2); const size_t antes = clases.size(); (void)antes;
        l.linea(a, b - a); if (Pieza* p = l.piezaDeNodo(id)) pon(p, f.nombre);
        break;
      }
      a = b + 1;
    }
  }
  t.cerrar();
}

int main(int argc, char** argv) {
  FILE* f = argc > 1 ? fopen(argv[1], "rb") : nullptr; if (!f) { fputs("falta la grabación\n", stderr); return 1; }
  fseek(f, 0, SEEK_END); const size_t n = ftell(f); rewind(f);
  char* s = (char*)malloc(n + 1); if (fread(s, 1, n, f) != n) return 1;
  fclose(f); s[n] = 0;
  static Grafo g; int64_t bloques; size_t va = strcspn(s, "\n");
  if (!Lector::cabecera(s, va, g.reloj.fs, bloques)) { fputs("esto no es una grabación de órdenes\n", stderr); return 1; }
  const int64_t desde = argc > 2 ? atoll(argv[2]) : 0, hasta = std::min<int64_t>(argc > 3 ? atoll(argv[3]) : bloques, bloques);
  nombres(s + va + 1, n - va - 1);
  Taller t(g); int64_t total = 0;
  {
    Lector l(t);
    const auto tocar = [&](int64_t b) {
      for (; g.reloj.trama / N < b; ) {
        l.enviar(); midiendo = g.reloj.trama / N >= desde; const int64_t de = ya(); g.bloque(); if (midiendo) total += ya() - de;
        for (Aviso a; g.avisos.sacar(a);) {}
      }
    };
    for (va++; va < n && g.reloj.trama / N < hasta;) { const size_t m = strcspn(s + va, "\n"); if (l.linea(s + va, m) == Lector::TANDA) tocar(std::min(l.bloque, hasta)); va += m + 1; }
    tocar(hasta);
  }
  t.cerrar(); free(s);
  int64_t nada = INT64_MAX; for (int k = 0; k < 20; k++) { int64_t x = 0; for (int i = 0; i < 1000; i++) { const int64_t a = ya(); x += ya() - a; } nada = std::min(nada, x / 1000); }
  const double en = std::max<int64_t>(1, hasta - desde) * 1e3; double mirar = 0;
  std::sort(clases.begin(), clases.end(), [](const Clase& a, const Clase& b) { return a.ns > b.ns; });
  printf("{\"bloques\":%lld,\"us\":{", (long long)(hasta - desde)); bool una = false;
  for (const Clase& c : clases) if (c.veces) { printf("%s\"%s\":[%.1f,%.1f]", una ? "," : "", c.nombre ? c.nombre : "?", (c.ns - c.veces * nada) / en, c.veces / en * 1e3); una = true; mirar += 2.0 * c.veces * nada / en; }
  printf("},\"total\":%.1f,\"mirar\":%.1f}\n", total / en - mirar, mirar);
}
