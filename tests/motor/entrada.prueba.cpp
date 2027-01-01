// Lo que entra de fuera (motor/entrada.h): la cola entre la tarjeta y el sonido, y la pieza que la lee.
//   entrada casos <frecuencia>      cada cosa que puede pasar, con lo que tiene que dar; escribe lo que mide y, si algo falla, «MAL»
//   entrada azar <frecuencia> <n>   n semillas: depósitos, parones, desenchufes, muestras rotas y siestas al azar
//   entrada hilos <segundos>        la tarjeta y el sonido, cada uno en su hilo
//   entrada gasto                   ns por bloque
// Se compila con motor/compilar.sh: entrada, entrada-tsan o entrada-asan.
#include <chrono>
#include <thread>
#include <vector>
#include <stdio.h>
#include "../../motor/entrada.h"
using namespace grafo;

static thread_local bool sonando;   // en el hilo del sonido y en el de la tarjeta, quien pida o suelte memoria lo para todo
#ifndef SIN_VIGILAR
extern "C" {
void* __libc_malloc(size_t); void* __libc_calloc(size_t, size_t); void* __libc_realloc(void*, size_t); void __libc_free(void*);
static void vigilar() { if (sonando) { sonando = false; fputs("memoria en el hilo del sonido\n", stderr); abort(); } }
void* malloc(size_t n) { vigilar(); return __libc_malloc(n); }
void* calloc(size_t n, size_t m) { vigilar(); return __libc_calloc(n, m); }
void* realloc(void* p, size_t n) { vigilar(); return __libc_realloc(p, n); }
void free(void* p) { vigilar(); __libc_free(p); }
}
#endif

static int males = 0;
#define EXIGE(x, ...) do { if (!(x)) { males++; printf("MAL (%d): ", __LINE__); printf(__VA_ARGS__); puts(""); } } while (0)
static uint32_t semilla = 1;
static uint32_t azar() { semilla ^= semilla << 13; semilla ^= semilla >> 17; semilla ^= semilla << 5; return semilla; }
static int hasta(int n) { return (int)(azar() % (uint32_t)n); }

/** Un grafo con la entrada puesta en la salida, y lo que ha sonado, por canales */
struct Banco {
  Grafo* g = new Grafo; Taller* t; DeFuera* p; Ganancia* paso; int canales; bool puesta = true;
  std::vector<std::vector<float>> sale;
  Banco(double fs, int can) : canales(can), sale(can) {
    g->reloj.fs = fs; t = new Taller(*g); destino(*t, can);
    p = deFuera(*t, can); paso = ganancia(*t); t->conectar(p, 0, paso); t->conectar(paso, 0, t->g.destino);
  }
  ~Banco() { t->cerrar(); EXIGE(!t->enUso, "queda memoria sin soltar"); delete t; delete g; }
  void pon(ColaDeEntrada* c) { EXIGE(enchufar(*t, p, c), "no se enchufa: %s", t->fallo ? t->fallo : ""); EXIGE(t->enviar(), "no cabe la tanda"); }
  void cable(bool si) { puesta = si; if (si) t->conectar(p, 0, paso); else t->soltar(p, 0, paso); t->enviar(); }
  void bloque() {
    sonando = true; g->bloque(); sonando = false;
    static const Bus nada; const Bus& b = g->destino->entra[0].ve ? *g->destino->entra[0].ve : nada;
    for (int k = 0; k < canales; k++) { const size_t n = sale[k].size(); sale[k].resize(n + N); if (k < b.canales && !b.callado[k]) memcpy(&sale[k][n], b.c[k], N * sizeof(float)); }
  }
  double salto(int k = 0, size_t de = 1) const { double m = 0; for (size_t i = de; i < sale[k].size(); i++) m = fmax(m, fabs(sale[k][i] - sale[k][i - 1])); return m; }
};
/** Una tarjeta: da la señal que se le diga, seguida, aunque se le tiren trozos */
template <class F> struct Tarjeta {
  ColaDeEntrada& c; F f; int64_t n = 0; std::vector<float> m;
  Tarjeta(ColaDeEntrada& cola, F g) : c(cola), f(g), m(16 * 8192) {}
  void da(int cuantas, bool perdido = false) {
    for (int i = 0; i < cuantas; i++) for (int k = 0; k < c.canales; k++) m[i * c.canales + k] = f(k, n + i);
    n += cuantas;
    if (!perdido) { sonando = true; c.meter(m.data(), cuantas); sonando = false; }
  }
};
/** El seno de `hz` que hay en un trozo: su altura y su fase; y cuánto hay de lo demás, respecto a él */
struct Seno { double alto, fase, resto; };
static Seno seno(const float* x, int n, double hz, double fs) {
  double cc = 0, ss = 0, cs = 0, xc = 0, xs = 0;
  for (int i = 0; i < n; i++) { const double w = 2 * M_PI * hz * i / fs, c = cos(w), s = sin(w); cc += c * c; ss += s * s; cs += c * s; xc += x[i] * c; xs += x[i] * s; }
  const double d = cc * ss - cs * cs, a = (xc * ss - xs * cs) / d, b = (xs * cc - xc * cs) / d; double e = 0;
  for (int i = 0; i < n; i++) { const double w = 2 * M_PI * hz * i / fs, y = x[i] - a * cos(w) - b * sin(w); e += y * y; }
  const double alto = hypot(a, b);
  return {alto, atan2(a, b), sqrt(2 * e / n) / (alto > 0 ? alto : 1)};
}
static double dB(double x) { return 20 * log10(x); }
/** Ruido que se sabe de antemano: el de cada canal, en cada muestra */
static float ruido(int k, int64_t i) { uint32_t h = (uint32_t)(i * 2654435761u) ^ (uint32_t)(k + 1) * 40503u; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; return (float)(h / 4294967296.0 - 0.5); }

/** Con el mismo reloj, lo que entra sale igual hasta el último bit, sin cruzarse y con el retraso dicho: el colchón */
static void iguales(double fs) {
  for (const int can : {1, 2, 14}) for (const int bloque : {128, 256, 960}) {
    const int colchon = bloque == 128 ? 0 : bloque == 256 ? 128 : 1024;
    ColaDeEntrada c; EXIGE(c.abrir(fs, can, colchon, true), "no se abre");
    Banco b(fs, can); Tarjeta tar(c, ruido); b.pon(&c); b.bloque();
    const int64_t antes = N;
    for (int i = 0, debe = 0; i < 400; i++) { for (debe += N; debe > 0; debe -= bloque) tar.da(bloque); b.bloque(); }
    int64_t ret = -1;   // lo que sale en `i` es lo que entró en `i - ret`: se busca en mitad
    for (int64_t d = -2048; d < 4096 && ret < 0; d++) if (b.sale[0][20000] == ruido(0, 20000 - antes - d) && b.sale[0][20001] == ruido(0, 20001 - antes - d)) ret = d;
    int distintas = 0; for (int k = 0; k < can; k++) for (size_t i = 5000; i < b.sale[k].size(); i++) distintas += b.sale[k][i] != ruido(k, (int64_t)i - antes - ret);
    printf("igual: %d canales, de %d en %d: retraso %lld, distintas %d\n", can, bloque, bloque, (long long)ret, distintas);
    EXIGE(!distintas && !c.cortes && !c.saltos, "con el mismo reloj no sale igual");
    EXIGE(bloque == 960 ? abs((int)ret) <= 1024 : ret == 0, "el retraso no es el dicho");
    b.pon(nullptr);
  }
}
/** No llega, sobra, se desenchufa, se duerme: ni un salto mayor que los de la señal y los de la rampa, y cada cosa contada */
static void percances(double fs) {
  // Una continua con un seno encima: cualquier corte a pelo daría un salto de 0,5 o más
  const auto senal = [fs](int k, int64_t i) { return (float)((k ? -1 : 1) * (0.7 + 0.2 * sin(2 * M_PI * 200 * i / fs))); };
  const double suyo = 0.2 * 2 * M_PI * 200 / fs, LIMITE = 0.9 * M_PI / (0.005 * fs) + suyo;   // dos rampas de 5 ms a la vez y la señal
  for (const bool mismo : {true, false}) {
    ColaDeEntrada c; c.abrir(fs, 2, 256, mismo); Banco b(fs, 2); Tarjeta tar(c, senal); b.pon(&c);
    const auto anda = [&](int n) { for (int i = 0; i < n; i++) { tar.da(N); b.bloque(); } };
    const auto fin = [&](int atras = 1) { return fabs(b.sale[0][b.sale[0].size() - atras]); };
    anda(100); EXIGE(fin() > 0.4, "no suena"); EXIGE(!c.cortes && !c.saltos && !c.mudas, "cuenta lo que no ha pasado");
    // No llega
    for (int i = 0; i < 20; i++) b.bloque();
    EXIGE(c.cortes == 1, "cortes %u, y ha habido uno", c.cortes); EXIGE(fin() == 0, "sin señal no calla"); EXIGE(c.mudas > 15 * N && c.mudas <= 20 * N, "mudas %u", c.mudas);
    anda(50); EXIGE(fin() > 0.4 && c.cortes == 1, "no vuelve después de un corte");
    // Sobra: la tarjeta da de golpe un cuarto de segundo de más, que es lo que había esperado
    for (int i = 0; i < (int)(0.1 * fs) / N; i++) tar.da(N);
    anda(50); EXIGE(c.saltos >= 1 && c.tiradas > 0, "lo que sobra no se cuenta"); EXIGE(fin() > 0.4, "después de sobrar no suena");
    // El sonido se para dos segundos: la cola se llena, y al volver no suena lo viejo
    const uint32_t sal = c.saltos, per = c.perdidas; for (int i = 0; i < (int)(2 * fs) / N; i++) tar.da(N);
    EXIGE(c.perdidas > per, "lo que no cabe no se cuenta");
    anda(50); EXIGE(c.saltos > sal || c.cortes > 1, "el parón no se cuenta"); EXIGE(fin() > 0.4, "después del parón no suena");
    // Dormida: sin cable no se calcula, y al despertar no se cuenta nada
    const uint32_t cor = c.cortes, sal2 = c.saltos;
    b.cable(false); anda(1000); EXIGE(fin() == 0, "sin cable suena"); const size_t despierta = b.sale[0].size();
    b.cable(true); anda(50); EXIGE(fin() > 0.4, "no despierta"); EXIGE(c.cortes == cor && c.saltos == sal2, "dormir no es un fallo");
    double lejos = 0; for (size_t i = despierta + 1; i < b.sale[0].size(); i++) lejos = fmax(lejos, fabs(b.sale[0][i] - b.sale[0][i - 1]));
    EXIGE(lejos < LIMITE, "chasquea al despertar: %.4f", lejos);
    // Se desenchufa y se vuelve a enchufar: calla sin contarse como corte
    c.desenchufar(); for (int i = 0; i < 50; i++) b.bloque();
    EXIGE(fin() == 0 && c.cortes == cor, "desenchufada"); tar.n += 777; anda(50); EXIGE(fin() > 0.4, "enchufada otra vez, no suena");
    // Otra tarjeta, a otra frecuencia y con más canales, mientras suena
    ColaDeEntrada o; o.abrir(fs == 48000 ? 44100 : 48000, 4, 512, false); Tarjeta tar2(o, senal); b.pon(&o);
    double debe = 0; for (int i = 0; i < 200; i++) { debe += N * o.fs / fs; for (; debe >= 64; debe -= 64) tar2.da(64); b.bloque(); }
    EXIGE(fin() > 0.4 && !o.cortes, "con la otra tarjeta no suena");
    b.pon(nullptr); for (int i = 0; i < 10; i++) b.bloque();
    EXIGE(fin() == 0, "quitada, suena"); EXIGE(b.t->g.vistas == b.t->g.escritas, "la cola aún se usa");
    // Sin contar el corte del cable, que lo pone quien lo suelta
    double peor = 0; if (getenv("MIRA")) for (size_t i = 1; i < b.sale[0].size(); i++) if (fabs(b.sale[0][i] - b.sale[0][i - 1]) > LIMITE) printf("  en %zu,%zu: %g a %g\n", i / N, i % N, b.sale[0][i - 1], b.sale[0][i]);
    for (size_t i = 1; i < b.sale[0].size(); i++) if (i % N || b.sale[0][i]) peor = fmax(peor, fabs(b.sale[0][i] - b.sale[0][i - 1]));
    printf("percances, %s: el mayor salto, %.4f de %.4f; cortes %u, mudas %u, saltos %u, tiradas %u, perdidas %u\n", mismo ? "mismo reloj" : "otro reloj", peor, LIMITE, c.cortes, c.mudas, c.saltos, c.tiradas, c.perdidas);
    EXIGE(peor < LIMITE, "chasquea");
  }
  // Rota: NaN, infinitos y disparates son cero, y se cuentan. A tope y en continua, tal cual
  ColaDeEntrada c; c.abrir(fs, 1, 0, true); Banco b(fs, 1); b.pon(&c); b.bloque(); b.bloque();
  Tarjeta tar(c, [](int, int64_t i) { return i < 1280 ? (i % 5 == 1 ? NAN : i % 5 == 2 ? INFINITY : i % 5 == 3 ? -1e30f : 1.0f) : -1.0f; });
  for (int i = 0; i < 20; i++) { tar.da(N); b.bloque(); }
  for (float x : b.sale[0]) EXIGE(fabs(x) <= 1, "pasa una muestra rota");
  EXIGE(c.rotas == 768, "rotas %u de 768", c.rotas); EXIGE(b.sale[0].back() == -1, "la continua no pasa entera");
  // Dos piezas para una cola: se la queda la última
  ColaDeEntrada d; d.abrir(fs, 1, 0, true); Banco e(fs, 1); e.pon(&d); DeFuera* q = deFuera(*e.t, 1); Ganancia* h = ganancia(*e.t);
  e.t->conectar(q, 0, h); e.t->conectar(h, 0, e.g->destino); enchufar(*e.t, q, &d); e.t->enviar();
  Tarjeta una(d, [](int, int64_t) { return 0.5f; }); for (int i = 0; i < 20; i++) { una.da(N); e.bloque(); }
  EXIGE(e.sale[0].back() == 0.5f && !d.cortes, "dos piezas se pelean por la cola");
}
/** A otra frecuencia: el nivel, lo que ensucia, y que lo que no cabe no se doble */
static void frecuencias(double fs) {
  for (const double de : {8000.0, 16000.0, 44100.0, 48000.0, 96000.0, 192000.0}) {
    const double menor = fmin(de, fs); double peorNivel = 0, peorResto = -999, doblado = -999;
    for (const double hz : {20.0, 1000.0, 0.2 * menor, 0.4 * menor, 0.7 * menor}) {
      if (hz >= de / 2) continue;
      ColaDeEntrada c; c.abrir(de, 1, 512, false); Banco b(fs, 1); b.pon(&c);
      Tarjeta tar(c, [&](int, int64_t i) { return (float)(0.5 * sin(2 * M_PI * hz * i / de)); });
      double debe = 0; for (int i = 0; i < (int)(1.5 * fs) / N; i++) { debe += N * de / fs; const int n = (int)debe; if (n) tar.da(n); debe -= n; b.bloque(); }
      EXIGE(!c.cortes && !c.saltos, "de %g a %g, cortes", de, fs);
      const int n = (int)(0.5 * fs); const float* x = &b.sale[0][b.sale[0].size() - n];
      if (hz > fs / 2) { double e = 0; for (int i = 0; i < n; i++) e += x[i] * x[i]; doblado = fmax(doblado, dB(sqrt(2 * e / n) / 0.5 + 1e-12)); continue; }
      const Seno s = seno(x, n, hz, fs); peorNivel = fmax(peorNivel, fabs(dB(s.alto / 0.5))); peorResto = fmax(peorResto, dB(s.resto));
    }
    printf("de %g a %g: nivel a %.3f dB, ensucia %.1f dB, lo que no cabe %.1f dB\n", de, fs, peorNivel, peorResto, doblado);
    EXIGE(peorNivel < 0.1, "el nivel cambia"); EXIGE(peorResto < -75, "ensucia"); EXIGE(doblado < -75, "se dobla lo que no cabe");
  }
}
/** Dos relojes que no van igual, diez minutos: ni un corte, el retraso en su sitio, y la afinación a menos de un cent */
static void relojes(double fs) {
  for (const double ppm : {-300.0, 50.0, 300.0}) for (const int bloque : {256, 441}) {
    const double de = fs * (1 + ppm / 1e6); const int colchon = bloque + 512;
    ColaDeEntrada c; c.abrir(fs, 1, colchon, false); Banco b(fs, 1); Tarjeta tar(c, [](int, int64_t) { return 0.5f; }); b.pon(&c);
    double debe = 0, peorCent = 0, suma = 0, veces = 0, menos = 1e9, mas = -1e9; const int64_t rafagas = (int64_t)(600 * fs) / 512;
    for (int64_t i = 0; i < rafagas; i++) {
      debe += 512 * de / fs; while (debe >= bloque) { tar.da(bloque); debe -= bloque; }
      for (int k = 0; k < 4; k++) b.bloque();
      if (i % 1000 == 0) for (auto& s : b.sale) s.clear();
      if (i * 512 > 120 * fs) { peorCent = fmax(peorCent, fabs(1200 * log2((1 + b.p->correccion) / (de / fs)))); suma += b.p->sobra; veces++; menos = fmin(menos, b.p->sobra); mas = fmax(mas, b.p->sobra); }
    }
    printf("reloj %+g ppm, de %d en %d: a %.2f cents, esperan de %.0f a %.0f muestras (colchón %d); de media, a %.0f de lo que han de quedar\n", ppm, bloque, bloque, peorCent, menos, mas, colchon, suma / veces - b.p->objetivo + 192);
    EXIGE(fabs(suma / veces - b.p->objetivo + 192) < 60, "el retraso se ha corrido");   // se mira al acabar cada ráfaga de cuatro: 192 menos que la media
    EXIGE(!c.cortes && !c.saltos, "cortes %u, saltos %u", c.cortes, c.saltos); EXIGE(peorCent < 1, "se desafina"); EXIGE(menos >= 0 && mas <= colchon + bloque, "el retraso se va");
  }
}
/** De todo a la vez. Con una continua, cualquier salto de más se ve */
static void mono(double fs, uint32_t s) {
  semilla = s * 2654435761u | 1; static const double FS[] = {8000, 44100, 48000, 96000};
  const int can = 1 + hasta(4); ColaDeEntrada c[3]; Banco b(fs, can); int va = -1;
  for (auto& x : c) x.abrir(hasta(2) ? fs : FS[hasta(4)], 1 + hasta(4), hasta(1500), x.fs == fs && hasta(2));
  double debe = 0; bool rota = false; std::vector<float> m(4 * 8192);
  for (int i = 0; i < 4000; i++) {
    if (!hasta(200)) { va = hasta(4) - 1; b.pon(va < 0 ? nullptr : &c[va]); debe = 0; }
    bool suelto = false; if (!hasta(300)) { b.cable(!b.puesta); suelto = true; }
    if (!hasta(400) && va >= 0) c[va].desenchufar();
    rota = !(s & 1) && !hasta(50);
    if (va >= 0) {
      if (hasta(20)) debe += N * c[va].fs / fs;
      if (!hasta(100)) debe += hasta(4000);
      const int n = !hasta(3) ? 0 : (int)fmin(debe, 8192);
      for (int k = 0; k < n * c[va].canales; k++) m[k] = rota && !hasta(40) ? (hasta(2) ? NAN : -INFINITY) : rota ? 0 : 0.5f;
      if (n) { sonando = true; c[va].meter(m.data(), n); sonando = false; } debe -= n;
    }
    b.bloque();
    for (int k = 0; k < can; k++) for (int j = 0; j < N; j++) {   // el cable se suelta a pelo: eso no lo arregla la entrada
      const float* x = &b.sale[k][b.sale[k].size() - N]; const float d = i || j ? fabsf(x[j] - x[j - 1]) : 0;
      if (!(fabsf(x[j]) < 1.2f)) { EXIGE(false, "semilla %u: sale %g", s, x[j]); return; }
      if ((s & 1) && !(suelto && !j) && d > M_PI / (0.005 * fs) * 0.55) { EXIGE(false, "semilla %u, bloque %d, muestra %d: salto de %g", s, i, j, d); return; }
    }
  }
}
/** La tarjeta y el sonido, a su aire: lo que sale es lo que entró, en orden, y los huecos, contados */
static void hilos(double segundos) {
  const double fs = 48000; ColaDeEntrada c; c.abrir(fs, 2, 1024, true); Banco b(fs, 2); b.pon(&c);
  // Cada canal, una cuenta: el 0 sube y el 1 baja. Lo que no sea rampa tiene que ir de uno en uno
  bool para = false; int64_t dadas = 0;
  std::thread tarjeta([&] {
    std::vector<float> m(2 * 480); uint32_t n = 0; sonando = true; const auto t0 = std::chrono::steady_clock::now();
    for (int i = 0; !leer(para); i++) {
      for (int k = 0; k < 480; k++, n++) { m[2 * k] = (float)(n % 1000); m[2 * k + 1] = -(float)(n % 1000); }
      c.meter(m.data(), 480); dadas += 480;
      std::this_thread::sleep_until(t0 + std::chrono::microseconds((int64_t)(i * 480 / fs / 20 * 1e6)));   // veinte veces más deprisa
    }
    sonando = false;
  });
  const auto t0 = std::chrono::steady_clock::now(); int64_t buenas = 0, cruzadas = 0;
  for (int64_t i = 0; i * N / fs / 20 < segundos; i++) {
    b.bloque(); const float *x = &b.sale[0][b.sale[0].size() - N], *y = &b.sale[1][b.sale[1].size() - N];
    for (int k = 1; k < N; k++) { buenas += x[k] == x[k - 1] + 1; cruzadas += x[k] != -y[k]; }
    if (i % 1000 == 0) for (auto& s : b.sale) s.clear();
    std::this_thread::sleep_until(t0 + std::chrono::microseconds((int64_t)(i * N / fs / 20 * 1e6)));
  }
  dejar(para, true); tarjeta.join();
  printf("hilos: %lld muestras, %.1f %% seguidas; cortes %u, saltos %u, perdidas %u\n", (long long)dadas, 100.0 * buenas / dadas, c.cortes, c.saltos, c.perdidas);
  EXIGE(!cruzadas, "los canales se cruzan: %lld", (long long)cruzadas); EXIGE(buenas > dadas / 4, "casi todo son huecos");
}
static void gasto() {
  for (const int can : {2, 14}) for (const double de : {48000.0, 44100.0, 96000.0}) for (const bool mismo : {true, false}) {
    if (mismo && de != 48000) continue;
    ColaDeEntrada c; c.abrir(de, can, 512, mismo); Banco b(48000, can); b.pon(&c); Tarjeta tar(c, ruido); double debe = 0, mejor = 1e9;
    for (int v = 0; v < 20; v++) {
      double suma = 0;
      for (int i = 0; i < 1000; i++) {
        debe += N * de / 48000; const int n = (int)debe; if (n) tar.da(n); debe -= n;
        const auto t0 = std::chrono::steady_clock::now(); b.g->bloque(); suma += std::chrono::duration<double, std::nano>(std::chrono::steady_clock::now() - t0).count();
      }
      mejor = fmin(mejor, suma / 1000);
    }
    printf("gasto: %d canales, de %g, %s: %.0f ns por bloque\n", can, de, mismo ? "mismo reloj" : "otro reloj", mejor);
  }
  // Lo que cuelga la web de un micrófono de dos canales: el reparto, los ocho amplificadores y los cuatro retornos, con señal y abiertos
  ColaDeEntrada c; c.abrir(48000, 2, 512, true); Banco b(48000, 2); Taller& t = *b.t; t.soltar(b.p, 0, b.paso); auto* dos = repartir(t, 2); t.conectar(b.p, 0, dos);
  const float recta[] = {-2.625f, 2.625f};
  for (int i = 0; i < 12; i++) {
    Ganancia* g = ganancia(t); auto* x = conformador(t); t.curva(x, recta, 2); t.valor(g, 0, 0.5f); t.conectar(g, 0, x); t.conectar(x, 0, b.g->destino);
    for (int e = 0; e < 2; e++) { Ganancia* r = ganancia(t); t.valor(r, 0, (float)(i % 2 == e)); t.conectar(dos, e, r); t.conectar(r, 0, g); }
  }
  b.pon(&c); Tarjeta tar(c, ruido); double mejor = 1e9;
  for (int v = 0; v < 20; v++) {
    double suma = 0;
    for (int i = 0; i < 1000; i++) { tar.da(N); const auto t0 = std::chrono::steady_clock::now(); b.g->bloque(); suma += std::chrono::duration<double, std::nano>(std::chrono::steady_clock::now() - t0).count(); }
    mejor = fmin(mejor, suma / 1000);
  }
  printf("gasto: un micrófono de dos canales, con su reparto, los ocho amplificadores y los cuatro retornos: %.0f ns por bloque\n", mejor);
}

int main(int argc, char** argv) {
  const char* que = argc > 1 ? argv[1] : ""; const double x = argc > 2 ? atof(argv[2]) : 0;
  if (!strcmp(que, "casos")) { iguales(x); percances(x); frecuencias(x); relojes(x); }
  else if (!strcmp(que, "azar")) for (int s = 1; s <= atoi(argv[3]); s++) mono(x, s);
  else if (!strcmp(que, "hilos")) hilos(x);
  else if (!strcmp(que, "gasto")) gasto();
  else return fputs("entrada casos|azar|hilos|gasto\n", stderr), 2;
  return males ? 1 : 0;
}
