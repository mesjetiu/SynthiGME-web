// El seguidor de envolvente: lo de envelopeFollower.worklet.js. Qué pieza del circuito es cada cosa, allí.
// Lo que cambia: el rectificador da su media entre muestra y muestra, y no solo lo que vale en cada una (allí un agudo de 1 V bailaba más de
// 2 V); una muestra rota se toma por silencio (allí lo vaciaba todo); y al dormirse se descarga, en vez de cortar y guardarse lo que tenía.
#pragma once
#include "ficha.h"
#include "mates.h"
#include "ringModulator.h"   // la media banda

namespace grafo {

struct Seguidor : Modulo {
  enum { DORMIR, PARAR, MANDO };
  static constexpr double V_UNIDAD = 4, PIZCA = 1e-15;   // en corrientes Is: sin ella, tras una señal las cuentas bajarían a números que cuestan mucho
  static constexpr double MAS = 30;   // 120 V: diez pines a tope sumados. Más es una señal rota, y C1 tardaría segundos en soltarla
  static constexpr int M = 2 * N;     // se rectifica a 2x

  /**
   * ln(1 + b) y su integral, (1 + b) · ln(1 + b) − b, de todas a la vez, sin saltos, para que el compilador las haga de dos en dos. Con
   * b ≥ 0 no hace falta el logaritmo de mates.h, que mira todos los casos: este se aparta menos de 1e-11
   */
  static void logaritmos(const double* __restrict b, double* __restrict l, double* __restrict f) {
    constexpr uint64_t MEDIA = 0x3fe6a09e667f3bcdull, UNO = 0x3ff0000000000000ull;   // la raíz de 1/2: la mantisa, de ahí a la de 2
    for (int i = 0; i < M; i++) {
      const uint64_t t = mates::bits(1 + b[i]) + (UNO - MEDIA);
      const double k = mates::de(t >> 52 | 0x4330000000000000ull) - (0x1p52 + 1023), m = mates::de((t & 0xfffffffffffffull) + MEDIA);
      const double s = (m - 1) / (m + 1), z = s * s;
      l[i] = k * 0.69314718055994531 + 2 * s * (1 + z * (1.0 / 3 + z * (1.0 / 5 + z * (1.0 / 7 + z * (1.0 / 9 + z * (1.0 / 11 + z / 13))))));
      f[i] = (1 + b[i]) * l[i] - b[i];
    }
    for (int i = 0; i < M; i++) if (b[i] < 1e-4) { const double c = b[i] * b[i]; l[i] = b[i] - c / 2; f[i] = c * (0.5 - b[i] / 6); }   // casi nada: la resta se queda sin cifras
  }

  double min, max, gana, kC1, kBloque, nVt, cero[3], Ad[3][3], Bd[3][3], paso, rapido;   // `cero`: lo que pone PR1 en cada muestra
  double destino = 0, suave = 0, c1 = 0, c3 = 0, c5 = 0, c4 = 0;   // el mando y los condensadores; C1, en corrientes Is
  int rapidas = 0, fs10ms;
  Anillo::Rama ramaA, ramaB;
  double x1 = 0, x2 = 0, u0 = 0, l0 = 0, f0 = 0;   // de la última muestra: las dos de antes, y la corriente, el logaritmo y su integral
  bool dormido = false, parado = false;

  bool montar(Taller& g, const Campos& o) {
    min = o.num("opampMinV", -11.9); max = o.num("opampMaxV", 10.5); nVt = o.num("diodeN", 1.752) * o.num("thermalVoltage", 0.02585);
    const double ohmios = o.num("inputOhm", 110000), tau = ohmios * o.num("couplingF", 1e-6) * g.fs;
    gana = V_UNIDAD / ohmios / o.num("diodeIs", 2.52e-9); kC1 = 1 - mates::exp(-1 / tau); kBloque = 1 - mates::exp(-N / tau);
    diferencial(o, g.fs);
    const double ms = o.num("knobSmoothingMs");
    paso = ms > 0 ? 1 - mates::exp(-1 / (ms / 1000 * g.fs)) : 1;
    rapido = fmax(paso, 1 - mates::exp(-1 / (0.0012 * g.fs))); fs10ms = (int)lround(0.01 * g.fs);
    destino = 5; mover(o.num("initialLevel", 5)); suave = destino;
    return true;
  }
  /** A2 con C3, C5 y C4, nudo a nudo como en el worklet, y de ahí a una muestra justa: la exponencial de la matriz */
  void diferencial(const Campos& o, double fs) {
    const double g6 = 1 / o.num("r6", 3900), g7 = 1 / o.num("r7", 3900), g8 = 1 / o.num("r8", 3900), g9 = 1 / o.num("r9", 3900);
    const double r10 = o.num("r10", 100000), r11 = o.num("r11", 220000), r12 = o.num("r12", 220000);
    const double C3 = o.num("c3", 1e-6), C4 = o.num("c4", 22e-9), C5 = o.num("c5", 22e-9);
    constexpr int T = 6;
    double m[T][T] = {}, e[T][T] = {}, t[T][T] = {}, r[T][T];
    for (int j = 0; j < T; j++) {   // las columnas: los tres condensadores, los dos nodos de A1 y PR1
      double v[T] = {}; v[j] = 1;
      const double m2 = (g6 * v[3] + g7 * v[4] + (g8 + g9) * v[1] - (g6 + g8) * v[0]) / (g6 + g7 + g8 + g9), m1 = m2 + v[0];
      m[0][j] = ((v[3] - m1) * g6 + (v[1] - m1) * g8) / C3;
      m[1][j] = ((m2 - v[1]) * g9 - v[1] / r12) / C5;
      m[2][j] = ((m1 - v[1]) * g8 + (v[5] - v[1]) / r10 - v[2] / r11) / C4;
      e[j][j] = t[j][j] = 1;
    }
    const auto por = [&](double (&x)[T][T], const double (&y)[T][T], double k) {
      for (int i = 0; i < T; i++) for (int j = 0; j < T; j++) { r[i][j] = 0; for (int n = 0; n < T; n++) r[i][j] += x[i][n] * y[n][j] * k; }
      memcpy(x, r, sizeof r);
    };
    constexpr int DOBLA = 6;   // en 1/64 de muestra, con doce términos sobra
    for (int n = 1; n <= 12; n++) { por(t, m, 1 / (fs * (1 << DOBLA) * n)); for (int i = 0; i < T; i++) for (int j = 0; j < T; j++) e[i][j] += t[i][j]; }
    for (int n = 0; n < DOBLA; n++) { double y[T][T]; memcpy(y, e, sizeof y); por(e, y, 1); }
    for (int i = 0; i < 3; i++) { for (int j = 0; j < 3; j++) { Ad[i][j] = e[i][j]; Bd[i][j] = e[i][3 + j]; } cero[i] = Bd[i][2] * o.num("offsetV"); }
  }
  void mover(double v) { if (isfinite(v)) destino = v < 0 ? 0 : (v > 10 ? 10 : v); }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setLevel")) { m.que = MANDO; m.x[0] = c.num("value", NAN); m.x[1] = c.es("deGolpe", "momento") ? 2 : c.num("deGolpe"); return true; }
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == MANDO) {
      if (!isfinite(m.x[0])) return;
      mover(m.x[0]);
      if (m.x[1] == 2) rapidas = fs10ms; else if (m.x[1]) suave = destino;
    } else if (m.que == DORMIR) { dormido = m.x[0]; if (dormido) callar(); }
    else if (m.que == PARAR) parado = true;
  }

  void callar() { x1 = x2 = u0 = l0 = f0 = 0; ramaA = ramaB = Anillo::Rama(); }   // lo que va entre C1 y los diodos
  double tope(double v) const { return v < min ? min : (v > max ? max : v); }
  static double sano(float x) { return x == x ? (x < -MAS ? -MAS : (x > MAS ? MAS : x)) : 0; }
  /**
   * A1 y sus diodos: cada polaridad, a su nodo, como ln(1 + i/Is). Entre dos muestras la corriente va en línea recta, y lo que se da es la
   * media de ese camino, en `entra` y `sale`, dos por muestra
   */
  void rectificar(const float* x, double* entra, double* sale) {
    double u[M + 1], b[M], l[M + 1], f[M + 1];
    u[0] = u0; l[0] = l0; f[0] = f0;
    const auto recta = [&](double y) { const double i = x1 + (2 * x1 - y - x2) / 12; x2 = x1; x1 = y; return i; };   // lo que la recta le quita a un seno, casi justo, se le da antes
    for (int i = 0; i < N; i++) {
      const double corriente = (x ? sano(x[i]) * gana : 0) - c1;
      c1 += corriente * kC1;
      u[2 * i + 1] = recta(ramaA.ramaA(corriente + PIZCA)); u[2 * i + 2] = recta(ramaB.ramaB(corriente + PIZCA));
    }
    for (int i = 0; i < M; i++) b[i] = fabs(u[i + 1]);
    logaritmos(b, l + 1, f + 1);
    for (int i = 0; i < M; i++) {
      const double de = fabs(u[i]), a = b[i], d = a - de;
      if ((u[i] < 0) != (u[i + 1] < 0)) {   // cruza el cero: a cada nodo, su parte del camino
        const double s = 1 / (de + a), y = f[i] * s, z = f[i + 1] * s;
        entra[i] = u[i] < 0 ? z : y; sale[i] = u[i] < 0 ? y : z;
      } else {
        const double y = fabs(d) < 1e-4 * (1 + a) ? (l[i] + l[i + 1]) / 2 : (f[i + 1] - f[i]) / d;
        entra[i] = u[i] < 0 ? 0 : y; sale[i] = u[i] < 0 ? y : 0;
      }
    }
    u0 = u[M]; l0 = l[M]; f0 = f[M];
  }
  void tocar(const Reloj&) override {
    if (parado) return;
    const float* x = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    double arriba[M] = {}, abajo[M] = {}, pr1[3] = {};   // los dos nodos de A1, dos veces por muestra
    bool nada = fabs(c1) < 1e-6 && fabs(u0) < 1e-6 && fabs(x1) < 1e-6;   // en corrientes Is: menos de una milésima de microvoltio en la entrada
    for (int i = 0; x && nada && i < N; i++) nada = x[i] == 0;
    if (dormido) {
      double media = 0;   // C1 sigue lo que haya fijo en la entrada: si no, al despertar contaría como señal
      if (x) for (int i = 0; i < N; i++) media += sano(x[i]);
      c1 += (media / N * gana - c1) * kBloque;
    } else {
      if (nada) callar(); else rectificar(x, arriba, abajo);
      memcpy(pr1, cero, sizeof pr1);
    }
    if ((dormido || nada) && fabs(c3) + fabs(c4) + fabs(c5) + fabs(pr1[2]) < 1e-9) { c3 = c4 = c5 = 0; suave = destino; return; }   // descargado: callado, y sin gastar
    const double sc = rapidas > 0 ? rapido : paso;
    if (rapidas > 0) rapidas -= N;
    float* s = sale[0].c[0];
    for (int i = 0; i < N; i++) {
      suave += sc * (destino - suave);
      const double vt = (arriba[2 * i] + arriba[2 * i + 1]) * -nVt / 2, vb = (abajo[2 * i] + abajo[2 * i + 1]) * nVt / 2;
      const double n3 = Ad[0][0] * c3 + Ad[0][1] * c5 + Ad[0][2] * c4 + Bd[0][0] * vt + Bd[0][1] * vb + pr1[0];
      const double n5 = Ad[1][0] * c3 + Ad[1][1] * c5 + Ad[1][2] * c4 + Bd[1][0] * vt + Bd[1][1] * vb + pr1[1];
      c4 = Ad[2][0] * c3 + Ad[2][1] * c5 + Ad[2][2] * c4 + Bd[2][0] * vt + Bd[2][1] * vb + pr1[2];
      c3 = n3; c5 = n5;
      const double a2 = tope(c5 - c4);
      c4 = c5 - a2;   // A2 topada: C4 no se carga más allá
      s[i] = (float)(tope((suave / 5 - 1) * a2) / V_UNIDAD);   // LEVEL y A3: 2·cursor − A2
    }
  }
};
static const Ficha SEGUIDOR = {"envelope-follower", nullptr, 0, nullptr, 0, nacer<Seguidor>, Seguidor::entender};

}  // namespace grafo
