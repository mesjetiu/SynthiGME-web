// El osciloscopio del panel 2, un Gould OS300: lo de scopeCapture.worklet.js. Qué parte del aparato es cada cosa, allí y en module_research/oscilloscope/NOTAS.md.
// Lo que cambia, en lo que se ve: un agudo sale con su nivel entero también en los barridos lentos (allí solo se miraban las muestras), y cada punto, en su
// instante; en TV el disparo se afina entre muestras, y la imagen no baila; X-Y tiene tope también a lo ancho; y al encender o despertar no queda nada de antes.
// Lo que cambia por dentro: va de bloque en bloque y no de muestra en muestra, y los trazos salen en hojas (Hojas, en grafo.h).
#pragma once
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Osciloscopio : Modulo {
  enum { AJUSTES, DORMIR, PARAR };
  enum { X_Y, CH1, DUAL, CH2, ADD };                         // MODE
  enum { AC, GND, DC };
  static constexpr int TOMAS = 16, MEDIAS = TOMAS / 2, FASES = 256, DETRAS = MEDIAS + 1;   // el seno cardinal, y lo que va por detrás de la señal
  static constexpr int ANTES = 32, FINO = 4;                 // muestras que se guardan del bloque anterior; y puntos por muestra en los barridos lentos
  static constexpr double VISIBLE = 5.2, TOPE = 12;          // cm a cada lado, y a donde llega el amplificador
  static constexpr int POR_IMAGEN = 6;                       // barridos de cada canal que se dibujan en cada imagen, si son más cortos que ella
  static constexpr int ESPERAN = 4;                          // imágenes: la pantalla tampoco guarda más
  static constexpr double POCA_LUZ = 0.12;

  struct Canal { double gana, sube; int acoplo; };
  struct Ajustes {
    Canal c[2]; double x, amplia, segundosCm, espera, nivel, pendiente;
    int modo, fuente;                                        // fuente: 0 y 1, los canales; 2, EXT
    bool encendido, inv, troceado, linea, ac, tv, cuadro;
  };
  /** Un trazo a medio hacer. Los dos canales troceados van a la vez, y cada uno junta los suyos */
  struct Trazo {
    float* p; int cuantos = 0, canal = 1; bool vivo = false;
    bool hay = false; int64_t acaba = 0; double tBajo = 0, tAlto = 0; float bajo = 0, alto = 0;   // la centésima que se está mirando: su mínimo y su máximo, y cuándo
    void empezar(int c) { canal = c; vivo = true; cuantos = 0; hay = false; }
  };
  typedef float F4 __attribute__((vector_size(16)));

  // De fábrica
  double fs, barre, h, tvCorte, tvCae, tvCaeBloque, tvCuadro, lineaTras, imagen, aDc, aDcBloque, aDisparo, aDisparoBloque;
  float (*seno)[TOMAS]; int caben, cabenTrazos;
  // La señal, en cm: lo último del bloque de antes, y este
  float v[2][ANTES + N] = {}, d[ANTES + N] = {};             // `d`, lo que le llega al disparo
  float finos[2][FINO * N + 1], haz[2][FINO * N + 1]; bool fino[2], hecho[2]; int deQuien[2] = {};
  double dc[2] = {}, dcDisparo = 0, tvPico = 0, tvAntes = 0, tvLleno = 0;
  int64_t va = 0;                                            // la muestra que entra. Dormido no corre
  // El aparato. Los tiempos, en muestras
  enum { ARMADO, BARRIDO, ESPERA } estado = ARMADO;
  bool alto = false; double ultimo = -INFINITY, armado = MEDIAS - 1, acaba = 0; int toca = 1;   // `ultimo`, el último flanco; `toca`, en alternado
  double dibujado[3] = {-INFINITY, -INFINITY, -INFINITY}, sale_;                                // `sale_`, cuándo toca la próxima imagen
  Trazo trazo[2];
  /** La parte que se ve del barrido: de cuándo a cuándo, el instante del centro y las muestras por cm */
  struct { bool hay = false, lento = false; double de = 0, a = 0, centro = 0, porCm = 1, paso = 0, cubo = 1; int pasos = 0; int64_t sig = 0; } dib;
  double xyX = 0, xyY = 0;
  Ajustes aj; bool hayAjustes = false, dormido = false, parado = false, nuevo = true;
  double porCm = 1, espera = 0;

  bool montar(Taller& g, const Campos& o) {
    fs = g.fs; barre = entre(o.num("sweepCm", 11.7), 1, 100); h = entre(o.num("hysteresisCm", 0.17), 0, 10) / 2;
    const auto polo = [&](double hz, double cada) { return 1 - mates::exp(-2 * M_PI * hz * cada / fs); };
    aDc = polo(o.num("acCouplingHz", 1.6), 1); aDcBloque = polo(o.num("acCouplingHz", 1.6), N); aDisparo = polo(o.num("triggerAcHz", 7.2), 1); aDisparoBloque = polo(o.num("triggerAcHz", 7.2), N);
    lineaTras = o.num("brightLineSeconds", 0.05) * fs; tvCorte = o.num("tvSliceCm", 0.3);
    tvCae = mates::exp(-1 / (o.num("tvPeakSeconds", 0.05) * fs)); tvCaeBloque = mates::exp(-N / (o.num("tvPeakSeconds", 0.05) * fs)); tvCuadro = 1 - mates::exp(-1 / (o.num("tvFieldSeconds", 0.27e-3) * fs));
    sale_ = imagen = fs / entre(o.num("framesPerSecond", 60), 10, 1000);
    // Lo más que puede llevar una imagen: a 8 puntos por muestra (X-Y, o los dos canales), o los barridos cortos, de unos 420 puntos
    const int largo = (int)imagen + 2 * N, cortos = 2 * (int)(largo * POR_IMAGEN / imagen + 3);
    caben = (2 * FINO * largo > 420 * cortos ? 2 * FINO * largo : 420 * cortos) + 4 * cortos; cabenTrazos = 2 * cortos;
    seno = (float(*)[TOMAS])g.para(this, (FASES + 1) * sizeof *seno);
    for (Trazo& t : trazo) if (!(t.p = (float*)g.para(this, caben * 3 * sizeof(float)))) return false;
    if (!seno || !g.hojas(this, ESPERAN + 2, 3 * caben, 3 * cabenTrazos)) return false;
    for (int p = 0; p <= FASES; p++) {   // con ventana de Blackman, y exacto con la continua
      double f[TOMAS], suma = 0;
      for (int k = 0; k < TOMAS; k++) {
        const double x = k - (MEDIAS - 1) - (double)p / FASES, w = 0.42 + 0.5 * cos(M_PI * x / MEDIAS) + 0.08 * cos(2 * M_PI * x / MEDIAS);
        suma += f[k] = fabs(x) < 1e-9 ? 1 : fabs(x) >= MEDIAS ? 0 : w * sin(M_PI * x) / (M_PI * x);
      }
      for (int k = 0; k < TOMAS; k++) seno[p][k] = (float)(f[k] / suma);
    }
    Ajustes a; if (o.dame("settings.power")) { leerAjustes(o, a); poner(a); }
    return true;
  }

  static double entre(double x, double a, double b) { return x >= a ? (x > b ? b : x) : a; }   // lo que no es un número, al mínimo
  static void leerAjustes(const Campos& c, Ajustes& a) {
    const auto uno = [&](const char* k, double lo, double hi) { return entre(c.num(k), lo, hi); };
    const auto cual = [&](const char* k, const char* const* l, int n) { for (int i = 0; i < n; i++) if (c.es(k, l[i])) return i; return 0; };
    static const char* const MODOS[] = {"xy", "ch1", "dual", "ch2", "add"}; static const char* const ACOPLOS[] = {"ac", "gnd", "dc"}; static const char* const FUENTES[] = {"ch1", "ch2", "ext"};
    memset(&a, 0, sizeof a);
    a.encendido = c.num("settings.power"); a.modo = cual("settings.mode", MODOS, 5); a.inv = c.num("settings.invert");
    a.c[0] = {uno("settings.ch1.gain", -1e6, 1e6), uno("settings.ch1.position", -100, 100), cual("settings.ch1.coupling", ACOPLOS, 3)};
    a.c[1] = {uno("settings.ch2.gain", -1e6, 1e6), uno("settings.ch2.position", -100, 100), cual("settings.ch2.coupling", ACOPLOS, 3)};
    a.x = uno("settings.positionX", -100, 100); a.amplia = uno("settings.magnification", 1, 100);
    a.segundosCm = uno("settings.secondsPerCm", 1e-7, 100); a.espera = uno("settings.holdoff", 0, 10);   // de menos, el barrido no acabaría nunca de avanzar
    a.troceado = c.num("settings.chopped"); a.linea = c.num("settings.brightLine"); a.fuente = cual("settings.trigger.source", FUENTES, 3);
    a.ac = c.num("settings.trigger.ac"); a.tv = c.num("settings.trigger.tv"); a.cuadro = c.num("settings.trigger.tvField");
    a.pendiente = c.num("settings.trigger.slope") < 0 ? -1 : 1; a.nivel = uno("settings.trigger.level", -1e6, 1e6);
  }
  static bool entender(const Campos& c, Mensaje& m) {
    static thread_local Ajustes a;   // lo copia el taller, al recibirlo
    if (c.es("type", "settings") && c.dame("settings.power")) { leerAjustes(c, a); m.que = AJUSTES; m.datos = &a; m.octetos = sizeof a; return true; }
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == AJUSTES) { Ajustes a; memcpy(&a, m.datos, sizeof a); poner(a); }
    else if (m.que == DORMIR) { if ((dormido = m.x[0])) hoja().cuantosSimples = hoja().cuantosEnteros = 0; else despertar(); }
    else if (m.que == PARAR) parado = true;
  }
  void poner(const Ajustes& a) {
    const Ajustes antes = aj; aj = a; porCm = a.segundosCm * fs; espera = a.espera * fs;
    if (hayAjustes && a.encendido != antes.encendido) despertar();
    // Cambiar lo que va a lo ancho corta el trazo: lo dibujado hasta ahí no casa con lo que sigue
    else if (hayAjustes && (a.modo != antes.modo || a.segundosCm != antes.segundosCm || a.x != antes.x || a.amplia != antes.amplia || a.troceado != antes.troceado)) reempezar();
    hayAjustes = true;
  }
  void reempezar() {
    for (Trazo& t : trazo) { t.vivo = false; t.cuantos = 0; }
    dib.hay = false; estado = ARMADO; armado = va > DETRAS ? va - DETRAS : 0;
    for (double& x : dibujado) x = -INFINITY;
  }
  void despertar() { reempezar(); nuevo = true; hoja().cuantosSimples = hoja().cuantosEnteros = 0; }
  Hojas::Hoja& hoja() { return hojas->hoja[hojas->escribe]; }

  // --- Los amplificadores: de las entradas a `v` y `d`
  static double sano(float x) { return x == x ? (x < -100 ? -100 : (x > 100 ? 100 : x)) : 0; }   // una muestra rota, silencio: decisión nuestra
  const float* deEntrada(int k) const { return entra[k].unida() ? entra[k].ve->c[0] : nullptr; }
  static double media(const float* x) { double s = 0; if (x) for (int i = 0; i < N; i++) s += sano(x[i]); return s / N; }
  void amplificar() {
    for (int k = 0; k < 2; k++) {
      memmove(v[k], v[k] + N, ANTES * sizeof(float));
      const float* x = deEntrada(k); float* s = v[k] + ANTES; const Canal& c = aj.c[k];
      if (c.acoplo == AC) { double q = dc[k]; for (int i = 0; i < N; i++) { const double u = x ? sano(x[i]) : 0; q += aDc * (u - q); s[i] = (float)(c.gana * (u - q)); } dc[k] = q; continue; }
      dc[k] += aDcBloque * (media(x) - dc[k]);   // el condensador está, aunque no se oiga por él
      if (x && c.acoplo == DC) for (int i = 0; i < N; i++) s[i] = (float)(c.gana * sano(x[i])); else memset(s, 0, N * sizeof(float));
    }
    memmove(d, d + N, ANTES * sizeof(float));
    const float* g = aj.fuente < 2 ? v[aj.fuente] + ANTES : nullptr; float* s = d + ANTES;
    if (!aj.ac && !aj.tv) {
      dcDisparo += aDisparoBloque * (media(g) - dcDisparo);
      const double p = aj.pendiente, n = aj.nivel; for (int i = 0; i < N; i++) s[i] = (float)(p * ((g ? g[i] : 0) - n));
    } else for (int i = 0; i < N; i++) {
      double x = g ? g[i] : 0; dcDisparo += aDisparo * (x - dcDisparo); if (aj.ac) x -= dcDisparo;
      if (!aj.tv) { s[i] = (float)(aj.pendiente * (x - aj.nivel)); continue; }
      // TV: cuánto asoma la punta sobre el corte, que va `tvCorte` por debajo del pico. Los de cuadro, integrados: qué parte de la muestra asoma
      const double punta = aj.pendiente * x, cae = tvPico * tvCae, a = tvAntes, b = tvAntes = punta - (cae - tvCorte); tvPico = fmax(punta, cae);
      tvLleno += tvCuadro * ((a > 0 ? (b > 0 ? 1 : a / (a - b)) : (b > 0 ? b / (b - a) : 0)) - tvLleno);
      s[i] = (float)(aj.cuadro ? tvLleno - 0.5 : b);
    }
    if (!nuevo) return;   // recién despierto, lo de antes no se sabe: como si llevara así desde siempre
    nuevo = false; float* const tres[] = {v[0], v[1], d}; for (float* q : tres) for (int i = 0; i < ANTES; i++) q[i] = q[ANTES];
    alto = d[ANTES] > sube();
  }
  double sube() const { return aj.tv && !aj.cuadro ? 0 : h; }   // la punta ya va comparada: sin histéresis
  /** Dormido, los condensadores siguen lo que haya */
  void seguir() {
    double m[2]; for (int k = 0; k < 2; k++) dc[k] += aDcBloque * ((m[k] = media(deEntrada(k))) - dc[k]);
    if (!hayAjustes) return;
    const Canal* c = aj.fuente < 2 ? aj.c + aj.fuente : nullptr;
    dcDisparo += aDisparoBloque * ((c && c->acoplo != GND ? c->gana * (m[aj.fuente] - (c->acoplo == AC ? dc[aj.fuente] : 0)) : 0) - dcDisparo); tvPico *= tvCaeBloque;
  }

  // --- Entre muestra y muestra
  static F4 carga(const float* p) { F4 x; memcpy(&x, p, sizeof x); return x; }
  /** Lo que vale `q` (v o d) en el instante `t` */
  float entreMedias(const float* q, double t) const {
    const double n = floor(t); const float *c = seno[(int)((t - n) * FASES + 0.5)], *p = q + ((int64_t)n - (va - ANTES)) - MEDIAS + 1;
    F4 s = carga(p) * carga(c); for (int k = 4; k < TOMAS; k += 4) s += carga(p + k) * carga(c + k);
    return s[0] + s[1] + s[2] + s[3];
  }
  /** El tramo de este bloque, cuatro puntos por muestra: `finos[k][i]`, en el instante A + i / 4 */
  const float* afinar(int k) {
    float* s = finos[k]; if (fino[k]) return s;
    fino[k] = true; const float* p = v[k] + ANTES - DETRAS - 1;
    for (int i = 0; i <= N; i++) s[FINO * i] = p[i];
    for (int f = 1; f < FINO; f++) {
      const float* c = seno[f * FASES / FINO];
      for (int i = 0; i < N; i += 4) { F4 x = carga(p + i - MEDIAS + 1) * c[0]; for (int j = 1; j < TOMAS; j++) x += carga(p + i - MEDIAS + 1 + j) * c[j]; for (int j = 0; j < 4; j++) s[FINO * (i + j) + f] = x[j]; }
    }
    return s;
  }

  // --- El aparato, del instante A al B
  /** Dónde pasa el Schmitt a estar alto: la muestra que lo enseña. Entre ella y la anterior, `instante` dice cuándo */
  int flancos(int64_t A, int64_t B, int64_t* f) {
    const float s = (float)sube(), b = -s, *q = d - (va - ANTES); int n = 0;
    for (int64_t i = A + 1; i <= B; i++) { if (alto) alto = !(q[i] < b); else if (q[i] > s) { alto = true; f[n++] = i; } }
    return n;
  }
  double instante(int64_t i) const {
    const float* q = d + (i - (va - ANTES)); const double s = sube(), a = q[-1], b = q[0];
    if (a >= s) return i;
    if (porCm > 400) return i - 1 + (s - a) / (b - a);
    double de = i - 1, fin = i; for (int k = 0; k < 10; k++) { const double m = (de + fin) / 2; if (entreMedias(d, m) > s) fin = m; else de = m; }
    return (de + fin) / 2;
  }
  void barrer(int64_t A, int64_t B) {
    int64_t f[N]; const int n = flancos(A, B, f); int k = 0; constexpr int64_t NO = INT64_MIN; int64_t pasado = NO;   // `pasado`, el último que no ha disparado
    const auto alDia = [&] { if (pasado != NO) { ultimo = instante(pasado); pasado = NO; } };
    for (double ahora = A;;) {   // en cada vuelta pasa algo: un disparo, el fin del barrido o el de la espera
      if (estado == ARMADO) {
        const double desde = fmax(ahora, armado); double fuego = INFINITY;
        for (; k < n; k++) { if (f[k] >= desde) { const double t = instante(f[k]); if (t >= desde) { fuego = t; break; } } pasado = f[k]; }
        alDia();
        bool suyo = true; if (aj.linea) { const double libre = fmax(desde, ultimo + lineaTras); if (libre < fuego) { fuego = libre; suyo = false; } }
        if (fuego > B) return alDia();
        if (suyo) { ultimo = fuego; k++; }
        disparar(ahora = fuego);
      } else if (estado == BARRIDO) {
        if (dib.hay) dibujar(fmin(B, acaba));
        if (acaba > B) break;
        ahora = acaba; cerrar(); estado = ESPERA; armado = acaba + espera; if (aj.modo == DUAL) toca = 3 - toca;
      } else {
        if (armado > B) break;
        ahora = armado; estado = ARMADO;
      }
    }
    if (k < n) pasado = f[n - 1];
    alDia();
  }
  void disparar(double t) {
    estado = BARRIDO; acaba = t + barre * porCm; dib.hay = false;
    const bool dual = aj.modo == DUAL; const int primero = dual && !aj.troceado ? toca : aj.modo == CH2 ? 2 : 1;
    if (t - dibujado[primero] < imagen / POR_IMAGEN) return;
    const auto en = [&](double x) { return t + (x / aj.amplia + 5 - aj.x) * porCm; };
    const double de = fmax(t, en(-VISIBLE)), a = fmin(acaba, en(VISIBLE));
    if (a <= de) return;
    dibujado[primero] = t;
    dib.hay = true; dib.de = de; dib.a = a; dib.centro = t + (5 - aj.x) * porCm; dib.porCm = porCm / aj.amplia;
    // Con más de 10 muestras por cm, cuatro puntos por muestra, y de cada centésima o cincuentava de cm, el más bajo y el más alto. Con menos, 40 puntos por cm
    if ((dib.lento = dib.porCm > 10)) { dib.cubo = dib.porCm / (dib.porCm > 100 ? 100 : 50); dib.sig = (int64_t)ceil(de * FINO); }
    else { dib.pasos = (int)fmax(8, ceil((a - de) / fmax(1. / 16, dib.porCm / 40))); dib.paso = (a - de) / dib.pasos; dib.sig = 0; }
    trazo[0].empezar(primero); if (dual && aj.troceado) trazo[1].empezar(2);
  }
  void cerrar() {
    for (Trazo& t : trazo) if (t.vivo) { if (dib.lento) cerrarCubo(t); pasar(t, false); t.vivo = false; }
    dib.hay = false;
  }

  // --- El haz
  /** La altura es a·v1 + b·v2 + c, y el tope */
  struct Mezcla { float a, b, c; };
  Mezcla mezcla(int canal) const {
    const float s = aj.inv ? -1 : 1, p1 = (float)aj.c[0].sube, p2 = (float)aj.c[1].sube;
    return canal == 2 ? Mezcla{0, s, p2} : aj.modo == ADD ? Mezcla{1, s, p1 + p2} : Mezcla{1, 0, p1};   // ADD suma también las posiciones
  }
  static double topar(double y) { return y > TOPE ? TOPE : (y < -TOPE ? -TOPE : y); }
  double altura(const Mezcla& m, double t) const { return topar((m.a ? m.a * entreMedias(v[0], t) : 0) + (m.b ? m.b * entreMedias(v[1], t) : 0) + m.c); }
  void dibujar(double hasta) {
    if (!dib.lento) {
      for (; dib.sig <= dib.pasos; dib.sig++) {
        const double t = dib.de + dib.sig * dib.paso; if (t > hasta + 1e-9) break;
        for (Trazo& z : trazo) if (z.vivo) { const Mezcla m = mezcla(z.canal); punto(z, (t - dib.centro) / dib.porCm, altura(m, t)); }
      }
      return;
    }
    const int64_t cero = FINO * (va - DETRAS - 1), fin = (int64_t)floor(fmin(hasta, dib.a) * FINO);
    if (dib.sig > fin) return;
    for (int k = 0; k < 2; k++) if (trazo[k].vivo) {
      Trazo& z = trazo[k]; float* y = haz[k];
      if (!hecho[k] || z.canal != deQuien[k]) {
        hecho[k] = true; deQuien[k] = z.canal; const Mezcla m = mezcla(z.canal); const float *p = m.a ? afinar(0) : nullptr, *q = m.b ? afinar(1) : nullptr;
        for (int i = 0; i <= FINO * N; i++) { const float s = (p ? p[i] : 0) + (q ? m.b * q[i] : 0) + m.c; y[i] = s > (float)TOPE ? (float)TOPE : (s < -(float)TOPE ? -(float)TOPE : s); }
      }
      if (!z.cuantos && !z.hay) { const Mezcla m = mezcla(z.canal); punto(z, (dib.de - dib.centro) / dib.porCm, altura(m, dib.de)); }   // donde nace, justo
      for (int64_t i = dib.sig; i <= fin;) {
        if (!z.hay) {
          const double b = floor(((double)i / FINO - dib.centro) / dib.cubo) + 1;
          z.hay = true; z.acaba = (int64_t)ceil((dib.centro + b * dib.cubo) * FINO); if (z.acaba <= i) z.acaba = i + 1;
          z.bajo = z.alto = y[i - cero]; z.tBajo = z.tAlto = (double)i / FINO;
        }
        const int64_t j = z.acaba - 1 < fin ? z.acaba - 1 : fin; int ba = -1, al = -1;
        for (int q = (int)(i - cero); q <= (int)(j - cero); q++) { if (y[q] < z.bajo) { z.bajo = y[q]; ba = q; } if (y[q] > z.alto) { z.alto = y[q]; al = q; } }
        if (ba >= 0) z.tBajo = (double)(ba + cero) / FINO;
        if (al >= 0) z.tAlto = (double)(al + cero) / FINO;
        if (j == z.acaba - 1) cerrarCubo(z);
        i = j + 1;
      }
    }
    dib.sig = fin + 1;
  }
  void cerrarCubo(Trazo& z) {
    if (!z.hay) return;
    z.hay = false; const double b = (z.tBajo - dib.centro) / dib.porCm, a = (z.tAlto - dib.centro) / dib.porCm;
    if (b <= a) { punto(z, b, z.bajo); if (b < a) punto(z, a, z.alto); } else { punto(z, a, z.alto); punto(z, b, z.bajo); }
  }
  void poner(Trazo& z, double x, double y, double luz) {
    if (z.cuantos == caben) return;   // no pasa: `caben` es lo más que sale entre dos imágenes
    float* p = z.p + 3 * z.cuantos++; p[0] = (float)x; p[1] = (float)y; p[2] = (float)luz;
  }
  /** Da menos luz donde corre más */
  void punto(Trazo& z, double x, double y) {
    double luz = 1;
    if (z.cuantos) { const float* p = z.p + 3 * (z.cuantos - 1); const double dx = fmax(1e-6, fabs(x - p[0])), dy = y - p[1]; luz = fmax(POCA_LUZ, sqrt(dx / sqrt(dx * dx + dy * dy))); }
    poner(z, x, y, luz);
  }
  /** X-Y: CH1 mueve el haz a lo ancho y CH2 a lo alto, siempre encendido */
  void cruzar(int64_t A, int64_t B) {
    Trazo& z = trazo[0]; const double s = aj.inv ? -1 : 1, px = aj.x, py = aj.c[1].sube; const float *a = v[0] - (va - ANTES), *b = v[1] - (va - ANTES);
    if (!z.vivo) { z.empezar(2); xyX = a[A] + px; xyY = s * b[A] + py; poner(z, topar(xyX), topar(xyY), 1); }
    for (int64_t i = A + 1; i <= B; i++) {
      const double x = a[i] + px, y = s * b[i] + py, largo = sqrt((x - xyX) * (x - xyX) + (y - xyY) * (y - xyY));
      if (largo < 0.004) continue;   // quieto: ya está el último punto
      const int n = (int)fmin(2 * FINO, fmax(1, ceil(largo / 0.12))); const double luz = fmax(POCA_LUZ, fmin(1, sqrt(0.05 * 48000 / fs / largo)));
      for (int k = 1; k < n; k++) { const double t = i - 1 + (double)k / n; poner(z, topar(entreMedias(v[0], t) + px), topar(s * entreMedias(v[1], t) + py), luz); }
      poner(z, topar(x), topar(y), luz); xyX = x; xyY = y;
    }
  }

  // --- La imagen
  /** Lo que lleva un trazo, a la hoja. Si sigue, se queda con el último punto */
  void pasar(Trazo& z, bool sigue) {
    Hojas::Hoja& o = hoja();
    if (z.cuantos >= 2 && o.cuantosSimples + 3 * z.cuantos <= 3 * caben && o.cuantosEnteros + 3 <= 3 * cabenTrazos) {
      int32_t* e = o.enteros + o.cuantosEnteros; e[0] = z.canal; e[1] = o.cuantosSimples / 3; e[2] = z.cuantos; o.cuantosEnteros += 3;
      memcpy(o.simples + o.cuantosSimples, z.p, z.cuantos * 3 * sizeof(float)); o.cuantosSimples += 3 * z.cuantos;
    }
    if (!sigue) { z.cuantos = 0; return; }
    if (z.cuantos >= 2) { memcpy(z.p, z.p + 3 * (z.cuantos - 1), 3 * sizeof(float)); z.cuantos = 1; }
  }
  void tocar(const Reloj&) override {
    if (parado) return;
    if (!hayAjustes || !aj.encendido || dormido) return seguir();
    amplificar();
    fino[0] = fino[1] = hecho[0] = hecho[1] = false;
    const int64_t A = va - DETRAS - 1;
    if (aj.modo == X_Y) cruzar(A, A + N); else barrer(A, A + N);
    va += N;
    if (va < sale_) return;
    sale_ = fmax(sale_ + imagen, va);
    for (Trazo& z : trazo) if (z.vivo) { if (aj.modo == X_Y && z.cuantos == 1) poner(z, z.p[0], z.p[1], 1); pasar(z, true); }   // el punto quieto también se ve
    if (hoja().cuantosEnteros) entregarHoja();
  }
};
static const Ficha OSCILOSCOPIO = {"scope-capture", nullptr, 0, nullptr, 0, nacer<Osciloscopio>, Osciloscopio::entender, {"traces", "vertices", "strokes"}};

}  // namespace grafo
