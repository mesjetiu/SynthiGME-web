// El oscilador: synthOscillator.worklet.js, cuenta por cuenta y en su orden. Qué significa cada cosa, allí.
#pragma once
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Oscilador : Modulo {
  enum { PARAR, FASE, ONDA, MODO, DE_GOLPE, DORMIR };
  enum { FREQUENCY, MIN_FREQUENCY, MAX_FREQUENCY, DETUNE, PULSE_WIDTH, SYMMETRY, GAIN, SINE, SAW, TRI, PULSE, SIN_MANO };
  enum Onda { PULSO_, SENO_, TRIANGULO_, SIERRA_ };

  static constexpr double VOLTIOS = 4, SENO_TOPE = 4.056 / VOLTIOS, SENO_K = 1.4, SENO_DESPLAZA = 5, SENO_CORTE_HZ = 15400;
  static constexpr double SIERRA = 8.0 / 2 / VOLTIOS, TRIANGULO = 9.667 / 2 / VOLTIOS, PULSO = 8.18 / 2 / VOLTIOS;
  static constexpr double CORTE_FRECUENCIA_HZ = 8740, CORTE_PULSO_HZ = 159, YA_ESTA = 1e-13;
  static constexpr double MANDO_S = 0.05, MANDO_TOPE_S = 0.12, MANDO_ESPERA = 1.1, FUNDIDO_S = 0.005;
  static constexpr double SINC_GANANCIA = 0.47 * 4.3 * VOLTIOS, SINC_RECORTE = 2.6, SINC_MINIMO = 1, SINC_VENTANA_S = 41.7e-6;
  static constexpr int HISTORIA = 64;   // la ventana del sincronismo cabe hasta los 700 kHz

  static double redondo(double x) { return floor(x + 0.5); }   // Math.round
  static double mayor(double a, double b) { return a > b ? a : b; }
  static double menor(double a, double b) { return a < b ? a : b; }

  // --- La tangente hiperbólica, de una tabla que comparten todos y se llena al montar el primero
  static constexpr int TANH_PUNTOS = 64, TANH_HASTA = 10, TANH_CUANTOS = TANH_PUNTOS * TANH_HASTA + 4;
  static double* tabla() { static double t[TANH_CUANTOS]; return t; }
  static double tangente(const double* T, double x) {
    const double a = x < 0 ? -x : x;
    if (!(a < TANH_HASTA)) return x > 0 ? 1 : (x < 0 ? -1 : x);
    const double p = a * TANH_PUNTOS + 1;
    const int k = (int)p;
    const double t = p - k, u = t - 1, v = t - 2;
    const double y = u * v * ((t + 1) * T[k] / 2 - t * T[k - 1] / 6) + t * (t + 1) * (u * T[k + 2] / 6 - v * T[k + 1] / 2);
    return x < 0 ? -y : y;
  }

  /** Un mando: por dónde va, adónde, y las muestras de este bloque. `hay`: ya se le ha hecho su recta. */
  struct Mando {
    double v = 0, meta = NAN, quedan = 0, paso = 0, desde = -INFINITY;
    bool geometrica = false, hay = false;
    double m[N];
    void saltar(double a) { v = a; if (hay) { meta = a; quedan = 0; desde = -INFINITY; } }
    const double* quieto() { if (m[0] != v || m[N - 1] != v) for (double& x : m) x = v; return m; }
  };

  double fs, fase = 0, ahora = 0, minimo = -1, maximo = 22050, sinSuavizar = 0;
  double muestras, tope, fundido, aDetune, aPulso, aSeno, senoSale = 0;
  bool corre = true, dormido = false, multi = false, iniciado = false, haySenoSale = false;
  int onda = PULSO_, sinMano = 0, ventana, sitio = 0, disparado = 0;
  Mando freq, gain, width, symmetry, sine, saw, tri, pulse, detune;
  double hz[N];
  float historia[HISTORIA] = {};
  const double* T;

  static double unPolo(double corte, double sr) { return corte >= sr / 2 ? 1 : 1 - mates::exp(-2 * M_PI * corte / sr); }
  static int deOnda(const Campos& c) { return c.es("waveform", "sine") ? SENO_ : c.es("waveform", "triangle") ? TRIANGULO_ : c.es("waveform", "sawtooth") ? SIERRA_ : PULSO_; }

  bool montar(Taller& g, const Campos& o) {
    fs = g.fs;
    double* t = tabla();
    if (t[TANH_CUANTOS - 1] == 0) for (int i = 0; i < TANH_CUANTOS; i++) t[i] = ::tanh((i - 1) / (double)TANH_PUNTOS);
    T = t;
    multi = o.es("mode", "multi"); onda = deOnda(o);
    muestras = redondo(MANDO_S * fs); tope = redondo(MANDO_TOPE_S * fs); fundido = redondo(FUNDIDO_S * fs);
    aDetune = unPolo(CORTE_FRECUENCIA_HZ, fs); aPulso = unPolo(CORTE_PULSO_HZ, fs); aSeno = unPolo(SENO_CORTE_HZ, fs);
    ventana = (int)mayor(1, redondo(SINC_VENTANA_S * fs));
    if (2 * ventana + 1 > HISTORIA) return g.mal("el oscilador no llega a esa frecuencia de muestreo");
    freq.v = o.num("frequency", 440); gain.v = 1; width.v = symmetry.v = 0.5;
    Mando* const todos[] = {&freq, &gain, &width, &symmetry, &sine, &saw, &tri, &pulse, &detune};
    for (Mando* x : todos) for (double& y : x->m) y = NAN;
    return true;
  }

  static bool entender(const Campos& c, Mensaje& m) {
    if (c.es("type", "stop")) m.que = PARAR;
    else if (c.es("type", "resetPhase")) m.que = FASE;
    else if (c.es("type", "setWaveform")) { m.que = ONDA; m.x[0] = deOnda(c); }
    else if (c.es("type", "setMode")) { m.que = MODO; m.x[0] = c.es("mode", "multi"); }
    else if (c.es("type", "deGolpe")) { m.que = DE_GOLPE; m.x[0] = c.num("si"); }
    else if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); }
    else return false;
    return true;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    switch (m.que) {
      case PARAR: corre = false; break;
      case FASE: fase = 0; break;
      case ONDA: onda = (int)m.x[0]; break;
      case MODO: multi = m.x[0]; break;
      case DE_GOLPE: sinSuavizar = m.x[0] ? INFINITY : ceil(0.05 * fs / N); break;
      case DORMIR: if (dormido && !m.x[0]) iniciado = false; dormido = m.x[0]; break;
    }
  }

  // --- Los mandos
  /** Una recta hasta el último valor que ha llegado; la altura, en octavas. `bit`, el suyo en `sinMano`. */
  const double* girar(Mando& k, int cual, int bit, bool enOctavas = false) {
    double v = k.v;
    const double meta = param[cual].v[N - 1];
    k.hay = true;
    if (meta != k.meta) {
      const double espera = ceil(MANDO_ESPERA * (ahora - k.desde)), dura = espera > muestras && espera <= tope ? espera : muestras;
      k.geometrica = enOctavas && v > 0 && meta > 0;
      k.paso = k.geometrica ? mates::pow(meta / v, 1 / dura) : (meta - v) / dura;
      k.quedan = v == meta ? 0 : dura;
      k.meta = meta;
      k.desde = ahora;
    }
    if (k.quedan > 0 && sinMano & bit) {
      if (enOctavas) k.saltar(v = meta);
      else if (k.quedan > fundido) { k.quedan = fundido; k.paso = (meta - v) / fundido; }
    }
    if (k.quedan == 0) return k.quieto();
    const double paso = k.paso;
    const int hasta = (int)menor(N, k.quedan);
    if (k.geometrica) for (int i = 0; i < hasta; i++) k.m[i] = v *= paso;
    else for (int i = 0; i < hasta; i++) k.m[i] = v += paso;
    k.quedan -= hasta;
    if (k.quedan == 0) {
      v = meta;
      for (int i = hasta - 1; i < N; i++) k.m[i] = v;
    }
    k.v = v;
    return k.m;
  }

  /** Lo que llega con la tensión de la matriz, por el filtro de un polo de su circuito */
  const double* suavizar(Mando& k, int cual, double alfa) {
    const float* p = param[cual].v;
    double v = k.v;
    if (param[cual].largo > 1) for (int i = 0; i < N; i++) k.m[i] = v += alfa * (p[i] - v);
    else {
      const double meta = p[0];
      if (v == meta) return k.quieto();
      for (int i = 0; i < N; i++) k.m[i] = v += alfa * (meta - v);
      if (fabs(meta - v) < YA_ESTA) v = meta;
    }
    k.v = v;
    return k.m;
  }

  void frecuencias() {
    const double *mando = girar(freq, FREQUENCY, 1, true), *cents = suavizar(detune, DETUNE, aDetune);
    double antes = NAN, veces = 1;
    for (int i = 0; i < N; i++) {
      if (cents[i] != antes) veces = mates::pow(2, (antes = cents[i]) / 1200);
      const double v = mando[i] * veces;
      hz[i] = v > maximo ? mayor(minimo, maximo) : (v < minimo ? minimo : v);
    }
  }

  // --- Las ondas
  static double polyBlep(double t, double dt) {
    if (t < dt) { const double t0 = t / dt; return t0 + t0 - t0 * t0 - 1; }
    if (t > 1 - dt) { const double t0 = (t - 1) / dt; return t0 * t0 + t0 + t0 + 1; }
    return 0;
  }
  static double triangulo(double f) { return f < 0.5 ? 1 - 4 * f : 4 * f - 3; }
  static double sierra(double f, double dt) { return 2 * f - 1 - polyBlep(f, dt); }
  static double seno(const double* T, double t, double s) { return SENO_TOPE * tangente(T, -SENO_K * t - (s - 0.5) * 2 * SENO_DESPLAZA); }
  static double pulso(double f, double ancho, double dt) {
    const double w = mayor(0, menor(1, ancho)), p = f + 0.5 + w / 2, q = p >= 1 ? p - 1 : p;
    double s = q < w ? 1 : -1;
    s += polyBlep(q, dt);
    const double baja = q + 1 - w;
    s -= polyBlep(baja >= 1 ? baja - 1 : baja, dt);
    return s;
  }

  /** Un flanco le da la vuelta al triángulo: la fase pasa de p a 1 − p */
  void sincronizar(double entrada) {
    const double v = mayor(-SINC_RECORTE, menor(SINC_RECORTE, -entrada * SINC_GANANCIA));
    float* h = historia;
    const int n = 2 * ventana + 1, w = ventana, pos = sitio;
    h[pos] = (float)v;
    const double antes = h[(pos - w + n) % n], salto = v - antes, saltoAnterior = antes - h[(pos - 2 * w + n) % n];
    sitio = (pos + 1) % n;
    const double alto = fabs(salto);
    if (!(alto >= SINC_MINIMO && (alto >= 1.6 * SINC_RECORTE || alto >= 4 * fabs(saltoAnterior)))) {
      if (alto < SINC_MINIMO / 2) disparado = 0;
      return;
    }
    const int signo = salto > 0 ? 1 : -1;
    if (signo == disparado) return;
    disparado = signo;
    const bool sube = fase < 0.5;
    if (signo > 0 ? sube : !sube) {
      fase = 1 - fase;
      if (fase >= 1) fase -= 1;
    }
  }

  void una(const float* sinc) {
    frecuencias();
    const double *w = suavizar(width, PULSE_WIDTH, aPulso), *s = girar(symmetry, SYMMETRY, 2), *g = girar(gain, GAIN, 4);
    const double pico = SENO_TOPE * ::tanh(SENO_K);
    for (int i = 0; i < N; i++) {
      if (sinc) sincronizar(sinc[i]);
      const double dt = menor(hz[i] / fs, 0.5);
      double x;
      switch (onda) {
        case SENO_: x = seno(T, triangulo(fase), s[i]) / pico; break;
        case TRIANGULO_: x = triangulo(fase); break;
        case SIERRA_: x = sierra(fase, dt); break;
        default: x = pulso(fase, w[i], dt);
      }
      x *= g[i];
      for (int k = 0; k < sale[0].canales; k++) sale[0].c[k][i] = (float)x;
      fase += dt;
      if (fase >= 1) fase -= 1;
    }
  }

  void cuatro(const float* sinc) {
    frecuencias();
    const double *w = suavizar(width, PULSE_WIDTH, aPulso), *s = girar(symmetry, SYMMETRY, 2);
    const double *nSeno = girar(sine, SINE, 8), *nSierra = girar(saw, SAW, 16), *nTri = girar(tri, TRI, 32), *nPulso = girar(pulse, PULSE, 64);
    const auto suena = [](const double* x) { return x[0] != 0 || x[N - 1] != 0; };
    float *a = sale[0].c[0], *b = salidas > 1 ? sale[1].c[0] : nullptr;
    const bool haySeno = suena(nSeno), haySierra = suena(nSierra), hayTri = b && suena(nTri), hayPulso = b && suena(nPulso);
    double so = senoSale;
    bool haySo = haySeno && haySenoSale;
    double f = fase;
    for (int i = 0; i < N; i++) {
      if (sinc) { fase = f; sincronizar(sinc[i]); f = fase; }
      const double dt = menor(hz[i] / fs, 0.5), t = triangulo(f);
      double x = 0;
      if (haySeno) {
        const double y = seno(T, t, s[i]);
        so = haySo ? so + aSeno * (y - so) : y;
        haySo = true;
        x = so * nSeno[i];
      }
      if (haySierra) x += sierra(f, dt) * SIERRA * nSierra[i];
      a[i] = (float)x;
      if (b) {
        double y = 0;
        if (hayTri) y = t * TRIANGULO * nTri[i];
        if (hayPulso) y += pulso(f, w[i], dt) * PULSO * nPulso[i];
        b[i] = (float)y;
      }
      f += dt;
      if (f >= 1) f -= 1;
    }
    fase = f; senoSale = so; haySenoSale = haySo;
  }

  void tocar(const Reloj&) override {
    if (!corre) return;
    const auto ultimo = [this](int cual) { return (double)param[cual].v[N - 1]; };
    ahora += N;
    sinMano = (int)param[SIN_MANO].v[0];
    if (!iniciado || sinSuavizar > 0) {
      if (sinSuavizar > 0) sinSuavizar--;
      detune.v = param[DETUNE].v[0]; width.v = param[PULSE_WIDTH].v[0];
      freq.saltar(ultimo(FREQUENCY)); gain.saltar(ultimo(GAIN)); symmetry.saltar(ultimo(SYMMETRY));
      sine.saltar(ultimo(SINE)); saw.saltar(ultimo(SAW)); tri.saltar(ultimo(TRI)); pulse.saltar(ultimo(PULSE));
      iniciado = true;
    }
    const double suelo = param[MIN_FREQUENCY].v[0];
    if (suelo != minimo) {
      if (minimo >= 0) freq.saltar(ultimo(FREQUENCY));
      minimo = suelo;
    }
    maximo = param[MAX_FREQUENCY].v[0];
    if (dormido) return;
    const float* sinc = entra[0].unida() ? entra[0].ve->c[0] : nullptr;
    if (multi) cuatro(sinc); else una(sinc);
  }
};
static const Ficha::Param OSCILADOR_PARAMS[] = {
  {"frequency", 440, 1e-4f, 22050, false}, {"minFrequency", 0.01f, 0, 100, true}, {"maxFrequency", 22050, 0, 192000, true},
  {"detune", 0, -24000, 24000, false}, {"pulseWidth", 0.5f, -8, 8, false}, {"symmetry", 0.5f, 0, 1, false}, {"gain", 1, 0, 1, false},
  {"sineLevel", 0, 0, 1, false}, {"sawLevel", 0, 0, 1, false}, {"triLevel", 0, 0, 1, false}, {"pulseLevel", 0, 0, 1, false},
  {"sinMano", 0, 0, 127, true}};
static const Ficha OSCILADOR = {"synth-oscillator", OSCILADOR_PARAMS, 12, nullptr, 0, nacer<Oscilador>, Oscilador::entender};

}  // namespace grafo
