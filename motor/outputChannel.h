// Un canal de salida: outputChannel.worklet.js, cuenta por cuenta. Los planos y qué pieza del circuito es cada cosa, allí.
#pragma once
#include "ficha.h"
#include "mates.h"
#include "noiseGenerator.h"   // el operacional que topa y la red del filtro son los mismos que los suyos

namespace grafo {

struct CanalDeSalida : Modulo {
  enum { MEDIR, PARAR, PREGUNTAR };
  enum { MEDIDA, QUIETO };
  enum { FADER, FILTRO, ABIERTO, PAN };
  static constexpr double V_UNIDAD = 4;

  /** Lo que ya no se oye, a cero, y lo que no es un número, también */
  static double limpio(double x) { return fabs(x) > 1e-20 && isfinite(x) ? x : 0; }
  struct Tope : Ruido::Tope { void sanear() { if (!isfinite(crudo) || !isfinite(sale)) crudo = sale = 0; } };
  struct Filtro : Ruido::Colour { void sanear() { j1 = limpio(j1); j2 = limpio(j2); } };

  double fs, min, max, ganancia, k, aControl, faradiosC10, aC10, aC14, aSalida, rama, mandoPan, realimentacion, umbral, aFijador;
  double control = NAN, fader = NAN, abierto = NAN, pan = NAN;   // NAN: por estrenar
  double c10 = 0, c14 = 0, izq = 0, der = 0;
  Tope ic5, ic6; Filtro filtro;
  bool mide = false, parado = false;
  int cadaCuanto, cuantas = 0, enSilencio = 0;                    // en muestras
  double fijador = 0, sumaSenal = 0, suma = 0, suma2 = 0, pico = 0, turno = 0;

  double paso(double tau) const { return 1 - mates::exp(-1 / (tau * fs)); }
  bool montar(Taller& g, const Campos& o) {
    fs = g.fs;
    min = o.num("vca.min"); max = o.num("vca.max"); ganancia = o.num("vca.ganancia");
    k = o.num("vca.dbPorVoltio") * M_LN10 / 20;
    aControl = paso(o.num("vca.tauControl"));
    ic5.techo = o.num("topes.ic5"); ic6.techo = o.num("topes.ic6"); aSalida = 1 / ic6.techo;
    filtro.G = 1 / o.num("filtro.resistencia");
    filtro.gc = 2 * o.num("filtro.condensador") * fs;
    filtro.mando = o.num("filtro.mando");
    faradiosC10 = o.num("salida.c10");
    aC14 = paso(o.num("salida.c14") * o.num("salida.carga"));
    ponerFiltro(0);
    rama = o.num("pan.rama"); mandoPan = o.num("pan.mando"); realimentacion = o.num("pan.realimentacion");
    cadaCuanto = (int)floor(fs * o.num("medidor.cada") + 0.5);
    aFijador = paso(o.num("medidor.c1") * o.num("medidor.carga"));
    umbral = o.num("medidor.diodo") / V_UNIDAD;
    return true;
  }
  void ponerFiltro(double p) { filtro.poner(p); aC10 = paso(faradiosC10 * filtro.entrada()); }
  /** Ganancia de cada lado del panorama */
  double lado(double giro) const {
    const double r = mandoPan * giro, p = r * rama / (r + rama);
    return realimentacion * p / ((rama + p) * rama);
  }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "enableMeter")) { m.que = MEDIR; return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    if (c.es("type", "avisaQuieto")) { m.que = PREGUNTAR; m.x[0] = c.num("turno"); return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    switch (m.que) {
      case MEDIR: mide = true; break;
      case PARAR: parado = true; break;
      case PREGUNTAR: turno = m.x[0]; enSilencio = 0; break;
    }
  }

  void vaciarMedida() { cuantas = 0; sumaSenal = suma = suma2 = pico = 0; }
  /** El medidor, sobre lo que vuelve a la matriz; sin bloque, dormido */
  void medir(const float* bloque) {
    if (!mide) return;
    if (bloque) {
      const double a = aFijador;
      double fijador = this->fijador, sumaSenal = this->sumaSenal, suma = this->suma, suma2 = this->suma2, pico = this->pico;
      for (int i = 0; i < N; i++) {
        const double s = bloque[i];
        suma += s;
        suma2 += s * s;
        const double abs = s < 0 ? -s : s;
        if (abs > pico) pico = abs;
        if (s + fijador < -umbral) fijador = -umbral - s;
        const double v = s + fijador;
        fijador -= a * v;
        sumaSenal += v;
      }
      this->fijador = limpio(fijador); this->sumaSenal = sumaSenal; this->suma = suma; this->suma2 = suma2; this->pico = pico;
    } else fijador = 0;
    cuantas += N;
    if (cuantas < cadaCuanto) return;
    if (!isfinite(suma2 + sumaSenal)) { vaciarMedida(); return; }   // una medida rota no se cuenta
    const double signal = sumaSenal / cuantas;
    avisar(MEDIDA, pico, sqrt(suma2 / cuantas), signal > 0 ? signal : 0, suma / cuantas);
    vaciarMedida();
  }

  void tocar(const Reloj&) override {
    if (parado) return;
    const float* entrada = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    const float* cv = entra[1].unida() ? entra[1].ve->c[0] : nullptr;
    if (!entrada && fabs(c10) + fabs(c14) < 1e-6) {   // dormido y ya vaciado
      control = fader = NAN;
      medir(nullptr);
      if (turno && (enSilencio += N) >= 2 * cadaCuanto) { avisar(QUIETO, turno); turno = 0; }
      return;
    }
    enSilencio = 0;
    float *vuelta = sale[0].c[0], *salida = sale[1].c[0], *aIzq = sale[2].c[0], *aDer = sale[3].c[0];

    const double vaFiltro = param[FILTRO].v[0], vaPan = param[PAN].v[0], vaFader = param[FADER].v[0], vaAbierto = param[ABIERTO].v[0];
    bool gira = fabs(vaFiltro - filtro.posicion) > 1e-5;
    if (gira && isnan(fader)) { ponerFiltro(vaFiltro); gira = false; }   // recién despierto: de golpe
    const double dFiltro = (vaFiltro - filtro.posicion) / N;
    double gI = izq, gD = der;
    if (vaPan != pan) {
      izq = lado((1 - vaPan) / 2); der = lado((1 + vaPan) / 2);
      if (isnan(pan)) { gI = izq; gD = der; }
      pan = vaPan;
    }
    const double dI = (izq - gI) / N, dD = (der - gD) / N;
    double abre = isnan(abierto) ? vaAbierto : abierto;
    abierto = vaAbierto;
    const double dAbierto = (abierto - abre) / N;

    // El control: fader y matriz se suman, y de ahí al chip
    double vFader = isnan(fader) ? vaFader : fader;
    const double dFader = (vaFader - vFader) / N;
    fader = vaFader;
    double control = this->control;
    if (isnan(control)) {
      control = vFader + (cv ? cv[0] * V_UNIDAD : 0);
      control = control > max ? max : (control < min ? min : control);
    }
    const bool quieto = !cv && dFader == 0 && fabs(control - vaFader) < 1e-6;
    const double aC10 = this->aC10;
    double g = ganancia * mates::exp(k * control), c10 = this->c10, c14 = this->c14;

    for (int i = 0; i < N; i++) {
      if (!quieto) {
        vFader += dFader;
        double v = vFader + (cv ? cv[i] * V_UNIDAD : 0);
        v = v > max ? max : (v < min ? min : v);
        control += aControl * (v - control);
        g = ganancia * mates::exp(k * control);
      }
      const double v5 = ic5.pasar(entrada ? entrada[i] * V_UNIDAD * g : 0);
      vuelta[i] = (float)(v5 / V_UNIDAD);

      c10 += aC10 * (v5 - c10);
      abre += dAbierto;
      if (gira) filtro.poner(i == N - 1 ? vaFiltro : filtro.posicion + dFiltro);
      const double v6 = ic6.pasar(2 * abre * filtro.pasar(v5 - c10));
      c14 += aC14 * (v6 - c14);
      const double s = (v6 - c14) * aSalida;
      salida[i] = (float)s;
      gI += dI;
      gD += dD;
      aIzq[i] = (float)(s * gI);
      aDer[i] = (float)(s * gD);
    }

    this->control = isfinite(control) ? control : NAN;
    this->c10 = limpio(c10); this->c14 = limpio(c14);
    ic5.sanear(); ic6.sanear(); filtro.sanear();
    if (gira) ponerFiltro(vaFiltro);
    medir(vuelta);
  }
};
static const Ficha::Param CANAL_DE_SALIDA_PARAMS[] = {{"fader", -12, -12, 0, true}, {"filtro", 0, -1, 1, true}, {"abierto", 1, 0, 1, true}, {"pan", 0, -1, 1, true}};
static const Ficha::Vuelta CANAL_DE_SALIDA_VUELTAS[] = {{"meter", {"peak", "rms", "signal", "dc"}}, {"quieto", {"turno"}}};
static const Ficha CANAL_DE_SALIDA = {"output-channel", CANAL_DE_SALIDA_PARAMS, 4, CANAL_DE_SALIDA_VUELTAS, 2, nacer<CanalDeSalida>, CanalDeSalida::entender};

}  // namespace grafo
