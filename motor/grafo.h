// El grafo de audio en C++: las piezas del navegador que usa el Synthi se cuelgan de aquí (piezas.h), y los módulos también.
// Copia lo que hace Chromium 143 (third_party/blink/renderer/modules/webaudio), con sus rarezas; cada una lleva su nota.
// Entre pieza y pieza, precisión simple, como en el navegador: el conformador y el biquad redondean ahí, y se nota a -120 dB.
#pragma once
#include <float.h>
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

/** De donde sale toda la memoria, al montar. Al calcular no se pide. */
struct Memoria {
  char* base = nullptr; size_t cabe = 0, usado = 0;
  void* pedir(size_t n) {
    const size_t desde = (usado + 15) & ~(size_t)15;
    if (desde + n > cabe) return nullptr;
    usado = desde + n;
    return memset(base + desde, 0, n);
  }
};

struct Reloj { double fs = 48000; int64_t trama = 0; double ahora() const { return trama / fs; } };

/** Unos canales de 128 muestras. `callado`: se sabe que son ceros; de eso dependen las colas. */
struct Bus {
  float* c[CANALES] = {}; bool callado[CANALES] = {}; int canales = 0, hay = 0;
  bool dar(Memoria& m, int n) {
    if (n > CANALES) return false;
    for (; hay < n; hay++) { if (!(c[hay] = (float*)m.pedir(N * sizeof(float)))) return false; callado[hay] = true; }
    canales = n;
    return true;
  }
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

struct Pieza;
struct Enlace { Pieza* de; int salida; Enlace* sig; };
/** Donde se enchufan salidas: una entrada o un parámetro. Se suman. */
struct Toma {
  Enlace* primero = nullptr;
  bool unida() const { return primero; }
  bool tiene(const Pieza* de, int salida) const { for (auto* e = primero; e; e = e->sig) if (e->de == de && e->salida == salida) return true; return false; }
  void poner(Enlace* e) { Enlace** p = &primero; while (*p) p = &(*p)->sig; *p = e; }
};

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
/** Lo que se le dice a una pieza desde fuera: qué, y un número o un bloque de datos suyo */
struct Mensaje { int que; double x; const void* datos; int octetos; };

/**
 * Una pieza. Para añadir una: heredar, decir en `calcular` cómo salen `sale` de `entra` y `param`, y crearla con Grafo::crear.
 * Un módulo hereda de Modulo (piezas.h), que se comporta como un worklet. Sin destructores: la memoria es del grafo.
 */
struct Pieza {
  Entrada* entra = nullptr; Bus* sale = nullptr; Parametro* param = nullptr;
  int entradas = 0, salidas = 0, params = 0;
  int pide = 2; bool explicita = false, discreta = false;   // channelCount, channelCountMode ('max' o 'explicit') y channelInterpretation
  bool sola = false;        // se calcula aunque su salida no vaya a ningún sitio (los worklets)
  int unidas = 0;           // cables que salen de ella
  int64_t sono = 0;         // hasta qué muestra le ha entrado algo
  Pieza* otra = nullptr;    // la siguiente del grafo
  // Para ordenar
  int vuelta = 0, toma = 0; Enlace* va = nullptr; Pieza* padre = nullptr;

  virtual void calcular(const Reloj&) {}
  /** Callada también hay que llevar sus parámetros */
  virtual void soloParametros(const Reloj& r) { for (int i = 0; i < params; i++) param[i].muestras(r); }
  /** Lo que sigue sonando sin que le entre nada (s) */
  virtual double cola() const { return 0; }
  virtual bool calla(const Reloj& r) const { return sono / r.fs + cola() < r.ahora(); }
  /** Han cambiado los canales de la entrada 0. De serie, salen los mismos. Falso, si no cabe. */
  virtual bool canales(Memoria& m, int n) { return !salidas || sale[0].dar(m, n); }
  virtual void mensaje(const Mensaje&) {}

  int canalesDe(const Entrada& e) const {
    if (explicita) return pide;
    int n = 1;
    for (auto* l = e.primero; l; l = l->sig) if (l->de->sale[l->salida].canales > n) n = l->de->sale[l->salida].canales;
    return n;
  }
  void procesar(const Reloj& r) {
    bool callan = true;
    for (int i = 0; i < entradas; i++) {
      Entrada& e = entra[i];
      if (e.primero && !e.primero->sig && !explicita) e.ve = &e.primero->de->sale[e.primero->salida];
      else {
        e.suma.callar();
        for (auto* l = e.primero; l; l = l->sig) e.suma.mezclar(l->de->sale[l->salida], discreta);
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
  for (auto* l = primero; l; l = l->sig) b.mezclar(l->de->sale[l->salida], false, fina ? n : 1);
  if (!fina) llenar(s, 0, n, s[0]);
  for (int i = 0; i < n; i++) { if (s[i] != s[i]) s[i] = defecto; s[i] = s[i] < min ? min : (s[i] > max ? max : s[i]); }
}

/** El grafo. Se monta parado (crear, conectar, montar) y se calcula de bloque en bloque. Lo que falla queda dicho en `fallo`. */
struct Grafo {
  Memoria mem; Reloj reloj;
  Pieza* primera = nullptr; Pieza** ultima = &primera; Pieza* destino = nullptr;
  Pieza** orden = nullptr; int cuantas = 0, piezas = 0, vuelta = 0;
  const char* fallo = nullptr;

  bool mal(const char* que) { if (!fallo) fallo = que; return false; }

  template <class T> T* crear(int entradas, int salidas, int params) {
    void* p = mem.pedir(sizeof(T));
    if (!p) { mal("no cabe otra pieza"); return nullptr; }
    T* t = new (p) T();
    t->entradas = entradas; t->salidas = salidas; t->params = params;
    if (!(t->entra = varios<Entrada>(entradas)) || !(t->sale = varios<Bus>(salidas)) || !(t->param = varios<Parametro>(params))) return nullptr;
    for (int i = 0; i < salidas; i++) if (!t->sale[i].dar(mem, 1)) { mal("no cabe otra pieza"); return nullptr; }
    *ultima = t; ultima = &t->otra; piezas++;
    return t;
  }
  /** Repetir un cable no hace nada, como en el navegador */
  bool conectar(Pieza* de, int salida, Pieza* a, int entrada = 0) {
    if (!de || !a || salida >= de->salidas || entrada >= a->entradas) return mal("esa toma no existe");
    return unir(de, salida, a->entra[entrada]);
  }
  bool conectarAParametro(Pieza* de, int salida, Pieza* a, int cual) {
    if (!de || !a || salida >= de->salidas || cual >= a->params) return mal("esa toma no existe");
    return unir(de, salida, a->param[cual]);
  }

  /**
   * El orden: desde el destino hacia atrás, cada una después de lo que le entra (primero las entradas, luego los parámetros),
   * que es como tira Chromium. En un lazo, la que se vuelve a encontrar ya visitada da su bloque anterior.
   */
  bool montar() {
    if (fallo) return false;
    vuelta++; cuantas = 0;
    if (!(orden = (Pieza**)mem.pedir(piezas * sizeof(Pieza*)))) return mal("no cabe el orden");
    if (destino) visitar(destino);
    for (Pieza* p = primera; p; p = p->otra) if (p->sola && !p->unidas) visitar(p);
    // Los canales salen de los que entran; con lazos, hasta que no cambie nada
    for (bool cambia = true; cambia;) {
      cambia = false;
      for (int i = 0; i < cuantas; i++) {
        Pieza* p = orden[i];
        for (int k = 0; k < p->entradas; k++) {
          const int n = p->canalesDe(p->entra[k]);
          if (n == p->entra[k].suma.canales) continue;
          cambia = true;
          if (!p->entra[k].suma.dar(mem, n) || (k == 0 && !p->canales(mem, n))) return mal("no caben los canales");
        }
      }
    }
    for (int i = 0; i < cuantas; i++) {
      Pieza* p = orden[i];
      for (int k = 0; k < p->entradas; k++) for (auto* l = p->entra[k].primero; l; l = l->sig)
        if (!p->discreta && deCine(l->de->sale[l->salida].canales, p->entra[k].suma.canales)) return mal("una mezcla de 4 o 6 canales, que no está");
      for (int k = 0; k < p->params; k++) for (auto* l = p->param[k].primero; l; l = l->sig)
        if (deCine(l->de->sale[l->salida].canales, 1)) return mal("una mezcla de 4 o 6 canales, que no está");
    }
    return true;
  }
  void bloque() { for (int i = 0; i < cuantas; i++) orden[i]->procesar(reloj); reloj.trama += N; }

 private:
  template <class T> T* varios(int n) {
    T* t = (T*)mem.pedir((n ? n : 1) * sizeof(T));
    if (!t) { mal("no cabe otra pieza"); return nullptr; }
    for (int i = 0; i < n; i++) new (t + i) T();
    return t;
  }
  bool unir(Pieza* de, int salida, Toma& t) {
    if (t.tiene(de, salida)) return true;
    auto* e = (Enlace*)mem.pedir(sizeof(Enlace));
    if (!e) return mal("no cabe otro cable");
    *e = {de, salida, nullptr};
    t.poner(e); de->unidas++;
    return true;
  }
  static Enlace* siguiente(Pieza* p) {
    while (!p->va) {
      if (++p->toma >= p->entradas + p->params) return nullptr;
      p->va = p->toma < p->entradas ? p->entra[p->toma].primero : p->param[p->toma - p->entradas].primero;
    }
    Enlace* e = p->va; p->va = e->sig;
    return e;
  }
  void visitar(Pieza* raiz) {
    const auto entrar = [this](Pieza* p, Pieza* padre) { p->vuelta = vuelta; p->toma = -1; p->va = nullptr; p->padre = padre; };
    if (raiz->vuelta == vuelta) return;
    entrar(raiz, nullptr);
    for (Pieza* p = raiz; p;) {
      Enlace* e = siguiente(p);
      if (!e) { orden[cuantas++] = p; p = p->padre; }
      else if (e->de->vuelta != vuelta) { entrar(e->de, p); p = e->de; }
    }
  }
};

}  // namespace grafo
