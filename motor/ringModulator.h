// El modulador de anillo: lo de ringModulator.worklet.js, con las mismas cuentas. Qué pieza del circuito es cada cosa, allí.
// Lo que cambia: una muestra rota se toma por silencio al entrar. Allí llegaba a la salida, y callaba al siguiente.
#pragma once
#include "circuito.h"
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Anillo : Modulo {
  enum { DORMIR, PARAR };
  static constexpr double V_UNIDAD = 4, PIZCA = 1e-18;   // la pizca: sin ella, en silencio los condensadores bajan a números que cuestan mucho

  /** La media banda de synthiFilter, de 1x a 2x y vuelta: dos ramas de tres pasa-todos */
  struct Rama {
    double x0 = 0, x1 = 0, x2 = 0, y = 0;   // lo último que entró en cada uno, y lo que salió del tercero
    double pasar(double a, double b, double c, double x) {
      const double p = x0 + a * (x - x1), q = x1 + b * (p - x2), r = x2 + c * (q - y);
      x0 = x; x1 = p; x2 = q; y = r;
      return r;
    }
    double ramaA(double x) { return pasar(0.06029739095712437, 0.4125907203610563, 0.7727156537429234, x); }
    double ramaB(double x) { return pasar(0.21597144456092948, 0.6043586264658363, 0.9238861386532906, x); }
  };
  /** Una entrada: el tope de su operacional, los condensadores y el paso a 2x */
  struct Entrada {
    Rama a, b;
    double carga = 0, par = 0, impar = 0;
    void pasar(double voltios, double tope, double k, double divisor) {
      const double v = (voltios < -tope ? -tope : (voltios > tope ? tope : voltios)) - carga;
      carga += v * k;
      par = a.ramaA(v * divisor); impar = b.ramaB(v * divisor);
    }
  };

  double topeEntra, kEntra, divisor, escala, fuga, ganancia, kSale, c7 = 0;
  Entrada a, b;
  Rama bajaA, bajaB;
  Tope tope;
  bool dormido = false, parado = false;

  bool montar(Taller& g, const Campos& o) {
    const auto paso = [&](const char* tau) { return 1 - mates::exp(-1 / (o.num(tau) * g.fs)); };
    topeEntra = o.num("circuito.entrada.tope"); kEntra = paso("circuito.entrada.tau"); divisor = o.num("circuito.entrada.divisor");
    escala = o.num("circuito.multiplicador.escala"); fuga = o.num("circuito.multiplicador.fuga");
    ganancia = o.num("circuito.salida.ganancia"); kSale = paso("circuito.salida.tau"); tope.techo = o.num("circuito.salida.tope");
    return true;
  }
  void vaciar() { a = b = Entrada(); bajaA = bajaB = Rama(); c7 = 0; tope.crudo = tope.sale = 0; }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == DORMIR) { dormido = m.x[0]; if (dormido) vaciar(); } else if (m.que == PARAR) parado = true;
  }

  static double sano(float x) { return x == x ? x : 0; }   // un infinito ya lo para el tope
  void tocar(const Reloj&) override {
    if (parado || dormido) return;
    const float* ea = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    const float* eb = entra[1].unida() ? entra[1].ve->c[0] : nullptr;
    const float* nivel = param[0].v;
    float* s = sale[0].c[0];
    for (int i = 0; i < N; i++) {
      // IC1 e IC2 invierten; las dos vueltas se anulan en el producto
      a.pasar(ea ? PIZCA - sano(ea[i]) * V_UNIDAD : PIZCA, topeEntra, kEntra, divisor);
      b.pasar(eb ? PIZCA - sano(eb[i]) * V_UNIDAD : PIZCA, topeEntra, kEntra, divisor);
      // Se multiplica a 2x, donde cabe la suma de dos notas agudas
      const double par = a.par * b.par / escala + (a.par + b.par) * fuga;
      const double impar = a.impar * b.impar / escala + (a.impar + b.impar) * fuga;
      const double cursor = (bajaB.ramaB(par) + bajaA.ramaA(impar)) / 2 * sano(nivel[i]);
      const double ic4 = cursor - c7;
      c7 += ic4 * kSale;
      s[i] = (float)(tope.pasar(ic4 * ganancia) / V_UNIDAD);
    }
  }
};
static const Ficha::Param ANILLO_PARAMS[] = {{"level", 0, 0, 1, false}};
static const Ficha ANILLO = {"ring-modulator", ANILLO_PARAMS, 1, nullptr, 0, nacer<Anillo>, Anillo::entender};

}  // namespace grafo
