// El eco: lo de echoADL.worklet.js. Qué pieza del circuito es cada cosa, allí y en module_research/echo/NOTAS.md.
// Lo que cambia: los filtros caen en los agudos lo que dice el plano (allí, a 10.000 Hz el eco caía 9 dB de más, y la directa 1); la línea
// lee y suelta entre muestra y muestra con más tino, y no deja silbidos suyos; IC1 también topa; al dormir y despertar se abre y se cierra
// en un bloque, y dormido los mandos se dejan donde se pongan; y una muestra rota se toma por silencio.
#pragma once
#include "azar.h"
#include "circuito.h"
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Eco : Modulo {
  enum { DORMIR, PARAR, RETARDO, MEZCLA, VUELTA };   // los tres mandos, en este orden
  static constexpr double V_UNIDAD = 4, PIZCA = 1e-18;   // la pizca: sin ella, en silencio los condensadores bajan a números que cuestan mucho

  // --- Los filtros: los polos del circuito, y los ceros donde la respuesta da la del plano (Vicanek, «Matched Second Order Digital Filters»)
  static double cuadrado(double x) { return x * x; }
  static double seno2(double hz, double fs) { return cuadrado(::sin(M_PI * hz / fs)); }
  /** |H|² de un polo y de un par, en el circuito */
  static double polo(double hz, double fc) { return 1 / (1 + cuadrado(hz / fc)); }
  static double par(double hz, double f0, double q) { return 1 / (cuadrado(1 - cuadrado(hz / f0)) + cuadrado(hz / f0 / q)); }

  /** Un polo que quita agudos: clava la continua y los 16.000 Hz */
  struct Uno {
    double b0 = 0, b1 = 0, p = 0, x1 = 0, y1 = 0;
    void poner(double fc, double fs) {
      p = mates::exp(-2 * M_PI * fc / fs);
      const double s = seno2(16000, fs), A0 = cuadrado(1 - p), A1 = cuadrado(1 + p);
      const double B1 = fmax(0, (polo(16000, fc) * (A0 * (1 - s) + A1 * s) - A0 * (1 - s)) / s);
      b0 = (1 - p + sqrt(B1)) / 2; b1 = 1 - p - b0;
    }
    double pasar(double x) { y1 = b0 * x + b1 * x1 + p * y1; x1 = x; return y1; }
    void vaciar() { x1 = y1 = 0; }
  };
  /** IC3 e IC4, tres polos: clava la continua, el pico y los 9.000 Hz. `devuelve`: cuántos redondeos de la línea deshace */
  struct Tres {
    double k = 0, p = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, y = 0, z1 = 0, z2 = 0;
    void poner(double real, double f0, double q, int devuelve, double fs) {
      p = mates::exp(-2 * M_PI * real / fs); k = 1 - p;
      const double w = 2 * M_PI * f0 / fs, e = mates::exp(-w / (2 * q));
      a1 = -2 * e * ::cos(w * sqrt(fmax(0, 1 - 1 / (4 * q * q)))); a2 = e * e;
      const double A[3] = {cuadrado(1 + a1 + a2), cuadrado(1 - a1 + a2), -4 * a2};
      const double hz[2] = {f0, 9000}; double s[2], t[2], R[2];
      for (int i = 0; i < 2; i++) {
        s[i] = seno2(hz[i], fs); t[i] = 4 * s[i] * (1 - s[i]);
        const double x = M_PI * hz[i] / fs, redondea = cuadrado(::sin(x) / x);   // |H|² de una vez
        double meta = polo(hz[i], real) * par(hz[i], f0, q) * (cuadrado(1 - p) * (1 - s[i]) + cuadrado(1 + p) * s[i]) / (k * k);
        for (int n = 0; n < devuelve; n++) meta /= redondea;
        R[i] = meta * (A[0] * (1 - s[i]) + A[1] * s[i] + A[2] * t[i]) - A[0] * (1 - s[i]);
      }
      const double D = s[0] * t[1] - t[0] * s[1], B1 = fmax(0, (R[0] * t[1] - R[1] * t[0]) / D), B2 = (s[0] * R[1] - s[1] * R[0]) / D;
      const double W = (sqrt(A[0]) + sqrt(B1)) / 2;
      b0 = (W + sqrt(fmax(0, W * W + B2))) / 2; b1 = (sqrt(A[0]) - sqrt(B1)) / 2; b2 = -B2 / (4 * b0);
    }
    double pasar(double x) {
      y = k * x + p * y;
      const double s = b0 * y + z1;
      z1 = b1 * y - a1 * s + z2; z2 = b2 * y - a2 * s;
      return s;
    }
    void vaciar() { y = z1 = z2 = 0; }
  };
  /** Un condensador en serie: quita lo que tarda en cargarse */
  struct Acoplo {
    double g = 0, carga = 0;
    void poner(double fc, double fs) { const double k = mates::tan(M_PI * fc / fs); g = k / (1 + k); }
    double pasar(double x) { const double v = (x - carga) * g, grave = v + carga; carga = grave + v; return x - grave; }
  };

  // --- El circuito
  double fs, celdas, lento, tramo, alimenta, diodo, tope10, potDelay, entraG, vueltaG, recorte, ruido;
  double otaEntra, otaCarga, otaVuelve, otaOhm, otaDiodo, dosVt, potMix, controlMix, ic5Min, ic5Max, sumaG, saleG, logBase, topeIc1;
  Uno ic2, ic7; Tres ic3, ic4; Acoplo c4, c8, c14, c24; Tope clip7, clip11;
  const double* tanhes = nullptr;
  Azar azar;

  // La línea: los cubos, y lo que hace falta para leer entre muestras
  float* cubos = nullptr; int largo = 0, va = 0;
  double fase = 0, guarda = 0, media = 0, u1 = 0, u2 = 0, u3 = 0;

  double mando[3] = {5, 0, 0}, suave[3] = {5, 0, 0}, paso = 1, pasoRapido = 1; int rapidos = 0;   // `rapidos`: muestras que le quedan al fundido corto
  double vistoMix = NAN, vistoCV = NAN, vistaVuelta = NAN, corriente = 0, cursor = 0, eco = 0, ota = 0, abre = 1;
  bool dormido = false, parado = false;

  bool montar(Taller& g, const Campos& o) {
    fs = g.fs;
    celdas = o.num("bbdStages", 4096); lento = o.num("vcoMinHz", 3589); tramo = o.num("vcoSpanHz", 80749); alimenta = o.num("vcoSupplyV", 12);
    diodo = o.num("clockDiodeDropV", 0.6); tope10 = o.num("clockOpampSwingV", 11); potDelay = o.num("delayPotV", 12);
    entraG = o.num("inputGain", 0.27) * V_UNIDAD; vueltaG = o.num("feedbackMaxGain", 100.0 / 82);
    recorte = o.num("bbdClipV", 2.5); ruido = o.num("bbdNoiseV", 2e-4);
    otaEntra = o.num("otaInputDivider", 1.0 / 34); otaCarga = o.num("otaLoadOhm", 50200); otaVuelve = o.num("otaFeedbackDivider", 1.0 / 101);
    otaOhm = o.num("otaAbcOhm", 820000); otaDiodo = o.num("otaAbcOffsetV", 11.4); dosVt = 2 * o.num("thermalVoltage", 0.02585);
    potMix = o.num("mixPotV", 12); controlMix = o.num("mixCVGain", 3.3) * V_UNIDAD; ic5Min = o.num("mixOpampMinV", -11.9); ic5Max = o.num("mixOpampMaxV", 10.5);
    sumaG = o.num("outputMixGain", 3.3); saleG = o.num("outputGain", 11); logBase = o.num("potLogBase", 100);
    clip7.techo = clip11.techo = topeIc1 = o.num("opampClipV", 10.5);
    const double real = o.num("filterRealPoleHz", 3334), f0 = o.num("filterPairHz", 4900), q = o.num("filterPairQ", 1.633);
    ic2.poner(o.num("ic2PoleHz", 15915), fs); ic7.poner(o.num("ic7PoleHz", 4823), fs);
    ic3.poner(real, f0, q, 0, fs); ic4.poner(real, f0, q, 2, fs);
    c4.poner(o.num("feedbackCouplingHz", 19.4), fs); c8.poner(o.num("bbdCouplingHz", 15.9), fs);
    c14.poner(o.num("wetCouplingHz", 15.9), fs); c24.poner(o.num("outputCouplingHz", 4.1), fs);
    azar.sembrar(o.num("azar"));
    tanhes = mates::tablaDeTanh();
    const double ms = o.num("knobSmoothingMs");
    paso = ms > 0 ? 1 - mates::exp(-1 / (ms / 1000 * fs)) : 1;
    pasoRapido = fmax(paso, 1 - mates::exp(-1 / (0.0012 * fs)));
    mover(0, o.num("initialDelay", 5)); mover(1, o.num("initialMix")); mover(2, o.num("initialFeedback"));
    memcpy(suave, mando, sizeof suave);
    if (!(lento > 0 && celdas >= 4 && celdas < 1e6)) return false;
    largo = (int)floor(celdas / 2 + 0.5);
    return (cubos = (float*)g.para(this, largo * sizeof(float))) ? vaciar(), true : false;
  }
  void mover(int cual, double v) { if (isfinite(v)) mando[cual] = v < 0 ? 0 : (v > 10 ? 10 : v); }
  void vaciar() {
    memset(cubos, 0, largo * sizeof(float));
    ic2.vaciar(); ic7.vaciar(); ic3.vaciar(); ic4.vaciar();
    c4.carga = c8.carga = c14.carga = c24.carga = 0;
    clip7.crudo = clip7.sale = clip11.crudo = clip11.sale = 0;
    guarda = media = u1 = u2 = u3 = eco = ota = 0;
  }

  static bool entender(const Campos& c, Mensaje& m) {
    static const char* const MANDOS[] = {"setDelay", "setMix", "setFeedback"};
    for (int i = 0; i < 3; i++) if (c.es("type", MANDOS[i])) {
      const Campo* v = c.dame("value");
      m.que = RETARDO + i; m.x[0] = v && !v->texto ? v->num : NAN;
      m.x[1] = c.es("deGolpe", "momento") ? 2 : c.num("deGolpe");   // 1, cargando un patch; 2, con el sonido puesto
      return true;
    }
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == DORMIR) dormido = m.x[0];
    else if (m.que == PARAR) parado = true;
    else if (isfinite(m.x[0])) {
      const int cual = m.que - RETARDO;
      mover(cual, m.x[0]);
      if (m.x[1] == 2) rapidos = (int)(0.01 * fs + 0.5);
      else if (m.x[1]) suave[cual] = mando[cual];
    }
  }

  static double sano(float x) { return x == x ? x : 0; }   // un infinito ya lo para cada tope
  static double entre(double x, double min, double max) { return x < min ? min : (x > max ? max : x); }
  double logaritmico(double d) const { return (mates::exp(d / 10 * mates::log(logBase)) - 1) / (logBase - 1); }
  double aplasta(double x) const { return mates::tanhDeTabla(tanhes, x); }

  /** Una muestra de la línea: en cada ciclo del reloj entra lo que hay en ese instante y sale lo de hace 2048 ciclos */
  double linea(double u, double ciclos) {
    // Lo que entra, por la cúbica que pasa por las cuatro últimas muestras; el instante, entre las dos de en medio
    const double c1 = u1 - u3 / 3 - u2 / 2 - u / 6, c2 = (u3 + u1) / 2 - u2, c3 = (u - u3) / 6 + (u2 - u1) / 2, c0 = u2;
    double t0 = 0, antes = 0, luego = 0;
    for (;;) {
      const double t = t0 + (1 - fase) / ciclos;
      if (!(t <= 1)) break;
      const double lado = guarda * (t - t0), centro = (t + t0) / 2;
      antes += lado * (1 - centro); luego += lado * centro;
      guarda = cubos[va];
      cubos[va] = (float)(c0 + t * (c1 + t * (c2 + t * c3)));
      if (++va == largo) va = 0;
      t0 = t; fase = 0;
    }
    const double lado = guarda * (1 - t0), centro = (1 + t0) / 2;
    antes += lado * (1 - centro); luego += lado * centro;
    fase += ciclos * (1 - t0);
    u3 = u2; u2 = u1; u1 = u;
    const double y = media + antes;   // un triángulo de dos muestras: lo que retiene la línea, sin los dientes de la escalera
    media = luego;
    return y;
  }
  /** IC6, el 3080: con R22 devolviéndole lo que da */
  double mezcla(double e) {
    if (corriente <= 0) return ota = 0;
    const double entra = e * otaEntra / dosVt, vuelve = otaVuelve / dosVt, escala = otaCarga * corriente;
    double v = ota;
    for (int k = 0; k < 3; k++) v = escala * aplasta(entra - v * vuelve);
    return ota = v;
  }

  void tocar(const Reloj&) override {
    if (parado) return;
    if (dormido && abre == 0) { memcpy(suave, mando, sizeof suave); return; }
    const float* x = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    const float *cvRetardo = param[0].v, *cvMezcla = param[1].v, *nivel = param[2].v;
    float* s = sale[0].c[0];
    const double k = rapidos > 0 ? pasoRapido : paso, gira = dormido ? -1.0 / N : 1.0 / N;
    if (rapidos > 0) rapidos -= N;
    for (int i = 0; i < N; i++) {
      for (int j = 0; j < 3; j++) suave[j] += k * (mando[j] - suave[j]);
      // IC1: tierra virtual con R1, invierte
      const double v1 = PIZCA - entre(x ? sano(x[i]) * entraG : 0, -topeIc1, topeIc1);
      // IC2: la entrada y lo que vuelve (RV4, C4, R4), e invierte. IC3, C8 y el recorte de la línea
      if (suave[2] != vistaVuelta) { vistaVuelta = suave[2]; cursor = logaritmico(vistaVuelta) * vueltaG; }
      const double v3 = c8.pasar(ic3.pasar(ic2.pasar(-(v1 + c4.pasar(eco * cursor)))));
      const double u = recorte * aplasta(v3 / recorte) + (azar.tirar() * 2 - 1) * ruido + PIZCA;
      // IC10, D3 y el 4046: el reloj. Detrás de la línea, IC4
      const double ic10 = entre(potDelay * (1 - suave[0] / 10) - sano(cvRetardo[i]) * V_UNIDAD, -tope10, tope10);
      const double hz = lento + tramo * entre(ic10 - diodo, 0, alimenta) / alimenta;
      eco = ic4.pasar(linea(u, hz / fs));
      // IC5, IC6 y la suma de IC7
      const double cv = sano(cvMezcla[i]);
      if (suave[1] != vistoMix || cv != vistoCV) {
        vistoMix = suave[1]; vistoCV = cv;
        corriente = fmax(0, entre(-(potMix - 2 * potMix * logaritmico(vistoMix) + controlMix * cv), ic5Min, ic5Max) + otaDiodo) / otaOhm;
      }
      const double v7 = clip7.pasar(ic7.pasar(-sumaG * (v1 + c14.pasar(mezcla(eco)))));
      // El mando de nivel, C24 e IC11
      const double y = clip11.pasar(c24.pasar(v7 * sano(nivel[i])) * saleG) / V_UNIDAD;
      if (abre != 1 || dormido) abre = entre(abre + gira, 0, 1);
      s[i] = (float)(y * abre);
    }
    if (dormido) { abre = 0; vaciar(); }
  }
};
static const Ficha::Param ECO_PARAMS[] = {{"delayCV", 0, -10, 10, false}, {"mixCV", 0, -10, 10, false}, {"level", 0, 0, 1, false}};
static const Ficha ECO = {"echo-adl", ECO_PARAMS, 3, nullptr, 0, nacer<Eco>, Eco::entender};

}  // namespace grafo
