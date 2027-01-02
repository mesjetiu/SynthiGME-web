// Lo que va entre la tubería y la tarjeta, sin tarjeta: leer las órdenes, pasarlas al hilo del sonido, gastar la carga de mentira y contar.
#pragma once
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstring>
#ifndef _WIN32
#include <time.h>
#endif
#include "aLaTarjeta.h"
#include "motor.h"

inline int64_t ahora() { return std::chrono::duration_cast<std::chrono::nanoseconds>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
// Lo que ha trabajado este hilo, sin lo que haya estado parado. En Windows no se sabe con esa finura, y se usa el reloj
inline int64_t trabajado() {
#ifdef _WIN32
  return ahora();
#else
  timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return t.tv_sec * 1000000000ll + t.tv_nsec;
#endif
}

/** «nota 60 100» → una orden. Falso si no se entiende: quien llama lo dice. */
inline bool lee(const char* linea, Orden& o) {
  static const struct { const char* nombre; Que que; int datos; float de, a; } TABLA[] = {
    {"nota", Que::nota, 2, 0, 127}, {"fuera", Que::fuera, 1, 0, 127}, {"altura", Que::altura, 1, 0, 24000}, {"nivel", Que::nivel, 1, 0, 1},
    {"ruido", Que::ruido, 1, 0, 1}, {"carga", Que::carga, 1, 0, 95}, {"cero", Que::cero, 0, 0, 0},
    {"corte", Que::corte, 1, 0, 10}, {"resonancia", Que::resonancia, 1, 0, 10}, {"ataque", Que::ataque, 1, 0, 10}, {"caida", Que::caida, 1, 0, 10}};
  static const struct { const char* linea; Que que; float a; } PALABRAS[] = {{"motor relleno", Que::motor, 0}, {"motor synthi", Que::motor, 1},
    {"onda sierra", Que::onda, 0}, {"onda seno", Que::onda, 1}, {"onda triangulo", Que::onda, 2}, {"onda pulso", Que::onda, 3}};
  for (auto& p : PALABRAS) if (!std::strcmp(linea, p.linea)) { o = {p.que, p.a, 0, ahora()}; return true; }
  char que[16], sobra[2]; float a = 0, b = 0;
  const int n = std::sscanf(linea, "%15s %f %f %1s", que, &a, &b, sobra);
  for (auto& t : TABLA) if (n >= 1 && !std::strcmp(que, t.nombre)) {
    if (n != t.datos + 1 || !(a >= t.de && a <= t.a) || !(b >= 0 && b <= 127)) return false;
    o = {t.que, a, b, ahora()}; return true;
  }
  return false;
}

/** De un hilo a otro sin esperar nunca: uno solo escribe y uno solo lee. */
class Cola {
  static constexpr uint32_t N = 1024;
  Orden sitio_[N]; std::atomic<uint32_t> pon_{0}, quita_{0};
public:
  bool pon(const Orden& o) { const uint32_t p = pon_.load(std::memory_order_relaxed); if (p - quita_.load(std::memory_order_acquire) == N) return false; sitio_[p % N] = o; pon_.store(p + 1, std::memory_order_release); return true; }
  bool quita(Orden& o) { const uint32_t q = quita_.load(std::memory_order_relaxed); if (q == pon_.load(std::memory_order_acquire)) return false; o = sitio_[q % N]; quita_.store(q + 1, std::memory_order_release); return true; }
};

/** Escribe el hilo del sonido, lee otro. Lo que tarda cada bloque, en milésimas de lo que dura. */
struct Cuentas {
  std::atomic<uint32_t> casilla[4001]{}; std::atomic<uint32_t> bloques{0}, tarde{0}, avisos{0}, saltos{0}, relojes{0}, muestras{0}; std::atomic<int64_t> perdidas{0}, espera{0};
  void apunta(int64_t ns, int64_t dura, int n) {
    const int64_t m = ns * 1000 / dura; casilla[m > 4000 ? 4000 : m].fetch_add(1, std::memory_order_relaxed);
    bloques++; muestras = n; if (ns > dura) tarde++;
  }
  void cero() { for (auto& c : casilla) c = 0; bloques = tarde = avisos = saltos = relojes = 0; perdidas = 0; }
  double parte(double q) const {     // en tanto por ciento del bloque
    const uint64_t quiero = uint64_t(q * (bloques.load() ? bloques.load() - 1 : 0)); uint64_t van = 0;
    for (int i = 0; i <= 4000; i++) if ((van += casilla[i]) > quiero) return i / 10.;
    return 0;
  }
};

/** Otro que calcula en vez de la voz: el grafo (vivo.h) */
struct Fuente { virtual ~Fuente() = default; virtual void prepara(double hz) = 0; virtual void suena(float* const* sale, int canales, int n) = 0; virtual int guardadas() const { return 0; } };   // guardadas: las ya calculadas que no han salido

class Nucleo {
public:
  Fuente* otra = nullptr;
  Motor motor; ALaTarjeta aLaTarjeta; Cola cola; Cuentas cuentas; std::atomic<int64_t> ultimo{0};
  void prepara(double hz) { hz_ = hz; aLaTarjeta.nace(hz); motor.prepara(hz); if (otra) otra->prepara(hz); }
  /** En el hilo del sonido, antes de `bloque`: el colchón de lo que entra (aLaTarjeta.h) */
  int colchon(int n, double hz) const { return aLaTarjeta.colchon(n, hz, otra ? otra->guardadas() : 0); }
  /** Un bloque de la tarjeta, del tamaño que sea. `sitio`: la hora de la tarjeta en muestras, de 32 bits, o -1 si no la da. `hz`: la que lleva ahora la tarjeta, o 0 si es la de siempre.
   *  Un hueco no puede ser mayor que el tiempo que ha pasado: si lo parece, o va hacia atrás, es que la hora la da otra tarjeta (o que se ha repetido la vuelta) */
  void bloque(float* const* sale, int canales, int n, int64_t sitio = -1, double hz = 0) {
    if (const double va = hz > 0 ? hz : hz_; va != va_) { va_ = va; sigue_ = -1; }   // con la frecuencia cambia también la hora: no es un hueco
    const int64_t t0 = ahora(), dura = int64_t(n * 1e9 / va_), w0 = trabajado();
    if (const int32_t falta = sitio >= 0 && sigue_ >= 0 ? int32_t(uint32_t(sitio) - uint32_t(sigue_)) : 0) {
      if (falta > 0 && falta <= (t0 - ultimo) * 1e-9 * va_ + 2 * n + 0.005 * va_) { cuentas.saltos++; cuentas.perdidas += falta; } else cuentas.relojes++;
    }
    sigue_ = sitio >= 0 ? int64_t(uint32_t(sitio + n)) : -1;
    for (Orden o; cola.quita(o);) {
      if (o.que == Que::carga) carga_ = o.a / 100; else if (o.que == Que::cero) cuentas.cero(); else motor.orden(o);
      cuentas.espera = t0 - o.cuando;
    }
    aLaTarjeta.bloque(sale, canales, n, va_, [this](float* const* z, int can, int m) {
      float* p[CANALES];
      if (otra) otra->suena(z, can, m);
      else for (int i = 0; i < m; i += TROZO) { for (int c = 0; c < can; c++) p[c] = z[c] + i; motor.procesa(p, can, m - i < TROZO ? m - i : TROZO); }
    });
    while (trabajado() - w0 < int64_t(carga_ * dura)) {}
    cuentas.apunta(ahora() - t0, dura, n); ultimo = t0;
  }
private:
  double hz_ = 48000, va_ = 0; float carga_ = 0; int64_t sigue_ = -1;
};
