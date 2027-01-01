// El frecuencímetro del panel 2: lo de frequencyMeter.worklet.js. Qué es cada cosa del convertidor lineal/TTL (D100-18 C1) y del contador (ICM7216), allí y en
// module_research/frequency_meter/NOTAS.md. Lo que cambia, en lo que se lee: entre muestra y muestra se sigue a la señal de verdad, y no a la recta; un agudo
// no pierde pasos ni necesita menos nivel del que pide C1, y PERIOD afina más. Con lo que va despacio basta un paso por muestra, y no cuatro.
#pragma once
#include "entreMuestras.h"
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Frecuencimetro : Modulo {
  enum { FUNCION, RANGO, DORMIR, PARAR };
  enum { LECTURA };
  enum { FRECUENCIA, PERIODO, RAZON, INTERVALO, UNIDADES, OSCILADOR, FUNCIONES };
  static constexpr int RANGOS = 4, FINO = 4, ANTES = 2 * MEDIAS;   // ANTES: muestras que se guardan del bloque anterior. La señal va MEDIAS por detrás
  static constexpr double CURVA = 0.05;                            // V que se dobla de muestra en muestra, para ir a pasos finos
  static constexpr double PUERTA[RANGOS] = {0.01, 0.1, 1, 10}; static constexpr int CICLOS[RANGOS] = {1, 10, 100, 1000};

  /** C1, de una recta a otra, exacto: cuánto queda de lo de antes, y cuánto entra de cada punta. Y `tau`, en pasos */
  struct Polo { double queda, de, a, tau; } grueso, fino;
  double fs, baja, rearma, reloj, pausa, tope, refresco;           // los tiempos, en muestras
  float v[ANTES + N] = {}, entre[FINO - 1][TOMAS], puntos[FINO * N + 1];
  double u = 0; bool ttlBaja = false, vacio = true;                // `vacio`: en `v` no queda nada
  enum { ESPERA, ABIERTA, ARMADO, CONTANDO, FALTA_B } fase = ESPERA;   // FALTA_B: la entrada B, el BNC, no está
  int funcion, rango; bool dormido = false, parado = false;
  double va = -MEDIAS, hasta = 0, desde = 0, cuenta = 0, unidades = 0, toca = 0;   // `va`, el instante de la señal, que va por detrás. Dormido no corre
  double dicho = -1; bool pasado = false;                          // lo último que se ha dicho

  static int acotar(double x, int cuantos) { return x >= 0 ? (x > cuantos - 1 ? cuantos - 1 : (int)(x + 0.5)) : 0; }   // lo que no es un número, al primero
  bool montar(Taller& g, const Campos& o) {
    const auto num = [&o](const char* k, double serie) { const double x = o.num(k, serie); return x > 0 && std::isfinite(x) ? x : serie; };
    fs = g.fs;
    const double tau = num("feedbackOhm", 100e3) * num("feedbackF", 330e-12) * fs, k = num("r3Ohm", 10e3) / num("r4Ohm", 100e3);
    const auto polo = [tau](double paso) { const double h = paso / tau, e = mates::exp(-h), m = (1 - e) / h; return Polo{e, m - e, 1 - m, tau / paso}; };
    grueso = polo(1); fino = polo(1. / FINO);
    rearma = num("referenceV", 0.6) * (1 + k); baja = rearma + num("ttlV", 5) * k;
    reloj = num("clockHz", 10e6); pausa = num("pauseSeconds", 0.2) * fs; tope = floor(fmax(1, num("maxCount", 1e8))); refresco = num("liveRefreshSeconds", 0.05) * fs;
    for (int f = 1; f < FINO; f++) cardinal((double)f / FINO, entre[f - 1]);
    funcion = acotar(o.num("initialFunction", 0), FUNCIONES); rango = acotar(o.num("initialRange", 1), RANGOS);
    medir(0);
    return true;
  }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setFunction")) { m.que = FUNCION; m.x[0] = acotar(c.num("value"), FUNCIONES); return true; }
    if (c.es("type", "setRange")) { m.que = RANGO; m.x[0] = acotar(c.num("value"), RANGOS); return true; }
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    const int x = (int)m.x[0];
    switch (m.que) {
      case FUNCION: if (x != funcion) { funcion = x; unidades = 0; medir(va); } break;
      case RANGO: if (x != rango) { rango = x; if (funcion != UNIDADES) medir(va); } break;
      case DORMIR:
        if (dormido && !x) { dicho = -1; u = 0; ttlBaja = false; memset(v, 0, sizeof v); vacio = true; medir(va + MEDIAS); }
        dormido = x; break;
      case PARAR: parado = true; break;
    }
  }

  // --- El contador
  void medir(double t) {
    cuenta = 0;
    if (funcion == FRECUENCIA || funcion == OSCILADOR) { fase = ABIERTA; hasta = t + PUERTA[rango] * fs; }
    else fase = funcion == PERIODO ? ARMADO : FALTA_B;
  }
  void acabar(double cuantos, double t) { decir(cuantos); fase = ESPERA; hasta = t + pausa; }
  /** Lo que vence por reloj hasta el instante `t` */
  void avanzar(double t) {
    while ((fase == ABIERTA || fase == ESPERA) && t >= hasta) {
      if (fase == ESPERA) medir(hasta); else acabar(funcion == OSCILADOR ? floor(reloj * PUERTA[rango] + 0.5) : cuenta, hasta);
    }
  }
  void paso(double t) {
    avanzar(t);
    if (funcion == UNIDADES) unidades++;
    else if (fase == ABIERTA) cuenta++;
    else if (fase == ARMADO) { fase = CONTANDO; desde = t; }
    else if (fase == CONTANDO && ++cuenta >= CICLOS[rango]) acabar(floor((t - desde) / fs * reloj), t);
  }
  void decir(double cuantos) {
    const bool p = cuantos >= tope; const double x = p ? fmod(cuantos, tope) : cuantos;
    if ((x != dicho || p != pasado) && avisar(LECTURA, x, p)) { dicho = x; pasado = p; }
  }

  // --- El convertidor
  static float sano(float x) { return x == x ? (x < -100 ? -400 : (x > 100 ? 400 : 4 * x)) : 0; }   // en voltios; una muestra rota, silencio: decisión nuestra
  /** Entre dos puntos, en qué parte pasa de `baja`: se sabe lo que vale y lo que sube en cada uno */
  double cuando(double a, double b, double subeA, double subeB) const {
    if (a >= baja) return 0;
    double t = (baja - a) / (b - a);
    for (int i = 0; i < 3; i++) {
      const double c = 3 * (b - a) - 2 * subeA - subeB, d = subeA + subeB - 2 * (b - a), sube = subeA + t * (2 * c + 3 * d * t);
      if (!(sube > 0)) break;
      t -= (a + t * (subeA + t * (c + d * t)) - baja) / sube; t = t > 0 ? (t < 1 ? t : 1) : 0;
    }
    return t;
  }
  void seguir(const float* x, int cuantos, const Polo& p) {
    double u = this->u; const double cada = (double)N / cuantos;
    for (int i = 0; i < cuantos; i++) {
      const double antes = u; u = p.queda * u + p.de * x[i] + p.a * x[i + 1];
      if (ttlBaja) { if (u < rearma) ttlBaja = false; }
      else if (u > baja) { ttlBaja = true; paso(va + (i + cuando(antes, u, (x[i] - antes) / p.tau, (x[i + 1] - u) / p.tau)) * cada); }
    }
    this->u = fabs(u) > 1e-20 ? u : 0;
  }
  void tocar(const Reloj&) override {
    if (parado || dormido) return;
    const float* x = entra[0].unida() && !entra[0].ve->callado[0] ? entra[0].ve->c[0] : nullptr;
    if (x || !vacio || u != 0) {
      memmove(v, v + N, ANTES * sizeof(float)); vacio = !x;
      if (x) for (int i = 0; i < N; i++) v[ANTES + i] = sano(x[i]); else memset(v + ANTES, 0, N * sizeof(float));
      const float* p = v + ANTES - MEDIAS; float dobla = 0;   // de p[0] a p[N]
      for (int i = 0; i <= N; i++) { const float d = fabsf(p[i - 1] - 2 * p[i] + p[i + 1]); dobla = d > dobla ? d : dobla; }
      if (dobla < CURVA) seguir(p, N, grueso);
      else {
        for (int i = 0; i <= N; i++) puntos[FINO * i] = p[i];
        for (int f = 1; f < FINO; f++) for (int i = 0; i < N; i += 4) {
          F4 s = {}; for (int j = 0; j < TOMAS; j++) s += carga(p + i - MEDIAS + 1 + j) * entre[f - 1][j];
          for (int j = 0; j < 4; j++) puntos[FINO * (i + j) + f] = s[j];
        }
        seguir(puntos, FINO * N, fino);
      }
    }
    va += N; avanzar(va);
    if (funcion == UNIDADES && va >= toca) { decir(unidades); toca = va + refresco; }
  }
};
static const Ficha::Vuelta FRECUENCIMETRO_VUELTAS[] = {{"reading", {"count", {"overflow", Ficha::SI_NO}}}};
static const Ficha FRECUENCIMETRO = {"frequency-meter", nullptr, 0, FRECUENCIMETRO_VUELTAS, 1, nacer<Frecuencimetro>, Frecuencimetro::entender};

}  // namespace grafo
