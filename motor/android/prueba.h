// La prueba de Android (N22a): una grabación de órdenes tocada en directo por el motor, una, dos o tres veces a la vez y sumadas, en bucle.
// También un trozo (`desde`, con todo lo de antes ya calculado), dejándola quieta en un bloque (`quieta`) y con módulos de más (`carga`).
// Sin nada de Android: lo pone jni.cpp, y tests/motor/android.prueba.cpp la toca en el PC. Dos hilos: el del taller (`trabajar`), que lee la
// grabación y manda cada tanda cuando el sonido llega a su bloque, y el del sonido (`llenar`), que solo calcula y apunta.
#pragma once
#include <atomic>
#include <thread>
#include <time.h>
#include "../lector.h"
#include "carga.h"

#ifndef SONANDO
#define SONANDO(si)
#endif

namespace n22a {
using namespace grafo;

static inline int64_t ahoraNs() { timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000000000LL + t.tv_nsec; }

/** Una cola de un solo escritor y un solo lector, sin cerrojos */
template <class T, uint32_t TAM> struct Anillo {
  T a[TAM]; std::atomic<uint32_t> esc{0}, lei{0};
  bool poner(const T& x) { const uint32_t e = esc.load(std::memory_order_relaxed); if (e - lei.load(std::memory_order_acquire) >= TAM) return false; a[e % TAM] = x; esc.store(e + 1, std::memory_order_release); return true; }
  bool sacar(T& x) { const uint32_t l = lei.load(std::memory_order_relaxed); if (l == esc.load(std::memory_order_acquire)) return false; x = a[l % TAM]; lei.store(l + 1, std::memory_order_release); return true; }
};

/** Una copia del sonido. Nace, se llena y se borra en el hilo del taller; el del sonido solo la calcula */
struct Voz {
  Grafo* g = nullptr; Taller* t = nullptr; Lector* l = nullptr;
  size_t va = 0; int cargada = 0; bool viva = false, fin = false; int64_t bloques = 0, cual = -1, para = -1;   // cual: el bloque de la tanda que se lee; para: el de la que espera a salir
  int64_t enviada[Grafo::TANDAS] = {}, debia[Grafo::TANDAS] = {};   // cuándo salió cada tanda, por su número, y en qué bloque tenía que entrar
  std::atomic<int64_t> hecho{-1};   // hasta qué bloque ha salido todo: para tocar al paso, en las pruebas
  ~Voz() { delete l; if (t) t->cerrar(); delete t; delete g; }
};

struct Orden { int64_t enviada, marco; int tarde; };   // una tanda que ha entrado: cuándo se mandó, en qué muestra de la salida, y cuántos bloques tarde

struct Prueba {
  static constexpr int VOCES = 3;
  const char* s = nullptr; size_t n = 0;   // la grabación
  int veces = 1; double fs = 48000; float ganancia = 1e-4f;   // −80 dB: en el móvil no se le puede bajar el volumen
  int64_t desfase = 5;                     // segundos entre una copia y la siguiente
  bool alPaso = false;                     // solo en las pruebas: el sonido espera al taller, y suena como el lector
  int64_t desde = 0;                       // el primer bloque que suena: hasta ahí se calcula antes, sin sonar
  int64_t quieta = -1;                     // desde este bloque, ni una orden más: sigue sonando con lo que haya
  bool una = false;                        // sin bucle: al acabar se queda callada
  std::atomic<int> carga{0};               // cuántos osciladores con su filtro, de más (carga.h). Se puede subir sonando, no bajar

  // Lo que cuenta el sonido, para quien lo lea
  Anillo<uint32_t, 1 << 16> bloques;       // lo que ha tardado cada bloque, en ns
  Anillo<Orden, 1 << 13> ordenes;
  std::atomic<int64_t> escritas{0};        // muestras dadas a la salida
  std::atomic<uint32_t> perdidas{0}, vueltas{0}, minimo{1u << 30}, maximo{0};   // perdidas: cuentas que no han cabido; minimo y maximo: lo que pide la salida de una vez
  std::atomic<int64_t> bloque{-1};         // por qué bloque va la primera copia; -1, aún no suena
  std::atomic<int> cargada{0};             // cuántos de más suenan ya en todas
  size_t fugas = 0;                        // memoria sin soltar al acabar
  int64_t rechazadas = 0;                  // órdenes que no ha entendido el lector, también al acabar

  /** Devuelve falso si no es una grabación */
  bool empezar() {
    int64_t b; double f;
    if (!Lector::cabecera(s, largo(0), f, b)) return false;
    fs = f; parar_ = false; hilo_ = std::thread([this] { trabajar(); });
    return true;
  }
  void parar() {
    parar_ = true; if (hilo_.joinable()) hilo_.join();
    for (int k = 0; k < VOCES; k++) { borrar(actual_[k]); borrar(nueva_[k].exchange(nullptr)); borrar(vieja_[k].exchange(nullptr)); actual_[k] = nullptr; }
  }

  /** El hilo del sonido: `m` muestras de dos canales, juntas */
  void llenar(float* o, int m) {
    if ((uint32_t)m < minimo.load(std::memory_order_relaxed)) minimo.store(m, std::memory_order_relaxed);
    if ((uint32_t)m > maximo.load(std::memory_order_relaxed)) maximo.store(m, std::memory_order_relaxed);
    const int64_t base = escritas.load(std::memory_order_relaxed);
    for (int i = 0; i < m;) {
      if (!queda_) { calcular(base + i); queda_ = N; }
      const int k = std::min(queda_, m - i), d = N - queda_;
      for (int j = 0; j < k; j++) { o[2 * (i + j)] = sale_[0][d + j] * ganancia; o[2 * (i + j) + 1] = sale_[1][d + j] * ganancia; }
      i += k; queda_ -= k;
    }
    escritas.store(base + m, std::memory_order_release);
  }

 private:
  std::thread hilo_; std::atomic<bool> parar_{false};
  Voz* vivas_[VOCES] = {};                                              // las del taller
  Voz* actual_[VOCES] = {};                                             // las del sonido
  std::atomic<Voz*> nueva_[VOCES] = {}, vieja_[VOCES] = {};             // del taller al sonido, y de vuelta
  float sale_[2][N] = {}; int queda_ = 0;

  size_t largo(size_t de) const { const void* p = memchr(s + de, '\n', n - de); return p ? (size_t)((const char*)p - s) - de : n - de; }

  void calcular(int64_t marco) {
    SONANDO(true);
    const int64_t t0 = ahoraNs();
    bool alguna = false;
    for (auto& c : sale_) for (float& x : c) x = -0.0f;   // −0 + x es x, bit a bit: así una copia sola sale como en el lector, también sus ceros
    for (int k = 0; k < veces; k++) {
      if (alPaso) while (!actual_[k] && !nueva_[k].load()) std::this_thread::yield();
      if (Voz* v = nueva_[k].exchange(nullptr, std::memory_order_acq_rel)) { if (actual_[k]) vieja_[k].store(actual_[k], std::memory_order_release); actual_[k] = v; }
      Voz* v = actual_[k]; if (!v) continue;
      alguna = true;
      Grafo& g = *v->g; const uint64_t antes = g.vistas; const int64_t bloque = g.reloj.trama / N;
      if (alPaso) while (v->hecho.load() < bloque) std::this_thread::yield();
      if (!k) this->bloque.store(bloque, std::memory_order_relaxed);
      g.bloque();
      for (uint64_t i = antes; i < g.vistas; i++) if (!ordenes.poner({v->enviada[i % Grafo::TANDAS], marco, (int)(bloque - v->debia[i % Grafo::TANDAS])})) perdidas++;
      if (!g.destino || !g.destino->entra[0].ve) continue;   // sin su primera tanda aún no hay salida
      const Bus& x = *g.destino->entra[0].ve;
      for (int c = 0; c < 2; c++) { const int j = c < x.canales ? c : 0; if (x.canales) for (int i = 0; i < N; i++) sale_[c][i] += x.c[j][i]; }
    }
    if (alguna && !bloques.poner((uint32_t)std::min<int64_t>(ahoraNs() - t0, UINT32_MAX))) perdidas++;
    SONANDO(false);
  }

  // --- El hilo del taller
  void borrar(Voz* v) { if (!v) return; rechazadas += v->l->rechazadas; delete v->l; v->l = nullptr; v->t->cerrar(); fugas += v->t->enUso; delete v; }
  Voz* nacer() {
    Voz* v = new Voz(); v->g = new Grafo();
    Lector::cabecera(s, largo(0), v->g->reloj.fs, v->bloques);
    v->t = new Taller(*v->g); v->l = new Lector(*v->t); v->va = largo(0) + 1;
    avanzar(*v);   // la primera tanda, que es del bloque 0, sale antes de que suene
    for (int64_t i = 0; i < desde && !parar_; i++) { v->g->bloque(); for (Aviso a; v->g->avisos.sacar(a);) {} avanzar(*v); }
    v->viva = true;
    return v;
  }
  /** Pone lo que falte de la carga. Sale con la tanda que espera; si ya no va a haber más, ahora */
  void cargar(Voz& v) {
    const int pide = carga.load();
    if (!v.viva || v.cargada >= pide) return;   // mientras se calcula lo de antes, no
    char s[1400]; for (; v.cargada < pide; v.cargada++) for (int i = 0; lineaDeCarga(v.cargada, i, s, sizeof s); i++) v.l->linea(s, strlen(s));
    if (v.fin && v.para < 0) v.l->enviar();
  }
  /** Lee y manda lo que toca hasta donde va el sonido. Verdadero cuando la grabación se ha acabado entera, también de sonar */
  bool avanzar(Voz& v) {
    const int64_t ahora = leer(v.g->hora) / N;
    cargar(v);
    for (;;) {
      if (v.para >= 0) {
        if (v.para > ahora) { v.hecho.store(v.para - 1); return false; }
        v.enviada[v.g->escritas % Grafo::TANDAS] = ahoraNs(); v.debia[v.g->escritas % Grafo::TANDAS] = v.para;
        if (!v.l->enviar()) return false;   // no cabe: a la próxima
        v.para = -1;
      }
      if (v.fin) { v.hecho.store(INT64_MAX); return false; }
      if (v.va >= n) { if (v.cual >= 0) { v.para = v.cual; v.cual = -1; continue; } v.l->enviar(); v.hecho.store(INT64_MAX); return ahora >= v.bloques; }
      const size_t m = largo(v.va);
      if (v.l->linea(s + v.va, m) == Lector::TANDA) {   // las del mismo bloque van juntas
        if (quieta >= 0 && v.l->bloque >= quieta) { v.fin = true; v.para = v.cual; v.cual = -1; continue; }
        if (v.cual >= 0 && v.l->bloque > v.cual) v.para = v.cual;
        v.cual = v.l->bloque;
      }
      v.va += m + 1;
    }
  }
  void trabajar() {
    while (!parar_) {
      const double t = escritas.load(std::memory_order_acquire) / fs;
      for (int k = 0; k < veces; k++) {
        Voz*& v = vivas_[k];
        if (!v ? t >= k * desfase : avanzar(*v) && !una) { v = nacer(); nueva_[k].store(v, std::memory_order_release); vueltas++; }
        borrar(vieja_[k].exchange(nullptr, std::memory_order_acq_rel));
        for (Aviso a; v && v->g->avisos.sacar(a);) {}
      }
      int hay = carga.load(); for (int k = 0; k < veces; k++) hay = std::min(hay, vivas_[k] ? vivas_[k]->cargada : 0);
      cargada.store(hay);
      timespec z{0, 1000000}; nanosleep(&z, nullptr);
    }
  }
};

}  // namespace n22a
