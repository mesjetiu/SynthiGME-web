// Toca en C++ los casos de grafo.casos.mjs. Nativo: los lee por la entrada, uno tras otro («caso fs canales bloques baraja», sus órdenes y
// «fin»), y echa las muestras por la salida, canal a canal. En WebAssembly: se le deja el texto en `texto` y se llama a `tocar`.
#include "../../motor/piezas.h"
#include <stdio.h>
#include <stdlib.h>
using namespace grafo;

static bool sonando;   // mientras se calcula un bloque, quien pida o suelte memoria lo para todo
#ifndef __wasm__
extern "C" {
void* __libc_malloc(size_t); void* __libc_calloc(size_t, size_t); void* __libc_realloc(void*, size_t); void __libc_free(void*);
static void vigilar() { if (sonando) { fputs("memoria en el hilo del sonido\n", stderr); abort(); } }
void* malloc(size_t n) { vigilar(); return __libc_malloc(n); }
void* calloc(size_t n, size_t m) { vigilar(); return __libc_calloc(n, m); }
void* realloc(void* p, size_t n) { vigilar(); return __libc_realloc(p, n); }
void free(void* p) { vigilar(); __libc_free(p); }
}
#endif

/** Lo mismo que el de grafo.grabar.mjs: un número al azar que solo depende de la muestra y del canal */
struct Ruido : Modulo {
  void tocar(const Reloj& r) override {
    for (int k = 0; k < sale[0].canales; k++) for (int i = 0; i < N; i++) {
      uint32_t h = (uint32_t)(r.trama + i) + (uint32_t)k * 77777u + 1;
      h = (h ^ (h >> 15)) * 0x2c1b3c6du; h = (h ^ (h >> 12)) * 0x297a2d39u; h ^= h >> 15;
      sale[0].c[k][i] = (float)((int32_t)h / 2147483648.0);
    }
  }
};
/** Prueba los parámetros: 0, por muestra; 1, por bloque; 2, por muestra y con topes. Y dice cuántos canales y valores le llegan. */
struct Mentira : Modulo {
  void tocar(const Reloj&) override {
    const auto en = [](const Parametro& p, int i) { return p.v[p.largo > 1 ? i : 0]; };
    const auto llega = [this](int k) { return entra[k].unida() ? entra[k].ve->canales : 0; };
    for (int i = 0; i < N; i++) {
      double x = 0;
      for (int e = 0; e < 2; e++) for (int k = 0; k < llega(e); k++) x += entra[e].ve->c[k][i] * (0.25 + 0.125 * k);
      sale[0].c[0][i] = (float)(x * en(param[1], i) + en(param[0], i));
      sale[1].c[0][i] = en(param[2], i);
      sale[1].c[1][i] = (float)(llega(0) / 64.0 + llega(1) / 16.0 + (param[0].largo > 1 ? 0.25 : 0) + (param[1].largo > 1 ? 0.5 : 0));
    }
  }
};

static struct { const char* n; Pieza* p; } nombres[1024];
static int cuantos;
static char mal[200];
static bool falla(const char* que, const char* cual) { snprintf(mal, sizeof mal, "%s: %s", que, cual); return false; }
/** «nombre», «nombre:2» o «nombre.1» */
static Pieza* buscar(const char* s, int* cual, bool* param = nullptr) {
  const size_t n = strcspn(s, ":.");
  *cual = s[n] ? atoi(s + n + 1) : 0;
  if (param) *param = s[n] == '.';
  for (int i = 0; i < cuantos; i++) if (strlen(nombres[i].n) == n && !strncmp(nombres[i].n, s, n)) return nombres[i].p;
  falla("no hay ninguna", s);
  return nullptr;
}

static bool orden(Taller& g, char** t, int n) {
  const char* q = t[0]; const auto es = [q](const char* x) { return !strcmp(q, x); };
  const auto num = [&](int i) { return i < n ? strtod(t[i], nullptr) : 0.0; };
  Pieza* p = nullptr;
  if (es("ganancia")) p = ganancia(g);
  else if (es("constante")) p = constante(g);
  else if (es("biquad")) p = biquad(g, strcmp(t[2], "alto") ? Biquad::PASO_BANDA : Biquad::PASO_ALTO);
  else if (es("retardo")) p = retardo(g, num(2));
  else if (es("repartir")) p = repartir(g, (int)num(2));
  else if (es("juntar")) p = juntar(g, (int)num(2));
  else if (es("conformador")) { static float c[1024]; for (int i = 2; i < n; i++) c[i - 2] = (float)num(i); if ((p = conformador(g)) && n > 2) g.curva(p, c, n - 2); }
  else if (es("ruido")) { const int c = (int)num(2); p = modulo<Ruido>(g, 0, 1, &c, 0); }
  else if (es("mentira")) {
    const int c[2] = {1, 2}; p = modulo<Mentira>(g, 2, 2, c, 3);
    if (p) { p->param[0].empezar(0, -FLT_MAX, FLT_MAX); p->param[1].empezar(1, 0, 2, true); p->param[2].empezar(0.5f, -1, 1); }
  } else {
    int s = 0, e = 0; bool param = false;
    if (!(p = buscar(q, &s))) return false;
    const char* que = t[1]; const auto hace = [que](const char* x) { return !strcmp(que, x); };
    if (hace(">")) { Pieza* b = buscar(t[2], &e, &param); return b && (param ? g.conectarAParametro(p, s, b, e) : g.conectar(p, s, b, e)); }
    if (hace("x")) { Pieza* b = buscar(t[2], &e, &param); return b && (param ? g.soltarDeParametro(p, s, b, e) : g.soltar(p, s, b, e)); }
    if (hace("fuera")) { g.quitar(p); for (auto& x : nombres) if (x.p == p) x = {"", nullptr}; return true; }
    if (hace("empieza")) return g.mensaje(p, Constante::EMPIEZA, num(2));
    if (hace("para")) return g.mensaje(p, Constante::PARA);
    if (hace("canales")) return g.canales(p, (int)num(2), !strcmp(t[3], "explicit"), !strcmp(t[4], "discrete"));
    return hace("=") ? g.valor(p, s, (float)num(2)) : hace("pon") ? g.ponerEn(p, s, (float)num(2), num(3))
      : hace("va") ? g.irHacia(p, s, (float)num(2), num(3), num(4)) : hace("corta") ? g.cancelar(p, s, num(2))
      : hace("porbloque") ? g.porBloque(p, s) : falla("no entiendo", que);
  }
  if (!p) return falla("no se ha podido crear", t[1]);
  nombres[cuantos++] = {t[1], p};
  return true;
}

/** Toca un caso. `texto` se estropea. Da falso, y `mal` dice por qué. */
static bool caso(char* texto, double fs, int canales, int bloques, float* sale, uint32_t baraja) {
  static Grafo g; g = Grafo(); g.reloj.fs = fs;
  Taller taller(g); taller.baraja = baraja;
  mal[0] = 0; nombres[0] = {"sale", destino(taller, canales)}; cuantos = 1;
  char* linea = texto;
  const auto hasta = [&](int b) {   // de lo ordenado, a sonar hasta el bloque b
    if (!taller.enviar() || taller.fallo) return falla("al mandarlo", taller.fallo ? taller.fallo : "no cabe");
    sonando = true;
    while (g.reloj.trama < (int64_t)b * N) {
      if (g.reloj.trama) { sonando = false; if (!taller.enviar()) return falla("al mandarlo", "no cabe"); sonando = true; }   // lo que haya acabado de sonar
      const int64_t en = g.reloj.trama; g.bloque();
      for (int k = 0; k < canales; k++) memcpy(sale + (int64_t)k * bloques * N + en, g.destino->entra[0].ve->c[k], N * sizeof(float));
    }
    sonando = false;
    return g.citasPerdidas ? falla("no caben más", "citas") : true;
  };
  const auto todo = [&] {
    while (*linea) {
      char* fin = strchr(linea, '\n'); if (fin) *fin = 0;
      static char* t[1024]; int n = 0;
      for (char* p = strtok(linea, " "); p && n < 1024; p = strtok(nullptr, " ")) t[n++] = p;
      if (n && !strcmp(t[0], "bloque")) { if (!hasta(atoi(t[1]))) return false; }
      else if (n && !orden(taller, t, n)) return mal[0] ? false : falla("no ha podido ser", taller.fallo ? taller.fallo : t[0]);
      if (!fin) break;
      linea = fin + 1;
    }
    return hasta(bloques);
  };
  const bool bien = todo();
  taller.cerrar();
  return bien && (!taller.enUso || falla("queda memoria", "sin soltar"));
}

constexpr size_t TEXTO = 1 << 18, MUESTRAS = 1 << 18;
static char letras[TEXTO];
static float salida[MUESTRAS];
extern "C" {
char* texto() { return letras; }
float* muestras() { return salida; }
const char* porque() { return mal; }
int tocar(double fs, int canales, int bloques, int baraja) { return caso(letras, fs, canales, bloques, salida, baraja); }
}

#ifndef __wasm__
int main() {
  char linea[1 << 16]; double fs; int canales, bloques, baraja;
  while (fgets(linea, sizeof linea, stdin)) {
    if (sscanf(linea, "caso %lf %d %d %d", &fs, &canales, &bloques, &baraja) != 4) { fprintf(stderr, "no entiendo: %s", linea); return 1; }
    size_t n = 0;
    while (fgets(linea, sizeof linea, stdin) && strcmp(linea, "fin\n")) { const size_t l = strlen(linea); if (n + l >= TEXTO) return 1; memcpy(letras + n, linea, l + 1); n += l; }
    if (!tocar(fs, canales, bloques, baraja)) { fprintf(stderr, "%s\n", mal); return 1; }
    fwrite(salida, sizeof(float), (size_t)canales * bloques * N, stdout);
  }
}
#endif
