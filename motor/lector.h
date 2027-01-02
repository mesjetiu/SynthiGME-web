// El lector de órdenes: de una línea de texto (el formato, en apunta/LEEME.md) a lo que se le pide al taller. Va en el hilo del taller,
// nunca en el del sonido. Una orden que no se entiende o no puede ser no hace nada, y `fallo` dice cuál y por qué; las demás siguen.
// De un módulo que falta nace uno callado, con sus mismas entradas y salidas, y se apunta en `faltas`.
//   Lector l(taller);
//   por cada línea: l.linea(s, n) == Lector::TANDA  → lo de antes ya está entero: l.enviar(); lo de detrás es para el bloque l.bloque
#pragma once
#include <limits.h>
#include <initializer_list>
#include <stdio.h>
#include "entrada.h"
#include "modulos.h"

namespace grafo {

/** Lo que mide cada módulo. Con otras entradas o salidas leería fuera de su memoria: no se crea. Al añadir uno a modulos.h, su línea aquí. */
struct Forma { const char* nombre; int entradas, salidas; int canales[4]; };
static const Forma FORMAS[] = {
  {"echo-adl", 1, 1, {1, 0, 0}},
  {"envelope-follower", 1, 1, {1, 0, 0}},
  {"envelope-shaper", 8, 2, {1, 1, 0}},
  {"frequency-meter", 1, 1, {1, 0, 0}},
  {"keyboard", 0, 1, {3, 0, 0}},
  {"noise-generator", 0, 1, {1, 0, 0}},
  {"output-channel", 2, 4, {1, 1, 1, 1}},
  {"pitch-to-voltage-converter", 1, 1, {1, 0, 0}},
  {"random-cv", 0, 3, {1, 1, 1}},
  {"recording-capture-processor", 1, 0, {0, 0, 0}},
  {"ring-modulator", 2, 1, {1, 0, 0}},
  {"sequencer", 8, 1, {13, 0, 0}},
  {"scope-capture", 2, 1, {1, 0, 0}},
  {"slew-limiter", 1, 1, {1, 0, 0}},
  {"spring-reverb", 1, 1, {1, 0, 0}},
  {"synth-oscillator", 1, 2, {1, 1, 0}},
  {"synthi-filter", 1, 1, {1, 0, 0}},
};
static inline const Forma* formaDe(const char* nombre) {
  for (const Forma& f : FORMAS) if (!strcmp(f.nombre, nombre)) return &f;
  return nullptr;
}

struct Lector {
  enum Que { ORDEN, TANDA, MAL };
  /** Un módulo que falta, o una pieza que está a medias */
  struct Falta { char* nombre; int nacidos, llegan; Falta* sig; };   // llegan: cuántos han llegado, por los cables, a la salida

  Taller& t;
  int64_t bloque = -1;            // cuándo entra la tanda que se está leyendo
  uint32_t azar = 0;              // 0, el de apunta/azar.js; con otro número, otros dados
  const char* contexto = "";      // lo último que se le ha dicho: resume, suspend o close
  char fallo[320] = "";           // la última que se ha rechazado
  int64_t lineas = 1;             // con la cabecera
  int64_t hechas = 0, calladas = 0, rechazadas = 0;   // calladas: entendidas, pero eran para un módulo que falta
  Falta* faltas = nullptr;

  explicit Lector(Taller& taller, int canales = 2) : t(taller) {
    Nudo* n = nodos.nuevo(0);
    if (n) { n->clase = DESTINO; n->p = destino(t, canales); n->canales = canales; n->explicita = true; }
  }
  ~Lector() {
    for (int i = 0; i < datos.caben; i++) if (datos.a[i].id >= 0) free(datos.a[i].m);
    while (faltas) { Falta* f = faltas; faltas = f->sig; free(f->nombre); free(f); }
    free(copia); free(trozo); free(campos); free(vistos);
  }
  Lector(const Lector&) = delete;
  Lector& operator=(const Lector&) = delete;

  /** La primera línea: «motor 1 frecuencia bloques». Va aparte, porque el taller nace ya con su frecuencia. */
  static bool cabecera(const char* s, size_t n, double& fs, int64_t& bloques) {
    char x[80], *p[5]; int k = 0;
    if (n >= sizeof x || memchr(s, 0, n)) return false;
    memcpy(x, s, n); x[n] = 0;
    for (char* q = x; q && k < 5; k++) { p[k] = q; if ((q = strchr(q, ' '))) *q++ = 0; }
    return k == 4 && !strcmp(p[0], "motor") && !strcmp(p[1], "1") && numero(p[2], fs) && fs >= 3000 && fs <= 768000 && entero(p[3], bloques);
  }

  /** Una línea, sin su salto */
  Que linea(const char* s, size_t n) {
    lineas++;
    if (!n) return ORDEN;
    const char* antes = t.fallo; t.fallo = nullptr;
    porque = nullptr; callada = false;
    const Que q = leer(s, n);
    if (t.fallo && !porque) porque = t.fallo;
    t.fallo = antes;
    if (porque) {
      rechazadas++;
      const int k = snprintf(fallo, sizeof fallo, "línea %lld: %s: ", (long long)lineas, porque);
      size_t i = 0; for (; i < n && i < 120; i++) fallo[k + i] = s[i] >= 0 && s[i] < 32 ? '?' : s[i];
      fallo[k + i] = 0;
      return MAL;
    }
    if (q == ORDEN) (callada ? calladas : hechas)++;
    return q;
  }

  /** Un aviso, en JSON y con su «id»: `linea(texto)`, las veces que haga falta. De una pieza ya tirada, nada */
  template <class F> void decir(const Aviso& a, F&& linea) { if (Nudo* n = nodos.dame(a.de); n && n->ficha) decirAviso("id", a.de, *n->ficha, n->p, a, linea); }
  Pieza* piezaDeNodo(int id) { Nudo* n = nodos.dame(id); return n ? n->p : nullptr; }

  /** De dónde viene lo de fuera (entrada.h): lo leen las entradas que haya y las que nazcan. nullptr, de ningún sitio. Una cola la lee una entrada, la última */
  bool ponerTarjeta(ColaDeEntrada* c) {
    tarjeta = c;
    // La oye la última que se enchufa, y ha de ser la que ha nacido más tarde: de las viejas, la página puede no haberse deshecho todavía. La tabla no va por orden
    Nudo* ultima = nullptr;
    const auto una = [&](Nudo& n) { if (c) n.falta = nullptr; return enchufar(t, (DeFuera*)n.p, c); };
    for (int i = 0; i < nodos.caben; i++) if (Nudo& n = nodos.a[i]; n.id >= 0 && n.clase == DE_FUERA) {
      Nudo* antes = &n; if (!ultima || n.id > ultima->id) { antes = ultima; ultima = &n; }
      if (antes && !una(*antes)) return false;
    }
    return !ultima || una(*ultima);
  }

  /** Como Taller::enviar, y además mira qué módulos de los que faltan llegan a la salida */
  bool enviar() {
    if (faltas && hayCables) { mirar(); hayCables = false; }
    return t.enviar();
  }

 private:
  ColaDeEntrada* tarjeta = nullptr;
  enum Clase { DESTINO, GANANCIA, CONFORMADOR, CONSTANTE, BIQUAD, RETARDO, REPARTIR, JUNTAR, ANALIZADOR, DE_FUERA, MODULO, CALLADO };
  struct Nudo {
    int id = -1; Clase clase = DESTINO; Pieza* p = nullptr; const Ficha* ficha = nullptr; Falta* falta = nullptr;
    int canales = 2; bool explicita = false, discreta = false;
    bool tipo = false, llega = false; int marcha = 0;   // marcha: 1, arrancada; 2, parada
    uint64_t nacio = 0; uint32_t vista = 0;
  };
  struct Dato { int id = -1; void* m = nullptr; int octetos = 0; bool simple = false; };
  /** De un número a lo suyo. */
  template <class T> struct Tabla {
    T* a = nullptr; int cuantos = 0, caben = 0;
    ~Tabla() { free(a); }
    T* hueco(int id) { uint32_t i = (uint32_t)id * 2654435769u; while (a[i & (caben - 1)].id >= 0 && a[i & (caben - 1)].id != id) i++; return a + (i & (caben - 1)); }
    T* dame(int id) { if (!caben) return nullptr; T* x = hueco(id); return x->id == id ? x : nullptr; }
    /** Mueve los demás: lo que se tuviera de `dame` ya no vale */
    T* nuevo(int id) {
      if (2 * cuantos >= caben) {
        Tabla otra; otra.caben = caben ? 2 * caben : 64;
        if (!(otra.a = (T*)malloc(otra.caben * sizeof(T)))) return nullptr;
        for (int i = 0; i < otra.caben; i++) new (otra.a + i) T();
        for (int i = 0; i < caben; i++) if (a[i].id >= 0) *otra.hueco(a[i].id) = a[i];
        T* vieja = a; a = otra.a; caben = otra.caben; otra.a = vieja;
      }
      T* x = hueco(id); x->id = id; cuantos++;
      return x;
    }
    /** Lo quita, y arrima los de detrás para que se sigan encontrando. Mueve los demás, como `nuevo` */
    void fuera(int id) {
      if (!dame(id)) return;
      uint32_t i = (uint32_t)(hueco(id) - a), j = i; const uint32_t m = (uint32_t)caben - 1;
      for (a[i] = T(), cuantos--; a[j = (j + 1) & m].id >= 0;) {
        const T x = a[j]; a[j] = T(); *hueco(x.id) = x;
      }
    }
  };

  Tabla<Nudo> nodos; Tabla<Dato> datos;
  struct { const Ficha* f; int n; } nacidos[32]; int clases = 0;
  char* copia = nullptr; size_t cabeCopia = 0;
  char** trozo = nullptr; Campo* campos = nullptr; int cuantos = 0, cabenTrozos = 0;
  Nudo** vistos = nullptr; int cabenVistos = 0;
  const char* porque = nullptr; bool callada = false, hayCables = false; uint32_t pasada = 0;

  Que mal(const char* que) { if (!porque) porque = que; return MAL; }
  bool no(const char* que) { mal(que); return false; }

  // --- Leer
  /** Un número como lo escribe JavaScript, y nada más detrás. (strtod pide la configuración «C», que es la de fábrica.) */
  static bool numero(const char* s, double& x) {
    if (!strcmp(s, "NaN")) { x = NAN; return true; }
    const char* p = s + (*s == '-');
    if (!strcmp(p, "Infinity")) { x = p > s ? -INFINITY : INFINITY; return true; }
    const auto cifras = [&p] { const char* d = p; while (*p >= '0' && *p <= '9') p++; return p > d; };
    if (!cifras()) return false;
    if (*p == '.' && (p++, !cifras())) return false;
    if ((*p == 'e' || *p == 'E') && (p++, p += *p == '+' || *p == '-', !cifras())) return false;
    if (*p) return false;
    x = strtod(s, nullptr);
    return true;
  }
  static bool entero(const char* s, int64_t& x) {
    const size_t n = strlen(s);
    if (!n || n > 9 || strspn(s, "0123456789") != n) return false;
    x = strtol(s, nullptr, 10);
    return true;
  }
  static bool entero(const char* s, int& x) { int64_t y; if (!entero(s, y)) return false; x = (int)y; return true; }
  /** Un texto de JSON, con sus comillas; se deshace encima de sí mismo. nullptr, si está mal */
  static char* texto(char* s) {
    const auto hexa = [](const char* p) { int x = 0; for (int i = 0; i < 4; i++) { const char c = p[i]; const int d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 87 : c >= 'A' && c <= 'F' ? c - 55 : -1; if (d < 0) return -1; x = x * 16 + d; } return x; };
    char *p = s + 1, *w = s;
    for (; *p && *p != '"';) {
      if ((unsigned char)*p < 32) return nullptr;
      if (*p != '\\') { *w++ = *p++; continue; }
      static const char DE[] = "\"\\/bfnrt", A[] = "\"\\/\b\f\n\r\t";
      if (*++p != 'u') { const char* q = *p ? strchr(DE, *p) : nullptr; if (!q) return nullptr; *w++ = A[q - DE]; p++; continue; }
      int x = hexa(p + 1);
      if (x <= 0) return nullptr;   // un cero cortaría el texto
      p += 5;
      if (x >= 0xD800 && x < 0xDC00 && p[0] == '\\' && p[1] == 'u') { const int y = hexa(p + 2); if (y >= 0xDC00 && y < 0xE000) { x = 0x10000 + ((x - 0xD800) << 10) + (y - 0xDC00); p += 6; } }
      if (x < 0x80) *w++ = (char)x;
      else if (x < 0x800) { *w++ = (char)(0xC0 | x >> 6); *w++ = (char)(0x80 | (x & 63)); }
      else if (x < 0x10000) { *w++ = (char)(0xE0 | x >> 12); *w++ = (char)(0x80 | (x >> 6 & 63)); *w++ = (char)(0x80 | (x & 63)); }
      else { *w++ = (char)(0xF0 | x >> 18); *w++ = (char)(0x80 | (x >> 12 & 63)); *w++ = (char)(0x80 | (x >> 6 & 63)); *w++ = (char)(0x80 | (x & 63)); }
    }
    if (*p != '"' || p[1]) return nullptr;
    *w = 0;
    return s;
  }
  /** Los octetos, o -1. `m`, con sitio para tres de cada cuatro letras */
  static int base64(const char* s, uint8_t* m) {
    const size_t n = strlen(s); int w = 0;
    if (n % 4) return -1;
    for (size_t i = 0; i < n; i += 4) {
      uint32_t x = 0; int sobran = 0;
      for (int k = 0; k < 4; k++) {
        const char c = s[i + k];
        const int v = c >= 'A' && c <= 'Z' ? c - 'A' : c >= 'a' && c <= 'z' ? c - 71 : c >= '0' && c <= '9' ? c + 4 : c == '+' ? 62 : c == '/' ? 63 : -1;
        if (c == '=' && i + 4 == n && k > 1) sobran++; else if (v < 0 || sobran) return -1;
        x = x << 6 | (uint32_t)(v < 0 ? 0 : v);
      }
      for (int k = 0; k < 3 - sobran; k++) m[w++] = (uint8_t)(x >> (16 - 8 * k));
    }
    return w;
  }
  /** Un valor suelto. `hay`, falso si es de los que no dicen nada (null, undefined, [] y {}): el campo se quita. */
  bool valor(char* s, Campo& c, bool& hay) {
    c = {"", 0, nullptr, nullptr, 0}; hay = true;
    if (*s == '#') {
      int k; Dato* d = entero(s + 1, k) ? datos.dame(k) : nullptr;
      if (!d) return no("un dato que no ha llegado");
      c.datos = d->m; c.octetos = d->octetos;
    } else if (*s == '"') { if (!(c.texto = texto(s))) return no("un texto mal escrito"); }
    else if (!strcmp(s, "true")) c.num = 1;
    else if (!strcmp(s, "false")) c.num = 0;
    else if (!strcmp(s, "null") || !strcmp(s, "undefined") || !strcmp(s, "[]") || !strcmp(s, "{}")) hay = false;
    else if (!numero(s, c.num)) return no("un valor mal escrito");
    return true;
  }
  /** clave=valor, desde el trozo `de`. Da cuántos, o -1 */
  int leerCampos(int de) {
    int n = 0;
    for (int i = de; i < cuantos; i++) {
      char* igual = strchr(trozo[i], '='); bool hay;
      if (!igual || igual == trozo[i]) { mal("falta «clave=valor»"); return -1; }
      *igual = 0;
      if (!valor(igual + 1, campos[n], hay)) return -1;
      campos[n].clave = trozo[i];
      n += hay;
    }
    return n;
  }
  bool numeroDe(int i, double& x) { return numero(trozo[i], x) || no("un número mal escrito"); }
  /** Lo que admite un parámetro, que va en simple */
  bool cabe(double x) { return fabs(x) <= FLT_MAX || no("un valor que no cabe"); }
  bool hora(double x) { return (x >= 0 && x < 1e9) || no("una hora imposible"); }
  Nudo* nodo(const char* s) { int id; Nudo* n = entero(s, id) ? nodos.dame(id) : nullptr; if (!n) mal("un nodo que no ha nacido"); return n; }
  bool trozos(int menos, int mas) { return (cuantos >= menos && cuantos <= mas) || no(cuantos < menos ? "le falta algo" : "le sobra algo"); }

  static const char* const* nombresDe(Clase c) {
    static const char* const NADA[] = {nullptr}, *const G[] = {"gain", nullptr}, *const O[] = {"offset", nullptr}, *const B[] = {"frequency", "Q", nullptr}, *const D[] = {"delayTime", nullptr};
    return c == GANANCIA ? G : c == CONSTANTE ? O : c == BIQUAD ? B : c == RETARDO ? D : NADA;
  }
  int cual(const Nudo* n, const char* nombre) {
    if (n->ficha) { for (int i = 0; i < n->ficha->cuantosParams; i++) if (!strcmp(n->ficha->params[i].nombre, nombre)) return i; }
    else { const char* const* p = nombresDe(n->clase); for (int i = 0; p[i]; i++) if (!strcmp(p[i], nombre)) return i; }
    mal("un parámetro que no tiene");
    return -1;
  }
  /** «12.gain». De un módulo que falta no se sabe cuáles tiene: `callada`, y -1 */
  Nudo* parametro(char* s, int& k) {
    char* punto = strchr(s, '.'); k = -1;
    if (!punto || !punto[1]) { mal("falta el parámetro"); return nullptr; }
    *punto = 0;
    Nudo* n = nodo(s);
    if (!n) return nullptr;
    if (n->clase == CALLADO) { callada = true; return n; }
    return (k = cual(n, punto + 1)) < 0 ? nullptr : n;
  }

  /** La línea, partida por los espacios, en `trozo` */
  bool partir(const char* s, size_t n) {
    if (memchr(s, 0, n)) return no("un octeto que no es texto");
    if (n + 1 > cabeCopia) { free(copia); cabeCopia = 2 * n + 256; if (!(copia = (char*)malloc(cabeCopia))) { cabeCopia = 0; return no("no hay memoria"); } }
    memcpy(copia, s, n); copia[n] = 0;
    int hay = 1; for (const char* p = copia; (p = strchr(p, ' ')); p++) hay++;
    if (hay + 1 > cabenTrozos) {   // uno más, para el azar
      free(trozo); free(campos); cabenTrozos = 2 * hay + 64;
      trozo = (char**)malloc(cabenTrozos * sizeof(char*)); campos = (Campo*)malloc(cabenTrozos * sizeof(Campo));
      if (!trozo || !campos) { cabenTrozos = 0; free(trozo); free(campos); trozo = nullptr; campos = nullptr; return no("no hay memoria"); }
    }
    cuantos = 0;
    for (char* p = copia; p;) { trozo[cuantos++] = p; if ((p = strchr(p, ' '))) *p++ = 0; }
    for (int i = 0; i < cuantos; i++) if (!*trozo[i] && !(i == 3 && *trozo[0] == 'd')) return no("un espacio de más");
    return true;
  }

  Que leer(const char* s, size_t n) {
    if (!partir(s, n)) return MAL;
    if (trozo[0][1]) return mal("una orden desconocida");
    const char q = trozo[0][0];
    if (q == '@') {
      int64_t b;
      if (!trozos(2, 2)) return MAL;
      if (!entero(trozo[1], b)) return mal("una hora mal escrita");
      if (b < bloque) return mal("la hora va hacia atrás");
      bloque = b;
      return TANDA;
    }
    if (!strchr("dnvpe+-smkx", q)) return mal("una orden desconocida");
    if (bloque < 0) return mal("una orden fuera de tanda");
    const bool bien = q == 'd' ? dato() : q == 'n' ? nacer() : q == 'v' ? propiedad() : q == 'p' ? poner() : q == 'e' ? cita()
      : q == '+' ? cable(true) : q == '-' ? cable(false) : q == 's' ? marcha() : q == 'm' ? mensaje() : q == 'x' ? tirar() : estado();
    return bien ? ORDEN : mal("no ha podido ser");
  }

  // --- Cada orden
  bool dato() {
    static const struct { const char* n; int mide; } TIPOS[] = {{"f32", 4}, {"f64", 8}, {"u8", 1}, {"i32", 4}, {"u32", 4}};
    int k, mide = 0;
    if (!trozos(4, 4)) return false;
    if (!entero(trozo[1], k)) return no("un número mal escrito");
    for (const auto& x : TIPOS) if (!strcmp(x.n, trozo[2])) mide = x.mide;
    if (!mide) return no("un tipo de datos desconocido");
    if (datos.dame(k)) return no("ese dato ya había llegado");
    const size_t largo = strlen(trozo[3]);
    if (largo > (size_t)INT_MAX) return no("demasiados datos");
    auto* m = (uint8_t*)malloc(largo / 4 * 3 + 1);
    if (!m) return no("no hay memoria");
    const int octetos = base64(trozo[3], m);
    Dato* d = octetos < 0 || octetos % mide ? nullptr : datos.nuevo(k);
    if (!d) { free(m); return no("unos datos mal escritos"); }
    d->m = m; d->octetos = octetos; d->simple = !strcmp(trozo[2], "f32");
    return true;
  }

  bool nacer() {
    static const struct { const char* n; Clase c; } PIEZAS[] = {{"GainNode", GANANCIA}, {"WaveShaperNode", CONFORMADOR}, {"ConstantSourceNode", CONSTANTE}, {"BiquadFilterNode", BIQUAD},
      {"DelayNode", RETARDO}, {"ChannelSplitterNode", REPARTIR}, {"ChannelMergerNode", JUNTAR}, {"AnalyserNode", ANALIZADOR}, {"MediaStreamAudioSourceNode", DE_FUERA}, {"worklet", MODULO}};
    int id; const char* nombre;
    if (!trozos(3, INT_MAX)) return false;
    if (!entero(trozo[1], id)) return no("un número mal escrito");
    if (nodos.dame(id)) return no("ese nodo ya había nacido");
    Nudo x;
    for (const auto& p : PIEZAS) if (!strcmp(p.n, nombre = trozo[2])) x.clase = p.c;
    if (x.clase == DESTINO) return no("una pieza desconocida");
    if (x.clase == MODULO) return nacerModulo(id, x);
    double numeros[2] = {x.clase == DE_FUERA ? 2.0 : 6.0, 1};   // salidas, entradas o canales; y lo más que retrasa
    int van = 3;
    if (cuantos > 3 && (x.clase == REPARTIR || x.clase == JUNTAR || x.clase == RETARDO || x.clase == DE_FUERA)) {
      const char* clave = x.clase == REPARTIR ? "numberOfOutputs=" : x.clase == JUNTAR ? "numberOfInputs=" : x.clase == DE_FUERA ? "canales=" : "maxDelayTime=";
      if (!strncmp(trozo[3], clave, strlen(clave))) { if (!numero(trozo[3] + strlen(clave), numeros[x.clase == RETARDO])) return no("un número mal escrito"); van = 4; }
    }
    if (cuantos > van) return no("algo que esa pieza no trae al nacer: va aparte, con «v» o «p»");
    const int n = numeros[0] >= 1 && numeros[0] <= CANALES ? (int)numeros[0] : 0;
    if (!n) return no("no caben tantos canales");
    if (!(numeros[1] > 0 && numeros[1] < 180)) return no("un retardo imposible");
    switch (x.clase) {
      case CONFORMADOR: x.p = conformador(t); break;
      case CONSTANTE: x.p = constante(t); break;
      case BIQUAD: x.p = biquad(t, Biquad::PASO_BANDA); break;
      case RETARDO: x.p = retardo(t, numeros[1]); break;
      case REPARTIR: x.p = repartir(t, n); x.canales = n; x.explicita = x.discreta = true; break;
      case JUNTAR: x.p = juntar(t, n); x.canales = 1; x.explicita = true; break;
      case ANALIZADOR: x.p = analizador(t); x.ficha = &ANALIZADOR_FICHA; break;
      case DE_FUERA: {
        DeFuera* p = deFuera(t, n); x.p = p;
        if (p && tarjeta && !enchufar(t, p, tarjeta)) return no("la tarjeta no se ha podido enchufar");
        if (!tarjeta && !(x.falta = apuntarFalta(nombre))) return false;   // calla, y se dice
        break;
      }
      default: x.p = ganancia(t);
    }
    return guardar(id, x);
  }
  bool nacerModulo(int id, Nudo& x) {
    if (!trozos(7, INT_MAX)) return false;
    const char* nombre = trozo[3]; int entradas, salidas, canales[CANALES], hay = 0;
    if (!entero(trozo[4], entradas) || !entero(trozo[5], salidas) || entradas > 64 || salidas > CANALES || entradas + salidas == 0) return no("unas entradas o salidas imposibles");
    if (!strcmp(trozo[6], "-")) for (; hay < salidas; hay++) canales[hay] = 1;
    else for (char* p = trozo[6]; p; hay++) {
      char* coma = strchr(p, ','); if (coma) *coma++ = 0;
      if (hay == salidas || !entero(p, canales[hay]) || canales[hay] < 1 || canales[hay] > CANALES) return no("unos canales imposibles");
      p = coma;
    }
    if (hay != salidas) return no("unos canales imposibles");
    int n = leerCampos(7);
    if (n < 0) return false;
    if (!(x.ficha = fichaDe(nombre))) {
      x.clase = CALLADO; callada = true;
      if (!(x.falta = apuntarFalta(nombre))) return false;
      x.p = modulo<Modulo>(t, entradas, salidas, canales, 0);
      return guardar(id, x);
    }
    const Forma* f = formaDe(nombre);
    if (!f) return no("de ese módulo no se sabe cuánto mide: falta en FORMAS (lector.h)");
    if (entradas != f->entradas || salidas != f->salidas) return no("ese módulo no tiene esas entradas y salidas");
    for (int i = 0; i < salidas; i++) if (canales[i] != f->canales[i]) return no("ese módulo no tiene esos canales");
    // La semilla de apunta/azar.js: su nombre, y cuántos de ese nombre han nacido antes
    int* van = nacidosDe(x.ficha); if (!van) return no("no hay memoria");
    const int antes = *van;
    char cola[16]; snprintf(cola, sizeof cola, ":%d", antes);
    uint32_t h = 0x811c9dc5u; for (const char* p : {nombre, (const char*)cola}) for (; *p; p++) h = (h ^ (uint8_t)*p) * 0x01000193u;
    campos[n++] = {"azar", (double)(h ^ azar), nullptr, nullptr, 0};
    x.p = x.ficha->crear(t, *x.ficha, entradas, salidas, canales, {campos, n});
    if (!x.p) return no("ese módulo no nace con esas opciones");
    ++*van;
    return guardar(id, x);
  }
  /** Cuántos han nacido de esa clase, contando los que ya se han tirado */
  int* nacidosDe(const Ficha* f) {
    int i = 0; for (; i < clases; i++) if (nacidos[i].f == f) return &nacidos[i].n;
    if (clases == (int)(sizeof nacidos / sizeof *nacidos)) return nullptr;
    nacidos[clases++] = {f, 0};
    return &nacidos[i].n;
  }
  /** «x id»: la página la ha olvidado. Su número no se vuelve a usar. */
  bool tirar() {
    if (!trozos(2, 2)) return false;
    Nudo* n = nodo(trozo[1]);
    if (!n) return false;
    if (n->clase == DESTINO) return no("la salida no se tira");
    Pieza* p = n->p; nodos.fuera(n->id); t.quitar(p);
    return true;
  }
  bool guardar(int id, Nudo& x) {
    x.id = id; x.nacio = t.g.escritas;
    if (!x.p) return no("no hay memoria");
    x.p->id = id;
    Nudo* n = nodos.nuevo(id);
    if (!n) { t.quitar(x.p); return no("no hay memoria"); }
    *n = x;
    return true;
  }
  Falta* apuntarFalta(const char* nombre) {
    Falta** p = &faltas; while (*p && strcmp((*p)->nombre, nombre)) p = &(*p)->sig;
    if (!*p) {
      auto* f = (Falta*)malloc(sizeof(Falta)); char* s = (char*)malloc(strlen(nombre) + 1);
      if (!f || !s) { free(f); free(s); mal("no hay memoria"); return nullptr; }
      *f = {strcpy(s, nombre), 0, 0, nullptr}; *p = f;
    }
    (*p)->nacidos++;
    return *p;
  }

  bool propiedad() {
    if (!trozos(4, 4)) return false;
    Nudo* n = nodo(trozo[1]); Campo c; bool hay;
    if (!n || !valor(trozo[3], c, hay)) return false;
    const char* que = trozo[2]; const auto es = [que](const char* x) { return !strcmp(que, x); };
    const auto dice = [&c](const char* x) { return c.texto && !strcmp(c.texto, x); };
    if (es("channelCount") || es("channelCountMode") || es("channelInterpretation")) {
      int canales = n->canales; bool explicita = n->explicita, discreta = n->discreta;
      if (es("channelCount")) { if (c.texto || !(c.num >= 1 && c.num <= CANALES) || c.num != floor(c.num)) return no("no caben los canales"); canales = (int)c.num; }
      else if (es("channelCountMode")) { if (!dice("explicit") && !dice("max")) return no("un modo que no está"); explicita = dice("explicit"); }
      else { if (!dice("discrete") && !dice("speakers")) return no("una mezcla que no está"); discreta = dice("discrete"); }
      if ((n->clase == REPARTIR || n->clase == JUNTAR) && (canales != n->canales || explicita != n->explicita || (n->clase == REPARTIR && !discreta))) return no("a esa pieza no se le cambian los canales");
      n->canales = canales; n->explicita = explicita; n->discreta = discreta;
      return t.canales(n->p, canales, explicita, discreta);
    }
    if (es("curve") && n->clase == CONFORMADOR) {
      static const float NINGUNA = 0;
      if (!hay) return t.curva(n->p, &NINGUNA, 0);
      const Dato* d = datoDe(c);
      if (!d || !d->simple || d->octetos < 8) return no("una curva mal escrita");
      return t.curva(n->p, (const float*)d->m, d->octetos / 4);
    }
    if (es("oversample") && n->clase == CONFORMADOR) return dice("none") || no("el sobremuestreo no está");
    if (es("type") && n->clase == BIQUAD) {
      const auto tipo = dice("highpass") ? Biquad::PASO_ALTO : Biquad::PASO_BANDA; auto* b = (Biquad*)n->p;
      if (!dice("highpass") && !dice("bandpass")) return no("un tipo de filtro que no está");
      if (n->nacio != t.g.escritas && b->tipo != tipo) return no("cambiar de tipo un filtro que ya suena no está");
      if (n->nacio == t.g.escritas) b->tipo = tipo;   // el sonido aún no lo ha visto
      n->tipo = true;
      return true;
    }
    if (es("smoothingTimeConstant") && n->clase == ANALIZADOR) return (!c.texto && !c.datos && c.num >= 0) || no("un valor mal escrito");   // es de los espectros, que no están
    if (es("fftSize") && n->clase == ANALIZADOR) {
      const int largo = !c.texto && c.num >= Analizador::MENOS && c.num <= Analizador::MAS ? (int)c.num : 0;
      if (!largo || largo != c.num || largo & (largo - 1)) return no("un tamaño que no puede ser");
      if (n->nacio != t.g.escritas) return largo == ((Analizador*)n->p)->largo || no("cambiar de tamaño un analizador que ya suena no está");
      return ((Analizador*)n->p)->medida(t, largo);   // el sonido aún no lo ha visto
    }
    return no("una propiedad que no tiene");
  }
  const Dato* datoDe(const Campo& c) { for (int i = 0; i < datos.caben; i++) if (datos.a[i].id >= 0 && datos.a[i].m == c.datos) return datos.a + i; return nullptr; }

  bool poner() {
    double v; int k;
    if (!trozos(3, 3)) return false;
    Nudo* n = parametro(trozo[1], k);
    if (!n || !numeroDe(2, v) || !cabe(v)) return false;
    return callada || t.valor(n->p, k, (float)v);
  }
  bool cita() {
    int k; double x[3];
    if (!trozos(4, 6)) return false;
    const char* que = trozo[2];
    const int faltan = !strcmp(que, "cancelScheduledValues") ? 1 : !strcmp(que, "setValueAtTime") ? 2 : !strcmp(que, "setTargetAtTime") ? 3 : 0;
    if (!faltan) return no("una cita desconocida");
    if (!trozos(3 + faltan, 3 + faltan)) return false;
    Nudo* n = parametro(trozo[1], k);
    if (!n) return false;
    for (int i = 0; i < faltan; i++) if (!numeroDe(3 + i, x[i])) return false;
    if (!hora(x[faltan > 1])) return false;
    if (faltan > 1 && !cabe(x[0])) return false;
    if (faltan > 2 && !(x[2] >= 0 && x[2] <= FLT_MAX)) return no("una constante de tiempo imposible");
    if (callada) return true;
    return faltan == 1 ? t.cancelar(n->p, k, x[0]) : faltan == 2 ? t.ponerEn(n->p, k, (float)x[0], x[1]) : t.irHacia(n->p, k, (float)x[0], x[1], x[2]);
  }
  bool cable(bool pon) {
    int salida, k; Nudo *de, *a;
    if (!trozos(4, 5)) return false;
    if (!(de = nodo(trozo[1]))) return false;
    if (!entero(trozo[2], salida)) return no("un número mal escrito");
    if (pon && de->clase == BIQUAD && !de->tipo) return no("un filtro sin tipo es un paso bajo, que no está");
    hayCables = hayCables || pon;
    if (cuantos == 4) {
      if (!(a = parametro(trozo[3], k))) return false;
      if (callada) return salida < de->p->salidas || no("esa salida no existe");
      return pon ? t.conectarAParametro(de->p, salida, a->p, k) : t.soltarDeParametro(de->p, salida, a->p, k);
    }
    if (!(a = nodo(trozo[3]))) return false;
    if (!entero(trozo[4], k)) return no("un número mal escrito");
    return pon ? t.conectar(de->p, salida, a->p, k) : t.soltar(de->p, salida, a->p, k);
  }
  bool marcha() {
    double cuando = 0;
    if (!trozos(3, 4)) return false;
    Nudo* n = nodo(trozo[1]);
    if (!n) return false;
    if (n->clase != CONSTANTE) return no("esa pieza no se arranca ni se para");
    if (cuantos == 4 && strcmp(trozo[3], "undefined") && !numeroDe(3, cuando)) return false;
    if (!hora(cuando)) return false;
    if (!strcmp(trozo[2], "start")) {
      if (n->marcha) return no("ya se había arrancado");
      n->marcha = 1;
      return t.mensaje(n->p, Constante::EMPIEZA, cuando);
    }
    if (strcmp(trozo[2], "stop")) return no("ni «start» ni «stop»");
    if (!n->marcha) return no("no se había arrancado");
    if (cuando * t.fs > (double)leer(t.g.hora)) return no("parar más adelante no está");
    n->marcha = 2;
    return t.mensaje(n->p, Constante::PARA);
  }
  bool mensaje() {
    if (!trozos(3, INT_MAX)) return false;
    Nudo* n = nodo(trozo[1]);
    if (!n) return false;
    const int hay = leerCampos(2);
    if (hay < 0) return false;
    if (n->clase == CALLADO) return callada = true;
    if (!n->ficha) return no("a esa pieza no se le mandan mensajes");
    const Campos c{campos, hay}; Mensaje m{};
    if (!n->ficha->entender || !n->ficha->entender(c, m)) return no("un mensaje que el módulo no entiende");
    if (const Campo* d = c.dame("deGolpe")) m.deGolpe = d->texto ? *d->texto != 0 : d->num != 0;
    return t.mensaje(n->p, m);
  }
  bool estado() {
    if (!trozos(2, 2)) return false;
    for (const char* x : {"resume", "suspend", "close"}) if (!strcmp(x, trozo[1])) { contexto = x; return true; }
    return no("un estado desconocido");
  }
  static int64_t leer(const int64_t& x) { return grafo::leer(x); }

  /** Desde la salida hacia atrás, por los cables */
  void mirar() {
    if (cabenVistos < nodos.cuantos) { free(vistos); cabenVistos = 2 * nodos.cuantos; if (!(vistos = (Nudo**)malloc(cabenVistos * sizeof(Nudo*)))) { cabenVistos = 0; return; } }
    int hay = 0; pasada++;
    const auto ver = [&](Nudo* n) { if (n && n->vista != pasada) { n->vista = pasada; vistos[hay++] = n; } };
    ver(nodos.dame(0));
    for (int i = 0; i < hay; i++) {
      Nudo* n = vistos[i];
      if (n->falta && !n->llega) { n->llega = true; n->falta->llegan++; }
      for (int k = 0; k < n->p->entradas + n->p->params; k++) for (const Cable* c = n->p->nodo->toma[k]; c; c = c->sig) ver(nodos.dame(c->de->p->id));
    }
  }
};

}  // namespace grafo
