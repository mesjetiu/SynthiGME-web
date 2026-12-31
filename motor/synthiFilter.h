// Los filtros de paso bajo y de paso alto: synthiFilter.worklet.js, cuenta por cuenta. El circuito y de dónde sale cada número, allí.
#pragma once
#include "azar.h"
#include "circuito.h"
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Filtro : Modulo {
  enum { DORMIR, PARAR };
  enum { CORTE, RESPUESTA, NIVEL };
  static constexpr double V_UNIDAD = 4, EXCESO_EN_LO_AGUDO = 1.2, CODO = 0.85;
  static constexpr double A0 = 0.06029739095712437, A1 = 0.4125907203610563, A2 = 0.7727156537429234;   // media banda, de 1x a 2x y vuelta
  static constexpr double B0 = 0.21597144456092948, B1 = 0.6043586264658363, B2 = 0.9238861386532906;
  static constexpr int PUNTOS_POR_VOLTIO = 64;

  static double entre(double x, double min, double max) { return x < min ? min : (x > max ? max : x); }

  // Del circuito
  double alto, bajo, mando, divisor, pendiente, codoDeResonancia, resistencia, celda, etapa, ruido, ganancia;
  double resistenciaDeResponse, r, reposo, kChip, kNivel, corrienteEnLoAgudo;
  bool pasoAlto;
  double *tablaG, *tablaSuena; const double* T;
  // Lo que depende de la frecuencia y de la resonancia
  double corriente = NAN, g, polo, vuelta, sensible, lazo, sigue = 0;
  // Los condensadores
  double s[4], y4, c11, c5, ramas[16];
  Tope tope; Azar azar;
  bool dormido = false, parado = false;

  bool montar(Taller& t, const Campos& o) {
    const double fs = t.fs;
    alto = o.num("circuito.tope.alto"); bajo = o.num("circuito.tope.bajo");
    mando = o.num("circuito.resonancia.mando"); divisor = o.num("circuito.resonancia.divisor"); pendiente = o.num("circuito.resonancia.pendiente");
    codoDeResonancia = o.num("circuito.resonancia.codo"); resistencia = o.num("circuito.resonancia.resistencia");
    celda = o.num("circuito.chip.celda"); etapa = o.num("circuito.chip.etapa"); ruido = o.num("circuito.chip.ruido");
    ganancia = o.num("circuito.salida.ganancia");
    pasoAlto = o.es("mode", "highpass");
    resistenciaDeResponse = o.num("resistenciaDeResponse"); r = o.num("entradaDeEtapa"); reposo = o.num("reposo");
    if (!(alto > 0 && bajo > 0 && alto + bajo < 1000) || !(r > 0) || !(resistenciaDeResponse > 0)) return false;
    // La corriente con la que oscila holgado y sin tocar los topes
    const double pedida = EXCESO_EN_LO_AGUDO * o.num("realimentacionCritica");
    corrienteEnLoAgudo = pedida / (pendiente * divisor * resistencia - pedida / codoDeResonancia);
    tope.techo = alto;
    kChip = 1 - mates::exp(-1 / (o.num("circuito.salida.tauChip") * fs * 2));
    kNivel = 1 - mates::exp(-1 / (o.num("circuito.salida.tauNivel") * fs));
    azar.sembrar(o.num("azar"));
    T = mates::tablaDeTanh();
    vaciar();
    return tabular(t, o);
  }

  /** La frecuencia de cada tensión de control. El primer punto y el último sobran por los lados: los pide la cúbica. */
  bool tabular(Taller& t, const Campos& o) {
    const double porOctava = o.num("circuito.frecuencia.voltiosPorOctava"), unidad = o.num("circuito.frecuencia.poloUnidad"), enCero = o.num("circuito.frecuencia.gananciaEnCero");
    const double maxima = o.num("circuito.frecuencia.gananciaMaxima"), codo = o.num("circuito.frecuencia.codo"), oscila = o.num("oscila");
    const int puntos = (int)ceil((alto + bajo) * PUNTOS_POR_VOLTIO) + 4;
    if (!(tablaG = (double*)t.para(this, 2 * puntos * sizeof(double)))) return false;
    tablaSuena = tablaG + puntos;
    for (int i = 0; i < puntos; i++) {
      const double ic2 = (i - 1) / (double)PUNTOS_POR_VOLTIO - bajo;
      const double gana = enCero * mates::pow(2, -ic2 / porOctava);
      const double hz = unidad * gana / mates::pow(1 + mates::pow(gana / maxima, codo), 1 / codo);
      const double suena = fmin(hz * oscila, 20000);
      tablaSuena[i] = suena;
      tablaG[i] = mates::tan(M_PI * suena / (2 * t.fs)) * hz / suena;
    }
    return true;
  }

  void vaciar() {
    for (double& x : s) x = 0;
    for (double& x : ramas) x = 0;
    sigue = y4 = c11 = c5 = tope.crudo = tope.sale = 0;
  }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == PARAR) parado = true;
    else if (m.que == DORMIR && (dormido = m.x[0])) vaciar();
  }

  void ajustar(double voltios, double ic) {
    const double p = (entre(reposo - voltios, -bajo, alto) + bajo) * PUNTOS_POR_VOLTIO + 1;
    const int k = p == p ? (int)p : 1;   // p ≥ 1: truncar es Math.floor
    const double t = p - k;
    const double a = -t * (t - 1) * (t - 2) / 6;
    const double b = (t + 1) * (t - 1) * (t - 2) / 2;
    const double c = -(t + 1) * t * (t - 2) / 2;
    const double d = (t + 1) * t * (t - 1) / 6;
    const double* G = tablaG;
    g = a * G[k - 1] + b * G[k] + c * G[k + 1] + d * G[k + 2];
    if (ic > corrienteEnLoAgudo) {
      const double* S = tablaSuena;
      const double suena = a * S[k - 1] + b * S[k] + c * S[k + 1] + d * S[k + 2];
      if (suena > 8000) ic += (corrienteEnLoAgudo - ic) * fmin(1, (suena - 8000) / 4000);
    }
    if (ic != corriente) {
      corriente = ic;
      vuelta = ic * resistencia;
      sensible = pendiente / (1 + ic / codoDeResonancia) * divisor;
    }
    polo = 1 / (1 + g);
    const double una = pasoAlto ? polo : r * g * polo;
    const double etapas = pasoAlto ? g * una * una * una * una : -una * una * una * una / r;
    lazo = etapas * vuelta * sensible;
  }

  /** Una etapa cerca de su tope: dónde se queda a medio paso, y en `sigue` lo que le falta para el entero */
  double frenar(double esta, double va) {
    const double lejos = va < 0 ? -va : va, desde = fmax(CODO * etapa, esta < 0 ? -esta : esta), mas = lejos - desde;
    sigue = va - esta;
    if (mas <= 0) return va;
    const double hueco = fmax(0, etapa - desde), freno = hueco / (hueco + mas), llega = desde + mas * freno;
    const double y = va < 0 ? -llega : llega;
    sigue = (y - esta) * freno;
    return y;
  }

  void tocar(const Reloj&) override {
    if (parado || dormido) return;
    if (pasoAlto) bloque<true>(); else bloque<false>();   // el bucle, compilado dos veces: es fijo en cada filtro
  }

  template <bool ALTO> void bloque() {
    const float* entrada = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    const float *control = param[CORTE].v, *nivel = param[NIVEL].v;
    float* fuera = sale[0].c[0];
    const double ic = mando * param[RESPUESTA].v[0] / 10 / resistenciaDeResponse;
    ajustar(control[0] * V_UNIDAD, ic);
    const double celda = this->celda, etapa = this->etapa, r = this->r, codo = CODO * etapa;
    const double* const T = this->T;
    double g = this->g, polo = this->polo, vuelta = this->vuelta, sensible = this->sensible, lazo = this->lazo;
    double s0 = s[0], s1 = s[1], s2 = s[2], s3 = s[3], y4 = this->y4, c11 = this->c11, c5 = this->c5;
    double a = ramas[0], a0 = ramas[1], a1 = ramas[2], a2 = ramas[3], b = ramas[4], b0 = ramas[5], b1 = ramas[6], b2 = ramas[7];
    double p = ramas[8], p0 = ramas[9], p1 = ramas[10], p2 = ramas[11], q = ramas[12], q0 = ramas[13], q1 = ramas[14], q2 = ramas[15];

    for (int i = 0; i < N; i++) {
      if (i && control[i] != control[i - 1]) {
        ajustar(control[i] * V_UNIDAD, ic);
        g = this->g; polo = this->polo; vuelta = this->vuelta; sensible = this->sensible; lazo = this->lazo;
      }
      const double x1 = entre(entrada ? -entrada[i] * V_UNIDAD : 0, -alto, alto) + (azar.tirar() * 2 - 1) * ruido;

      // De 1x a 2x
      const double na0 = a + A0 * (x1 - a0), na1 = a0 + A1 * (na0 - a1), na2 = a1 + A2 * (na1 - a2);
      const double nb0 = b + B0 * (x1 - b0), nb1 = b0 + B1 * (nb0 - b1), nb2 = b1 + B2 * (nb1 - b2);
      a = b = x1; a0 = na0; a1 = na1; a2 = na2; b0 = nb0; b1 = nb1; b2 = nb2;

      double primera = 0, y = 0;
      for (int os = 0; os < 2; os++) {
        primera = y;
        const double x = os == 0 ? a2 : b2;
        double v = y4, l0 = 0, l1 = 0, l2 = 0, l3 = 0;   // l: cómo quedarían los condensadores si `v` era buena
        for (int n = 0;; n++) {                          // Newton
          const double th = vuelta > 0 ? mates::tanhDeTabla(T, sensible * (v - c11)) : 0;
          double e = -vuelta * th, llega = ALTO ? x : r * x + e;
          auto una = [&](double sk, double& luego) __attribute__((always_inline)) {
            const double esta = ALTO ? llega + sk : sk, pide = -(esta + (ALTO ? e : llega)) * polo;
            double va = g * (pide > celda ? celda : pide);
            y4 = esta + va;
            if (__builtin_expect((y4 > codo && va > 0) || (y4 < -codo && va < 0), 0)) { y4 = frenar(esta, y4); va = sigue; }
            if (ALTO) {
              luego = y4 + va - llega;
              llega = y4;
              e = 0;
            } else {
              const double queda = y4 + va;
              luego = queda > etapa ? etapa : (queda < -etapa ? -etapa : queda);
              llega = r * y4;
            }
          };
          una(s0, l0); una(s1, l1); una(s2, l2); una(s3, l3);
          const double falta = y4 - v;
          if (n == 4 || !(vuelta > 0) || (falta < 1e-5 && falta > -1e-5)) break;
          v += falta / (1 - lazo * (1 - th * th));
        }
        s0 = l0; s1 = l1; s2 = l2; s3 = l3;
        y = y4 - c11;
        c11 += y * kChip;
      }

      // Y de 2x a 1x
      const double nq0 = q + B0 * (primera - q0), nq1 = q0 + B1 * (nq0 - q1), nq2 = q1 + B2 * (nq1 - q2);
      const double np0 = p + A0 * (y - p0), np1 = p0 + A1 * (np0 - p1), np2 = p1 + A2 * (np1 - p2);
      q = primera; p = y; q0 = nq0; q1 = nq1; q2 = nq2; p0 = np0; p1 = np1; p2 = np2;

      const double ic4 = (q2 + p2) / 2 * nivel[i] - c5;
      c5 += ic4 * kNivel;
      fuera[i] = (float)(tope.pasar(ic4 * ganancia) / V_UNIDAD);
    }

    s[0] = s0; s[1] = s1; s[2] = s2; s[3] = s3; this->y4 = y4; this->c11 = c11; this->c5 = c5;
    const double quedan[16] = {a, a0, a1, a2, b, b0, b1, b2, p, p0, p1, p2, q, q0, q1, q2};
    memcpy(ramas, quedan, sizeof ramas);
    // Una muestra rota de otro módulo no puede dejarlo mudo para siempre
    if (!isfinite(y4 + c5 + tope.crudo)) vaciar();
  }
};
static const Ficha::Param FILTRO_PARAMS[] = {{"cutoffControl", 0, -8, 8, false}, {"response", 0, 0, 10, true}, {"level", 0, 0, 1, false}};
static const Ficha FILTRO = {"synthi-filter", FILTRO_PARAMS, 3, nullptr, 0, nacer<Filtro>, Filtro::entender};

}  // namespace grafo
