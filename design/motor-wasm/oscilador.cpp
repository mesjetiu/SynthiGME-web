// El oscilador: synthOscillator.worklet.js en modo 'multi', cuenta por cuenta. Lo que significa cada cosa está explicado allí.
#include "comun.h"

constexpr double VOLTIOS = 4;
constexpr double SENO_TOPE = 4.056 / VOLTIOS, SENO_K = 1.4, SENO_DESPLAZA = 5, SENO_CORTE_HZ = 15400;
constexpr double SIERRA = 8.0 / 2 / VOLTIOS, TRIANGULO = 9.667 / 2 / VOLTIOS, PULSO = 8.18 / 2 / VOLTIOS;
constexpr double CORTE_FRECUENCIA_HZ = 8740, CORTE_PULSO_HZ = 159, YA_ESTA = 1e-13;
constexpr double MANDO_S = 0.05, MANDO_TOPE_S = 0.12, MANDO_ESPERA = 1.1;
constexpr double SINC_GANANCIA = 0.47 * 4.3 * VOLTIOS, SINC_RECORTE = 2.6, SINC_MINIMO = 1, SINC_VENTANA_S = 41.7e-6;

/** Un parámetro del bloque: una muestra o las n. */
struct Param { const float* v; int n; };
/** Los once, en el orden de parameterDescriptors. */
struct Parametros { Param frequency, minFrequency, maxFrequency, detune, pulseWidth, symmetry, gain, sineLevel, sawLevel, triLevel, pulseLevel; };

struct Mando {
  double v, meta, quedan, paso, desde;
  bool geometrica;
  double bloque[MUESTRAS];
  void nuevo(double de) { v = de; meta = NAN; quedan = paso = 0; desde = -INFINITY; geometrica = false; for (double& x : bloque) x = NAN; }
  void saltar(double a) { v = meta = a; quedan = 0; desde = -INFINITY; }
  void llenar(int n) { if (bloque[0] != v || bloque[n - 1] != v) for (int i = 0; i < n; i++) bloque[i] = v; }
};

struct Oscilador {
  double fs, phase, ahora, muestras, tope, minimo, maximo, aDetune, aPulso, aSeno, sineOut;
  Mando freq, gain, width, symmetry, sine, saw, tri, pulse, detune;
  double hz[MUESTRAS];
  float historia[64];
  int ventana, sitio, disparado, sinSuavizar;
  bool iniciado, haySineOut, dormido;

  static double unPolo(double corte, double sr) {
    if (corte >= sr / 2) return 1;
    return 1 - exp(-2 * M_PI * corte / sr);
  }

  const double* girar(Mando& m, Param p, int n, bool enOctavas = false) {
    double v = m.v;
    const double meta = p.v[p.n - 1];
    if (meta != m.meta) {
      const double espera = ceil(MANDO_ESPERA * (ahora - m.desde));
      const double dura = espera > muestras && espera <= tope ? espera : muestras;
      m.geometrica = enOctavas && v > 0 && meta > 0;
      m.paso = m.geometrica ? pow(meta / v, 1 / dura) : (meta - v) / dura;
      m.quedan = v == meta ? 0 : dura;
      m.meta = meta;
      m.desde = ahora;
    }
    if (m.quedan == 0) { m.llenar(n); return m.bloque; }
    const double paso = m.paso;
    const int hasta = (int)menor(n, m.quedan);
    if (m.geometrica) for (int i = 0; i < hasta; i++) m.bloque[i] = v *= paso;
    else for (int i = 0; i < hasta; i++) m.bloque[i] = v += paso;
    m.quedan -= hasta;
    if (m.quedan == 0) {
      v = meta;
      for (int i = hasta - 1; i < n; i++) m.bloque[i] = v;
    }
    m.v = v;
    return m.bloque;
  }

  const double* suavizar(Mando& m, Param p, int n, double alpha) {
    double v = m.v;
    bool seMueve = false;
    for (int i = 1; i < p.n && !seMueve; i++) seMueve = p.v[i] != p.v[0];
    if (seMueve) {
      for (int i = 0; i < n; i++) m.bloque[i] = v += alpha * (p.v[i] - v);
    } else {
      const double meta = p.v[0];
      if (v == meta) { m.llenar(n); return m.bloque; }
      for (int i = 0; i < n; i++) m.bloque[i] = v += alpha * (meta - v);
      if (fabs(meta - v) < YA_ESTA) v = meta;
    }
    m.v = v;
    return m.bloque;
  }

  void sincronizar(double entrada) {
    const double v = mayor(-SINC_RECORTE, menor(SINC_RECORTE, -entrada * SINC_GANANCIA));
    float* h = historia;
    const int n = 2 * ventana + 1, w = ventana, pos = sitio;
    h[pos] = (float)v;
    const double antes = h[(pos - w + n) % n];
    const double salto = v - antes;
    const double saltoAnterior = antes - h[(pos - 2 * w + n) % n];
    sitio = (pos + 1) % n;
    const double alto = fabs(salto);
    const bool flanco = alto >= SINC_MINIMO && (alto >= 1.6 * SINC_RECORTE || alto >= 4 * fabs(saltoAnterior));
    if (!flanco) {
      if (alto < SINC_MINIMO / 2) disparado = 0;
      return;
    }
    const int signo = salto > 0 ? 1 : -1;
    if (signo == disparado) return;
    disparado = signo;
    const bool sube = phase < 0.5;
    if (signo > 0 ? sube : !sube) {
      phase = 1 - phase;
      if (phase >= 1) phase -= 1;
    }
  }

  static inline double polyBlep(double t, double dt) {
    if (t < dt) { const double t0 = t / dt; return t0 + t0 - t0 * t0 - 1; }
    if (t > 1 - dt) { const double t0 = (t - 1) / dt; return t0 * t0 + t0 + t0 + 1; }
    return 0;
  }

  void bloque(const float* sinc, const Parametros& p, float* fueraA, float* fueraB, int n) {
    ahora += n;
    if (!iniciado || sinSuavizar > 0) {
      if (sinSuavizar > 0) sinSuavizar--;
      detune.v = p.detune.v[0];
      width.v = p.pulseWidth.v[0];
      const auto saltar = [](Mando& m, Param q) { m.saltar(q.v[q.n - 1]); };
      saltar(freq, p.frequency); saltar(gain, p.gain); saltar(symmetry, p.symmetry);
      saltar(sine, p.sineLevel); saltar(saw, p.sawLevel); saltar(tri, p.triLevel); saltar(pulse, p.pulseLevel);
      iniciado = true;
    }
    const double suelo = p.minFrequency.v[0];
    if (suelo != minimo) {
      if (minimo >= 0) freq.saltar(p.frequency.v[p.frequency.n - 1]);
      minimo = suelo;
    }
    maximo = p.maxFrequency.v[0];
    if (dormido) {
      for (int i = 0; i < n; i++) fueraA[i] = fueraB[i] = 0;
      return;
    }

    const double* mando = girar(freq, p.frequency, n, true);
    const double* cents = suavizar(detune, p.detune, n, aDetune);
    double antes = NAN, veces = 1;
    for (int i = 0; i < n; i++) {
      if (cents[i] != antes) veces = pow(2, (antes = cents[i]) / 1200);
      const double v = mando[i] * veces;
      hz[i] = v > maximo ? mayor(minimo, maximo) : (v < minimo ? minimo : v);
    }
    const double* ancho = suavizar(width, p.pulseWidth, n, aPulso);
    const double* simetria = girar(symmetry, p.symmetry, n);
    const double* nSeno = girar(sine, p.sineLevel, n);
    const double* nSierra = girar(saw, p.sawLevel, n);
    const double* nTri = girar(tri, p.triLevel, n);
    const double* nPulso = girar(pulse, p.pulseLevel, n);
    const auto suena = [n](const double* x) { return x[0] != 0 || x[n - 1] != 0; };
    const bool haySeno = suena(nSeno), haySierra = suena(nSierra), hayTri = suena(nTri), hayPulso = suena(nPulso);
    double so = sineOut;
    bool haySo = haySeno && haySineOut;
    double phase = this->phase;

    for (int i = 0; i < n; i++) {
      if (sinc) {
        this->phase = phase;
        sincronizar(sinc[i]);
        phase = this->phase;
      }
      const double dt = menor(hz[i] / fs, 0.5);
      const double t = phase < 0.5 ? 1 - 4 * phase : 4 * phase - 3;
      double a = 0;
      if (haySeno) {
        const double seno = SENO_TOPE * tanhDeTabla(-SENO_K * t - (simetria[i] - 0.5) * 2 * SENO_DESPLAZA);
        so = haySo ? so + aSeno * (seno - so) : seno;
        haySo = true;
        a = so * nSeno[i];
      }
      if (haySierra) a += (2 * phase - 1 - polyBlep(phase, dt)) * SIERRA * nSierra[i];
      fueraA[i] = (float)a;

      double b = 0;
      if (hayTri) b = t * TRIANGULO * nTri[i];
      if (hayPulso) {
        const double w = mayor(0, menor(1, ancho[i]));
        double f = phase + 0.5 + w / 2;
        if (f >= 1) f -= 1;
        double muestra = f < w ? 1 : -1;
        muestra += polyBlep(f, dt);
        const double baja = f + 1 - w;
        muestra -= polyBlep(baja >= 1 ? baja - 1 : baja, dt);
        b += muestra * PULSO * nPulso[i];
      }
      fueraB[i] = (float)b;

      phase += dt;
      if (phase >= 1) phase -= 1;
    }
    this->phase = phase;
    sineOut = so;
    haySineOut = haySo;
  }
};

SALE Oscilador* oscilador_nuevo(double fs, double frecuencia) {
  Oscilador* o = (Oscilador*)reservar(sizeof(Oscilador));
  o->fs = fs;
  o->phase = o->ahora = o->sineOut = 0;
  o->muestras = floor(MANDO_S * fs + 0.5);
  o->tope = floor(MANDO_TOPE_S * fs + 0.5);
  o->minimo = -1;
  o->maximo = 22050;
  o->aDetune = Oscilador::unPolo(CORTE_FRECUENCIA_HZ, fs);
  o->aPulso = Oscilador::unPolo(CORTE_PULSO_HZ, fs);
  o->aSeno = Oscilador::unPolo(SENO_CORTE_HZ, fs);
  o->freq.nuevo(frecuencia); o->gain.nuevo(1); o->width.nuevo(0.5); o->symmetry.nuevo(0.5);
  o->sine.nuevo(0); o->saw.nuevo(0); o->tri.nuevo(0); o->pulse.nuevo(0); o->detune.nuevo(0);
  o->ventana = (int)mayor(1, floor(SINC_VENTANA_S * fs + 0.5));
  for (float& x : o->historia) x = 0;
  o->sitio = o->disparado = o->sinSuavizar = 0;
  o->iniciado = o->haySineOut = o->dormido = false;
  return o;
}
/** `sinc`, nulo si no hay nada enchufado. */
SALE void oscilador_bloque(Oscilador* o, const float* sinc, const Parametros* p, float* a, float* b, int n) { o->bloque(sinc, *p, a, b, n); }
SALE void oscilador_dormir(Oscilador* o, int si) { if (o->dormido && !si) o->iniciado = false; o->dormido = si; }
SALE void oscilador_deGolpe(Oscilador* o, int bloques) { o->sinSuavizar = bloques; }
