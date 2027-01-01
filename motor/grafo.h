// El grafo de audio en C++: las piezas del navegador que usa el Synthi se cuelgan de aquí (piezas.h), y los módulos también.
// Copia lo que hace Chromium 143 (third_party/blink/renderer/modules/webaudio), con sus rarezas; cada una lleva su nota.
// Aquí está lo que hace el hilo del sonido: ni pide memoria, ni la suelta, ni espera. Lo demás (crear, conectar, soltar), en taller.h.
// Entre pieza y pieza, precisión simple, como en el navegador: el conformador y el biquad redondean ahí, y se nota a -120 dB.
#pragma once
#include <float.h>
#include <cmath>   // para std::isfinite: el clang de Android no la da con math.h
#include <math.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>
#if __has_include(<new>)
#include <new>
#else   // en WebAssembly, sin la biblioteca de C++
inline void* operator new(size_t, void* p) noexcept { return p; }
#endif

namespace grafo {

constexpr int N = 128, CANALES = 16, CITAS = 64;
/**
 * 10^x como en Chromium: la exponencial, en simple y bien redondeada. No con expf, que cada biblioteca la redondea a su manera: en
 * un paso alto muy grave (el del micrófono, a 20 Hz) la última cifra de la Q se nota a -90 dB.
 */
static inline double exp10de(double x) { return (float)exp((float)(x * 2.30258509299404568402)); }

// Lo que comparten los dos hilos. Con las del compilador, para no traer la biblioteca de C++ a WebAssembly.
template <class T> static inline T leer(const T& x) { T v; __atomic_load(&x, &v, __ATOMIC_ACQUIRE); return v; }
template <class T> static inline void dejar(T& x, T v) { __atomic_store(&x, &v, __ATOMIC_RELEASE); }

struct Reloj { double fs = 48000; int64_t trama = 0; double ahora() const { return trama / fs; } };

/** Unos canales de 128 muestras. `callado`: se sabe que son ceros; de eso dependen las colas. */
struct Bus {
  float* c[CANALES] = {}; bool callado[CANALES] = {}; int canales = 0;
  /** Memoria nueva, ya a cero, para `n` canales */
  void forma(float* m, int n) { canales = n; for (int k = 0; k < n; k++) { c[k] = m + k * N; callado[k] = true; } }
  void callar(int k) { if (!callado[k]) { memset(c[k], 0, N * sizeof(float)); callado[k] = true; } }
  void callar() { for (int k = 0; k < canales; k++) callar(k); }
  bool todoCallado() const { for (int k = 0; k < canales; k++) if (!callado[k]) return false; return true; }
  void copiar(int k, const Bus& de, int j) {
    if (de.callado[j]) { callar(k); return; }
    memcpy(c[k], de.c[j], N * sizeof(float)); callado[k] = false;
  }
  void sumar(int k, const Bus& de, int j, int n = N) {
    if (de.callado[j]) return;
    if (callado[k]) memcpy(c[k], de.c[j], n * sizeof(float));
    else for (int i = 0; i < n; i++) c[k][i] += de.c[j][i];
    callado[k] = false;
  }
  /** La mezcla de la norma: de mono a estéreo, a los dos; de estéreo a mono, la mitad de cada uno; lo demás, canal a canal. */
  void mezclar(const Bus& de, bool discreta, int n = N) {
    if (!discreta && de.canales == 1 && canales == 2) { sumar(0, de, 0, n); sumar(1, de, 0, n); return; }
    if (!discreta && de.canales == 2 && canales == 1) {
      for (int j = 0; j < 2; j++) for (int i = 0; i < n; i++) c[0][i] += 0.5f * de.c[j][i];
      callado[0] = false;   // Chromium lo da por sonando aunque sean ceros
      return;
    }
    for (int k = 0; k < canales && k < de.canales; k++) sumar(k, de, k, n);
  }
};
/** Las mezclas de cine de la norma (4 y 6 canales) no están: el Synthi no las usa, y montar() lo dice. */
static inline bool deCine(int de, int a) {
  const auto especial = [](int n) { return n == 1 || n == 2 || n == 4 || n == 6; };
  return de != a && especial(de) && especial(a) && (de > 2 || a > 2);
}

/** Donde se enchufan salidas: una entrada o un parámetro. Se suman. La lista es del plano, y no cambia mientras dura. */
struct Toma { const Bus* const* de = nullptr; int cables = 0; bool unida() const { return cables; } };

/** Una cita: poner un valor (tau 0) o ir hacia él. `nueva`: aún no la ha visto el cálculo. */
struct Cita { double t; double tau; float v; bool nueva; };

/** Un AudioParam: su valor, sus citas y la señal que le entra (en mono, sumada). */
struct Parametro : Toma {
  float valor = 0, defecto = 0, min = -FLT_MAX, max = FLT_MAX;
  bool porBloque = false;     // 'k-rate'
  int cuantas = 0, largo = 1; // largo: 1 si en este bloque no cambia, como lo recibe un worklet
  Cita citas[CITAS] = {};
  float v[N] = {};

  void empezar(float d, float mi, float ma, bool k = false) { valor = defecto = d; min = mi; max = ma; porBloque = k; }

  // --- Las órdenes. `ahora`, la hora del contexto. Dan falso si no caben más citas: quien llama ha de decirlo.
  /** `param.value = x`: el valor ya, y además una cita, como Chromium */
  bool poner(float x, double ahora) { fijar(x); return meter({ahora, 0, valor, true}, ahora); }
  bool ponerEn(float x, double t, double ahora) { return meter({t, 0, x, true}, ahora); }
  bool irHacia(float x, double t, double tau, double ahora) { return meter({t, tau, x, true}, ahora); }
  void cancelar(double t, double ahora) {
    if (t < ahora) t = ahora;
    for (int i = 0; i < cuantas; i++) if (citas[i].t >= t) { cuantas = i; return; }
  }

  // --- El cálculo
  /** Si en este bloque hay algo que calcular muestra a muestra (HasSampleAccurateValues) */
  bool seMueve(const Reloj& r) const {
    if (unida()) return true;
    if (!cuantas) return false;
    const double hasta = (r.trama + N) / r.fs;
    if (citas[0].t > hasta) return false;
    return cuantas >= 2 || citas[0].tau || !(citas[0].t < r.ahora());
  }
  /** El valor de este bloque. Rareza: sin señal que le entre, el de una cita fuera de los topes sale sin recortar. */
  float final(const Reloj& r) { float x; calcular(r, &x, 1, false); return x; }
  /** Los 128 en `v`, y si cambian */
  void muestras(const Reloj& r) {
    calcular(r, v, N, !porBloque);
    largo = 1;
    for (int i = 1; i < N; i++) if (v[i] != v[0]) { largo = N; break; }
  }
  /** Como lo recibe un worklet */
  void paraModulo(const Reloj& r) {
    if (seMueve(r) && !porBloque) { muestras(r); return; }
    const float x = final(r);
    for (float& y : v) y = x;
    largo = 1;
  }

 private:
  void fijar(float x) { valor = x < min ? min : (x > max ? max : x); }
  static void llenar(float* a, int de, int a_, float x) { for (int i = de; i < a_; i++) a[i] = x; }

  bool meter(Cita c, double ahora) {
    if (c.t < ahora) c.t = ahora;
    if (cuantas == CITAS) compactar(ahora);
    if (cuantas == CITAS) return false;
    int i = cuantas;
    for (; i > 0 && citas[i - 1].t > c.t; i--) citas[i] = citas[i - 1];
    citas[i] = c;
    cuantas++;
    return true;
  }
  /**
   * Una pieza que no se calcula (dormida) no gasta sus citas, y se le amontonan. Las nuevas ya pasadas empezarán todas en el
   * mismo instante, cuando despierte: de ellas solo cuentan el último valor puesto y la última rampa de detrás.
   */
  void compactar(double ahora) {
    int fin = 0, ini = 0;
    while (fin < cuantas && citas[fin].t <= ahora) { if (!citas[fin].nueva) ini = fin + 1; fin++; }
    int puesto = -1, rampa = -1;
    for (int i = ini; i < fin; i++) { if (!citas[i].tau) { puesto = i; rampa = -1; } else rampa = i; }
    int w = ini;
    for (int i = ini; i < cuantas; i++) if (i >= fin || i == puesto || i == rampa) citas[w++] = citas[i];
    cuantas = w;
  }
  /** Quita las `n` primeras, dejando siempre una */
  void quitar(int n) {
    if (cuantas <= 1) return;
    if (n > cuantas - 1) n = cuantas - 1;
    for (int i = n; i < cuantas; i++) citas[i - n] = citas[i];
    cuantas -= n;
  }
  /** Una rampa no llega nunca: Chromium la da por acabada a las diez constantes, o a e^-10 de su sitio */
  static bool acabada(float x, float a, double ahora, double desde, double tau) {
    constexpr float CERCA = 4.539992976248485e-05f;
    if (ahora > desde + 10.0f * tau) return true;
    return a == 0 ? fabs(x) < CERCA : fabs(a - x) < CERCA * fabs(x);
  }

  /** ValuesForFrameRangeImpl: `n` valores desde este bloque, a `ritmo` por segundo */
  float tramo(const Reloj& r, float* s, int n, double ritmo) {
    const double fs = r.fs, ahora = r.ahora();
    const int64_t ini = r.trama, fin = ini + n;
    float x = valor;
    if (!cuantas || fin / fs <= citas[0].t) { llenar(s, 0, n, x); return x; }
    // Las que llegan tarde empiezan ahora
    for (int i = 0; i < cuantas; i++) if (citas[i].nueva) { if (citas[i].t < ahora) citas[i].t = ahora; citas[i].nueva = false; }
    for (int i = 1; i < cuantas; i++) for (int j = i; j > 0 && citas[j - 1].t > citas[j].t; j--) { const Cita c = citas[j]; citas[j] = citas[j - 1]; citas[j - 1] = c; }
    const Cita& u = citas[cuantas - 1];
    if (u.t + 1.5 * N / fs < ahora && (!u.tau || acabada(x, u.v, ahora, u.t, u.tau))) {
      if (u.tau) x = u.v;
      llenar(s, 0, n, x); quitar(cuantas);
      return x;
    }
    int64_t va = ini; int w = 0;
    if (citas[0].t > ahora) {
      const double f = ceil(citas[0].t * fs);
      const int64_t m = (fin > f ? (int64_t)f : fin) - ini;
      w = (int)(m < n ? m : n);
      llenar(s, 0, w, x);
      va += w;
    }
    int saltada = 0;
    for (int i = 0; i < cuantas && w < n; i++) {
      const Cita& c = citas[i];
      const Cita* sig = i + 1 < cuantas ? &citas[i + 1] : nullptr;
      if (sig && sig->t < va / fs) {
        const double en = c.t * fs;   // un valor puesto hace menos de una muestra aún cuenta
        if (!(!c.tau && en <= va && va < en + 1)) { saltada = i; continue; }
      }
      const double t2 = sig ? sig->t : fin / fs + 1;
      const int64_t hastaAhi = fin > t2 * fs ? (int64_t)ceil(t2 * fs) : fin;
      int hasta = (int)(hastaAhi - ini < n ? hastaAhi - ini : n);
      if (hasta < w) hasta = w;
      if (!c.tau) { x = c.v; llenar(s, w, hasta, x); w = hasta; va = hastaAhi; continue; }
      const float a = c.v, tau = (float)c.tau, paso = (float)(1 - exp(-1 / (ritmo * tau)));
      const double en = c.t * fs;
      if (en <= va && va < en + 1) x = a + (x - a) * exp(-(va / fs - c.t) / tau);
      else x += (a - x) * paso;
      if (acabada(x, a, va / fs, c.t, tau)) { va += hasta - w; llenar(s, w, hasta, a); w = hasta; continue; }   // x se queda como iba: así es allí
      // De cuatro en cuatro, como el SSE de Chromium: redondea distinto que de una en una
      const float c1 = paso * (2 - paso), c2 = paso * ((paso - 3) * paso + 3), c3 = paso * (paso * ((4 - paso) * paso - 6) + 4);
      for (; w + 4 <= hasta; w += 4) {
        const float d = a - x;
        s[w] = x + d * 0.0f; s[w + 1] = x + d * paso; s[w + 2] = x + d * c1; s[w + 3] = x + d * c2;
        x += d * c3;
      }
      for (; w < hasta; w++) { s[w] = x; x += (a - x) * paso; }
      if (w >= 1) x = s[w - 1];
      va = hastaAhi;
    }
    if (saltada > 0) quitar(saltada - 1);
    llenar(s, w, n, x);
    return s[n - 1];
  }
  inline void calcular(const Reloj& r, float* s, int n, bool fina);
};

struct Entrada : Toma { Bus suma; const Bus* ve = nullptr; };

/** Lo que se le manda a una pieza. `datos` solo vive lo que dura la llamada: lo que haga falta después, se copia. */
struct Mensaje { int que; double x[4]; const void* datos; int octetos; bool deGolpe; };
/** Lo que una pieza cuenta a la ventana: quién, qué y hasta seis números */
struct Aviso { static constexpr int HOJAS = -1; int de, que; double x[6]; };   // HOJAS: que tiene hojas esperando (abajo), sin más números
/** La cola de los avisos: escribe el sonido y lee la ventana. Si nadie lee y se llena, el aviso se pierde y se cuenta. */
struct Avisos {
  static constexpr uint32_t CABEN = 4096;
  Aviso a[CABEN]; uint32_t escrito = 0, leido = 0, perdidos = 0;
  uint32_t hojasTiradas = 0;   // de todas las piezas
  bool poner(const Aviso& x) {
    if (!hueco()) { perder(); return false; }
    a[escrito % CABEN] = x;
    dejar(escrito, escrito + 1);
    return true;
  }
  /** Cuántos caben ahora: luego, los mismos o más. Lo pregunta el sonido */
  uint32_t hueco() const { return CABEN - (escrito - leer(leido)); }
  void perder() { dejar(perdidos, perdidos + 1); }
  bool sacar(Aviso& x) {
    if (leido == leer(escrito)) return false;
    x = a[leido % CABEN];
    dejar(leido, leido + 1);
    return true;
  }
};

/**
 * Lo que es muy grande para un aviso (un dibujo, un trozo de señal): hojas pedidas de antemano, que el sonido escribe y la ventana lee, en orden y siempre
 * enteras. Nadie espera a nadie. Si la ventana se retrasa, el sonido coge la más vieja de las que esperan, la vuelve a usar y la cuenta. Esperan hasta
 * `cuantas` menos 2: una la tiene quien escribe, y otra, quien lee. Las pide Taller::hojas; las dice decirAviso (ficha.h).
 */
struct Hojas {
  static constexpr int MAX = 8;
  struct Hoja { float* simples; int32_t* enteros; int cuantosSimples, cuantosEnteros; };
  Hoja hoja[MAX] = {};
  uint64_t estado = 0;   // las que esperan, 4 bits cada una, la más vieja abajo; desde el bit 32, cuántas son; desde el 40, un bit por cada una libre
  int escribe = 0, lee = -1; bool llamar = false;

  void empezar(int cuantas) { estado = (uint64_t)((1 << cuantas) - 2) << 40; }
  static int esperan(uint64_t e) { return e >> 32 & 15; }
  /** El sonido: la que escribía, a esperar, y coge otra, vacía. Da si se ha tirado una */
  bool entregar() {
    uint64_t e = leer(estado), s; int otra; bool tira;
    do {   // da otra vuelta solo si la ventana acaba de coger o soltar una
      uint64_t cola = e & 0xffffffffu, libres = e >> 40; int n = esperan(e);
      if ((tira = !libres)) { otra = cola & 15; cola >>= 4; n--; } else { otra = __builtin_ctzll(libres); libres &= libres - 1; }
      s = libres << 40 | (uint64_t)(n + 1) << 32 | cola | (uint64_t)escribe << 4 * n;
    } while (!cambiar(e, s));
    if (!esperan(e)) llamar = true;   // si ya había, la ventana está avisada o leyendo, y no para hasta que no queda ninguna
    escribe = otra; hoja[otra].cuantosSimples = hoja[otra].cuantosEnteros = 0;
    return tira;
  }
  /** La ventana: la más vieja, suya hasta que pida otra; nullptr, si no hay más, y entonces ya no tiene ninguna */
  const Hoja* tomar() {
    uint64_t e = leer(estado), s; int otra;
    do {
      otra = esperan(e) ? (int)(e & 15) : -1;
      s = otra < 0 ? e : (e & ~0xfffffffffull) | (uint64_t)(esperan(e) - 1) << 32 | (e & 0xffffffffu) >> 4;
      if (lee >= 0) s |= 1ull << (40 + lee);
    } while (!cambiar(e, s));
    lee = otra;
    return otra < 0 ? nullptr : hoja + otra;
  }
 private:
  bool cambiar(uint64_t& e, uint64_t s) { return __atomic_compare_exchange_n(&estado, &e, s, false, __ATOMIC_ACQ_REL, __ATOMIC_ACQUIRE); }
};

struct Nodo;   // lo que el taller sabe de una pieza
/**
 * Una pieza. Para añadir una: heredar, decir en `calcular` cómo salen `sale` de `entra` y `param`, y crearla con Taller::crear.
 * Un módulo hereda de Modulo (piezas.h), que se comporta como un worklet. Sin destructores: su memoria se pide con Taller::para.
 */
struct Pieza {
  Entrada* entra = nullptr; Bus* sale = nullptr; Parametro* param = nullptr;
  int entradas = 0, salidas = 0, params = 0, id = 0;
  bool explicita = false, discreta = false;   // channelCountMode y channelInterpretation
  int64_t sono = 0;         // hasta qué muestra le ha entrado algo
  double hasta = INFINITY;  // cuándo se le acaba la cola (s). Lo escribe el sonido y lo lee el taller
  uint32_t plano = 0;       // de qué plano son los cables que ve
  Avisos* avisos = nullptr;
  Hojas* hojas = nullptr;   // si enseña cosas grandes
  Nodo* nodo = nullptr;     // del taller: el sonido no lo toca

  // --- En el hilo del sonido: sin pedir memoria, sin esperar y sin escribir
  virtual void calcular(const Reloj&) {}
  /** Callada también hay que llevar sus parámetros */
  virtual void soloParametros(const Reloj& r) { for (int i = 0; i < params; i++) param[i].muestras(r); }
  /** Lo que sigue sonando sin que le entre nada (s) */
  virtual double cola() const { return 0; }
  virtual bool calla(const Reloj& r) const { return sono / r.fs + cola() < r.ahora(); }
  void decirCola(const Reloj& r) { dejar(hasta, sono / r.fs + cola()); }
  /** Ya tiene sus salidas con otros canales, porque han cambiado los de la entrada 0; `aparte`, lo que pidió para ellos, a cero */
  virtual void recolocada(void* aparte, int canales) { (void)aparte; (void)canales; }
  virtual void mensaje(const Mensaje&, const Reloj&) {}
  /** Falso, si no cabe: se ha perdido, y está contado */
  bool avisar(int que, double a = 0, double b = 0, double c = 0, double d = 0, double e = 0, double f = 0) { return avisos->poner({id, que, {a, b, c, d, e, f}}); }
  /** La hoja que se estaba escribiendo (`hojas->hoja[hojas->escribe]`), para la ventana. Si no cabe ni el aviso, lo lleva la siguiente */
  void entregarHoja() {
    if (hojas->entregar()) dejar(avisos->hojasTiradas, avisos->hojasTiradas + 1);
    if (hojas->llamar && avisos->hueco()) { avisar(Aviso::HOJAS); hojas->llamar = false; }
  }

  // --- En el taller. No pueden mirar nada que cambie al sonar.
  /** Si su salida lleva los canales de su entrada 0 */
  virtual bool sigueCanales() const { return true; }
  /** Octetos que necesita además, para `n` canales */
  virtual size_t aparte(int n) const { (void)n; return 0; }
  /** Si al soltarle lo último que le entraba sigue con su cola. La que no la tiene, Chromium la apaga: ni se calcula ni se la espera. La que sí, cuando se le acaba. */
  virtual bool conCola() const { return false; }

  void procesar(const Reloj& r) {
    bool callan = true;
    for (int i = 0; i < entradas; i++) {
      Entrada& e = entra[i];
      if (e.cables == 1 && !explicita) e.ve = e.de[0];
      else {
        e.suma.callar();
        for (int j = 0; j < e.cables; j++) e.suma.mezclar(*e.de[j], discreta);
        e.ve = &e.suma;
      }
      callan = callan && e.ve->todoCallado();
    }
    if (callan && calla(r)) {
      for (int i = 0; i < salidas; i++) sale[i].callar();
      soloParametros(r);
    } else {
      for (int i = 0; i < salidas; i++) for (int k = 0; k < sale[i].canales; k++) sale[i].callado[k] = false;
      calcular(r);
    }
    if (!callan) sono = r.trama + N;
    decirCola(r);
  }
};

inline void Parametro::calcular(const Reloj& r, float* s, int n, bool fina) {
  if (fina) {
    const float ultimo = tramo(r, s, n, r.fs);
    for (int i = 0; i < n; i++) s[i] = s[i] < min ? min : (s[i] > max ? max : s[i]);
    fijar(ultimo);
  } else {
    float x = valor, y;
    if (cuantas && !(r.ahora() < citas[0].t)) x = tramo(r, &y, 1, r.fs / N);
    llenar(s, 0, n, x);
    fijar(x);
  }
  if (!unida()) return;
  Bus b;
  b.c[0] = s; b.canales = 1;
  for (int j = 0; j < cables; j++) b.mezclar(*de[j], false, fina ? n : 1);
  if (!fina) llenar(s, 0, n, s[0]);
  for (int i = 0; i < n; i++) { if (s[i] != s[i]) s[i] = defecto; s[i] = s[i] < min ? min : (s[i] > max ? max : s[i]); }
}

/** El orden de cálculo y los cables. Lo hace entero el taller y ya no se toca; el sonido cambia uno por otro. */
struct Plano {
  struct Paso { Pieza* p; const Toma* tomas; };   // sus entradas y, detrás, sus parámetros
  struct Cambio { Pieza* p; Bus* bus; void* m; int canales; };   // sin bus: la pieza ya está recolocada
  uint32_t serie; int pasos, cambios; Paso* paso; Cambio* cambio;
};
struct Orden {
  enum Que { VALOR, CITA, RAMPA, CANCELAR, POR_BLOQUE, MEZCLA, MENSAJE, COLA, CALLAR } que;
  Pieza* p; int cual; float v; double t, tau; const Mensaje* m;
};
/** Lo que entra junto, en el mismo bloque: primero el plano, si cambia, y luego las órdenes, en su orden */
struct Tanda { Plano* plano; Orden* orden; int cuantas; };

#ifndef PROCESAR   // para medir pieza a pieza: tests/motor/piezas.prueba.cpp
#define PROCESAR(p, reloj) (p)->procesar(reloj)
#endif

/** El lado del sonido: recoge las tandas que hayan llegado y calcula un bloque. */
struct Grafo {
  static constexpr uint32_t TANDAS = 256;
  static constexpr int DE_UNA_VEZ = 1500;   // órdenes por bloque; una tanda sola entra entera, tenga las que tenga
  Reloj reloj; Pieza* destino = nullptr; const Plano* plano = nullptr;
  Tanda* cola[TANDAS] = {};
  uint64_t escritas = 0, vistas = 0;   // tandas: las que ha dejado el taller, y las que el sonido ha terminado
  int64_t hora = 0;                    // la de `reloj`, para leerla desde fuera
  uint32_t citasPerdidas = 0;          // las que no han cabido en su parámetro
  Avisos avisos;

  void bloque() {
    if (vistas != leer(escritas)) recoger();
    if (plano) for (int i = 0; i < plano->pasos; i++) {
      Pieza* p = plano->paso[i].p;
      if (p->plano != plano->serie) enchufar(p, plano->paso[i].tomas);
      PROCESAR(p, reloj);
    }
    reloj.trama += N;
    dejar(hora, reloj.trama);
  }

 private:
  static void poner(Toma& t, const Toma& x) { t.de = x.de; t.cables = x.cables; }
  void enchufar(Pieza* p, const Toma* t) {
    for (int i = 0; i < p->entradas; i++) poner(p->entra[i], *t++);
    for (int i = 0; i < p->params; i++) poner(p->param[i], *t++);
    p->plano = plano->serie;
  }
  void recoger() {
    const uint64_t hay = leer(escritas);
    uint64_t va = vistas;
    for (int hechas = 0; va != hay; va++) {
      const Tanda& t = *cola[va % TANDAS];
      if (hechas && hechas + t.cuantas > DE_UNA_VEZ) break;
      hechas += t.cuantas + 1;
      if (t.plano) cambiar(t.plano);
      for (int i = 0; i < t.cuantas; i++) hacer(t.orden[i]);
    }
    dejar(vistas, va);   // desde aquí, lo que quitaban ya se puede soltar
  }
  void cambiar(const Plano* nuevo) {
    plano = nuevo;
    for (int i = 0; i < nuevo->cambios; i++) {
      const Plano::Cambio& c = nuevo->cambio[i];
      if (c.bus) c.bus->forma((float*)c.m, c.canales); else { c.p->recolocada(c.m, c.canales); c.p->decirCola(reloj); }
    }
  }
  void hacer(const Orden& o) {
    const double ahora = reloj.ahora();
    bool cabe = true;
    switch (o.que) {
      case Orden::VALOR: cabe = o.p->param[o.cual].poner(o.v, ahora); break;
      case Orden::CITA: cabe = o.p->param[o.cual].ponerEn(o.v, o.t, ahora); break;
      case Orden::RAMPA: cabe = o.p->param[o.cual].irHacia(o.v, o.t, o.tau, ahora); break;
      case Orden::CANCELAR: o.p->param[o.cual].cancelar(o.t, ahora); break;
      case Orden::POR_BLOQUE: o.p->param[o.cual].porBloque = o.v != 0; break;
      case Orden::MEZCLA: o.p->explicita = o.cual & 1; o.p->discreta = o.cual & 2; break;
      case Orden::COLA: o.p->decirCola(reloj); break;
      case Orden::CALLAR: o.p->sale[o.cual].callar(); break;
      case Orden::MENSAJE: o.p->mensaje(*o.m, reloj); o.p->decirCola(reloj); break;
    }
    if (!cabe) dejar(citasPerdidas, citasPerdidas + 1);
  }
};

}  // namespace grafo
