// Una voz del Synthi: teclado → oscilador → filtro paso bajo → amplificador de la envolvente. El oscilador y el filtro son los de design/motor-wasm;
// el teclado y la envolvente, los de sus worklets, cuenta por cuenta, con lo que usa este patch: selector en Gated, y sin señal de disparo ni tensiones en los mandos.
#pragma once
#ifndef _USE_MATH_DEFINES
#define _USE_MATH_DEFINES
#endif
#include "../design/motor-wasm/motor.cpp"
#include "fabrica.h"
namespace voz {
constexpr int N = MUESTRAS;
constexpr double V = 4;
inline double paso(double tau, double fs) { return 1 - ::exp(-1 / (tau * fs)); }

struct Teclado {                                           // manda la tecla más aguda; el conmutador, en Key Release
  bool puesta[128]; bool puerta, alto; int hueco, pulso, espera; float tono;
  void nuevo(double fs) { for (bool& x : puesta) x = false; puerta = alto = false; hueco = pulso = 0; tono = 0; espera = int(floor(fabrica::HUECO_MS * fs / 1000 + .5)); }
  int aguda() const { for (int i = 127; i >= 0; i--) if (puesta[i]) return i; return -1; }
  void afina(int n) { tono = float((n - fabrica::PIVOTE) / 12 / V); }
  static bool es(int n) { return n >= fabrica::PIVOTE && n <= fabrica::ULTIMA; }   // 61 teclas: de lo demás, la web no hace caso
  void pulsa(int n) { if (!es(n)) return; puesta[n] = true; afina(aguda()); if (!puerta) { puerta = true; if (alto) hueco = espera; pulso = 256; } }
  void suelta(int n) { if (!es(n)) return; puesta[n] = false; const int a = aguda(); if (a < 0) puerta = false; else afina(a); }
  void sueltaTodo() { for (bool& x : puesta) x = false; puerta = false; }
  void bloque(float* p, float* g) {
    for (int i = 0; i < N; i++) {
      p[i] = tono; alto = hueco == 0 && (puerta || pulso > 0); g[i] = alto ? 1.25f : 0;     // Env. Control a 5: 5 V
      if (hueco > 0) hueco--; else if (pulso > 0) pulso--;
    }
  }
};

struct Tope {
  double techo, crudo, sale;
  double pasar(double x) {
    const double antes = crudo; double s = sale, y = x;
    if (x > techo || x < -techo || antes > techo || antes < -techo) {
      y = entre(x, -techo, techo); const double pendiente = x - antes;
      for (double borde = -techo; borde <= techo; borde += 2 * techo) {
        const double falta = (x - borde) / pendiente; if (!(falta >= 0 && falta < 1)) continue;
        const double giro = (x > borde) == (borde > 0) ? -pendiente : pendiente, resto = 1 - falta;
        s += giro * falta * falta * falta / 6; y += giro * resto * resto * resto / 6;
      }
    }
    crudo = x; sale = y; return s;
  }
};

struct Envolvente {
  struct Fase { double v, x, e; } fases[3];
  double fs, vAttack, vDecay, vRelease, vSustain, integrador, umbralDelay, v, meta, v19, k, aControl, control, gDe, g, nivel;
  bool externa, enDelay, q, lineaAntes, nudo, subiendo; Tope ic5, ic6; double curva[N];
  void nuevo(double hz) {
    using namespace fabrica;
    fs = hz; for (Fase& f : fases) f = {NAN, 0, 1};
    integrador = D_REPOSO; umbralDelay = menor(entre(VCC, -BAJO, ALTO) * D_DIVISOR, D_REPOSO - D_PENDIENTE * D_MINIMO);
    v = control = g = 0; gDe = NAN; v19 = Q_REPOSO / Q_GANANCIA; k = V_DB * M_LN10 / 20; aControl = paso(V_TAU, fs); nivel = NIVEL;
    externa = enDelay = q = lineaAntes = nudo = subiendo = false; ic5 = {V_IC5, 0, 0}; ic6 = {V_IC6, 0, 0};
    vSustain = VCC * P_SUSTAIN / 10; vDecay = VCC * P_DECAY / 10; meta = entre(entre(S_GANANCIA * vSustain, -DIODO, ALTO) * S_DIVISOR, 0, PICO);
  }
  void logica() {
    if (externa && !lineaAntes && integrador > umbralDelay) enDelay = true;
    lineaAntes = externa; if (!externa) q = false;
    if (q && !nudo) subiendo = true;
    if (!q) subiendo = false;
    nudo = q;
  }
  const Fase& ritmo(int cual, double c) {
    Fase& f = fases[cual];
    if (c != f.v) { f.v = c; f.x = ::exp(-M_LN10 * fabrica::DECADAS * entre(c, -fabrica::DIODO, fabrica::BAJO)) / (fabrica::RC * fs); f.e = ::exp(-f.x); }
    return f;
  }
  void avanzar() {
    using namespace fabrica;
    double resta = 1;
    for (int vueltas = 0; resta > 0 && vueltas < 8; vueltas++) {
      if (!enDelay && !nudo && v == 0) break;
      const double m = subiendo ? TECHO : (nudo ? meta : 0);
      const Fase& f = subiendo ? ritmo(0, vAttack - MENOS_ATTACK) : (nudo ? ritmo(1, vDecay) : ritmo(2, vRelease));
      double nueva = m + (v - m) * (resta == 1 ? f.e : ::exp(-f.x * resta)), dura = resta, umbral = 0; int hasta = 0;
      if (subiendo) { if (nueva >= PICO) umbral = PICO; } else if (nueva < v && v > v19 && nueva <= v19) umbral = v19;      // en Gated, IC18 no suelta la puerta
      if (umbral > 0) { dura = entre(::log((v - m) / (umbral - m)) / f.x, 0, resta); hasta = 1; }
      if (enDelay) {
        const double baja = D_PENDIENTE / fs, falta = mayor(0, (integrador - umbralDelay) / baja);
        if (falta <= dura) { dura = falta; hasta = 2; }
        integrador -= baja * dura;
      }
      if (hasta == 1) nueva = umbral; else if (hasta == 2) nueva = m + (v - m) * ::exp(-f.x * dura);
      v = nueva < 1e-9 && !nudo ? 0 : nueva; resta -= dura;
      if (hasta == 0) break;
      if (hasta == 2) { enDelay = false; q = lineaAntes; } else if (subiendo) subiendo = false;
      logica();
    }
    if (!enDelay && integrador < D_REPOSO) integrador = menor(D_REPOSO, integrador + D_VUELTA / fs);
  }
  void bloque(const float* senal, const float* puerta, float* sale) {
    using namespace fabrica;
    for (int i = 0; i < N; i++) { externa = puerta[i] * V > (externa ? CIERRA : ABRE); logica(); avanzar(); curva[i] = v; }
    for (int i = 0; i < N; i++) {
      const double e = menor(ALTO, curva[i] * Q_GANANCIA);
      control += aControl * (e - control); if (fabs(control - e) < 1e-6) control = e;
      if (control != gDe) { gDe = control; g = V_GANANCIA * ::exp(k * (control - ALTO)); }
      sale[i] = float(ic6.pasar(ic5.pasar(senal[i] * V * g) * nivel * V_TRAS) / V);
    }
  }
};

struct Voz {
  Teclado teclado; Envolvente env; Oscilador* osc; Filtro* filtro;
  float hz, suelo, techo, medio, uno, nivelFiltro, ondas[4], tono[N], puerta[N], cents[N], a[N], b[N], entra[N], corte[N], resp, filtrado[N], sale[N];
  double corteYa, corteVa, respYa, respVa, aMando, aBloque; int quedan;
  static double tension(double dial) { return fabrica::CORTE_0 + (fabrica::CORTE_10 - fabrica::CORTE_0) * dial / 10; }
  static double mando(double dial) { return fabrica::VCC * dial / 10; }
  void nuevo(double fs) {
    ::tablas(); ::sembrar(.3, .6);
    ConfiguracionDelFiltro c; static_assert(sizeof c == sizeof fabrica::FILTRO, "el filtro ha cambiado de números");
    __builtin_memcpy(&c, fabrica::FILTRO, sizeof c);
    osc = oscilador_nuevo(fs, fabrica::P_HZ); filtro = filtro_nuevo(&c, fs); teclado.nuevo(fs); env.nuevo(fs);
    env.vAttack = mando(fabrica::P_ATAQUE); env.vRelease = mando(fabrica::P_CAIDA);
    hz = float(fabrica::P_HZ); suelo = float(fabrica::SUELO); techo = float(fabrica::TECHO_HZ); medio = .5f; uno = 1; nivelFiltro = float(fabrica::P_NIVEL_FILTRO); onda(0);
    corteYa = corteVa = tension(fabrica::P_CORTE); respYa = respVa = fabrica::P_RESONANCIA;
    aMando = paso(fabrica::TAU_MANDO, fs); aBloque = 1 - ::exp(-N / (fabrica::TAU_MANDO * fs)); quedan = 0;
  }
  // Los mandos, de 0 a 10, como los de la web cuando los mueve una mano
  void ponCorte(double dial) { corteVa = tension(dial); }
  void ponResonancia(double dial) { respVa = dial; }
  void ponAtaque(double dial) { env.vAttack = mando(dial); }
  void ponCaida(double dial) { env.vRelease = mando(dial); }
  /** 0 sierra, 1 seno, 2 triángulo, 3 pulso. El oscilador lleva los niveles en 50 ms, como en la web. */
  void onda(int cual) { for (int i = 0; i < 4; i++) ondas[i] = i == cual; }
  void bloque() {
    teclado.bloque(tono, puerta);
    for (int i = 0; i < N; i++) { cents[i] = tono[i] * 4800; corte[i] = float(corteYa); corteYa += aMando * (corteVa - corteYa); }   // como setTargetAtTime: la primera muestra aún es la de antes
    resp = float(respYa); respYa += aBloque * (respVa - respYa);
    const Parametros p = {{&hz, 1}, {&suelo, 1}, {&techo, 1}, {cents, N}, {&medio, 1}, {&medio, 1}, {&uno, 1}, {ondas + 1, 1}, {ondas, 1}, {ondas + 2, 1}, {ondas + 3, 1}};
    oscilador_bloque(osc, nullptr, &p, a, b, N);
    for (int i = 0; i < N; i++) entra[i] = a[i] + b[i];
    filtro_bloque(filtro, entra, corte, N, resp, &nivelFiltro, 1, filtrado, N);
    env.bloque(filtrado, puerta, sale);
  }
  /** Ha acabado de caer (a menos de un milivoltio el amplificador deja pasar lo mismo que cerrado, −86 dB), y no queda nada por dar. */
  bool callada() const { return !quedan && !teclado.puerta && !teclado.pulso && !env.nudo && env.v < 1e-3; }
  /** La muestra que sigue. Se calcula siempre de 128 en 128, como un worklet, y solo al acabarse lo que hay: no se adelanta nada. */
  float una() { if (!quedan) { bloque(); quedan = N; } return sale[N - quedan--]; }
};
}
