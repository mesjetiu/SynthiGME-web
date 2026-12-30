// El generador de ruido: noiseGenerator.worklet.js, cuenta por cuenta. Qué pieza del circuito es cada cosa, allí.
#pragma once
#include "azar.h"
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Ruido : Modulo {
  enum { DORMIR, PARAR };
  enum { COLOUR, LEVEL };
  static constexpr double V_UNIDAD = 4;

  /** Un operacional que topa: recorte duro con las esquinas redondeadas, una muestra tarde */
  struct Tope {
    double techo, crudo = 0, sale = 0;
    double pasar(double x) {
      const double antes = crudo;
      double fuera = sale, y = x;
      if (x > techo || x < -techo || antes > techo || antes < -techo) {
        y = x > techo ? techo : (x < -techo ? -techo : x);
        const double pendiente = x - antes;
        for (double borde = -techo; borde <= techo; borde += 2 * techo) {
          const double falta = (x - borde) / pendiente;
          if (!(falta >= 0 && falta < 1)) continue;
          const double giro = (x > borde) == (borde > 0) ? -pendiente : pendiente, resto = 1 - falta;
          fuera += giro * falta * falta * falta / 6;
          y += giro * resto * resto * resto / 6;
        }
        fuera = fuera > techo ? techo : (fuera < -techo ? -techo : fuera);
        y = y > techo ? techo : (y < -techo ? -techo : y);
      }
      crudo = x; sale = y;
      return fuera;
    }
  };

  /** La red de Colour, nudo a nudo */
  struct Colour {
    double G, gc, mando, j1 = 0, j2 = 0, A, B, su, s1, s2, posicion;
    void poner(double p) {
      const double giro = ((p < -1 ? -1 : (p > 1 ? 1 : p)) + 1) / 2;
      const double gx = 1 / fmax(1, mando * giro), gy = 1 / fmax(1, mando * (1 - giro));
      A = 1 / (G + gx + gc);
      B = 1 / (2 * G + gy + gc);
      const double D = 1 / (gc + G - gc * gc * A - G * G * B);
      su = D * G * (gc * A + G * B);
      s1 = D * (gc * A - 1);
      s2 = D * G * B;
      posicion = p;
    }
    double pasar(double u) {
      const double S = su * u + s1 * j1 + s2 * j2, X = A * (G * u + j1 + gc * S), Y = B * (G * u + j2 + G * S);
      j1 = 2 * gc * (X - S) - j1;
      j2 = 2 * gc * Y - j2;
      return S;
    }
    double entrada() const {
      const double R = 1 / G, x = R + mando * (posicion + 1) / 2, y = R + mando * (1 - posicion) / 2;
      return x * y / (x + y);
    }
  };

  double fs, ganancia, nivel, faradiosC4, aC3, aC4, aC7, aCarga, aDescarga, c2, c3 = 0, c4 = 0, c7 = 0;
  int32_t union_;
  Colour filtro; Tope tope;
  bool dormido = false, parado = false;

  double paso(double tau) const { return 1 - mates::exp(-1 / (tau * fs)); }
  bool montar(Taller& g, const Campos& o) {
    fs = g.fs;
    Azar azar; azar.sembrar(o.num("azar"));
    union_ = (int32_t)(azar.tirar() * 0x7fffffff) | 1;
    filtro.G = 1 / o.num("circuito.colour.resistencia");
    filtro.gc = 2 * o.num("circuito.colour.condensador") * fs;
    filtro.mando = o.num("circuito.colour.mando");
    tope.techo = o.num("circuito.salida.tope"); ganancia = o.num("circuito.salida.ganancia");
    aC3 = paso(o.num("circuito.acoplos.c3")); faradiosC4 = o.num("circuito.acoplos.c4"); aC7 = paso(o.num("circuito.acoplos.c7"));
    aCarga = paso(o.num("circuito.agc.carga")); aDescarga = paso(o.num("circuito.agc.descarga"));
    c2 = o.num("circuito.agc.arranque"); nivel = o.num("circuito.agc.nivel");
    ponerColour(0);
    return true;
  }
  void ponerColour(double p) { filtro.poner(p); aC4 = paso(faradiosC4 * filtro.entrada()); }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == DORMIR) dormido = m.x[0]; else if (m.que == PARAR) parado = true;
  }

  /** Ruido blanco: tres sorteos por muestra */
  static double sortear(int32_t& x) {
    double suma = 0;
    for (int i = 0; i < 3; i++) {
      uint32_t y = (uint32_t)x;
      y ^= y << 13; y ^= y >> 17; y ^= y << 5;
      x = (int32_t)y;
      suma += x;
    }
    return suma / 0x80000000u;
  }

  void tocar(const Reloj&) override {
    if (parado || dormido) return;
    const double colour = param[COLOUR].v[0];
    if (fabs(colour - filtro.posicion) > 1e-5) ponerColour(colour);
    const float* level = param[LEVEL].v;
    float* s = sale[0].c[0];
    double c2 = this->c2, c3 = this->c3, c4 = this->c4, c7 = this->c7;
    for (int i = 0; i < N; i++) {
      const double q3 = sortear(union_);
      c3 += aC3 * (q3 - c3);
      const double a1 = q3 - c3;
      c4 += aC4 * (a1 - c4);
      const double crudo = filtro.pasar(a1 - c4);
      c2 += crudo > c2 ? aCarga * (crudo - c2) : -aDescarga * c2;
      const double cursor = crudo * nivel / c2 * level[i];
      c7 += aC7 * (cursor - c7);
      s[i] = (float)(tope.pasar((cursor - c7) * ganancia) / V_UNIDAD);
    }
    this->c2 = c2; this->c3 = c3; this->c4 = c4; this->c7 = c7;
  }
};
static const Ficha::Param RUIDO_PARAMS[] = {{"colour", 0, -1, 1, true}, {"level", 0, 0, 1, false}};
static const Ficha RUIDO = {"noise-generator", RUIDO_PARAMS, 2, nullptr, 0, nacer<Ruido>, Ruido::entender};

}  // namespace grafo
