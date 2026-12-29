// Una cadena entera en un solo motor: los osciladores y los filtros de motor.cpp, más el ruido, el canal de salida y los cables con sus ganancias.
// El ruido y el canal son los de sus worklets, con los mandos quietos: aquí no se mueven, ni hay control por tensión en el canal.
#include "motor.cpp"

namespace cadena {
constexpr double V_UNIDAD = 4;
static inline double paso(double tau, double fs) { return 1 - ::exp(-1 / (tau * fs)); }
static inline double limpio(double x) { return ::fabs(x) > 1e-20 && __builtin_isfinite(x) ? x : 0; }

struct Tope {
  double techo, crudo, sale;
  inline double pasar(double x) {
    const double antes = crudo;
    double s = sale, y = x;
    if (x > techo || x < -techo || antes > techo || antes < -techo) {
      y = x > techo ? techo : (x < -techo ? -techo : x);
      const double pendiente = x - antes;
      for (double borde = -techo; borde <= techo; borde += 2 * techo) {
        const double falta = (x - borde) / pendiente;
        if (!(falta >= 0 && falta < 1)) continue;
        const double giro = (x > borde) == (borde > 0) ? -pendiente : pendiente, resto = 1 - falta;
        s += giro * falta * falta * falta / 6;
        y += giro * resto * resto * resto / 6;
      }
    }
    crudo = x; sale = y;
    return s;
  }
  void sanear() { if (!__builtin_isfinite(crudo) || !__builtin_isfinite(sale)) crudo = sale = 0; }
};

struct Tono {
  double G, gc, mando, A, B, su, s1, s2, posicion, j1, j2;
  void nuevo(double resistencia, double condensador, double m, double fs, double p) {
    G = 1 / resistencia; gc = 2 * condensador * fs; mando = m; j1 = j2 = 0;
    const double giro = (entre(p, -1, 1) + 1) / 2, gx = 1 / mayor(1, mando * giro), gy = 1 / mayor(1, mando * (1 - giro));
    A = 1 / (G + gx + gc); B = 1 / (2 * G + gy + gc);
    const double D = 1 / (gc + G - gc * gc * A - G * G * B);
    su = D * G * (gc * A + G * B); s1 = D * (gc * A - 1); s2 = D * G * B; posicion = p;
  }
  inline double pasar(double u) {
    const double S = su * u + s1 * j1 + s2 * j2, X = A * (G * u + j1 + gc * S), Y = B * (G * u + j2 + G * S);
    j1 = 2 * gc * (X - S) - j1; j2 = 2 * gc * Y - j2;
    return S;
  }
  double entrada() const { const double R = 1 / G, x = R + mando * (posicion + 1) / 2, y = R + mando * (1 - posicion) / 2; return x * y / (x + y); }
};

/** n: colour.{resistencia, condensador, mando}, salida.{tope, ganancia}, acoplos.{c3, c4, c7}, agc.{carga, descarga, arranque, nivel}, y los mandos colour y level. */
struct Ruido {
  int32_t x; Tono tono; Tope tope; double aC3, aC4, aC7, aCarga, aDescarga, nivel, ganancia, level, c2, c3, c4, c7;
  void nuevo(const double* n, double fs) {
    x = (int32_t)(azar() * 0x7fffffff) | 1;
    tono.nuevo(n[0], n[1], n[2], fs, n[12]); tope = { n[3], 0, 0 }; ganancia = n[4];
    aC3 = paso(n[5], fs); aC4 = paso(n[6] * tono.entrada(), fs); aC7 = paso(n[7], fs); aCarga = paso(n[8], fs); aDescarga = paso(n[9], fs);
    c2 = n[10]; nivel = n[11]; level = n[13]; c3 = c4 = c7 = 0;
  }
  void bloque(float* sale, int n) {
    for (int i = 0; i < n; i++) {
      double q3 = 0;
      uint32_t u = (uint32_t)x;
      for (int k = 0; k < 3; k++) { u ^= u << 13; u ^= u >> 17; u ^= u << 5; q3 += (int32_t)u; }
      x = (int32_t)u; q3 /= 2147483648.0;
      c3 += aC3 * (q3 - c3);
      const double a1 = q3 - c3;
      c4 += aC4 * (a1 - c4);
      const double crudo = tono.pasar(a1 - c4);
      c2 += crudo > c2 ? aCarga * (crudo - c2) : -aDescarga * c2;
      const double cursor = crudo * nivel / c2 * level;
      c7 += aC7 * (cursor - c7);
      sale[i] = (float)(tope.pasar((cursor - c7) * ganancia) / V_UNIDAD);
    }
  }
};

/** n: vca.{ganancia, dbPorVoltio}, topes.{ic5, ic6}, filtro.{resistencia, condensador, mando}, salida.{c10, c14, carga}, pan.{rama, mando, realimentacion}, y los mandos fader, filtro y pan. */
struct Canal {
  double g, aSalida, aC10, aC14, c10, c14, izq, der; Tope ic5, ic6; Tono tono;
  static double lado(const double* n, double giro) { const double r = n[11] * giro, p = r * n[10] / (r + n[10]); return n[12] * p / ((n[10] + p) * n[10]); }
  void nuevo(const double* n, double fs) {
    g = n[0] * ::exp(n[1] * M_LN10 / 20 * n[13]); ic5 = { n[2], 0, 0 }; ic6 = { n[3], 0, 0 }; aSalida = 1 / n[3];
    tono.nuevo(n[4], n[5], n[6], fs, n[14]);
    aC10 = paso(n[7] * tono.entrada(), fs); aC14 = paso(n[8] * n[9], fs); c10 = c14 = 0;
    izq = lado(n, (1 - n[15]) / 2); der = lado(n, (1 + n[15]) / 2);
  }
  void bloque(const float* entra, float* vuelta, float* salida, float* i_, float* d_, int n) {
    for (int i = 0; i < n; i++) {
      const double v5 = ic5.pasar(entra[i] * V_UNIDAD * g);
      vuelta[i] = (float)(v5 / V_UNIDAD);
      c10 += aC10 * (v5 - c10);
      const double v6 = ic6.pasar(2 * tono.pasar(v5 - c10));
      c14 += aC14 * (v6 - c14);
      const double s = (v6 - c14) * aSalida;
      salida[i] = (float)s; i_[i] = (float)(s * izq); d_[i] = (float)(s * der);
    }
    c10 = limpio(c10); c14 = limpio(c14); ic5.sanear(); ic6.sanear(); tono.j1 = limpio(tono.j1); tono.j2 = limpio(tono.j2);
  }
};

enum { CABLE, LLENAR, OSCILADOR, RUIDO, FILTRO, CANAL };
struct Orden { int que; void* m; float* p[5]; int n; float g; uint64_t dado0, dado1; };
static Orden ordenes[128];
static int cuantas = 0;
}

SALE void* ruido_nuevo(const double* n, double fs) { auto* r = (cadena::Ruido*)reservar(sizeof(cadena::Ruido)); r->nuevo(n, fs); return r; }
SALE void* canal_nuevo(const double* n, double fs) { auto* c = (cadena::Canal*)reservar(sizeof(cadena::Canal)); c->nuevo(n, fs); return c; }
/** Apunta lo siguiente que hay que hacer en cada bloque. Cada módulo guarda sus dados, los que haya en ese momento. */
SALE void orden(int que, void* m, float* a, float* b, float* c, float* d, float* e, int n, float g) {
  cadena::ordenes[cadena::cuantas++] = { que, m, { a, b, c, d, e }, n, g, azar0, azar1 };
}
SALE void cadena_bloque() {
  using namespace cadena;
  static float t[MUESTRAS];
  for (int k = 0; k < cuantas; k++) {
    Orden& o = ordenes[k];
    float* const* p = o.p;
    if (o.que == CABLE) {                    // n ganancias seguidas, y se suma a lo que ya hay
      for (int i = 0; i < MUESTRAS; i++) t[i] = p[0][i] * o.g;
      for (int v = 1; v < o.n; v++) for (int i = 0; i < MUESTRAS; i++) t[i] *= o.g;
      for (int i = 0; i < MUESTRAS; i++) p[1][i] += t[i];
      continue;
    }
    if (o.que == LLENAR) { for (int i = 0; i < MUESTRAS; i++) p[0][i] = o.g; continue; }
    azar0 = o.dado0; azar1 = o.dado1;
    if (o.que == OSCILADOR) oscilador_bloque((Oscilador*)o.m, nullptr, (const Parametros*)p[0], p[1], p[2], MUESTRAS);
    else if (o.que == RUIDO) ((Ruido*)o.m)->bloque(p[0], MUESTRAS);
    else if (o.que == FILTRO) filtro_bloque((Filtro*)o.m, p[0], p[1], MUESTRAS, o.g, p[2], 1, p[3], MUESTRAS);
    else ((Canal*)o.m)->bloque(p[0], p[1], p[2], p[3], p[4], MUESTRAS);
    o.dado0 = azar0; o.dado1 = azar1;
  }
}
