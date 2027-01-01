// AnalyserNode: deja pasar lo que le llega y enseña sus últimas muestras, en mono, como getFloatTimeDomainData. Los espectros no están: nadie los usa.
// Solo trabaja si se lo piden («mirar»): junta `largo` muestras en la hoja misma y la manda. Sin que lo miren no guarda nada.
#pragma once
#include "ficha.h"
#include "piezas.h"

namespace grafo {

struct Analizador : Pieza {
  enum { MIRAR };
  static constexpr int MENOS = 32, MAS = 32768;
  int largo = 0; double faltan = -1;   // bloques hasta mandar lo que se junta; -1, nada pedido
  double porBloque = 1;                // segundos

  double cola() const override { return INFINITY; }   // lo que no le llega también es señal: silencio
  bool calla(const Reloj&) const override { return false; }
  bool conCola() const override { return true; }
  bool medida(Taller& g, int cuantas) { largo = cuantas; porBloque = N / g.fs; return g.hojas(this, 3, cuantas > N ? cuantas : N, 0); }

  static bool entender(const Campos& c, Mensaje& m) {
    if (!c.es("type", "mirar")) return false;
    m.que = MIRAR; m.x[0] = c.num("tras"); return true;   // dentro de cuántos segundos
  }
  int bloques() const { return largo > N ? largo / N : 1; }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (faltan > 0) return;   // ya está en ello
    const double b = floor((m.x[0] > 0 && m.x[0] < 10 ? m.x[0] : 0) / porBloque);
    faltan = b > bloques() ? b : bloques(); hojas->hoja[hojas->escribe].cuantosSimples = 0;
  }
  void calcular(const Reloj&) override {
    const Bus* e = entra[0].unida() ? entra[0].ve : nullptr; Bus& s = sale[0];
    for (int k = 0; k < s.canales; k++) if (e && k < e->canales) s.copiar(k, *e, k); else s.callar(k);
    if (faltan <= 0) return;
    if (faltan-- > bloques()) return;
    Hojas::Hoja& h = hojas->hoja[hojas->escribe]; float* m = h.simples + h.cuantosSimples; const bool callan = !e || e->todoCallado();
    if (callan) memset(m, 0, N * sizeof(float));
    else if (e->canales == 2) for (int i = 0; i < N; i++) m[i] = 0.5f * (e->c[0][i] + e->c[1][i]);
    else memcpy(m, e->c[0], N * sizeof(float));
    h.cuantosSimples += N;
    if (faltan > 0) return;
    if (largo < N) { memmove(m, m + N - largo, largo * sizeof(float)); h.cuantosSimples = largo; }
    entregarHoja();
  }
};
static const Ficha ANALIZADOR_FICHA = {"AnalyserNode", nullptr, 0, nullptr, 0, nullptr, Analizador::entender, {"muestras", "muestras", nullptr}};
static inline Analizador* analizador(Taller& g) {
  auto* p = g.crear<Analizador>(1, 1, 0);
  if (!p || !p->medida(g, 2048)) return nullptr;
  g.sola(p);
  return p;
}

}  // namespace grafo
