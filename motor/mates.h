// La exponencial, el logaritmo, la potencia y las tangentes, como los hace JavaScript (V8), hasta la última cifra: son los de fdlibm. Las de la biblioteca de C
// redondean distinto una de cada diez veces, y cada sistema a su manera; con estas, el motor da lo mismo en todas partes.
// tests/motor/mates.test.js las compara con las de Node.
//
// Copyright (C) 1993, 2004 by Sun Microsystems, Inc. All rights reserved.
// Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is preserved.
#pragma once
#include <math.h>
#include <stdint.h>
#include <string.h>

namespace grafo { namespace mates {

static inline uint64_t bits(double x) { uint64_t b; memcpy(&b, &x, 8); return b; }
static inline double de(uint64_t b) { double x; memcpy(&x, &b, 8); return x; }
static inline int32_t alta(double x) { return (int32_t)(bits(x) >> 32); }
static inline double conAlta(double x, int32_t a) { return de((bits(x) & 0xffffffffull) | (uint64_t)(uint32_t)a << 32); }
static inline double sinBaja(double x) { return de(bits(x) & 0xffffffff00000000ull); }

constexpr double P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;

static inline double exp(double x) {
  constexpr double LN2_ALTO = 6.93147180369123816490e-01, LN2_BAJO = 1.90821492927058770002e-10, INV_LN2 = 1.44269504088896338700;
  const int32_t h = alta(x), a = h & 0x7fffffff; const bool menos = h < 0;
  double alto = 0, bajo = 0; int k = 0;
  if (!(x <= 709.782712893383973096 && x >= -745.133219101941108420)) return x != x ? x : (menos ? 0 : HUGE_VAL);
  if (a > 0x3fd62e42) {
    if (a < 0x3ff0a2b2) {
      if (x == 1) return 2.718281828459045;
      alto = menos ? x + LN2_ALTO : x - LN2_ALTO; bajo = menos ? -LN2_BAJO : LN2_BAJO; k = menos ? -1 : 1;
    } else {
      k = (int)(INV_LN2 * x + (menos ? -0.5 : 0.5));
      alto = x - k * LN2_ALTO; bajo = k * LN2_BAJO;
    }
    x = alto - bajo;
  } else if (a < 0x3e300000) return 1 + x;
  const double t = x * x, c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (!k) return 1 - ((x * c) / (c - 2) - x);
  const double y = 1 - ((bajo - (x * c) / (2 - c)) - alto);
  if (k == 1024) return y * 2 * 0x1p1023;
  return k >= -1021 ? y * de((uint64_t)(0x3ff + k) << 52) : y * de((uint64_t)(0x3ff + k + 1000) << 52) * 0x1p-1000;
}

static inline double log(double x) {
  constexpr double LN2_ALTO = 6.93147180369123816490e-01, LN2_BAJO = 1.90821492927058770002e-10;
  constexpr double L1 = 6.666666666666735130e-01, L2 = 3.999999999940941908e-01, L3 = 2.857142874366239149e-01, L4 = 2.222219843214978396e-01,
    L5 = 1.818357216161805012e-01, L6 = 1.531383769920937332e-01, L7 = 1.479819860511658591e-01;
  if (!(x > 0) || x - x != 0) return ::log(x);   // cero, menos, infinito y NaN
  int k = 0;
  if (x < 0x1p-1022) { x *= 0x1p54; k = -54; }
  int32_t h = alta(x);
  k += (h >> 20) - 1023; h &= 0xfffff;
  const int32_t i = (h + 0x95f64) & 0x100000;
  x = conAlta(x, h | (i ^ 0x3ff00000));
  k += i >> 20;
  const double f = x - 1, dk = k;
  if ((0xfffff & (2 + h)) < 3) {
    if (f == 0) return k ? dk * LN2_ALTO + dk * LN2_BAJO : 0;
    const double R = f * f * (0.5 - 0.33333333333333333 * f);
    return k ? dk * LN2_ALTO - ((R - dk * LN2_BAJO) - f) : f - R;
  }
  const double s = f / (2 + f), z = s * s, w = z * z;
  const double t1 = w * (L2 + w * (L4 + w * L6)), t2 = z * (L1 + w * (L3 + w * (L5 + w * L7))), R = t2 + t1;
  if (((h - 0x6147a) | (0x6b851 - h)) > 0) {
    const double m = 0.5 * f * f;
    return k ? dk * LN2_ALTO - ((m - (s * (m + R) + dk * LN2_BAJO)) - f) : f - (m - s * (m + R));
  }
  return k ? dk * LN2_ALTO - ((s * (f - R) - dk * LN2_BAJO) - f) : f - s * (f - R);
}

static inline double pow(double x, double y) {
  constexpr double BP[] = {1, 1.5}, DP_A[] = {0, 5.84962487220764160156e-01}, DP_B[] = {0, 1.35003920212974897128e-08};
  constexpr double L1 = 5.99999999999994648725e-01, L2 = 4.28571428578550184252e-01, L3 = 3.33333329818377432918e-01,
    L4 = 2.72728123808534006489e-01, L5 = 2.30660745775561754067e-01, L6 = 2.06975017800338417784e-01;
  constexpr double LG2 = 6.93147180559945286227e-01, LG2_A = 6.93147182464599609375e-01, LG2_B = -1.90465429995776804525e-09;
  constexpr double CP = 9.61796693925975554329e-01, CP_A = 9.61796700954437255859e-01, CP_B = -7.02846165095275826516e-09;
  // Lo que da un número redondo, y lo que se sale de la cuenta corriente: ahí no hay cifras que perder
  if (!(x > 0) || x - x != 0 || y - y != 0 || x == 1 || y == 0 || fabs(y) > 0x1p31) return x == 1 && y == y ? 1 : ::pow(x, y);
  if (y == 1) return x;
  if (y == -1) return 1 / x;
  if (y == 2) return x * x;
  if (y == 0.5) return sqrt(x);
  int n = 0;
  if (x < 0x1p-1022) { x *= 0x1p53; n = -53; }
  int32_t ix = alta(x);
  n += (ix >> 20) - 0x3ff;
  const int32_t j0 = ix & 0xfffff;
  ix = j0 | 0x3ff00000;
  int k = 0;
  if (j0 > 0x3988e) { if (j0 < 0xbb67a) k = 1; else { n++; ix -= 0x100000; } }
  x = conAlta(x, ix);
  double u = x - BP[k], v = 1 / (x + BP[k]);
  const double ss = u * v, sA = sinBaja(ss);
  double tA = conAlta(0, ((ix >> 1) | 0x20000000) + 0x80000 + (k << 18)), tB = x - (tA - BP[k]);
  const double sB = v * ((u - sA * tA) - sA * tB);
  double s2 = ss * ss, r = s2 * s2 * (L1 + s2 * (L2 + s2 * (L3 + s2 * (L4 + s2 * (L5 + s2 * L6)))));
  r += sB * (sA + ss);
  s2 = sA * sA;
  tA = sinBaja(3 + s2 + r); tB = r - ((tA - 3) - s2);
  u = sA * tA; v = sB * tA + tB * ss;
  double pA = sinBaja(u + v), pB = v - (pA - u);
  const double zA = CP_A * pA, zB = CP_B * pA + pB * CP + DP_B[k], cuantas = n;
  const double t1 = sinBaja(((zA + zB) + DP_A[k]) + cuantas), t2 = zB - (((t1 - cuantas) - DP_A[k]) - zA);

  const double yA = sinBaja(y);
  pB = (y - yA) * t1 + y * t2; pA = yA * t1;
  double z = pB + pA;
  if (!(z < 1024) || !(z > -1021)) return ::pow(2, z);   // desborda, o casi: ahí no llega nada del Synthi
  const int32_t j = alta(z), i = j & 0x7fffffff;
  k = (i >> 20) - 0x3ff; n = 0;
  if (i > 0x3fe00000) {
    n = j + (0x100000 >> (k + 1));
    k = ((n & 0x7fffffff) >> 20) - 0x3ff;
    const double t = conAlta(0, n & ~(0xfffff >> k));
    n = ((n & 0xfffff) | 0x100000) >> (20 - k);
    if (j < 0) n = -n;
    pA -= t;
  }
  double t = sinBaja(pB + pA);
  u = t * LG2_A; v = (pB - (t - pA)) * LG2 + t * LG2_B;
  z = u + v;
  const double w = v - (z - u);
  t = z * z;
  const double c = z - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  r = (z * c) / ((c - 2) - (w + z * w));   // en fdlibm el paréntesis cierra antes; en V8, aquí, y se nota en la última cifra
  z = 1 - (r - z);
  return conAlta(z, alta(z) + n * 0x100000);
}

/** e^x − 1, para la tangente hiperbólica */
static inline double expm1(double x) {
  constexpr double LN2_ALTO = 6.93147180369123816490e-01, LN2_BAJO = 1.90821492927058770002e-10, INV_LN2 = 1.44269504088896338700;
  constexpr double Q1 = -3.33333333333331316428e-02, Q2 = 1.58730158725481460165e-03, Q3 = -7.93650757867487942473e-05,
    Q4 = 4.00821782732936239552e-06, Q5 = -2.01099218183624371326e-07;
  if (!(fabs(x) < 700)) return ::expm1(x);
  const int32_t h = alta(x), a = h & 0x7fffffff; const bool menos = h < 0;
  double c = 0; int k = 0;
  if (a > 0x3fd62e42) {
    double alto, bajo;
    if (a < 0x3ff0a2b2) { alto = menos ? x + LN2_ALTO : x - LN2_ALTO; bajo = menos ? -LN2_BAJO : LN2_BAJO; k = menos ? -1 : 1; }
    else { k = (int)(INV_LN2 * x + (menos ? -0.5 : 0.5)); alto = x - k * LN2_ALTO; bajo = k * LN2_BAJO; }
    x = alto - bajo;
    c = (alto - x) - bajo;
  } else if (a < 0x3c900000) return x;
  const double medio = 0.5 * x, z = x * medio, r = 1 + z * (Q1 + z * (Q2 + z * (Q3 + z * (Q4 + z * Q5)))), t = 3 - r * medio;
  double e = z * ((r - t) / (6 - x * t));
  if (!k) return x - (x * e - z);
  e = (x * (e - c) - c) - z;
  if (k == -1) return 0.5 * (x - e) - 0.5;
  if (k == 1) return x < -0.25 ? -2 * (e - (x + 0.5)) : 1 + 2 * (x - e);
  const double dosK = de((uint64_t)(0x3ff + k) << 52);
  if (k <= -2 || k > 56) return (1 - (e - x)) * dosK - 1;
  if (k < 20) return (conAlta(0, 0x3ff00000 - (0x200000 >> k)) - (e - x)) * dosK;
  return (x - (e + conAlta(0, (0x3ff - k) << 20)) + 1) * dosK;
}

static inline double tanh(double x) {
  if (x != x) return x;
  const double abs = fabs(x);
  if (abs < 0x1p-28) return x;
  double z = 1;
  if (abs < 22) {
    if (abs >= 1) z = 1 - 2 / (expm1(2 * abs) + 2);
    else { const double t = expm1(-2 * abs); z = -t / (t + 2); }
  }
  return x < 0 ? -z : z;
}

/** Hasta un octavo de vuelta (π/4): es lo que pide un filtro con el corte por debajo de un cuarto de la frecuencia de muestreo */
static inline double tan(double x) {
  constexpr double T[] = {3.33333333333334091986e-01, 1.33333333333201242699e-01, 5.39682539762260521377e-02, 2.18694882948595424599e-02,
    8.86323982359930005737e-03, 3.59207910759131235356e-03, 1.45620945432529025516e-03, 5.88041240820264096874e-04, 2.46463134818469906812e-04,
    7.81794442939557092300e-05, 7.14072491382608190305e-05, -1.85586374855275456654e-05, 2.59073051863633712884e-05};
  if (!(fabs(x) <= 0.78539816339744828)) return ::tan(x);   // más allá, la de C, que puede dar otra última cifra
  if (fabs(x) < 0x1p-28) return x;
  const bool cerca = (alta(x) & 0x7fffffff) >= 0x3fe59428, menos = x < 0;   // de π/4
  if (cerca) x = (7.85398163397448278999e-01 - fabs(x)) + 3.06161699786838301793e-17;
  const double z = x * x, w = z * z, s = z * x;
  double r = T[1] + w * (T[3] + w * (T[5] + w * (T[7] + w * (T[9] + w * T[11]))));
  const double v = z * (T[2] + w * (T[4] + w * (T[6] + w * (T[8] + w * (T[10] + w * T[12])))));
  r = z * (s * (r + v));
  r += T[0] * s;
  const double y = x + r;
  if (!cerca) return y;
  return (menos ? -1 : 1) * (1 - 2 * (x - (y * y / (y + 1) - r)));
}

/** La tangente hiperbólica de los worklets: de una tabla que comparten todos, y entre punto y punto, una cúbica */
constexpr int TANH_PUNTOS = 64, TANH_HASTA = 10, TANH_CUANTOS = TANH_PUNTOS * TANH_HASTA + 4;
/** Se llena la primera vez: se pide en `montar`, fuera del hilo del sonido */
static inline const double* tablaDeTanh() {
  static double t[TANH_CUANTOS];
  if (t[TANH_CUANTOS - 1] == 0) for (int i = 0; i < TANH_CUANTOS; i++) t[i] = tanh((i - 1) / (double)TANH_PUNTOS);
  return t;
}
static inline double tanhDeTabla(const double* T, double x) {
  const double a = x < 0 ? -x : x;
  if (!(a < TANH_HASTA)) return x > 0 ? 1 : (x < 0 ? -1 : x);
  const double p = a * TANH_PUNTOS + 1;
  const int k = (int)p;
  const double t = p - k, u = t - 1, v = t - 2;
  const double y = u * v * ((t + 1) * T[k] / 2 - t * T[k - 1] / 6) + t * (t + 1) * (u * T[k + 2] / 6 - v * T[k + 1] / 2);
  return x < 0 ? -y : y;
}

} }  // namespace grafo::mates
