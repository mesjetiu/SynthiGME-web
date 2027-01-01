// El generador de tensión aleatoria: lo de randomCV.worklet.js. Qué pieza del circuito es cada cosa, allí.
// Lo que cambia: el pulso de Key empieza y acaba donde toca, no en la muestra entera (allí duraba 17 muestras a 48.000 y 16 a 44.100, y se
// quedaba en 9,2 V); y dormido las tensiones se quedan donde están, en vez de cortar a 0. Las muestras rotas de los mandos ya las para el parámetro.
#pragma once
#include "azar.h"
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct TensionAleatoria : Modulo {
  enum { DORMIR, PARAR };
  enum { MEAN, VARIANCE, VOLTAGE1, VOLTAGE2, KEY };
  static constexpr double V_UNIDAD = 4;

  /** La salida de subida limitada: C9 o C10, que suben por R45 y R44 desde +12 V y bajan por R44 hacia −12 */
  struct Resbala {
    double v = 0;
    double pasar(double meta, double vcc, double sube, double baja) {
      if (v < meta) { v += (vcc - v) * sube; if (v > meta) v = meta; }
      else if (v > meta) { v -= (vcc + v) * baja; if (v < meta) v = meta; }
      return v;
    }
  };

  double maximo, minimo, centro, porMean, porVariance, vt;   // el reloj
  double maxima, vcc, sube, baja;                            // V1 y V2
  double dura, tau, alto, falta, cae, corriente, fija, r;    // Key; `dura` y `tau`, en muestras, y `cae`, lo que queda de la falta tras cada una
  double fase = 0, azarRitmo = 0, v1 = 0, v2 = 0;            // la carga de C4, de 0 a 1, y las tres rampas paradas
  double edad = -1, queda = 0;                               // las muestras que lleva el pulso, o −1, y lo que le falta para llegar arriba
  double giro = NAN, descansa = 0;                           // el mando de Key y lo que da entre pulsos
  Azar azar;
  Resbala uno, dos;
  bool dormido = false, parado = false;

  bool montar(Taller& g, const Campos& o) {
    maximo = o.num("circuito.reloj.maximo"); minimo = o.num("circuito.reloj.minimo"); centro = o.num("circuito.reloj.centro");
    porMean = o.num("circuito.reloj.porMean"); porVariance = o.num("circuito.reloj.porVariance"); vt = o.num("circuito.reloj.vt");
    const auto paso = [&](const char* t) { return 1 - mates::exp(-1 / (o.num(t) * g.fs)); };
    maxima = o.num("circuito.tensiones.maxima"); vcc = o.num("circuito.tensiones.vcc"); sube = paso("circuito.tensiones.tauSube"); baja = paso("circuito.tensiones.tauBaja");
    dura = o.num("circuito.key.dura") * g.fs; tau = o.num("circuito.key.tau") * g.fs; alto = o.num("circuito.key.alto"); falta = o.num("circuito.key.falta");
    cae = mates::exp(-1 / tau);
    corriente = o.num("circuito.key.reposo.corriente"); fija = o.num("circuito.key.reposo.fija"); r = o.num("circuito.key.reposo.r");
    azar.sembrar(o.num("azar"));
    sortear();
    return true;
  }
  void sortear() { azarRitmo = 2 * azar.tirar() - 1; v1 = 2 * azar.tirar() - 1; v2 = 2 * azar.tirar() - 1; }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == DORMIR) { dormido = m.x[0]; if (dormido) edad = -1; } else if (m.que == PARAR) parado = true;
  }

  /** Lo que se carga C4 en una muestra: el par reparte la corriente en exponencial, y Variance se suma antes */
  double ritmo() const {
    const double v = centro + porMean * param[MEAN].v[0] + porVariance * param[VARIANCE].v[0] * azarRitmo;
    return fmax(minimo, maximo / (1 + mates::exp(-v / vt)));
  }
  /** La pata 26 en reposo, por el mando: la de 27K a −12 V contra el cursor y la entrada de IC1 */
  void girar(double a) { if (a != giro) { giro = a; descansa = a * corriente / (fija + (1 - a) / (2 * r)); } }
  /** Una muestra con pulso, o con un trozo, que acaba a las `hasta` muestras de empezar él: la media de lo que hay en ella */
  double pulsar(double hasta, double luego) {
    const bool acaba = hasta >= dura;
    if (acaba) { hasta = dura; luego = falta * mates::exp(-dura / tau); }
    const double de = edad, trozo = hasta - de, v = alto * trozo - tau * (queda - luego);
    edad = acaba ? -1 : hasta; queda = luego;
    return giro * v + descansa * (1 - trozo);
  }

  void tocar(const Reloj& reloj) override {
    if (parado) return;
    float *a = sale[0].c[0], *b = sale[1].c[0], *c = sale[2].c[0];
    const float* key = param[KEY].v;
    if (dormido) {   // nadie escucha: todo se queda quieto, y Key, en su descanso
      girar(key[0]);
      const float x = (float)(uno.v / V_UNIDAD), y = (float)(dos.v / V_UNIDAD), z = (float)(descansa / V_UNIDAD);
      for (int i = 0; i < N; i++) { a[i] = x; b[i] = y; c[i] = z; }
      return;
    }
    const double nivel1 = param[VOLTAGE1].v[0] * maxima, nivel2 = param[VOLTAGE2].v[0] * maxima;
    double avance = ritmo() / reloj.fs, meta1 = v1 * nivel1, meta2 = v2 * nivel2;
    for (int i = 0; i < N; i++) {
      girar(key[i]);
      double pata = descansa;
      fase += avance;
      if (fase >= 1) {
        fase -= 1;
        const double hace = fmin(1, fase / avance);   // ha disparado entre esta muestra y la anterior
        sortear();
        meta1 = v1 * nivel1; meta2 = v2 * nivel2; avance = ritmo() / reloj.fs;
        edad = 0; queda = falta;
        pata = pulsar(hace, falta * mates::exp(-hace / tau));
      } else if (edad >= 0) pata = pulsar(edad + 1, queda * cae);
      a[i] = (float)(uno.pasar(meta1, vcc, sube, baja) / V_UNIDAD);
      b[i] = (float)(dos.pasar(meta2, vcc, sube, baja) / V_UNIDAD);
      c[i] = (float)(pata / V_UNIDAD);
    }
  }
};
static const Ficha::Param TENSION_ALEATORIA_PARAMS[] = {{"mean", 0, -12, 12, true}, {"variance", 0, 0, 1, true}, {"voltage1", 0, 0, 1, true}, {"voltage2", 0, 0, 1, true}, {"key", 0, -1, 1, false}};
static const Ficha TENSION_ALEATORIA = {"random-cv", TENSION_ALEATORIA_PARAMS, 5, nullptr, 0, nacer<TensionAleatoria>, TensionAleatoria::entender};

}  // namespace grafo
