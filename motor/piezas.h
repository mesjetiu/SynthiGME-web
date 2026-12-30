// Las piezas del navegador que usa el Synthi, como las de Chromium 143, y la base de los módulos.
#pragma once
#include "taller.h"

namespace grafo {

/** GainNode. param 0: gain */
struct Ganancia : Pieza {
  void calcular(const Reloj& r) override {
    if (!entra[0].unida()) { sale[0].callar(); return; }   // el primer bloque sin nada: allí tampoco adelanta las citas
    const Bus& e = *entra[0].ve; Bus& s = sale[0]; Parametro& g = param[0];
    if (g.seMueve(r) && !g.porBloque) {
      g.muestras(r);
      if (e.todoCallado()) { s.callar(); return; }
      for (int k = 0; k < s.canales; k++) for (int i = 0; i < N; i++) s.c[k][i] = e.c[k][i] * g.v[i];
      return;
    }
    const float x = g.final(r);
    if (x == 0 || e.todoCallado()) { s.callar(); return; }
    for (int k = 0; k < s.canales; k++) for (int i = 0; i < N; i++) s.c[k][i] = x == 1 ? e.c[k][i] : e.c[k][i] * x;
  }
};

/** WaveShaperNode, sin sobremuestreo: el Synthi no lo usa */
struct Conformador : Pieza {
  const float* curva = nullptr; int puntos = 0;
  bool conCola() const override { return true; }
  void mensaje(const Mensaje& m, const Reloj&) override { curva = (const float*)m.datos; puntos = m.octetos / (int)sizeof(float); }   // la guarda el taller
  double cola() const override {   // si con cero da otra cosa, no calla nunca
    if (!puntos) return 0;
    const double p = 0.5 * (puntos - 1); const int i = (int)p, j = i + 1 < puntos ? i + 1 : i;
    return (1 - (p - i)) * curva[i] + (p - i) * curva[j] == 0 ? 0 : INFINITY;
  }
  void calcular(const Reloj&) override {
    const float escala = (float)(0.5 * (puntos - 1)), tope = (float)(puntos - 1);
    for (int k = 0; k < sale[0].canales; k++) {
      const float* e = entra[0].ve->c[k]; float* s = sale[0].c[k];
      if (!puntos) { memcpy(s, e, N * sizeof(float)); continue; }
      for (int i = 0; i < N; i++) {
        float p = (e[i] + 1) * escala;   // al sumar 1 se pierde lo de por debajo de -144 dB: allí también
        p = p < tope ? p : tope;
        p = p > 0 ? p : 0;
        const int a = (int)p; const float f = p - (float)a, x = curva[a], y = curva[a + 1 < puntos ? a + 1 : a];
        s[i] = f * (y - x) + x;
      }
    }
  }
};

/** ConstantSourceNode. param 0: offset */
struct Constante : Pieza {
  int64_t desde = -1;   // sin empezar
  enum { EMPIEZA, PARA };
  void mensaje(const Mensaje& m, const Reloj& r) override {
    const double t = m.x[0] < r.ahora() ? r.ahora() : m.x[0];
    desde = m.que == PARA ? -1 : (int64_t)ceil(round(t * r.fs * 1024) / 1024);
  }
  bool calla(const Reloj&) const override { return desde < 0; }
  void soloParametros(const Reloj&) override {}   // sin empezar, Chromium no los lleva
  void calcular(const Reloj& r) override {
    Bus& s = sale[0]; Parametro& o = param[0];
    const int64_t falta = desde > r.trama ? desde - r.trama : 0;
    if (falta >= N) { s.callar(); return; }
    if (o.seMueve(r) && !o.porBloque) o.muestras(r);
    else {
      const float x = o.final(r);
      if (x == 0) { s.callar(); return; }
      for (float& y : o.v) y = x;
    }
    for (int i = 0; i < N; i++) s.c[0][i] = i < falta ? 0 : o.v[i];
  }
};

/** BiquadFilterNode, de los tipos que se usan. param 0: frequency; 1: Q. Sin detune ni gain, que no se tocan. */
struct Biquad : Pieza {
  enum Tipo { PASO_ALTO, PASO_BANDA } tipo = PASO_BANDA;
  struct Coef { double b0, b1, b2, a1, a2; } c = {1, 0, 0, 0, 0};
  struct Memo { double x1, x2, y1, y2; } memo[CANALES] = {};
  Coef deCada[N];
  bool recien = true; float antesF = 0, antesQ = 0; double suena = INFINITY;

  double cola() const override { return suena; }
  bool conCola() const override { return true; }
  void recolocada(void*, int) override { memset(memo, 0, sizeof memo); recien = true; suena = INFINITY; }
  void calcular(const Reloj& r) override {
    Parametro &f = param[0], &q = param[1];
    int cuantos = 1;
    if (f.seMueve(r) || q.seMueve(r)) {
      if (!f.porBloque || !q.porBloque) {
        f.muestras(r); q.muestras(r);
        if (f.largo > 1 || q.largo > 1) cuantos = N;
        for (int i = 0; i < cuantos; i++) deCada[i] = coeficientes(f.v[i], q.v[i], r.fs);
        c = deCada[cuantos - 1];
      } else { const float a = f.final(r), b = q.final(r); c = coeficientes(a, b, r.fs); }
      medirCola(r.fs);
    } else {
      const float a = f.final(r), b = q.final(r);
      if (recien || a != antesF || b != antesQ) { c = coeficientes(a, b, r.fs); medirCola(r.fs); }
      antesF = a; antesQ = b; recien = false;
    }
    for (int k = 0; k < sale[0].canales; k++) {
      const float* e = entra[0].ve->c[k]; float* s = sale[0].c[k];
      Memo m = memo[k];
      for (int i = 0; i < N; i++) {
        const Coef& h = cuantos > 1 ? deCada[i] : c;
        const float x = e[i];
        const float y = (float)(h.b0 * x + h.b1 * m.x1 + h.b2 * m.x2 - h.a1 * m.y1 - h.a2 * m.y2);   // vuelve en simple: allí también
        s[i] = y;
        m = {x, m.x1, y, m.y1};
      }
      const auto limpio = [](double x) { return fabs(x) < FLT_MIN ? 0 : x; };
      memo[k] = {limpio(m.x1), limpio(m.x2), limpio(m.y1), limpio(m.y2)};
    }
  }

 private:
  static Coef normal(double b0, double b1, double b2, double a0, double a1, double a2) { const double i = 1 / a0; return {b0 * i, b1 * i, b2 * i, a1 * i, a2 * i}; }
  Coef coeficientes(float hz, float q0, double fs) const {
    double w = hz / (0.5 * fs), q = q0;
    if (tipo == PASO_ALTO) {
      w = w < 0 ? 0 : (w > 1 ? 1 : w);
      if (w == 1) return {0, 0, 0, 0, 0};
      if (!(w > 0)) return {1, 0, 0, 0, 0};
      q = exp10de(q / 20);   // aquí la Q va en decibelios
      const double t = M_PI * w, alfa = sin(t) / (2 * q), cs = cos(t), beta = (1 + cs) / 2;
      return normal(beta, -2 * beta, beta, 1 + alfa, -2 * cs, 1 - alfa);
    }
    if (!(w > 0 && w < 1)) return {0, 0, 0, 0, 0};
    if (!(q > 0)) return {1, 0, 0, 0, 0};
    const double t = M_PI * w, alfa = sin(t) / (2 * q), cs = cos(t);
    return normal(alfa, 0, -alfa, 1 + alfa, -2 * cs, 1 - alfa);
  }
  /** Hasta que su respuesta baja de 1/32768: pasado eso sin que le entre nada, Chromium lo calla de golpe y le deja la memoria */
  void medirCola(double fs) {
    const double d = c.a1 * c.a1 - 4 * c.a2, MINIMO = 1 / 32768.0;
    double n = 0;
    if (d > 0) {
      const double mas = (-c.a1 + sqrt(d)) / 2, menos = (-c.a1 - sqrt(d)) / 2, r1 = fabs(mas) >= fabs(menos) ? mas : menos, r2 = c.a2 / r1;
      const double c1 = (c.b0 * r1 * r1 + c.b1 * r1 + c.b2) / (r2 - r1), c2 = (c.b0 * r2 * r2 + c.b1 * r2 + c.b2) / (r2 - r1);
      n = 1 + log(MINIMO / (fabs(c1) + fabs(c2))) / log(fabs(r1));
    } else if (d < 0) {
      const double x = -c.a1 / 2, y = sqrt(-d) / 2, r = hypot(x, y);
      const double c1 = hypot(c.b0 * (x * x - y * y) + c.b1 * x + c.b2, 2 * c.b0 * x * y + c.b1 * y) / (2 * y);
      n = r == 1 ? 30 * fs : (c1 == 0 ? 0 : 1 + log(MINIMO / (2 * c1)) / log(r));
    } else n = c.a1 == 0 ? 2 : 30 * fs;   // dos raíces iguales: allí lo busca; aquí, el máximo
    suena = n / fs;
    suena = suena < 0 ? 0 : (suena > 30 ? 30 : suena);
  }
};

/** DelayNode. param 0: delayTime. El Synthi lo usa a 0, en los lazos: con otro valor, Chromium lo hace en simple y aquí no se ha comparado. */
struct Retardo : Pieza {
  double maximo = 1, fs = 48000; float* cinta[CANALES] = {}; int largo = 0, escribe = 0;
  double cola() const override { return maximo; }
  bool conCola() const override { return true; }
  int muestras() const { return N + (int)ceil(round(maximo * fs * 1024) / 1024); }
  size_t aparte(int n) const override { return n * muestras() * sizeof(float); }
  void recolocada(void* m, int n) override { largo = muestras(); escribe = 0; for (int k = 0; k < n; k++) cinta[k] = (float*)m + k * largo; }
  void calcular(const Reloj& r) override {
    param[0].muestras(r);
    int w = escribe;
    for (int k = 0; k < sale[0].canales; k++) {
      const float* e = entra[0].ve->c[k]; float* s = sale[0].c[k]; float* b = cinta[k];
      for (int i = 0, j = escribe; i < N; i++) { b[j] = e[i]; if (++j >= largo) j = 0; }
      w = escribe;
      for (int i = 0; i < N; i++) {
        double p = w + largo - param[0].v[i] * r.fs;
        if (p >= largo) p -= largo;
        const int a = (int)p, z = a + 1 >= largo ? a + 1 - largo : a + 1;
        const float f = (float)(p - a);
        s[i] = b[a] + f * (b[z] - b[a]);
        if (++w >= largo) w -= largo;
      }
    }
    escribe = w;
  }
};

/** ChannelSplitterNode y ChannelMergerNode */
struct Repartir : Pieza {
  bool sigueCanales() const override { return false; }
  void calcular(const Reloj&) override { for (int i = 0; i < salidas; i++) sale[i].copiar(0, *entra[0].ve, i); }
};
struct Juntar : Pieza {
  bool sigueCanales() const override { return false; }
  void calcular(const Reloj&) override { for (int i = 0; i < entradas; i++) sale[0].copiar(i, *entra[i].ve, 0); }
};
/** AudioDestinationNode: lo que suena está en entra[0].ve */
struct Destino : Pieza {};

/**
 * La base de un módulo: hace lo que Chromium con un AudioWorkletNode. Se calcula siempre, aunque no le entre ni le salga nada;
 * los canales de cada salida son fijos; recibe las salidas a cero, y cada parámetro con largo 1 si en el bloque no cambia.
 * El que herede escribe `tocar` y, si los tiene, `mensaje`; y avisa a la ventana con `avisar`. Una entrada sin cable: !entra[i].unida() (allí llega vacía).
 */
struct Modulo : Pieza {
  double cola() const final { return INFINITY; }
  bool calla(const Reloj&) const override { return false; }
  bool conCola() const override { return true; }
  bool sigueCanales() const override { return false; }
  virtual void tocar(const Reloj&) {}
  void calcular(const Reloj& r) final {
    for (int i = 0; i < params; i++) param[i].paraModulo(r);
    for (int i = 0; i < salidas; i++) for (int k = 0; k < sale[i].canales; k++) memset(sale[i].c[k], 0, N * sizeof(float));
    tocar(r);
  }
};

// --- Crearlas, con lo que traen de serie. Dan nullptr si no cabe, y `fallo` lo dice.
static inline Ganancia* ganancia(Taller& g) { auto* p = g.crear<Ganancia>(1, 1, 1); if (p) p->param[0].empezar(1, -FLT_MAX, FLT_MAX); return p; }
static inline Constante* constante(Taller& g) { auto* p = g.crear<Constante>(0, 1, 1); if (p) p->param[0].empezar(1, -FLT_MAX, FLT_MAX); return p; }
static inline Conformador* conformador(Taller& g) { return g.crear<Conformador>(1, 1, 0); }   // sin curva; se le da con Taller::curva
static inline Biquad* biquad(Taller& g, Biquad::Tipo tipo) {
  auto* p = g.crear<Biquad>(1, 1, 2);
  if (p) { p->tipo = tipo; p->param[0].empezar(350, 0, (float)(g.fs / 2)); p->param[1].empezar(1, -FLT_MAX, FLT_MAX); }
  return p;
}
static inline Retardo* retardo(Taller& g, double maximo) {
  Retardo modelo; modelo.maximo = maximo; modelo.fs = g.fs;
  auto* p = g.crear<Retardo>(1, 1, 1, &modelo);
  if (p) p->param[0].empezar(0, 0, (float)maximo);
  return p;
}
static inline Repartir* repartir(Taller& g, int n) { auto* p = g.crear<Repartir>(1, n, 0); if (p) g.canales(p, n, true, true); return p; }
/** Sin nada enchufado, en Chromium no cuenta para los canales de lo que tenga detrás: nace apagada */
static inline Juntar* juntar(Taller& g, int n) { auto* p = g.crear<Juntar>(n, 1, 0); if (p) { g.canales(p, 1, true, false); g.salida(p, 0, n); g.apagada(p); } return p; }
static inline Destino* destino(Taller& g, int canales, bool discreta = false) {
  auto* p = g.crear<Destino>(1, 0, 0);
  if (p) { g.canales(p, canales, true, discreta); g.destino(p); }
  return p;
}
/** `canales`, los de cada salida. Los parámetros se empiezan después, uno a uno. */
template <class T> T* modulo(Taller& g, int entradas, int salidas, const int* canales, int params) {
  T* p = g.crear<T>(entradas, salidas, params);
  if (!p) return nullptr;
  g.sola(p);
  for (int i = 0; i < salidas; i++) g.salida(p, i, canales[i]);
  return p;
}

}  // namespace grafo
