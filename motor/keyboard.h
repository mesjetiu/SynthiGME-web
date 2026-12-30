// Un teclado: keyboard.worklet.js, cuenta por cuenta. Tres tensiones: altura, pulsación y disparo. Por qué cada cosa, allí.
#pragma once
#include "ficha.h"

namespace grafo {

struct Teclado : Modulo {
  enum { PULSAR, SOLTAR, MEMORIA, ALTURA, PULSACION, DISPARO, REDISPARO, DORMIR, PARAR };
  static constexpr double V_UNIDAD = 4;
  static constexpr int PULSO_MINIMO = 256;

  /** Las teclas pulsadas, de la 0 a la 127, una por bit */
  struct Teclas {
    uint64_t b[2] = {0, 0};
    static bool hay(double nota) { return nota >= 0 && nota < 128 && nota == (int)nota; }
    void pon(int n) { b[n >> 6] |= 1ull << (n & 63); }
    void quita(int n) { b[n >> 6] &= ~(1ull << (n & 63)); }
    bool alguna() const { return b[0] | b[1]; }
    int aguda() const { return b[1] ? 127 - __builtin_clzll(b[1]) : (b[0] ? 63 - __builtin_clzll(b[0]) : -1); }
  };

  double cero, unidad, semitonos, abre = 9, nivelPulsacion = 5, nivelDisparo = 5, redispara = 0;
  int caida, hueco = 0, pulso = 0;                        // en muestras; hueco, lo que le queda de caído
  Teclas teclas; bool hayNota = false, pulsada = false, alto = false, dormido = false, parado = false;
  double nota = 0, velocidad = 0, saleAltura = 0, salePulsacion = 0;   // la nota y su velocidad se retienen al soltar

  bool montar(Taller& g, const Campos& o) {
    cero = o.num("pivotNote", 36); unidad = o.num("spreadUnity", 9); semitonos = o.num("semitonesPerOctave", 12);
    caida = (int)floor(o.num("retriggerGapMs", 20) * g.fs / 1000 + 0.5);
    return true;
  }

  static bool entender(const Campos& c, Mensaje& m) {
    static const struct { const char* tipo; int que; } VALORES[] = {
      {"setPitchSpread", ALTURA}, {"setVelocityLevel", PULSACION}, {"setGateLevel", DISPARO}, {"setRetrigger", REDISPARO}};
    for (const auto& v : VALORES) if (c.es("type", v.tipo)) { m.que = v.que; m.x[0] = c.num("value"); return c.dame("value"); }
    if (c.es("type", "noteOn")) { m.que = PULSAR; m.x[0] = c.num("note", -1); m.x[1] = c.num("velocity"); return Teclas::hay(m.x[0]); }
    if (c.es("type", "noteOff")) { m.que = SOLTAR; m.x[0] = c.num("note", -1); return Teclas::hay(m.x[0]); }
    if (c.es("type", "setMemoria")) {
      m.que = MEMORIA; m.x[0] = c.num("nota", NAN); m.x[1] = c.num("velocidad");   // sin nota (null), NAN
      Teclas t;
      for (int i = 0; i < c.cuantos; i++) if (!strncmp(c.c[i].clave, "teclas.", 7)) { if (!Teclas::hay(c.c[i].num)) return false; t.pon((int)c.c[i].num); }
      memcpy(m.x + 2, t.b, sizeof t.b);   // los 128 bits, tal cual, en los dos números que quedan
      return true;
    }
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }

  void mensaje(const Mensaje& m, const Reloj&) override {
    switch (m.que) {
      case PULSAR: pulsar((int)m.x[0], m.x[1]); break;
      case SOLTAR: soltar((int)m.x[0]); break;
      case MEMORIA:   // no ataca
        hayNota = m.x[0] == m.x[0]; nota = hayNota ? m.x[0] : 0; velocidad = m.x[1];
        memcpy(teclas.b, m.x + 2, sizeof teclas.b);
        pulsada = teclas.alguna();
        ponerAltura(); ponerPulsacion();
        break;
      case ALTURA: abre = m.x[0]; ponerAltura(); break;
      case PULSACION: nivelPulsacion = m.x[0]; ponerPulsacion(); break;
      case DISPARO: nivelDisparo = m.x[0]; break;
      case REDISPARO: redispara = m.x[0]; break;
      case DORMIR: dormido = m.x[0]; break;
      case PARAR: parado = true; break;
    }
  }

  void pulsar(int n, double v) {
    const bool habia = hayNota, ligada = teclas.alguna(); const double antes = nota;   // sin nota, 0, como null al comparar
    teclas.pon(n);
    nota = teclas.aguda(); hayNota = true;
    ponerAltura();
    if (!ligada || (redispara == 1 && nota > antes)) { velocidad = v; ponerPulsacion(); }
    if (!pulsada) { pulsada = true; atacar(); }
    else if (redispara == 1 && (!habia || nota != antes)) atacar();
  }
  void soltar(int n) {
    teclas.quita(n);
    if (!teclas.alguna()) { pulsada = false; return; }
    const double aguda = teclas.aguda();
    if (hayNota && aguda == nota) return;
    const bool habia = hayNota;
    nota = aguda; hayNota = true;
    ponerAltura();
    if (redispara == 1 && habia && alto) { hueco = caida; pulso = 0; }
  }
  void atacar() { if (alto) hueco = caida; pulso = PULSO_MINIMO; }

  void ponerAltura() {
    const double v = hayNota ? ((nota - cero) / semitonos) * (abre / unidad) : 0;
    saleAltura = v / V_UNIDAD;
  }
  void ponerPulsacion() {
    const double p = hayNota ? 2 * velocidad / 127 - 1 : 0;
    salePulsacion = p * nivelPulsacion / V_UNIDAD;
  }

  static void llenar(float* s, float v) { for (int i = 0; i < N; i++) s[i] = v; }
  void tocar(const Reloj&) override {
    if (parado) return;
    float* const* s = sale[0].c;
    if (!dormido) { llenar(s[0], (float)saleAltura); llenar(s[1], (float)salePulsacion); }
    const float arriba = dormido ? 0 : (float)(nivelDisparo / V_UNIDAD);
    if (!hueco && !pulso) {
      if (pulsada) llenar(s[2], arriba);
      alto = pulsada;
      return;
    }
    for (int i = 0; i < N; i++) {   // dormido, también se cuenta
      alto = !hueco && (pulsada || pulso > 0);
      s[2][i] = alto ? arriba : 0;
      if (hueco > 0) hueco--; else if (pulso > 0) pulso--;
    }
  }
};
static const Ficha TECLADO = {"keyboard", nullptr, 0, nullptr, 0, nacer<Teclado>, Teclado::entender};

}  // namespace grafo
