// Toca una grabación de órdenes con el lector del motor (motor/lector.h).
//   lector <grabación.txt> [sale.f32 [baraja [azar]]]   la toca entera; dice en JSON lo que ha entendido, y en sale, un canal detrás de otro. Con baraja, los cables de cada toma en otro orden; con azar, otros dados
//   lector <grabación.txt> gasto <veces>   la toca esas veces, y dice los µs de procesador de media por bloque en cada una, sin el recado de mandarle las órdenes
//   lector <grabación.txt> perfil <veces> <sale.f64>   lo mismo, bloque a bloque: los µs de cada uno, los menos de esas veces, que lo que estorba la máquina solo suma
//   lector <grabación.txt> estropear <semilla> <cuántas>   la estropea al azar (octetos cambiados, y cortada) y la toca, saltándose las esperas
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include "../../motor/lector.h"
using namespace grafo;

static bool sonando = false;
static double* gasto = nullptr;   // si está, lo que se lleva calcular, en segundos
static double* perfil = nullptr;   // y aquí, lo de cada bloque
static double procesador() { timespec x; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &x); return x.tv_sec + x.tv_nsec * 1e-9; }
#ifndef SIN_VIGILAR   // que al calcular no se pida memoria ni se suelte
extern "C" {
void* __libc_malloc(size_t); void* __libc_calloc(size_t, size_t); void* __libc_realloc(void*, size_t); void __libc_free(void*);
static void vigilar() { if (sonando) { sonando = false; fputs("memoria en el hilo del sonido\n", stderr); abort(); } }
void* malloc(size_t n) { vigilar(); return __libc_malloc(n); }
void* calloc(size_t n, size_t m) { vigilar(); return __libc_calloc(n, m); }
void* realloc(void* p, size_t n) { vigilar(); return __libc_realloc(p, n); }
void free(void* p) { vigilar(); __libc_free(p); }
}
#endif
[[noreturn]] static void mal(const char* que) { fprintf(stderr, "%s\n", que); exit(1); }

/** `corta`: las esperas, de dos bloques como mucho, y no se dice nada. Da cuántas ha rechazado, o -1 si no hay ni cabecera. */
static long tocar(const char* s, size_t n, FILE* fuera, bool corta, uint32_t baraja = 0, uint32_t azar = 0) {
  static Grafo g; g = Grafo();
  const auto largo = [&](size_t de) { const void* p = memchr(s + de, '\n', n - de); return p ? (size_t)((const char*)p - s) - de : n - de; };
  size_t va = largo(0); int64_t bloques;
  if (!Lector::cabecera(s, va, g.reloj.fs, bloques)) { if (!corta) mal("esto no es una grabación de órdenes"); return -1; }
  float* sale = fuera ? (float*)malloc(bloques * 2 * N * sizeof(float)) : nullptr;
  Taller t(g); t.baraja = baraja; long rechazadas; int raros = 0; bool suena = false;
  {
    Lector l(t); l.azar = azar;
    const auto hasta = [&](int64_t b) {   // las tandas de un mismo bloque, de una vez
      if (corta && b > g.reloj.trama / N + 2) b = g.reloj.trama / N + 2;
      while (g.reloj.trama / N < b) {
        if (!l.enviar()) mal("no cabe la tanda");
        if (t.fallo) { if (!corta) fprintf(stderr, "%s\n", t.fallo); raros++; t.fallo = nullptr; }
        const double de = gasto ? procesador() : 0;
        sonando = true; g.bloque(); sonando = false;
        if (gasto) { const double x = procesador() - de; *gasto += x; if (perfil) { double& y = perfil[g.reloj.trama / N - 1]; if (x < y) y = x; } }
        const Bus& x = *g.destino->entra[0].ve; const int64_t en = g.reloj.trama - N;
        for (int k = 0; k < 2; k++) { if (sale) memcpy(sale + k * bloques * N + en, x.c[k], N * sizeof(float)); suena = suena || !x.callado[k]; }
        for (Aviso a; g.avisos.sacar(a);) {}
      }
    };
    for (va++; va < n;) {
      const size_t m = largo(va);
      const Lector::Que q = l.linea(s + va, m);
      if (q == Lector::TANDA && l.bloque <= bloques) hasta(l.bloque);
      if (q == Lector::MAL && !corta) fprintf(stderr, "%s\n", l.fallo);
      va += m + 1;
    }
    hasta(bloques);
    rechazadas = (long)l.rechazadas;
    if (!corta) {
      printf("{\"hechas\":%lld,\"calladas\":%lld,\"rechazadas\":%ld,\"raros\":%d,\"citasPerdidas\":%u,\"piezas\":%d,\"suena\":%s,\"faltas\":{", (long long)l.hechas, (long long)l.calladas, rechazadas, raros, g.citasPerdidas, t.piezas, suena ? "true" : "false");
      for (const Lector::Falta* f = l.faltas; f; f = f->sig) printf("%s\"%s\":[%d,%d]", f == l.faltas ? "" : ",", f->nombre, f->nacidos, f->llegan);
      puts("}}");
    }
  }
  t.cerrar();
  if (t.enUso) mal("queda memoria sin soltar");
  if (fuera) { fwrite(sale, sizeof(float), bloques * 2 * N, fuera); free(sale); }
  return rechazadas;
}

int main(int argc, char** argv) {
  if (argc < 2) mal("falta la grabación");
  FILE* f = fopen(argv[1], "rb"); if (!f) mal("no se puede leer");
  fseek(f, 0, SEEK_END); const size_t n = ftell(f); rewind(f);
  char* s = (char*)malloc(n + 1); if (fread(s, 1, n, f) != n) mal("no se puede leer");
  fclose(f);
  const bool porBloques = argc == 5 && !strcmp(argv[2], "perfil");
  if (porBloques || (argc == 4 && !strcmp(argv[2], "gasto"))) {
    double fs; int64_t bloques; const char* fin = (const char*)memchr(s, '\n', n);
    if (!fin || !Lector::cabecera(s, fin - s, fs, bloques)) mal("esto no es una grabación de órdenes");
    double nada = 0; for (int i = 0; i < 100000; i++) { const double de = procesador(); nada += procesador() - de; }
    if (porBloques) { perfil = (double*)malloc(bloques * sizeof(double)); for (int64_t i = 0; i < bloques; i++) perfil[i] = 1e9; }
    for (int i = 0; i < atoi(argv[3]); i++) { double suma = 0; gasto = &suma; tocar(s, n, nullptr, false); fprintf(stderr, "%.2f\n", suma / bloques * 1e6 - nada * 10); }
    if (porBloques) {
      for (int64_t i = 0; i < bloques; i++) perfil[i] = perfil[i] * 1e6 - nada * 10;
      FILE* x = fopen(argv[4], "wb"); if (!x || fwrite(perfil, sizeof(double), bloques, x) != (size_t)bloques || fclose(x)) mal("no se puede escribir");
      free(perfil);
    }
  } else if (argc == 5 && !strcmp(argv[2], "estropear")) {
    uint32_t a = (uint32_t)atoi(argv[3]); const int cuantas = atoi(argv[4]);
    const auto azar = [&a](uint32_t tope) { a = a * 1664525u + 1013904223u; return (uint32_t)((uint64_t)(a ^ a >> 15) * tope >> 32); };
    static const char LETRAS[] = "0123456789.-+=# \n\"@dnvpesmk,eE";
    char* x = (char*)malloc(n + 1); long total = 0, enteras = 0; int cabeza = 0;
    while (s[cabeza] != '\n') cabeza++;
    for (int i = 0; i < cuantas; i++) {
      memcpy(x, s, n);
      const int cambios = 1 + (int)azar(60);
      for (int k = 0; k < cambios; k++) x[(k ? cabeza : 0) + azar((uint32_t)(n - cabeza))] = azar(4) ? LETRAS[azar(sizeof LETRAS - 1)] : (char)azar(256);
      const long r = tocar(x, i % 3 ? n : azar((uint32_t)n), nullptr, true);
      if (r > 0) total += r;
      enteras += r >= 0;
    }
    printf("{\"tocadas\":%ld,\"rechazadas\":%ld}\n", enteras, total);
    free(x);
  } else {
    FILE* fuera = argc > 2 ? fopen(argv[2], "wb") : nullptr;
    if (argc > 2 && !fuera) mal("no se puede escribir");
    tocar(s, n, fuera, false, argc > 3 ? (uint32_t)atoi(argv[3]) : 0, argc > 4 ? (uint32_t)strtoul(argv[4], nullptr, 10) : 0);
    if (fuera) fclose(fuera);
  }
  free(s);
}
