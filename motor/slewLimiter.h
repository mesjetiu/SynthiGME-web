// El limitador de pendiente: lo de slewLimiter.worklet.js. Qué pieza del circuito es cada cosa, allí.
// Lo que cambia: dormido, el condensador se sigue descargando (allí guardaba su carga y la soltaba al despertar); una muestra rota se toma
// por silencio (allí lo vaciaba todo); y la rampa dobla donde toca, no en la muestra siguiente (allí un triángulo agudo se corría de su sitio).
// Y nace con IC5 ya en su tensión.
#pragma once
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Pendiente : Modulo {
  enum { DORMIR, PARAR, MANDO };
  static constexpr double V_UNIDAD = 4, PIZCA = 1e-18;   // la pizca: sin ella, en silencio los nodos bajan a números que cuestan mucho

  /** Un nodo de suma: un operacional que topa, con 100K y 330p */
  struct Nodo {
    double b0 = 0, a1 = 0, x1 = 0, y1 = 0, sale = 0;
    void corte(double hz, double fs) { const double k = mates::tan(M_PI * fmin(hz, fs * 0.49) / fs); b0 = k / (1 + k); a1 = (k - 1) / (k + 1); }
    void topar(double min, double max) { sale = y1 < min ? min : (y1 > max ? max : y1); }
    void pasar(double x, double min, double max) { y1 = b0 * (x + x1) - a1 * y1; x1 = x; topar(min, max); }
    void quieto(double x, double min, double max) { x1 = y1 = x; topar(min, max); }
  };

  double min, max, ganaEntra, ganaControl, potencia, diodo, sube, baja, paso;   // `potencia`: los voltios del cursor por cada punto del mando
  double destino = 0, suave = 0, meta = 0, carga = 0;   // el mando, adonde va C2 y los voltios que tiene, que son los que salen
  Nodo ic1, ic5;
  bool dormido = false, parado = false;

  bool montar(Taller& g, const Campos& o) {
    min = o.num("opampMinV", -11.9); max = o.num("opampMaxV", 10.5); diodo = o.num("abcOffsetV", 11.4); potencia = o.num("potV", 12) / 10;
    ganaEntra = o.num("inputGain", 1) * V_UNIDAD; ganaControl = o.num("controlGain", 1) * V_UNIDAD;
    ic1.corte(o.num("inputPoleHz", 4823), g.fs); ic5.corte(o.num("controlPoleHz", 4823), g.fs);
    // Lo que se mueve C2 en una muestra por cada voltio de IC5 sobre el diodo: el 3080 da su corriente entera, o casi, porque IC2 topa
    const double divisor = o.num("otaInputDivider", 1.0 / 101) / (2 * o.num("thermalVoltage", 0.02585));
    const double voltio = 1 / (o.num("abcOhm", 1.2e6) * o.num("integratorF", 1e-7) * g.fs);
    sube = mates::tanh(max * divisor) * voltio; baja = mates::tanh(-min * divisor) * voltio;
    const double ms = o.num("knobSmoothingMs");
    paso = ms > 0 ? 1 - mates::exp(-1 / (ms / 1000 * g.fs)) : 1;
    mover(o.num("initialRate")); suave = destino;
    ic5.quieto(-potencia * suave, min, max);
    return true;
  }
  void mover(double v) { if (isfinite(v)) destino = v < 0 ? 0 : (v > 10 ? 10 : v); }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "setRate")) { m.que = MANDO; m.x[0] = c.num("value", NAN); m.x[1] = c.num("deGolpe"); return true; }
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == MANDO) { mover(m.x[0]); if (m.x[1] && isfinite(m.x[0])) suave = destino; }
    else if (m.que == DORMIR) dormido = m.x[0];
    else if (m.que == PARAR) parado = true;
  }

  static double sano(float x) { return isfinite(x) ? x : 0; }
  /**
   * C2, hacia la entrada, que en esta muestra va en línea recta de `meta` a `va`. Sube o baja a tope hasta cruzarse con ella; desde
   * ahí la sigue, si le da la pendiente, o da la vuelta. Con IC5 por debajo del diodo no hay corriente: se congela
   */
  void cargar(double va, double muestras) {
    const double voltios = ic5.sale + diodo, falta = meta - carga, g = va - meta;
    meta = va;
    if (voltios <= 0) return;
    const double u = voltios * sube * muestras, b = voltios * baja * muestras;
    if (falta >= 0) {
      if (va >= carga + u) carga += u;
      else if (g >= -b) carga = va;
      else { const double cruce = falta / (u - g); carga += u * cruce - b * (1 - cruce); }
    } else {
      if (va <= carga - b) carga -= b;
      else if (g <= u) carga = va;
      else { const double cruce = -falta / (b + g); carga += u * (1 - cruce) - b * cruce; }
    }
  }
  void tocar(const Reloj&) override {
    if (parado) return;
    const float* control = param[0].v;
    if (dormido) {   // sin nada en la entrada
      suave = destino;
      ic1.quieto(0, min, max); ic5.quieto(-(potencia * suave + ganaControl * sano(control[0])), min, max);
      meta = 0;
      cargar(0, N);
      return;
    }
    const float* x = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    float* s = sale[0].c[0];
    for (int i = 0; i < N; i++) {
      suave += paso * (destino - suave);
      ic1.pasar(x ? PIZCA - sano(x[i]) * ganaEntra : PIZCA, min, max);
      ic5.pasar(PIZCA - (potencia * suave + ganaControl * sano(control[i])), min, max);
      cargar(fmin(-ic1.sale, max), 1);   // IC1 invierte, y el lazo lo deshace. Por arriba, el tope es el de IC4; por abajo, el de IC1
      s[i] = (float)(carga / V_UNIDAD);
    }
  }
};
static const Ficha::Param PENDIENTE_PARAMS[] = {{"slewCV", 0, -10, 10, false}};
static const Ficha PENDIENTE = {"slew-limiter", PENDIENTE_PARAMS, 1, nullptr, 0, nacer<Pendiente>, Pendiente::entender};

}  // namespace grafo
