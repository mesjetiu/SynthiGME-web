// El grafo en marcha, con sus dos hilos de verdad, y lo que gasta.
//   hilos <segundos> [semilla]   uno calcula sin parar y el otro le manda ráfagas al azar; mira que cada tanda entre entera, en su orden y en
//                                un solo bloque, que no se pierda ninguna, que al sonar no se pida memoria y que la que hay no crezca
//   gasto                        cuánto tarda un bloque con 300 piezas, y cuánto más el que recoge una tanda de 1 166 órdenes
// Se compila con motor/compilar.sh: hilos, hilos-tsan o hilos-asan.
#include <algorithm>
#include <chrono>
#include <thread>
#include <vector>
#include <stdio.h>
#include "../../motor/piezas.h"
using namespace grafo;

static thread_local bool sonando;   // en el hilo del sonido, quien pida o suelte memoria lo para todo
#ifndef SIN_VIGILAR
extern "C" {
void* __libc_malloc(size_t); void* __libc_calloc(size_t, size_t); void* __libc_realloc(void*, size_t); void __libc_free(void*);
static void vigilar() { if (sonando) { sonando = false; fputs("memoria en el hilo del sonido\n", stderr); abort(); } }
void* malloc(size_t n) { vigilar(); return __libc_malloc(n); }
void* calloc(size_t n, size_t m) { vigilar(); return __libc_calloc(n, m); }
void* realloc(void* p, size_t n) { vigilar(); return __libc_realloc(p, n); }
void free(void* p) { vigilar(); __libc_free(p); }
}
#endif

static uint32_t semilla = 1;
static uint32_t azar() { semilla ^= semilla << 13; semilla ^= semilla >> 17; semilla ^= semilla << 5; return semilla; }
static int hasta(int n) { return (int)(azar() % (uint32_t)n); }
static double entre(double a, double b) { return a + (b - a) * azar() / 4294967296.0; }

/** Un módulo que gasta poco: reparte lo que le entra. Los parámetros, los que se le pidan. */
struct Relleno : Modulo {
  double x = 0;
  void mensaje(const Mensaje& m, const Reloj&) override { x = m.x[0]; }
  void tocar(const Reloj&) override {
    for (int s = 0; s < salidas; s++) for (int k = 0; k < sale[s].canales; k++) for (int i = 0; i < N; i++)
      sale[s].c[k][i] = (entradas && entra[0].unida() ? entra[0].ve->c[0][i] : 0) * param[0].v[i];
  }
};
/** Le llega el número de cada tanda de dos maneras: en mensajes (cuál, de cuántos) y por un cable a una constante nueva. Han de casar. */
struct Testigo : Modulo {
  enum { FALLA, VISTA };
  double tanda = 0; int van = 0, de = 0; int64_t en = -1; bool roto = false;
  void falla(double que) { if (!roto) avisar(FALLA, que, tanda, van); roto = true; }
  void mensaje(const Mensaje& m, const Reloj& r) override {
    if (m.x[1] == 0) { if (van != de || m.x[0] != tanda + 1) falla(1); tanda = m.x[0]; van = 0; de = (int)m.x[2]; en = r.trama; }
    if (m.x[0] != tanda || (int)m.x[1] != van || en != r.trama) falla(2);
    if (m.octetos != 8 || *(const double*)m.datos != m.x[0]) falla(3);
    van++;
  }
  void tocar(const Reloj&) override {
    if (van != de) falla(4);
    if (tanda && (!entra[0].unida() || entra[0].ve->c[0][N - 1] != (float)((int64_t)tanda % 65536))) falla(5);
    avisar(VISTA, tanda);
  }
};
static Relleno* relleno(Taller& t, int entradas, int salidas, int params) {
  static const int canales[16] = {1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1};
  auto* p = modulo<Relleno>(t, entradas, salidas, canales, params);
  for (int i = 0; i < params; i++) p->param[i].empezar(0.5f, -1, 1);
  return p;
}
static Pieza* cualquiera(Taller& t) {
  static const float curva[] = {-0.5f, 0.1f, 0.4f};
  switch (hasta(9)) {
    case 0: { auto* p = conformador(t); t.curva(p, curva, 3); return p; }
    case 1: return biquad(t, hasta(2) ? Biquad::PASO_ALTO : Biquad::PASO_BANDA);
    case 2: return retardo(t, 0.01);
    case 3: return repartir(t, 2);
    case 4: return juntar(t, 2);
    case 5: { auto* p = constante(t); t.mensaje(p, Constante::EMPIEZA); return p; }
    case 6: return relleno(t, 2, 2, 5);
    default: return ganancia(t);
  }
}

static int hilos(double segundos) {
  static Grafo g; Taller t(g);
  destino(t, 2);
  const int uno = 1;
  auto* testigo = modulo<Testigo>(t, 1, 1, &uno, 0);
  bool para = false;
  std::thread sonido([&] {
    uint32_t r = 7;
    while (!leer(para)) {
      sonando = true; g.bloque(); sonando = false;
      r = r * 1664525u + 1013904223u;
      if (!(r >> 24)) std::this_thread::sleep_for(std::chrono::microseconds(r >> 16 & 15 ? 500 : 50000));   // a veces se retrasa, y si es mucho se llena la cola
    }
  });
  const auto ya = [] { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); };
  std::vector<Pieza*> hay; Pieza* cuenta = nullptr;
  double tandas = 0, fuera = ya() + segundos; long ordenes = 0, llena = 0, vueltas = 0; size_t base = 0; int mal = 0;
  const auto escuchar = [&] { Aviso a; double v = 0; while (g.avisos.sacar(a)) { if (a.que == Testigo::FALLA) { printf("MAL: el testigo, %g en la tanda %g, orden %g\n", a.x[0], a.x[1], a.x[2]); mal = 1; } else v = a.x[0]; } return v; };
  const auto quitar = [&](size_t i) { t.quitar(hay[i]); hay[i] = hay.back(); hay.pop_back(); };
  while (ya() < fuera && !mal) {
    for (int r = hasta(12) ? 1 + hasta(40) : 600; r--;) {
      const int cuantas = hasta(20) ? hasta(40) : 1200;
      for (int i = 0; i < cuantas; i++, ordenes++) {
        const int que = hasta(20);
        if (hay.size() < 20 || (que == 0 && hay.size() < 300)) { hay.push_back(cualquiera(t)); if (!hasta(3) && hay.back()->salidas) t.conectar(hay.back(), 0, g.destino); continue; }
        Pieza *a = hay[hasta((int)hay.size())], *b = hay[hasta((int)hay.size())];
        if (que == 1) quitar(hasta((int)hay.size()));
        else if (que < 6) { if (b->entradas) t.conectar(a, hasta(a->salidas), b, hasta(b->entradas)); }
        else if (que < 8) { if (b->params) t.conectarAParametro(a, hasta(a->salidas), b, hasta(b->params)); }
        else if (que < 11) { if (b->nodo->toma[0]) { Cable* c = b->nodo->toma[0]; if (b->entradas) t.soltar(c->de->p, c->salida, b); else t.soltarDeParametro(c->de->p, c->salida, b, 0); } }
        else if (a->params) {
          const int k = hasta(a->params); const double h = leer(g.hora) / 48000.0;
          if (que < 14) t.cancelar(a, k, h); else if (que < 17) t.irHacia(a, k, (float)entre(-0.1, 0.1), h, 0.01); else t.valor(a, k, (float)entre(-0.1, 0.1));
        }
      }
      tandas++;
      Pieza* nueva = constante(t);
      t.valor(nueva, 0, (float)((int64_t)tandas % 65536)); t.mensaje(nueva, Constante::EMPIEZA); t.conectar(nueva, 0, testigo);
      if (cuenta) t.quitar(cuenta);
      cuenta = nueva;
      const int trozos = 1 + hasta(5);
      for (int i = 0; i < trozos; i++) t.mensaje(testigo, {0, {tandas, (double)i, (double)trozos, 0}, &tandas, 8, false});
      if (!t.enviar()) llena++;
    }
    escuchar();
    if (t.fallo) { printf("MAL: %s\n", t.fallo); mal = 1; }
    if (!hasta(50)) {   // todo fuera, y a contar la memoria
      while (hay.size()) quitar(hay.size() - 1);
      while (!t.enviar()) std::this_thread::yield();
      for (double v = 0; v != tandas && !mal && ya() < fuera + 30;) { std::this_thread::yield(); const double x = escuchar(); if (x) v = x; }
      while (leer(g.vistas) != g.escritas) std::this_thread::yield();
      t.limpiar();
      if (!base) base = t.enUso;
      if (t.enUso != base) { printf("MAL: había %zu octetos y ahora %zu\n", base, t.enUso); mal = 1; }
      vueltas++;
    } else if (!hasta(3)) std::this_thread::sleep_for(std::chrono::milliseconds(hasta(20)));
  }
  dejar(para, true); sonido.join();
  t.cerrar();
  if (t.enUso) { printf("MAL: quedan %zu octetos\n", t.enUso); mal = 1; }
  printf("%.0f tandas, %ld órdenes, %lld bloques; cola llena, %ld veces; memoria contada, %ld veces, siempre %zu octetos; citas que no cupieron, %u\n",
    tandas, ordenes, (long long)(g.reloj.trama / N), llena, vueltas, base, g.citasPerdidas);
  return mal;
}

static int gasto() {
  static Grafo g; Taller t(g);
  // Tiempo de procesador de este hilo, no de reloj: lo que otros programas le quiten no es suyo
  const auto ahora = [] { timespec x; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &x); return x.tv_sec * 1e6 + x.tv_nsec / 1e3; };
  destino(t, 2);
  std::vector<Pieza*> fuentes, mandos, todas;
  const auto de = [&] { return fuentes[hasta((int)fuentes.size())]; };
  // Lo que tiene el Synthi abierto (motor/apunta/LEEME.md): 40 módulos con 230 parámetros, y lo demás, ganancias sobre todo
  for (int i = 0; i < 14; i++) fuentes.push_back(relleno(t, 1, 2, 11));
  for (int i = 0; i < 26; i++) { auto* p = relleno(t, 2, i < 8 ? 4 : 1, 3); fuentes.push_back(p); t.conectar(de(), 0, p); }
  for (int i = 0; i < 14; i++) { const float c[3] = {-1, 0, 1}; auto* p = conformador(t); t.curva(p, c, 3); t.conectar(de(), 0, p); fuentes.push_back(p); }
  for (int i = 0; i < 4; i++) { auto* p = biquad(t, Biquad::PASO_BANDA); t.conectar(de(), 0, p); fuentes.push_back(p); }
  for (int i = 0; i < 241; i++) { auto* p = ganancia(t); t.valor(p, 0, 0.3f); t.conectar(de(), 0, p); if (i % 8) t.conectar(p, 0, de()); else t.conectar(p, 0, g.destino); fuentes.push_back(p); }
  mandos = fuentes;
  t.enviar();
  std::vector<double> solo, con, detras, prepara;
  const auto bloque = [&](std::vector<double>& a) { const double x = ahora(); sonando = true; g.bloque(); sonando = false; a.push_back(ahora() - x); };
  std::vector<double> nada;
  for (int i = 0; i < 200; i++) bloque(nada);
  const int piezas = t.piezas; int ordenes = 0;
  std::vector<Pieza*> nuevas;
  for (int v = 0; v < 3000; v++) {
    // Abrir un sonido: 60 ganancias que se van y 60 que nacen, con sus dos cables, y lo demás, citas de dos en dos
    ordenes = 0;
    for (auto* p : nuevas) { t.quitar(p); ordenes += 3; }
    nuevas.clear();
    for (int i = 0; i < 60; i++) { auto* p = ganancia(t); t.conectar(de(), 0, p); t.conectar(p, 0, g.destino); nuevas.push_back(p); ordenes += 3; }
    while (ordenes < 1166) {
      Pieza* p = mandos[hasta((int)mandos.size())]; const double h = g.reloj.ahora();
      if (!p->params) continue;
      const int k = hasta(p->params);
      t.cancelar(p, k, h); if (hasta(4)) t.irHacia(p, k, (float)entre(0, 0.4), h, 0.01); else t.valor(p, k, 0.2f);
      ordenes += 2;
    }
    const double x = ahora(); t.enviar(); prepara.push_back(ahora() - x);
    bloque(con);
    for (int i = 0; i < 20; i++) bloque(detras);
    for (int i = 0; i < 20; i++) bloque(solo);   // las rampas siguen; aun así, sin nada que recoger
  }
  const auto di = [](const char* que, std::vector<double>& a) {
    std::sort(a.begin(), a.end());
    printf("%-44s mitad %7.1f   99 %% %7.1f   99,9 %% %7.1f   peor %7.1f µs\n", que, a[a.size() / 2], a[a.size() * 99 / 100], a[a.size() * 999 / 1000], a.back());
  };
  printf("%d piezas al empezar, %d órdenes por tanda; un bloque dura %.0f µs\n", piezas, ordenes, N / 48000.0 * 1e6);
  di("un bloque", solo); di("los 20 que siguen a una tanda", detras); di("el que recoge la tanda", con); di("prepararla, en el otro hilo", prepara);
  t.cerrar();
  return t.fallo || g.citasPerdidas ? (printf("MAL: %s, %u citas\n", t.fallo ? t.fallo : "-", g.citasPerdidas), 1) : 0;
}

int main(int n, char** a) {
  if (n > 3) semilla = (uint32_t)atoi(a[3]);
  if (n > 2 && !strcmp(a[1], "hilos")) return hilos(atof(a[2]));
  if (n > 1 && !strcmp(a[1], "gasto")) return gasto();
  fputs("hilos <segundos> [semilla] | gasto\n", stderr);
  return 2;
}
