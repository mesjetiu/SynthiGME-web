// La reverberación de muelle: springReverb.worklet.js, cuenta por cuenta. El plano y qué pieza del circuito es cada cosa, allí.
#pragma once
#include "circuito.h"
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Reverberacion : Modulo {
  enum { DORMIR, PARAR };
  enum { MEZCLA, NIVEL };
  static constexpr double V_UNIDAD = 4;
  static constexpr double PIZCA = 1e-18;   // una continua que no se oye: sin ella, la cola baja hasta números que atascan el procesador
  static constexpr int MUELLES = 2;

  static double entre(double x, double min, double max) { return x < min ? min : (x > max ? max : x); }

  /** Paso bajo de Butterworth de 8 polos: a la ida y a la vuelta de los muelles */
  struct PasoBajo8 {
    struct { double b, a1, a2, z1, z2; } f[4];
    void poner(double hz, double fs) {
      static constexpr double Q[4] = {0.5097955791041592, 0.6013448869350453, 0.8999762231364156, 2.5629154477415055};   // 1 / (2·cos(π·(2n + 1) / 16))
      const double k = mates::tan(M_PI * hz / fs);
      for (int n = 0; n < 4; n++) {
        const double q = Q[n], norma = 1 / (1 + k / q + k * k);
        f[n] = {k * k * norma, 2 * (k * k - 1) * norma, (1 - k / q + k * k) * norma, 0, 0};
      }
    }
    void vaciar() { for (auto& p : f) p.z1 = p.z2 = 0; }
    double pasar(double x) {
      for (auto& p : f) {
        const double y = p.b * x + p.z1;
        p.z1 = 2 * p.b * x - p.a1 * y + p.z2;
        p.z2 = p.b * x - p.a2 * y;
        x = y;
      }
      return x;
    }
  };

  /** Un viaje de punta a punta: un retardo y una fila de pasa-todos, que atrasa más lo agudo */
  struct Viaje {
    double *linea, *z, a; int largo, celdas, n;
    double pasar(double x) {
      double v = linea[n];
      linea[n] = x;
      if (++n == largo) n = 0;
      double* const z = this->z; const double a = this->a; const int celdas = this->celdas;
      for (int k = 0; k < celdas; k++) {
        const double y = a * v + z[k];
        z[k] = v - a * y;
        v = y;
      }
      return v;
    }
  };

  /** Un muelle: la onda va, se oye al llegar, vuelve perdiendo un poco, y otra vez */
  struct Muelle {
    Viaje viajes[2]; double pierde, kAgudos, agudos, llega;   // de ida y de vuelta
    double pasar(double x) {
      const double lejos = viajes[0].pasar(x - llega);
      agudos += kAgudos * (viajes[1].pasar(lejos) - agudos);
      llega = agudos * pierde;
      return lejos;
    }
  };

  struct Camino { double resistencia, reposo; };
  double fs, ganancia, kC3, kC8, kC12, gananciaMuelles, divisor, dosVt, resistencia, topeSalida, gananciaSalida;
  double alto, bajo, inversor, emisor, corrienteMaxima; Camino directa, delMuelle;
  double c3 = 0, c8 = 0, c12 = 0, iDirecta = 0, iMuelle = 0;
  int cada, fase = 0;                       // los muelles se calculan una muestra de cada tantas
  PasoBajo8 baja, sube; Tope excita, tope; Muelle muelles[MUELLES];
  double* memoria; size_t octetos;          // la de los cuatro viajes, junta
  bool dormido = false, parado = false;

  double polo(double tau) const { return 1 - mates::exp(-1 / (tau * fs)); }
  bool montar(Taller& g, const Campos& o) {
    fs = g.fs;
    ganancia = o.num("circuito.excitacion.ganancia"); excita.techo = o.num("circuito.excitacion.tope");
    kC3 = polo(o.num("circuito.excitacion.tau")); kC8 = polo(o.num("circuito.suma.tau")); kC12 = polo(o.num("circuito.salida.tau"));
    alto = o.num("circuito.mezcla.suma.alto"); bajo = o.num("circuito.mezcla.suma.bajo"); inversor = o.num("circuito.mezcla.suma.inversor");
    emisor = o.num("circuito.mezcla.emisor"); corrienteMaxima = o.num("circuito.mezcla.corrienteMaxima");
    directa = {o.num("circuito.mezcla.directa.resistencia"), o.num("circuito.mezcla.directa.reposo")};
    delMuelle = {o.num("circuito.mezcla.muelle.resistencia"), o.num("circuito.mezcla.muelle.reposo")};
    divisor = o.num("circuito.ota.divisor"); dosVt = o.num("circuito.ota.dosVt"); resistencia = o.num("circuito.suma.resistencia");
    gananciaSalida = o.num("circuito.salida.ganancia"); topeSalida = tope.techo = o.num("circuito.salida.tope");

    gananciaMuelles = o.num("circuito.muelles.ganancia");
    const double corte = o.num("circuito.muelles.corte"), caida = o.num("circuito.muelles.caida"), a = o.num("circuito.muelles.dispersion.coeficiente");
    const int celdas = (int)o.num("circuito.muelles.dispersion.celdas");
    if (!(corte > 0) || !(caida > 0) || !(fabs(a) < 1) || celdas < 0 || celdas > 10000 || o.dame("circuito.muelles.viajes.2")) return false;
    cada = (int)fmax(1, floor(fs / 12000 + 0.5));
    baja.poner(corte, fs); sube.poner(corte, fs);
    const double suFs = fs / cada, latencia = 2 * 5.126 / (2 * M_PI * corte);   // la de los dos filtros
    const double enCero = celdas * (1 - a) / (1 + a);                           // lo que ya atrasan los pasa-todos a lo grave
    size_t caben = 0;
    for (int i = 0; i < MUELLES; i++) {
      const double segundos = o.num(i ? "circuito.muelles.viajes.1" : "circuito.muelles.viajes.0"), viaje = segundos * suFs - enCero;
      if (!(segundos > 0 && segundos < 10)) return false;
      Muelle& m = muelles[i];
      for (int k = 0; k < 2; k++) {
        m.viajes[k].a = a; m.viajes[k].celdas = celdas;
        m.viajes[k].largo = (int)fmax(1, floor(viaje + (k ? 1 : -1) * (latencia * suFs) + 0.5));
        caben += m.viajes[k].largo + celdas;
      }
      m.pierde = mates::pow(10, -3 * 2 * segundos / caida);
      m.kAgudos = 1 - mates::exp(-2 * M_PI * o.num("circuito.muelles.agudos") / suFs);
    }
    octetos = caben * sizeof(double);
    if (!(memoria = (double*)g.para(this, octetos))) return false;
    double* va = memoria;
    for (Muelle& m : muelles) for (Viaje& v : m.viajes) { v.linea = va; va += v.largo; v.z = va; va += celdas; }
    vaciar();
    return true;
  }
  void vaciar() {
    memset(memoria, 0, octetos);
    for (Muelle& m : muelles) m.viajes[0].n = m.viajes[1].n = 0, m.agudos = m.llega = 0;
    baja.vaciar(); sube.vaciar();
    excita.crudo = excita.sale = tope.crudo = tope.sale = 0;
    c3 = c8 = c12 = 0; fase = 0;
  }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == PARAR) parado = true;
    else if (m.que == DORMIR && (dormido = m.x[0])) vaciar();   // si no, la cola se queda congelada y suena al despertar
  }

  /** Las corrientes de los dos 3080 para los voltios que suman el mando y la matriz */
  void mezclar(double voltios) {
    const double ic2 = entre(-voltios, -bajo, alto), ic4 = entre(-ic2 * inversor, -bajo, alto);
    iDirecta = entre((ic2 - emisor) / directa.resistencia + directa.reposo, 0, corrienteMaxima);
    iMuelle = entre((ic4 - emisor) / delMuelle.resistencia + delMuelle.reposo, 0, corrienteMaxima);
  }

  void tocar(const Reloj&) override {
    if (parado || dormido) return;
    const float* entrada = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    const float *mezcla = param[MEZCLA].v, *nivel = param[NIVEL].v;
    float* s = sale[0].c[0];
    mezclar(mezcla[0] * V_UNIDAD);
    double c3 = this->c3, c8 = this->c8, c12 = this->c12;
    for (int i = 0; i < N; i++) {
      if (i && mezcla[i] != mezcla[i - 1]) mezclar(mezcla[i] * V_UNIDAD);

      // IC1 y los transistores, y de ahí a los dos caminos
      const double v1 = excita.pasar(entrada ? -entrada[i] * V_UNIDAD * ganancia : 0) + PIZCA, empuja = v1 - c3;
      c3 += empuja * kC3;

      const double cabe = baja.pasar(empuja + PIZCA);
      double vibra = 0;
      if (fase == 0) {
        for (Muelle& m : muelles) vibra += m.pasar(cabe);
        vibra *= cada;
      }
      if (++fase == cada) fase = 0;
      const double muelle = sube.pasar(vibra) * gananciaMuelles;

      // Los dos 3080 dan corriente, y se suman en IC7. La directa entra por la patilla que invierte
      const double corriente = iMuelle * mates::tanh(muelle / divisor / dosVt) - iDirecta * mates::tanh(v1 / divisor / dosVt);
      c8 += (entre(-corriente * resistencia, -topeSalida, topeSalida) - c8) * kC8;

      const double cursor = c8 * nivel[i], ic8 = cursor - c12;
      c12 += ic8 * kC12;
      s[i] = (float)(tope.pasar(ic8 * gananciaSalida) / V_UNIDAD);
    }
    this->c3 = c3; this->c8 = c8; this->c12 = c12;
    // Una muestra rota de otro módulo no puede dejarla muda para siempre
    if (!isfinite(c12 + c3 + muelles[0].agudos + muelles[1].agudos)) vaciar();
  }
};
static const Ficha::Param REVERBERACION_PARAMS[] = {{"mixControl", 0, -8, 8, false}, {"level", 0, 0, 1, false}};
static const Ficha REVERBERACION = {"spring-reverb", REVERBERACION_PARAMS, 2, nullptr, 0, nacer<Reverberacion>, Reverberacion::entender};

}  // namespace grafo
