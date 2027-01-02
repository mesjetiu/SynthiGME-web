// De la frecuencia del motor a la que lleve la tarjeta, cuando cambia sonando. El motor sigue en la suya: se le pide lo que haga falta y se remuestrea, en la misma vuelta.
//   la misma     lo que da el motor, tal cual
//   otra         seno cardinal con ventana de Kaiser (100 dB), 64 puntos de la más lenta: hasta unos 19 kHz, y el motor va medio filtro por delante (0,7 ms)
//   al cambiar   lo último baja a cero en 5 ms mientras lo nuevo sube; lo que iba por delante se tira
// El filtro no se hace en el hilo del sonido: mientras no está, silencio. Los hechos no se sueltan hasta el final, que son pocos y así nadie espera a nadie.
#pragma once
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <memory>
#include <mutex>
#include <numeric>
#include <vector>
#include "motor.h"

class ALaTarjeta {
  static constexpr int FASES = 256, MAS_TOMAS = 320, TIRA = 1024;
  typedef float V4 __attribute__((vector_size(16)));
  static V4 carga(const float* p) { V4 v; std::memcpy(&v, p, sizeof v); return v; }
  struct Filtro { int64_t a; int tomas; std::vector<float> t; std::unique_ptr<Filtro> sig; };
  std::mutex haciendo_; std::unique_ptr<Filtro> todos_; std::atomic<const Filtro*> hechos_{nullptr};
  int64_t de_ = 48000;
  // Del hilo del sonido
  int64_t va_ = 48000, r_ = 0; const Filtro* f_ = nullptr; int a_ = 0, hay_ = 0, canales_ = 0, baja_ = 1 << 30, sube_ = 1 << 30;   // r_/va_: lo que pasa de la muestra a_
  float ultimo_[CANALES]{}, desde_[CANALES]{}, x_[CANALES][MAS_TOMAS + TIRA + 16]{};
  static const Filtro* busca(const Filtro* f, int64_t a) { while (f && f->a != a) f = f->sig.get(); return f; }
  void empieza() { hay_ = f_->tomas / 2 - 1; a_ = 0; r_ = 0; for (auto& x : x_) std::memset(x, 0, size_t(hay_) * sizeof(float)); }
  static float rampa(int i, int largo) { return i >= largo ? 1.f : float(0.5 - 0.5 * std::cos(M_PI * (i + 1) / largo)); }

  template <class F> void remuestrea(float* const* sale, int canales, int n, F& genera) {
    const int T = f_->tomas;
    for (int i = 0; i < n;) {
      for (; i < n && a_ + T <= hay_; i++) {
        const double f = double(r_) * FASES / double(va_); const int j = int(f); const float g = float(f - j), *t = f_->t.data() + size_t(j) * T, *u = t + T;
        const V4 gg = {g, g, g, g}; V4 c[MAS_TOMAS / 4]; for (int q = 0; q < T; q += 4) { const V4 x = carga(t + q); c[q / 4] = x + gg * (carga(u + q) - x); }
        for (int k = 0; k < canales; k++) {
          const float* e = x_[k] + a_; V4 s = {}, z = {}; for (int q = 0; q < T; q += 8) { s += c[q / 4] * carga(e + q); z += c[q / 4 + 1] * carga(e + q + 4); }
          s += z; sale[k][i] = (s[0] + s[1]) + (s[2] + s[3]);
        }
        r_ += de_; a_ += int(r_ / va_); r_ %= va_;
      }
      if (i == n) break;
      const int queda = hay_ - a_, faltan = int((r_ + (n - i - 1) * de_) / va_) + T - queda, m = faltan < TIRA ? faltan : TIRA; float* p[CANALES];
      for (int k = 0; k < canales; k++) { std::memmove(x_[k], x_[k] + a_, size_t(queda) * sizeof(float)); p[k] = x_[k] + queda; }
      a_ = 0; hay_ = queda + m; genera(p, canales, m);
    }
  }
public:
  /** Antes de sonar: la del motor, que es la de la tarjeta al abrirla */
  void nace(double hz) { de_ = va_ = int64_t(hz); }
  /** Fuera del hilo del sonido: el filtro para esa, si no está */
  void prepara(double hz) {
    const int64_t a = int64_t(hz); std::lock_guard<std::mutex> l(haciendo_); if (a == de_ || a < 3000 || a > 768000 || busca(todos_.get(), a)) return;
    const double razon = double(de_) / double(a), menor = razon > 1 ? 1 / razon : 1, beta = 10.06; int tomas = int(std::ceil(64 / menor / 8)) * 8; if (tomas > MAS_TOMAS) tomas = MAS_TOMAS;
    const double corte = 0.5 * menor - 1.22 / tomas;       // lo que se dobla al bajar cae por encima de 20 kHz
    const auto bessel = [](double x) { double s = 1, t = 1; for (int i = 1; i < 40; i++) { t *= x / (2 * i); s += t * t; } return s; };
    auto f = std::make_unique<Filtro>(); f->a = a; f->tomas = tomas; f->t.resize(size_t(FASES + 1) * tomas);
    for (int j = 0; j <= FASES; j++) {
      double v[MAS_TOMAS], suma = 0;
      for (int q = 0; q < tomas; q++) {
        const double x = q - (tomas / 2 - 1) - double(j) / FASES, y = x / (tomas / 2);
        suma += v[q] = (std::fabs(x) < 1e-9 ? 2 * corte : std::sin(2 * M_PI * corte * x) / (M_PI * x)) * (std::fabs(y) < 1 ? bessel(beta * std::sqrt(1 - y * y)) : 1);
      }
      for (int q = 0; q < tomas; q++) f->t[size_t(j) * tomas + q] = float(v[q] / suma);
    }
    f->sig = std::move(todos_); todos_ = std::move(f); hechos_.store(todos_.get(), std::memory_order_release);
  }
  // --- El hilo del sonido
  /** Lo que el motor lleva calculado y puede no haber salido, en muestras suyas */
  int adelanto() const { return f_ ? f_->tomas : 0; }
  /** Lo que entra y va a sonar en esta vuelta de `n`: el colchón de su cola (motor/entrada.h), en muestras de la tarjeta, mirado antes de calcular nada. El motor calcula de 128 en
   *  128: a la misma frecuencia, n menos lo que tengan en común. A otra, cada vuelta le pilla con un resto distinto ya calculado (lo de aquí y `guardadas`, lo de quien calcula), y
   *  ese no hace falta esperarlo: descontándolo, el retraso es siempre el mismo y el menor con el que no falta nunca; sin descontar, hasta 128 muestras más, según cuándo se empiece */
  int colchon(int n, double hz, int guardadas) const {
    if (int64_t(hz) == de_) return n - std::gcd(n, 128);
    if (int64_t(hz) != va_ || !f_) return n;               // acaba de cambiar: en esta vuelta no puede entrar nada todavía
    const double c = n - 1 + double(r_) / double(de_) + double(f_->tomas - 1 - (hay_ - a_) - guardadas) * double(va_) / double(de_);
    return c > 0 ? int(std::ceil(c)) : 0;
  }
  template <class F> void bloque(float* const* sale, int canales, int n, double hz, F genera) {
    if (int64_t(hz) != va_) { va_ = int64_t(hz); f_ = nullptr; std::memcpy(desde_, ultimo_, sizeof desde_); baja_ = sube_ = 0; }
    bool calla = false;
    if (va_ != de_) {
      if (!f_ && (f_ = busca(hechos_.load(std::memory_order_acquire), va_))) { empieza(); sube_ = 0; }
      else if (f_ && canales != canales_) empieza();       // al repartir de otra manera, ya callado (`adelanto`)
      calla = !f_;
    }
    canales_ = canales;
    if (calla) for (int k = 0; k < canales; k++) std::memset(sale[k], 0, size_t(n) * sizeof(float));
    else if (f_) remuestrea(sale, canales, n, genera); else genera(sale, canales, n);
    const int largo = int(0.005 * double(va_));
    for (int i = 0; i < n && (baja_ < largo || (!calla && sube_ < largo)); i++) {
      const float s = calla ? 0 : rampa(sube_++, largo), b = 1 - rampa(baja_, largo); if (baja_ < largo) baja_++;
      for (int k = 0; k < canales; k++) sale[k][i] = sale[k][i] * s + desde_[k] * b;
    }
    for (int k = 0; k < CANALES; k++) ultimo_[k] = k < canales && n > 0 ? sale[k][n - 1] : 0;
  }
};
