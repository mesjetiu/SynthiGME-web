// El conversor de altura en tensión: lo de pitchToVoltageConverter.worklet.js. Qué pieza del circuito es cada cosa, allí.
// Lo que cambia: entre muestra y muestra la señal va por su curva y no en línea recta (allí el filtro oía golpes que no había, y en los agudos
// la nota se iba hasta 24 cents, o a la octava de abajo); dormido retiene su tensión, en vez de cortar a 0; y una muestra rota se toma por silencio.
#pragma once
#include "ficha.h"
#include "mates.h"
#include "ringModulator.h"   // la media banda

namespace grafo {

struct AlturaTension : Modulo {
  enum { DORMIR, PARAR };
  static constexpr double V_UNIDAD = 4;
  static constexpr double MAS = 30;     // 120 V: diez pines a tope sumados. Más es una señal rota, y C1 tardaría en soltarla
  static constexpr int PASOS = 4, M = PASOS * N;   // los del filtro por muestra

  /** ln(1 + b) de todas a la vez, sin saltos, para que el compilador las haga de dos en dos. Con b ≥ 0; se aparta menos de 1e-9 */
  static void logaritmos(const double* __restrict b, double* __restrict l) {
    constexpr uint64_t MEDIA = 0x3fe6a09e667f3bcdull, UNO = 0x3ff0000000000000ull;   // la raíz de 1/2: la mantisa, de ahí a la de 2
    for (int i = 0; i < M; i++) {
      const uint64_t t = mates::bits(1 + b[i]) + (UNO - MEDIA);
      const double k = mates::de(t >> 52 | 0x4330000000000000ull) - (0x1p52 + 1023), m = mates::de((t & 0xfffffffffffffull) + MEDIA);
      const double s = (m - 1) / (m + 1), z = s * s;
      l[i] = k * 0.69314718055994531 + 2 * s * (1 + z * (1.0 / 3 + z * (1.0 / 5 + z * (1.0 / 7 + z * (1.0 / 9)))));
    }
  }
  /** La curva de un par de transistores, a menos de un 2 % de la tangente hiperbólica */
  static double par(double x) { if (x > 3) return 1; if (x < -3) return -1; const double c = x * x; return x * (27 + c) / (27 + 9 * c); }

  /** A10: dos polos (Sallen-Key), en topología que conserva el estado */
  struct DosPolos {
    double g = 0, r = 0, d = 0, a = 0, b = 0;
    void corte(double w, double q, double fs) { g = mates::tan(fmin(1.5, w / (2 * fs))); r = 1 / q; d = 1 / (1 + g * (g + r)); }
    double pasar(double x) {
      const double banda = (a + g * (x - b)) * d, baja = b + g * banda;
      a = 2 * banda - a; b = 2 * baja - b;
      return baja;
    }
  };

  double T, is, nvt, vt, ohmios, carga, ganaA3, schmitt, cero;             // T, lo que dura una muestra; `cero`, PR1
  double fMax, fMin, fDivisor, fAmplitud, fVuelta, fEntra, fG;
  double lEntra, lGana, lAjuste, lTope, lC18, referencia, larga, fondo, porOctava;
  double aC1, kBloque, aC3, aC4, aC12, aC13, aC17, aC16, aC22;

  Anillo::Rama ra, rb, sa, sb;                                             // de 1x a 2x, y de 2x a 4x
  double antes = 0, suma = 0, sale2 = 0;                                   // del último paso: la corriente, la integral de A2 y A2
  double c1 = 0, c3 = 0, c4 = 0;
  double d1 = 0, d2 = 0, d3 = 0, d4 = 0, media = 0, c13 = 0, vSale = 0, pasado = 0;   // `pasado`: lo que sale, detrás de C13
  double c17, c18, t, integral;                                            // `t`, lo que hace del último disparo
  DosPolos a10;
  double c16 = 0, c22 = 0, c23 = 0;                                        // lo que se retiene: 0 V, 320 Hz
  bool hay = false, dormido = false, parado = false;

  bool montar(Taller& g, const Campos& o) {
    const auto n = [&](const char* que) { return o.num(que); };
    const double fs = g.fs;
    const auto paso = [&](double tau, double f) { return 1 - mates::exp(-1 / (tau * f)); };
    T = 1 / fs; is = n("circuito.diodo.is"); vt = n("circuito.diodo.vt"); nvt = n("circuito.diodo.n") * vt;
    ohmios = n("circuito.entrada.r"); carga = n("circuito.entrada.carga"); ganaA3 = n("circuito.entrada.ganancia"); schmitt = n("circuito.entrada.schmitt");
    cero = ganaA3 * diodo(n("circuito.entrada.minima") / ohmios);
    fMax = n("circuito.filtro.maxima"); fMin = n("circuito.filtro.minima"); fDivisor = n("circuito.filtro.divisor") / vt; fAmplitud = n("circuito.filtro.amplitud");
    fVuelta = n("circuito.filtro.vuelta"); fEntra = n("circuito.filtro.entra"); fG = T / PASOS / (4 * nvt * n("circuito.filtro.c"));
    lEntra = n("circuito.lazo.rEntra"); lGana = n("circuito.lazo.ganancia"); lAjuste = n("circuito.lazo.ajuste"); lTope = n("circuito.lazo.tope"); lC18 = T / n("circuito.lazo.c18");
    referencia = n("circuito.rampa.referencia"); larga = n("circuito.rampa.larga"); porOctava = n("circuito.voltiosPorOctava"); fondo = area(larga) / larga;
    aC1 = paso(n("circuito.entrada.acoplo"), fs); kBloque = paso(n("circuito.entrada.acoplo"), fs / N);
    aC3 = paso(n("circuito.entrada.tauC3"), fs); aC4 = paso(n("circuito.entrada.tauC4"), fs);
    aC12 = paso(n("circuito.filtro.tauMedia"), fs * PASOS); aC13 = paso(n("circuito.filtro.acoplo"), fs * PASOS);
    aC17 = paso(n("circuito.lazo.r") * n("circuito.lazo.c17"), fs); aC16 = paso(n("circuito.tauC16"), fs); aC22 = paso(n("circuito.tauSalida"), fs);
    a10.corte(n("circuito.a10.w"), n("circuito.a10.q"), fs);
    c17 = c18 = n("circuito.lazo.arranque"); t = larga; integral = area(larga);
    return true;
  }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == DORMIR) { dormido = m.x[0]; if (dormido) { hay = false; c3 = c4 = 0; } }   // al despertar, la nota guardada no se toca hasta que A3 oiga algo
    else if (m.que == PARAR) parado = true;
  }

  static double sano(float x) { return x == x ? (x < -MAS ? -MAS : (x > MAS ? MAS : x)) : 0; }
  /** Lo que cae en un diodo por el que pasan `i` amperios */
  double diodo(double i) const { return nvt * mates::log(1 + i / is); }
  /** Integral de la rampa logarítmica desde el disparo. Su media en un ciclo es log2(f / 320) */
  double area(double s) const { return s > 0 ? -s * mates::log(referencia * s) * 1.4426950408889634 : 0; }
  /** Lo que suma la rampa en un trozo de muestra */
  double correr(double dt) {
    const double s = t + dt;
    if (s >= larga) { t = larga; return dt * fondo; }   // nadie dispara: se queda abajo
    const double antes = integral;
    t = s; integral = area(s);
    return integral - antes;
  }
  /**
   * C1 y A2: la corriente por R6, en Is y cuatro veces por muestra; `v1`, lo que cae en D1 o D4, y `da`, lo que da A2, que detrás lleva D2 o D3.
   * Entre un paso y otro la corriente va en línea recta, y `da` es la media de ese camino: mirado solo en los pasos, el golpe del logaritmo
   * al cruzar el cero caía antes o después, y en los agudos la nota bailaba. La integral del segundo diodo es aproximada, a un 1 %
   */
  void logaritmo(const float* x, double* v1, double* da) {
    double j[M + 1], b[M], b2[M], v2[M], I[M + 1], y[M + 1];
    j[0] = antes; I[0] = suma; y[0] = sale2;
    const double aIs = 1 / (ohmios * is), k = nvt / (carga * is);
    for (int i = 0; i < N; i++) {
      const double v = (x ? sano(x[i]) * V_UNIDAD : 0) - c1;
      c1 += aC1 * v;
      const double p = ra.ramaA(v * aIs), q = rb.ramaB(v * aIs);
      j[4 * i + 1] = sa.ramaA(p); j[4 * i + 2] = sb.ramaB(p); j[4 * i + 3] = sa.ramaA(q); j[4 * i + 4] = sb.ramaB(q);
    }
    for (int i = 0; i < M; i++) b[i] = fabs(j[i + 1]);
    logaritmos(b, v1);
    for (int i = 0; i < M; i++) b2[i] = b[i] + k * v1[i];
    logaritmos(b2, v2);
    for (int i = 0; i < M; i++) {
      I[i + 1] = (1 + b[i]) * v1[i] - b[i] + b[i] * (v2[i] - b[i] * (1 + k / (1 + b[i])) / (1 + b2[i]));
      y[i + 1] = copysign(v1[i] + v2[i], j[i + 1]);
    }
    for (int i = 0; i < M; i++) {
      const double d = j[i + 1] - j[i];
      da[i] = nvt * (fabs(d) < 1e-3 * (1 + b[i]) ? (y[i] + y[i + 1]) / 2 : (I[i + 1] - I[i]) / d);
    }
    antes = j[M]; suma = I[M]; sale2 = y[M];
  }
  void retener(const float* spread, float* s) const {
    if (param[0].largo == 1) { const float v = (float)(c23 * sano(spread[0]) / V_UNIDAD); for (int i = 0; i < N; i++) s[i] = v; return; }   // el mando quieto: una cuenta, y no 128
    for (int i = 0; i < N; i++) s[i] = (float)(c23 * sano(spread[i]) / V_UNIDAD);
  }

  void tocar(const Reloj&) override {
    if (parado) return;
    const float* x = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    const float* spread = param[0].v;
    float* s = sale[0].c[0];
    if (dormido) {
      double fija = 0;   // C1 sigue lo que haya fijo en la entrada: si no, al despertar contaría como señal
      if (x) for (int i = 0; i < N; i++) fija += sano(x[i]);
      c1 += (fija / N * V_UNIDAD - c1) * kBloque;
      return retener(spread, s);
    }
    bool nada = !hay && c4 < 1e-4;
    for (int i = 0; nada && i < N; i++) nada = fabs((x ? sano(x[i]) * V_UNIDAD : 0) - c1) < 1e-6;
    if (nada) {
      c1 += ((x ? sano(x[N - 1]) * V_UNIDAD : 0) - c1) * kBloque;
      d1 = d2 = d3 = d4 = c13 = vSale = pasado = 0;
      return retener(spread, s);
    }

    double v1[M], a2v[M];
    logaritmo(x, v1, a2v);
    for (int i = 0; i < N; i++) {
      const double *u = v1 + PASOS * i, *w = a2v + PASOS * i;
      // ── A3: lo fuerte que es ──
      c3 += aC3 * (nvt * (u[0] + u[1] + u[2] + u[3]) / PASOS - c3);
      c4 += aC4 * (c3 - c4);
      const double a3 = ganaA3 * c4 - cero;
      if (a3 > schmitt) hay = true; else if (a3 < -schmitt) hay = false;

      // ── El filtro: la corriente de la escalera la decide el lazo ──
      const double g = fmin(0.3, fG * (fMax / (1 + mates::exp(c18 * fDivisor)) + fMin));
      double disparo = -1;   // en qué punto de la muestra cruza hacia arriba
      for (int k = 0; k < PASOS; k++) {
        const double bases = fEntra * w[k] - media - (vSale - media) * fVuelta;
        const double e1 = d1, e2 = d2, e3 = d3, e4 = d4;
        d1 = e1 + g * (e2 - e1 - e1 / 3);   // tres diodos por encima
        d2 = e2 + g * (e3 - 2 * e2 + e1);
        d3 = e3 + g * (e4 - 2 * e3 + e2);
        d4 = e4 + g * (e3 - e4 - 2 * nvt * par(bases / (2 * vt)));
        vSale = -fAmplitud * par(d1 / (2 * vt));
        media += aC12 * (vSale - media);
        const double era = pasado;
        c13 += aC13 * (vSale - c13);
        pasado = vSale - c13;
        if (era < 0 && pasado >= 0) disparo = (k + era / (era - pasado)) / PASOS;
      }

      // ── El lazo: A7, Q5 (abierto si no hay señal), C17 y C18 con sus dos diodos ──
      if (hay) {
        const double a7 = lGana * diodo(fabs(pasado) / lEntra) - lAjuste;
        c17 += aC17 * ((a7 < -lTope ? -lTope : (a7 > lTope ? lTope : a7)) - c17);
        const double dif = c17 - c18, cuanto = fabs(dif), pasa = is * (mates::exp(fmin(30, cuanto / nvt)) - 1) * lC18;
        c18 += (dif < 0 ? -1 : 1) * fmin(cuanto / 2, pasa);
      }

      // ── La rampa logarítmica, promediada en la muestra, y A10 ──
      double rampa;
      if (disparo >= 0) { rampa = correr(disparo * T); t = integral = 0; rampa += correr((1 - disparo) * T); } else rampa = correr(T);
      c16 += aC16 * (a10.pasar(rampa / T * porOctava) - c16);

      // ── Q10: sin señal, C22 y C23 guardan la última nota ──
      if (hay) { c22 += aC22 * (c16 - c22); c23 += aC22 * (c22 - c23); }
      s[i] = (float)(c23 * sano(spread[i]) / V_UNIDAD);
    }
  }
};
static const Ficha::Param ALTURA_TENSION_PARAMS[] = {{"spread", 1, 0, 1, false}};
static const Ficha ALTURA_TENSION = {"pitch-to-voltage-converter", ALTURA_TENSION_PARAMS, 1, nullptr, 0, nacer<AlturaTension>, AlturaTension::entender};

}  // namespace grafo
