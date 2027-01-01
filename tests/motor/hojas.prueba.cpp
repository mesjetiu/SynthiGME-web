// Las hojas (Hojas, en motor/grafo.h), con sus dos hilos de verdad: quien escribe va a toda prisa y quien lee, a ratos.
//   hojas <segundos>    mira que cada hoja llegue entera y de una sola, en orden, que no quede ninguna olvidada y que cuadren las leídas y las tiradas
// Se compila con motor/compilar.sh: hojas, hojas-tsan o hojas-asan.
#include <atomic>
#include <chrono>
#include <thread>
#include <stdio.h>
#include <stdlib.h>
#include "../../motor/taller.h"
#include "../../motor/ficha.h"
using namespace grafo;

static thread_local bool sonando;
#ifndef SIN_VIGILAR
extern "C" {
void* __libc_malloc(size_t); void __libc_free(void*);
static void vigilar() { if (sonando) { sonando = false; fputs("memoria en el hilo del sonido\n", stderr); abort(); } }
void* malloc(size_t n) { vigilar(); return __libc_malloc(n); }
void free(void* p) { vigilar(); __libc_free(p); }
}
#endif
static int mal = 0;
#define DEBE(x) do { if (!(x)) { printf("MAL, línea %d: %s\n", __LINE__, #x); mal = 1; } } while (0)

constexpr int SIMPLES = 300, ENTEROS = 40, ESPERAN = 4;
/** En cada bloque, una hoja con su número por todas partes, y con más o menos dentro */
struct Pintor : Modulo {
  int van = 0;
  bool montar(Taller& g) { return g.hojas(this, ESPERAN + 2, SIMPLES, ENTEROS); }
  void tocar(const Reloj&) override {
    Hojas::Hoja& h = hojas->hoja[hojas->escribe]; if (h.cuantosSimples || h.cuantosEnteros) avisar(0);   // no venía vacía
    van++; h.cuantosSimples = 1 + van % SIMPLES; h.cuantosEnteros = 1 + van % ENTEROS;
    for (int i = 0; i < h.cuantosSimples; i++) h.simples[i] = (float)van;
    for (int i = 0; i < h.cuantosEnteros; i++) h.enteros[i] = van;
    entregarHoja();
  }
};
static bool entera(const Hojas::Hoja& h) {
  const int n = h.enteros[0]; bool si = h.cuantosSimples == 1 + n % SIMPLES && h.cuantosEnteros == 1 + n % ENTEROS;
  for (int i = 0; i < h.cuantosSimples; i++) si = si && h.simples[i] == (float)n;
  for (int i = 0; i < h.cuantosEnteros; i++) si = si && h.enteros[i] == n;
  return si;
}

int main(int argc, char** argv) {
  const double segundos = argc > 1 ? atof(argv[1]) : 1;
  static Grafo g; Taller t(g); static const int canales[] = {1};
  auto* p = modulo<Pintor>(t, 0, 1, canales, 0); DEBE(p->montar(t)); t.enviar();
  int ultima = 0, leidas = 0, avisos = 0;
  const auto lee = [&](int como) {
    for (Aviso a; g.avisos.sacar(a);) { DEBE(a.que == Aviso::HOJAS); avisos++;
      while (const Hojas::Hoja* h = p->hojas->tomar()) { DEBE(entera(*h)); DEBE(h->enteros[0] > ultima); ultima = h->enteros[0]; leidas++; if (como) { std::this_thread::sleep_for(std::chrono::microseconds(como)); DEBE(entera(*h)); DEBE(h->enteros[0] == ultima); } } }
  };
  const auto cuadra = [&] { DEBE(Hojas::esperan(p->hojas->estado) == 0); DEBE(p->van == leidas + (int)g.avisos.hojasTiradas); DEBE(!g.avisos.perdidos); };

  // Uno detrás de otro: leyendo a tiempo no se tira ninguna; sin leer, quedan las últimas
  for (int i = 0; i < 1000; i++) { g.bloque(); lee(0); } cuadra(); DEBE(leidas == 1000); DEBE(avisos == 1000);
  for (int i = 0; i < 1000; i++) g.bloque();
  DEBE(Hojas::esperan(p->hojas->estado) == ESPERAN + 1); leidas = 1000; avisos = 0; const int antes = ultima;
  for (int i = 0; i <= ESPERAN; i++) DEBE((int)p->hojas->hoja[p->hojas->estado >> 4 * i & 15].enteros[0] == 2000 - ESPERAN + i);   // las tiradas, las más viejas
  lee(0);
  DEBE(avisos == 1); DEBE(ultima == 2000); DEBE(leidas == 1000 + ESPERAN + 1); DEBE(antes == 1000); cuadra();
  // Con la cola de los avisos llena, la hoja espera, y se avisa en cuanto cabe
  while (g.avisos.hueco()) g.avisos.poner({0, 7, {}});
  g.bloque(); for (Aviso a; g.avisos.sacar(a);) DEBE(a.que == 7);
  DEBE(Hojas::esperan(p->hojas->estado) == 1); g.bloque(); lee(0); DEBE(ultima == 2002); cuadra();

  // A la vez
  std::atomic<bool> sigue{true}; const int desde = leidas, tiradas = g.avisos.hojasTiradas;
  const auto fin = std::chrono::steady_clock::now() + std::chrono::duration<double>(segundos);   // lo mira quien escribe: quien lee puede no ver nunca la cola vacía
  std::thread sonido([&] { uint32_t s = 1; while (std::chrono::steady_clock::now() < fin) { sonando = true; g.bloque(); sonando = false; s ^= s << 13; s ^= s >> 17; s ^= s << 5; for (volatile int i = s % 4000; i > 0; i = i - 1) {} } sigue = false; });
  uint32_t s = 7;
  while (sigue) { s ^= s << 13; s ^= s >> 17; s ^= s << 5; lee(s % 3 ? 0 : s % 60); if (s % 11 == 0) std::this_thread::sleep_for(std::chrono::microseconds(s % 300)); }
  sonido.join(); lee(0); cuadra();
  DEBE(leidas > desde); DEBE((int)g.avisos.hojasTiradas > tiradas);
  printf("%d hojas: %d leídas y %u tiradas\n", p->van, leidas, g.avisos.hojasTiradas);
  t.cerrar(); DEBE(!t.enUso);
  return mal;
}
