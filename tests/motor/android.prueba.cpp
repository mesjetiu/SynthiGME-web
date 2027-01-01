// La prueba de Android (motor/android/prueba.h), en el PC y sin tarjeta: una salida de mentira que pide de 192 en 192, como un móvil.
//   android <grabación.txt> <veces> <segundos> <prisa> [sale.f32|- [desde [quieta [carga]]]]     los tres últimos, los de prueba.h
//     prisa: cuántas veces más deprisa que el reloj; 0, al paso (el sonido espera al taller, y suena como el lector). Sale, los dos canales juntos
#include <stdio.h>
#include <stdlib.h>
#include <algorithm>
#include <vector>
static thread_local bool sonando = false;
#define SONANDO(si) (sonando = (si))
#include "../../motor/android/prueba.h"
#ifndef SIN_VIGILAR
extern "C" {   // que al calcular no se pida memoria ni se suelte
void* __libc_malloc(size_t); void* __libc_calloc(size_t, size_t); void* __libc_realloc(void*, size_t); void __libc_free(void*);
static void vigilar() { if (sonando) { sonando = false; fputs("memoria en el hilo del sonido\n", stderr); abort(); } }
void* malloc(size_t n) { vigilar(); return __libc_malloc(n); }
void* calloc(size_t n, size_t m) { vigilar(); return __libc_calloc(n, m); }
void* realloc(void* p, size_t n) { vigilar(); return __libc_realloc(p, n); }
void free(void* p) { vigilar(); __libc_free(p); }
}
#endif
[[noreturn]] static void mal(const char* que) { fprintf(stderr, "%s\n", que); exit(1); }

int main(int argc, char** argv) {
  if (argc < 5) mal("android <grabación.txt> <veces> <segundos> <prisa> [sale.f32]");
  FILE* f = fopen(argv[1], "rb"); if (!f) mal("no se puede leer");
  fseek(f, 0, SEEK_END); const size_t n = ftell(f); rewind(f);
  char* s = (char*)malloc(n + 1); if (fread(s, 1, n, f) != n) mal("no se puede leer");
  fclose(f);
  static n22a::Prueba p; p.s = s; p.n = n; p.veces = atoi(argv[2]); p.desfase = 2;
  const double segundos = atof(argv[3]), prisa = atof(argv[4]);
  const bool escribe = argc > 5 && strcmp(argv[5], "-");
  if (argc > 6) p.desde = atoll(argv[6]);
  if (argc > 7) p.quieta = atoll(argv[7]);
  if (argc > 8) p.carga = atoi(argv[8]);
  p.alPaso = prisa == 0; if (p.alPaso) p.ganancia = 1;
  if (!p.empezar()) mal("esto no es una grabación de órdenes");
  const int R = 192; const int64_t total = (int64_t)(segundos * p.fs);
  std::vector<float> sale(escribe ? total * 2 : 0); float buf[2 * R]; double pico = 0;
  std::vector<int> tardes; int64_t ordenes = 0; uint32_t b;
  const int64_t t0 = n22a::ahoraNs();
  for (int64_t va = 0; va < total; va += R) {
    p.llenar(buf, R);
    for (int i = 0; i < 2 * R; i++) { pico = std::max(pico, (double)std::fabs(buf[i])); if (!sale.empty() && va * 2 + i < total * 2) sale[va * 2 + i] = buf[i]; }
    for (n22a::Orden o; p.ordenes.sacar(o);) { ordenes++; tardes.push_back(o.tarde); }
    while (p.bloques.sacar(b)) {}
    if (prisa > 0) { const int64_t hasta = t0 + (int64_t)((va + R) / p.fs / prisa * 1e9); while (n22a::ahoraNs() < hasta) { timespec z{0, 200000}; nanosleep(&z, nullptr); } }
  }
  p.parar();
  if (escribe) { FILE* o = fopen(argv[5], "wb"); if (!o || fwrite(sale.data(), sizeof(float), sale.size(), o) != sale.size()) mal("no se puede escribir"); fclose(o); }
  std::sort(tardes.begin(), tardes.end());
  printf("{\"vueltas\":%u,\"ordenes\":%lld,\"tardeMediana\":%d,\"tardePeor\":%d,\"perdidas\":%u,\"fugas\":%zu,\"pico\":%.9g,\"minimo\":%u,\"maximo\":%u,\"bloque\":%lld,\"cargada\":%d,\"rechazadas\":%lld}\n", p.vueltas.load(), (long long)ordenes,
         tardes.empty() ? -1 : tardes[tardes.size() / 2], tardes.empty() ? -1 : tardes.back(), p.perdidas.load(), p.fugas, pico, p.minimo.load(), p.maximo.load(), (long long)p.bloque.load(), p.cargada.load(), (long long)p.rechazadas);
  free(s);
}
