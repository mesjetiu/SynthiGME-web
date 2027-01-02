// El sonido que viene de fuera. Dos cosas: la cola en que la tarjeta (o una prueba, o un fichero) deja lo que llega, y la pieza que lo saca en el grafo.
// Nadie espera a nadie, y ninguno de los dos pide memoria. Lo que se ha decidido, y por qué, en LEEME.md («Estado: N15»):
//   no llega a tiempo   lo último baja a cero en 5 ms, calla hasta que vuelve a haber colchón, y sube en otros 5. Se cuenta (`cortes`, `mudas`)
//   sobra               se salta hasta dejar solo el colchón, con la misma rampa. Se cuenta (`saltos`, `tiradas`; y `perdidas`, si ni cabía)
//   otra frecuencia, u otro reloj   se remuestrea, y si el reloj es otro, el ritmo sigue al de la tarjeta poco a poco, a menos de un cent
//   se desenchufa       como si no llegara, sin contarlo. Lo que llegue después, entra solo
//   muestra rota        la que no es un número o pasa de un millón, cero. Se cuenta (`rotas`)
#pragma once
#include "entreMuestras.h"
#include "piezas.h"

namespace grafo {

struct DeFuera;
/**
 * Un escritor (la tarjeta) y un lector (la pieza). Es de quien la abre, y dura más que los dos: para cerrarla, antes `enchufar` otra cosa, y que el grafo
 * haya visto esa tanda (`vistas`). `colchon`: lo que queda esperando recién llegado un trozo, en muestras de la tarjeta; es el retraso. Ha de cubrir
 * un trozo de la tarjeta y lo que el sonido calcule de una vez; con las dos cosas en el mismo turno, el trozo menos 128.
 * `mismoReloj`: la tarjeta es la que pide el sonido. A otra frecuencia, la razón es exacta y no hay nada que seguir.
 */
struct ColaDeEntrada {
  static constexpr int MAS_TOMAS = 320;
  double fs = 0; int canales = 0, colchon = 0; bool mismoReloj = false;
  // Lo que se cuenta. Las tres primeras y `tiradas`, el sonido; las otras dos, la tarjeta
  uint32_t cortes = 0, mudas = 0, saltos = 0, tiradas = 0, perdidas = 0, rotas = 0;

  // --- Fuera del sonido
  bool abrir(double hz, int cuantos, int espera, bool mismo) {
    cerrar();
    if (!(hz >= 3000 && hz <= 768000) || cuantos < 1 || cuantos > CANALES || espera < 0 || espera > (1 << 20)) return false;
    fs = hz; canales = cuantos; colchon = espera; mismoReloj = mismo;
    for (caben = 8192; caben < hz / 4 + 4.0 * espera; caben *= 2) {}
    return (m = (float*)calloc((size_t)canales * (caben + MAS_TOMAS), sizeof(float)));
  }
  void cerrar() { free(m); m = nullptr; escrito = leido = rotura = 0; perdiendo = rompe = sin = false; cortes = mudas = saltos = tiradas = perdidas = rotas = 0; duenno = nullptr; }
  ColaDeEntrada() = default;
  ColaDeEntrada(const ColaDeEntrada&) = delete;
  ColaDeEntrada& operator=(const ColaDeEntrada&) = delete;
  ~ColaDeEntrada() { free(m); }

  // --- En el hilo de la tarjeta
  /** `n` muestras de cada canal, entrelazadas */
  void meter(const float* x, int n) { const float* c[CANALES]; for (int k = 0; k < canales; k++) c[k] = x + k; meter(c, n, canales); }
  /** O cada canal por su lado, y el que no venga (nullptr), en silencio. Si no caben no entra ninguna, ni las siguientes hasta que haya media cola libre */
  void meter(const float* const* x, int n, int salto = 1) {
    if (n <= 0) return;
    const int64_t va = escrito, libres = caben - (va - leer(leido));
    if (n > libres || (perdiendo && libres < caben / 2)) { perdiendo = rompe = true; dejar(perdidas, perdidas + (uint32_t)n); return; }
    perdiendo = false;
    if (rompe) { dejar(rotura, va); rompe = false; }
    if (sin) dejar(sin, false);
    uint32_t malas = 0;
    for (int k = 0; k < canales; k++) {
      static constexpr float CERO = 0;
      float* c = canal(k); const float* e = x[k] ? x[k] : &CERO; const int paso = x[k] ? salto : 0;
      for (int i = 0; i < n; i++, e += paso) {
        const float y = *e; const bool bien = fabsf(y) <= 1e6f; malas += !bien;   // un NaN tampoco lo cumple
        const int64_t j = (va + i) & (caben - 1);
        c[j] = bien ? y : 0; if (j < MAS_TOMAS) c[caben + j] = c[j];   // repetido al final, para leer siempre seguido
      }
    }
    if (malas) dejar(rotas, rotas + malas);
    dejar(escrito, va + n);
  }
  /** Ya no va a llegar nada: que no se cuente como corte. Si llega algo, es que se ha vuelto a enchufar */
  void desenchufar() { dejar(sin, true); rompe = true; }

  // --- En el hilo del sonido
  float* canal(int k) const { return m + (size_t)k * (caben + MAS_TOMAS); }
  const float* desde(int k, int64_t i) const { return canal(k) + (i & (caben - 1)); }   // seguidas, hasta MAS_TOMAS
  float* m = nullptr; int64_t caben = 0;
  int64_t escrito = 0, leido = 0;   // cuántas han entrado; y hasta dónde ya no hacen falta
  int64_t rotura = 0;               // lo de antes de aquí y lo de después no van seguidos
  bool sin = false, perdiendo = false, rompe = false;
  const DeFuera* duenno = nullptr;  // quién la lee: el último que la ha enchufado. Solo lo toca el sonido
};

/** MediaStreamAudioSourceNode: lo que entra de fuera, con sus canales. Sin cola, silencio. */
struct DeFuera : Pieza {
  enum { TABLA, ENCHUFAR };
  static constexpr int FASES = 256;
  struct Enchufe { ColaDeEntrada* cola; int tomas; };
  ColaDeEntrada *cola = nullptr, *nueva = nullptr; bool cambia = false;
  const float* tabla = nullptr; int tomas = 0, tomasNuevas = 0;       // 0: el mismo reloj, y se copia
  const float* rampa = nullptr; int largoRampa = 0;                   // de 0 a 1
  bool suena = false; int64_t pos = 0, sigue = -1; double resto = 0;  // por dónde va leyendo; y en qué bloque toca
  int sube = 0, baja = 0; float ultimo[CANALES] = {}, desde[CANALES] = {};
  double sobra = 0, objetivo = 0, suave = 0, integral = 0, correccion = 0; int medidos = 0;

  bool montar(Taller& g) {
    largoRampa = baja = (int)(0.005 * g.fs); auto* r = (float*)g.para(this, (size_t)largoRampa * sizeof(float));
    if (!r) return false;
    for (int i = 0; i < largoRampa; i++) r[i] = (float)(0.5 - 0.5 * cos(M_PI * (i + 1) / largoRampa));
    rampa = r; return true;
  }
  void mensaje(const Mensaje& m, const Reloj&) override {
    if (m.que == TABLA) { tabla = (const float*)m.datos; return; }   // la guarda el taller. Detrás viene siempre su enchufe, en la misma tanda
    Enchufe e; memcpy(&e, m.datos, sizeof e); nueva = e.cola; tomasNuevas = e.tomas; cambia = true;
    if (nueva) nueva->duenno = this;
  }
  bool calla(const Reloj&) const override { return !cola && !cambia && baja >= largoRampa; }

  void calcular(const Reloj& r) override {
    Bus& s = sale[0];
    for (int k = 0; k < s.canales; k++) memset(s.c[k], 0, N * sizeof(float));
    aplicada = 0;
    if (r.trama != sigue) { memset(ultimo, 0, sizeof ultimo); baja = largoRampa; if (cola) empezar(); }   // ha estado dormida: lo que espera es viejo
    sigue = r.trama + N;
    if (cambia) { cortar(0); cola = nueva; tomas = tomasNuevas; cambia = false; integral = 0; if (cola) empezar(); }
    if (cola && cola->duenno != this) { cortar(0); cola = nullptr; }
    const int n = cola ? leerCola(r) : 0;
    if (!n && baja >= largoRampa) { s.callar(); memset(ultimo, 0, sizeof ultimo); return; }
    bajar(N);
    for (int k = 0; k < s.canales; k++) ultimo[k] = s.c[k][N - 1];
  }

 private:
  bool cortada = false;   // callada porque no ha llegado
  int64_t pasada = 0;     // la última rotura que ya no cuenta
  int aplicada = 0;       // hasta qué muestra de este bloque está puesta la bajada
  int canales() const { return cola->canales < sale[0].canales ? cola->canales : sale[0].canales; }
  int atras() const { return tomas ? tomas / 2 - 1 : 0; }
  void soltar() { dejar(cola->leido, pos - atras()); }
  /** Todo lo que haya esperando, fuera, y a esperar otra vez */
  void empezar() { suena = cortada = false; pos = leer(cola->escrito) + atras(); resto = 0; correccion = integral; soltar(); }
  void bajar(int fin) { for (; aplicada < fin; aplicada++) if (baja < largoRampa) { for (int k = 0; k < sale[0].canales; k++) sale[0].c[k][aplicada] += desde[k] * (1 - rampa[baja]); baja++; } }
  /** En la muestra `i` de este bloque se corta lo que sonaba: de donde iba, baja a cero */
  void cortar(int i) {
    bajar(i);
    for (int k = 0; k < sale[0].canales; k++) desde[k] = i ? sale[0].c[k][i - 1] : ultimo[k];
    baja = 0;
  }

  /** Cuántas de las 128 han salido. Lo que falte es un corte */
  int leerCola(const Reloj& r) {
    const double razon = cola->fs / r.fs, paso = razon * (1 + correccion);
    const int delante = tomas / 2, pide = tomas ? (int)ceil(N * razon * 1.01) + delante + 1 : N, can = canales();
    int64_t fin = leer(cola->escrito); const int64_t nueva = leer(cola->rotura) + atras();   // desde dónde vale lo de después de la rotura
    if (suena && fin - pos - pide > 2 * cola->colchon + 8 * N * (int)ceil(razon)) {
      int64_t a = fin - pide - cola->colchon;
      if (nueva > a) { a = nueva; suena = false; cortada = true; }
      dejar(cola->saltos, cola->saltos + 1); dejar(cola->tiradas, cola->tiradas + (uint32_t)(a - pos));
      cortar(0); pos = a; resto = 0; renacer();
    } else if (suena && nueva != pasada && nueva >= pos && nueva - atras() <= fin) fin = nueva - atras();   // se acaba lo de antes, aunque sea justo aquí
    else if (nueva < pos) pasada = nueva;
    if (!suena) {
      if (nueva > pos) { pos = nueva; resto = 0; }
      pasada = nueva;
      if (leer(cola->sin)) cortada = false;
      if (fin - pos < pide + cola->colchon) { if (cortada) dejar(cola->mudas, cola->mudas + N); soltar(); return 0; }
      pos = fin - pide - cola->colchon; suena = true; cortada = false; renacer();
    }
    sobra = (double)(fin - pos - pide) - resto;
    int n = N;
    if (!tomas) { if (fin - pos < N) n = (int)(fin > pos ? fin - pos : 0); }
    else while (n && pos + (int64_t)(resto + (n - 1) * paso) + delante >= fin) n--;
    if (tomas) remuestrear(n, paso);
    else { for (int k = 0; k < can; k++) memcpy(sale[0].c[k], cola->desde(k, pos), (size_t)n * sizeof(float)); pos += n; }
    for (int i = 0; i < n && sube < largoRampa; i++, sube++) for (int k = 0; k < can; k++) sale[0].c[k][i] *= rampa[sube];
    if (n < N) {
      if (!leer(cola->sin)) { dejar(cola->cortes, cola->cortes + 1); dejar(cola->mudas, cola->mudas + (uint32_t)(N - n)); cortada = true; }
      cortar(n); suena = false;
    } else if (tomas && !cola->mismoReloj) seguir(r, razon);
    soltar();
    return n;
  }
  void renacer() { sube = medidos = 0; suave = 0; correccion = integral; }

  void remuestrear(int n, double paso) {
    for (int i = 0; i < n; i++) {
      const double p = resto + i * paso; const int64_t a = pos + (int64_t)p;
      const double f = (p - floor(p)) * FASES; const int j = (int)f; const float g = (float)(f - j), *t = tabla + (size_t)j * tomas, *u = t + tomas;
      const F4 gg = {g, g, g, g}; F4 c[ColaDeEntrada::MAS_TOMAS / 4];
      for (int q = 0; q < tomas; q += 4) { const F4 x = carga(t + q); c[q / 4] = x + gg * (carga(u + q) - x); }
      for (int k = 0; k < canales(); k++) {
        const float* e = cola->desde(k, a - atras()); F4 s0 = {}, s1 = {};
        for (int q = 0; q < tomas; q += 8) { s0 += c[q / 4] * carga(e + q); s1 += c[q / 4 + 1] * carga(e + q + 4); }
        s0 += s1; sale[0].c[k][i] = (s0[0] + s0[1]) + (s0[2] + s0[3]);
      }
    }
    const double p = resto + n * paso; pos += (int64_t)p; resto = p - floor(p);
  }
  /** El ritmo de la tarjeta, por lo que queda esperando: lo del primer segundo es lo que ha de quedar siempre. Despacio, que es la afinación */
  void seguir(const Reloj& r, double razon) {
    const int segundo = (int)(r.fs / N) + 1;
    if (medidos < segundo) { objetivo = (medidos ? objetivo : 0) + sobra; if (++medidos == segundo) objetivo /= segundo; return; }
    suave += (sobra - objetivo - suave) * (N / (0.5 * r.fs));
    const double k = 1 / (10 * r.fs * razon), TOPE = 0.003;   // 5 cents, y el de una tarjeta no pasa de medio
    integral += k / 40 * suave * (N / r.fs);
    integral = integral > TOPE ? TOPE : integral < -TOPE ? -TOPE : integral;
    correccion = k * suave + integral; correccion = correccion > TOPE ? TOPE : correccion < -TOPE ? -TOPE : correccion;
  }
};

/** La pieza, con los canales que dice la entrada */
static inline DeFuera* deFuera(Taller& g, int canales) {
  auto* p = g.crear<DeFuera>(0, 1, 0);
  return p && g.salida(p, 0, canales) && p->montar(g) ? p : nullptr;
}
/** Le pone una cola, o se la quita con nullptr. Lo que sonaba baja a cero, y lo nuevo entra en cuanto tenga su colchón */
static inline bool enchufar(Taller& g, DeFuera* p, ColaDeEntrada* cola) {
  DeFuera::Enchufe e = {cola, 0};
  if (cola && !(cola->mismoReloj && cola->fs == g.fs)) {
    // Seno cardinal con ventana de Kaiser (80 dB), que corta por debajo de la mitad de la frecuencia menor. 64 puntos de la más lenta
    const double razon = cola->fs / g.fs, menor = razon > 1 ? 1 / razon : 1, beta = 7.857;
    int tomas = (int)ceil(64 / menor / 8) * 8; if (tomas > ColaDeEntrada::MAS_TOMAS) tomas = ColaDeEntrada::MAS_TOMAS;
    const double corte = 0.5 * menor - 2.51 / tomas;
    const auto bessel = [](double x) { double s = 1, t = 1; for (int i = 1; i < 40; i++) { t *= x / (2 * i); s += t * t; } return s; };
    const size_t cuantos = (size_t)(DeFuera::FASES + 1) * tomas; auto* t = (float*)malloc(cuantos * sizeof(float));
    if (!t) return g.mal("no hay memoria");
    for (int j = 0; j <= DeFuera::FASES; j++) {
      double f[ColaDeEntrada::MAS_TOMAS], suma = 0;
      for (int q = 0; q < tomas; q++) {
        const double x = q - (tomas / 2 - 1) - (double)j / DeFuera::FASES, y = x / (tomas / 2);
        suma += f[q] = (fabs(x) < 1e-9 ? 2 * corte : sin(2 * M_PI * corte * x) / (M_PI * x)) * (fabs(y) < 1 ? bessel(beta * sqrt(1 - y * y)) : 1);
      }
      for (int q = 0; q < tomas; q++) t[(size_t)j * tomas + q] = (float)(f[q] / suma);   // exacto con la continua
    }
    const bool bien = g.curva(p, t, (int)cuantos); free(t);
    if (!bien) return false;
    e.tomas = tomas;
  }
  return g.mensaje(p, {DeFuera::ENCHUFAR, {}, &e, sizeof e, false});
}

}  // namespace grafo
