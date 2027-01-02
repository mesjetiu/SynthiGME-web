// El grafo de motor/, tocado en directo: lo que en el programa va entre la tubería y la tarjeta con `--grafo`. Lo que entra y lo que sale, en LEEME.md.
// Tres hilos: el que lee la tubería, y no hace más; el del taller, que entiende las órdenes, las manda y dice lo que vuelve; y el del sonido, que solo calcula.
#pragma once
#include <algorithm>
#include <cmath>
#include <condition_variable>
#include <deque>
#include <memory>
#include <mutex>
#include <string>
#include <vector>
#ifdef _WIN32
#include <io.h>
#else
#include <unistd.h>
#endif
#if defined __x86_64__ || defined __i386__
#include <xmmintrin.h>
#endif
#include "nucleo.h"
#include "../motor/lector.h"
#include "grabar.h"
#include "tomas.h"

#ifdef VIGILAR   // para los tests: que el hilo del sonido no pida memoria ni la suelte
static thread_local bool sonando = false;
extern "C" {
void* __libc_malloc(size_t); void* __libc_calloc(size_t, size_t); void* __libc_realloc(void*, size_t); void __libc_free(void*);
static void vigilar() { if (sonando) { sonando = false; std::fputs("memoria en el hilo del sonido\n", stderr); std::abort(); } }
void* malloc(size_t n) { vigilar(); return __libc_malloc(n); }
void* calloc(size_t n, size_t m) { vigilar(); return __libc_calloc(n, m); }
void* realloc(void* p, size_t n) { vigilar(); return __libc_realloc(p, n); }
void free(void* p) { vigilar(); __libc_free(p); }
}
#endif

/** Los números diminutos (denormales), siempre con sus cuentas, como en las pruebas del motor: cada biblioteca de sonido los deja en su hilo a su manera. */
struct Diminutos {
#if defined __x86_64__ || defined __i386__
  const unsigned antes = _mm_getcsr();
  Diminutos() { _mm_setcsr(antes & ~0x8040u); }
  ~Diminutos() { _mm_setcsr(antes); }
#else
  Diminutos() {}
#endif
};

class Vivo final : public Fuente {
  static constexpr int N = grafo::N; static constexpr uint32_t ENTRADAS = 1024, ANILLO = 1u << 16;   // ENTRADAS, más que Grafo::TANDAS: no se pisa lo que no se ha leído
  using Reloj = std::chrono::steady_clock; using ms = std::chrono::milliseconds;
public:
  struct Fuera { void (*di)(const std::string&); void (*avisa)(const std::string&); void (*cuenta)(const std::string&); };   // cómo se habla, que es cosa del programa
  Vivo(Nucleo& nucleo, Fuera fuera) : n_(nucleo), f_(fuera) {}
  Tomas* tomas = nullptr;                                  // si la tarjeta las tiene; antes de `atiende`

  /** Antes de abrir la tarjeta. Vacío si va bien. */
  std::string abre(int canales, const std::string& apunta, const std::string& guarda) {
    canales_ = canales;
    if (!apunta.empty() && !(apunta_ = std::fopen(apunta.c_str(), "wb"))) return "no se puede escribir en «" + apunta + "»";
    if (!guarda.empty() && !(guarda_ = std::fopen(guarda.c_str(), "wb"))) return "no se puede escribir en «" + guarda + "»";
    if (guarda_) anillo_.assign(size_t(ANILLO) * canales, 0);
    return "";
  }
  void prepara(double hz) override {
    for (int i = 0, n = int(0.005 * hz); i <= n; i++) rampa_.push_back(float(0.5 - 0.5 * std::cos(M_PI * i / n)));
    alto_ = int(rampa_.size()) - 1; g_.reloj.fs = hz; t_ = std::make_unique<grafo::Taller>(g_); t_->grabadora = &graba_.cola; l_ = std::make_unique<grafo::Lector>(*t_, canales_);
    l_->enviar();                                          // la primera tanda, solo la salida: desde aquí ya se puede calcular
    if (apunta_) cabecera(0);
  }

  // --- El hilo del sonido. De 128 en 128 pida lo que pida la tarjeta; lo que sobra de uno espera en la salida del grafo al bloque siguiente
  void suena(float* const* sale, int canales, int n) override {
    const Diminutos siempreIgual; const int64_t t0 = ahora();
#ifdef VIGILAR
    sonando = true;
#endif
    const bool baja = g_.vistas < sube_.load();   // mirado antes de calcular: la tanda del cambio se estrena con el volumen a cero
    for (int i = 0; i < n;) {
      if (!queda_) calcula(t0);
      const int m = std::min(queda_, n - i); const grafo::Bus& b = *g_.destino->entra[0].ve;
      for (int c = 0; c < canales; c++) if (c < b.canales) std::memcpy(sale[c] + i, b.c[c] + N - queda_, m * sizeof(float)); else std::memset(sale[c] + i, 0, m * sizeof(float));
      queda_ -= m; i += m;
    }
    const int lleno = int(rampa_.size()) - 1;
    if (baja || alto_ < lleno) {
      for (int i = 0; i < n; i++) { alto_ = baja ? std::max(0, alto_ - 1) : std::min(lleno, alto_ + 1); for (int c = 0; c < canales; c++) sale[c][i] *= rampa_[alto_]; }
      mudas_ = baja && !alto_ ? std::min(mudas_ + n, 1 << 20) : 0; callada_ = baja && !alto_ && (!n_.aLaTarjeta.adelanto() || mudas_ - n >= n_.aLaTarjeta.adelanto());   // que haya salido también lo que va por delante
    }
    if (guarda_) {
      const uint32_t p = puestas_.load(std::memory_order_relaxed);
      if (ANILLO - (p - sacadas_.load(std::memory_order_acquire)) < uint32_t(n)) sinGuardar_ += n;
      else { for (int i = 0; i < n; i++) for (int c = 0; c < canales_; c++) anillo_[size_t((p + i) % ANILLO) * canales_ + c] = c < canales ? sale[c][i] : 0; puestas_.store(p + n, std::memory_order_release); }
    }
#ifdef VIGILAR
    sonando = false;
#endif
  }

  int guardadas() const override { return queda_; }

  // --- El hilo que lee: así no hay que preguntar si hay algo, que en cada sistema se pregunta de una manera
  void lee() {
    static char b[1 << 16];
    for (;;) {
#ifdef _WIN32
      const int k = _read(0, b, sizeof b);
#else
      const ssize_t k = ::read(0, b, sizeof b); if (k < 0 && errno == EINTR) continue;
#endif
      { std::lock_guard<std::mutex> l(m_); if (k > 0) entrada_.append(b, size_t(k)); else cerrada_ = true; }
      hay_.notify_one();
      if (k <= 0) return;
    }
  }

  // --- El hilo del taller. Acaba con «! fin», o al cerrarse la tubería
  void atiende() {
    std::string llega; bool fin = false; auto toca = Reloj::now();
    while (!fin) {
      bool cerrada; llega.clear();
      {
        std::unique_lock<std::mutex> l(m_); const auto hasta = abierta_ ? std::min(toca, Reloj::now() + ms(2)) : toca;
        hay_.wait_until(l, hasta, [this] { return !entrada_.empty() || cerrada_; });
        llega.swap(entrada_); cerrada = cerrada_;
      }
      const auto a = Reloj::now();
      if (!llega.empty()) { ultima_ = a; llega_ = ahora(); }
      for (size_t i = 0, j; i < llega.size() && !fin; i = j + 1) {
        if ((j = llega.find('\n', i)) == std::string::npos) { media_.append(llega, i, std::string::npos); break; }
        media_.append(llega, i, j - i); fin = linea(media_); media_.clear();
      }
      if (cerrada && !fin) { if (!media_.empty()) linea(media_); fin = true; }
      if (fin || (abierta_ && a - ultima_ >= (cambiando_ == 1 ? ms(500) : ms(2)))) manda();   // quien no cierra sus tandas: con 2 ms de silencio se da por entera. Callado por un cambio de tomas, se espera a lo que viene detrás
      if (a >= toca) { late(); toca = std::max(toca + ms(5), a); }
    }
    for (const int64_t t = ahora(); vistas_ < g_.escritas && ahora() - t < 1000000000ll;) std::this_thread::sleep_for(ms(1));   // lo último, que llegue a sonar
    late();
  }

  /** Con la tarjeta ya cerrada: lo que quede por escribir, y la memoria. Vacío si va bien. */
  std::string cierra() {
    std::string mal; vuelca(); graba_.cierra();
    if (const std::string s = graba_.dice(); !s.empty()) f_.di(s);
    if (apunta_) { std::rewind(apunta_); cabecera(g_.reloj.trama / N); if (std::fclose(apunta_)) mal = "no se ha podido guardar lo apuntado"; }
    if (guarda_ && std::fclose(guarda_)) mal = "no se ha podido guardar lo que ha sonado";
    if (t_) { l_.reset(); t_->cerrar(); if (t_->enUso) mal = "queda memoria del grafo sin soltar"; }
    return mal;
  }

private:
  Nucleo& n_; const Fuera f_; int canales_ = 2; grafo::Grafo g_; std::unique_ptr<grafo::Taller> t_; std::unique_ptr<grafo::Lector> l_; Grabar graba_;
  FILE *apunta_ = nullptr, *guarda_ = nullptr;
  // del sonido, y lo que deja dicho
  struct Entrada { int64_t bloque, cuando; };
  std::vector<float> rampa_; int alto_ = 0, mudas_ = 0;                // el volumen de todo, solo para pasar de dos salidas a dieciséis y al revés
  std::atomic<bool> callada_{false}; std::atomic<uint64_t> sube_{0};   // hasta que entre esa tanda, callado
  int queda_ = 0; Entrada entro_[ENTRADAS]{}; std::atomic<uint64_t> vistas_{0};
  std::vector<float> anillo_; std::atomic<uint32_t> puestas_{0}, sacadas_{0}, sinGuardar_{0};
  // de la tubería
  std::mutex m_; std::condition_variable hay_; std::string entrada_; bool cerrada_ = false;
  // del taller. abierta_: hay órdenes leídas de una tanda que puede no estar entera
  struct Tanda { uint64_t cual; int64_t llego; std::string texto; };
  std::string media_, faltan_; bool abierta_ = false; std::deque<Tanda> van_; size_t sinMandar_ = 0; Reloj::time_point ultima_{};
  bool cadaUna_ = false; int cambiando_ = 0;   // 1, se ha callado para cambiar y no ha llegado nada detrás; 2, está llegando
  std::unique_ptr<grafo::ColaDeEntrada> cola_; double noCabe_ = 0;   // noCabe_: a esa frecuencia no se ha podido abrir, y ya se ha dicho
  int64_t llega_ = 0, hora_ = -1, peor_ = 0; uint32_t citas_ = 0, perdidos_ = 0, noGuardadas_ = 0;

  void calcula(int64_t t0) {
    const Entrada esta{g_.reloj.trama / N, t0}; const uint64_t de = g_.vistas;
    g_.bloque(); queda_ = N;
    for (uint64_t i = de; i < g_.vistas; i++) entro_[i % ENTRADAS] = esta;
    if (de != g_.vistas) vistas_.store(g_.vistas, std::memory_order_release);
  }
  void cabecera(int64_t bloques) { std::fprintf(apunta_, "motor 1 %.17g %09lld\n", g_.reloj.fs, (long long)bloques); }   // siempre igual de larga: al acabar se escribe encima

  /** Cierto si es la última */
  bool linea(std::string& s) {
    if (!s.empty() && s.back() == '\r') s.pop_back();
    if (s.empty()) return false;
    if (s[0] == '!') {
      if (s == "! fin") return true;
      if (s == "! ya") manda();
      else if (s == "! cero") { peor_ = 0; n_.cola.pon({Que::cero, 0, 0, ahora()}); }
      else if (s == "! cuentas") {
        char x[200]; std::snprintf(x, sizeof x, ",\"espera_peor_ms\":%.2f,\"piezas\":%d,\"memoria\":%zu,\"avisos_perdidos\":%u,\"hojas_tiradas\":%u", peor_ / 1e6, t_->piezas, t_->enUso, grafo::leer(g_.avisos.perdidos), grafo::leer(g_.avisos.hojasTiradas));
        std::string mas = x;
        if (cola_) { auto& q = *cola_; std::snprintf(x, sizeof x, ",\"entradas\":{\"canales\":%d,\"cortes\":%u,\"mudas\":%u,\"saltos\":%u,\"tiradas\":%u,\"perdidas\":%u,\"rotas\":%u}", q.canales, grafo::leer(q.cortes), grafo::leer(q.mudas), grafo::leer(q.saltos), grafo::leer(q.tiradas), grafo::leer(q.perdidas), grafo::leer(q.rotas)); mas += x; }
        f_.cuenta(mas);
      } else if (s == "! tomas si" || s == "! tomas no") reparte(s == "! tomas si");
      else if (s == "! graba no") { manda(); graba_.para(); }   // lo de antes, el «stop» del módulo, delante
      else if (int c = 0, k = 0; std::sscanf(s.c_str(), "! graba %d %n", &c, &k) == 1 && c > 0 && c <= grafo::CANALES && k && s[k]) graba_.empieza(s.substr(k), c, g_.reloj.fs);
      else if (int n = 0, k = 0; std::sscanf(s.c_str(), "! entradas %d%n", &n, &k) == 1 && (n == 0 || n == 1 || n == 2 || n == ENTRAN) && (!s[k] || s[k] == ' ' || s[k] == ':')) {
        Micro de; if (s[k] == ':') { char* sigue; de.orden = int(std::strtol(s.c_str() + k + 1, &sigue, 10)); k = int(sigue - s.c_str()); }
        if (s[k]) de.nombre = s.substr(k + 1);
        mete(n, de);
      }
      else f_.avisa("no entiendo: " + s);
      return false;
    }
    if (!s.compare(0, 6, "motor ")) {                      // la cabecera de una grabación: aquí solo se mira que sea de esta frecuencia
      double fs; int64_t b;
      if (!grafo::Lector::cabecera(s.data(), s.size(), fs, b)) f_.avisa("no entiendo: " + s);
      else if (fs != g_.reloj.fs) f_.avisa("esas órdenes son de otra frecuencia: " + s);
      return false;
    }
    if (s[0] == '@' && cambiando_ != 1) manda();           // empieza otra: la de antes está entera
    if (cambiando_) cambiando_ = 2;
    const auto que = l_->linea(s.data(), s.size());
    if (que == grafo::Lector::MAL) { f_.avisa(l_->fallo); return false; }
    if (que == grafo::Lector::TANDA) { van_.push_back({0, llega_, ""}); sinMandar_++; }
    else if (apunta_ && !van_.empty()) {
      if (!sinMandar_) { van_.push_back({0, llega_, ""}); sinMandar_++; }   // su «@» ya se mandó, por un silencio en medio
      van_.back().texto += s + '\n';
    }
    abierta_ = true; return false;
  }
  template <class F> static bool espera(F f, ms cuanto) { for (const auto t = Reloj::now(); !f();) { if (Reloj::now() - t > cuanto) return false; std::this_thread::sleep_for(std::chrono::microseconds(200)); } return true; }
  /** De dos salidas a dieciséis, o al revés, sonando: todo baja a cero en 5 ms, cambia, y sube en cuanto haya entrado lo que venía detrás en la misma tanda */
  void reparte(bool si) {
    manda();
    std::string mal = tomas ? "" : "esta salida de sonido no tiene tomas sueltas";
    if (mal.empty() && si != cadaUna_) {
      if (si) mal = tomas->crea();
      if (mal.empty()) {
        callada_ = false; sube_ = UINT64_MAX; espera([this] { return callada_.load(); }, ms(1000));
        tomas->reparte(si); cadaUna_ = si; cambiando_ = 1; abierta_ = true; ultima_ = Reloj::now();
      }
    }
    if (!mal.empty()) f_.avisa(mal);
    f_.di(std::string("{\"tomas\":") + (cadaUna_ ? "true" : "false") + "}");
  }
  /** Abre tantas entradas, o las cierra con 0, y contesta siempre, y del micrófono, quién ha entrado: si no puede, false, y siguen las que había; con un micrófono, `sigue`, cuál. La cola de antes no se suelta hasta que no la mira nadie */
  void mete(int n, Micro de) {
    manda();
    const auto entre = [](const std::string& x) { std::string r = "\""; for (const char c : x) { if (c == '"' || c == '\\') r += '\\'; r += static_cast<unsigned char>(c) < ' ' ? ' ' : c; } return r + '"'; };
    const auto no = [&](const std::string& por) { f_.avisa(por); f_.di("{\"entradas\":false" + (de.estaba ? ",\"sigue\":" + entre(de.nombre) : "") + "}"); };
    if (!tomas) { if (n) no("esta salida de sonido no tiene entradas"); else f_.di("{\"entradas\":0}"); return; }
    std::unique_ptr<grafo::ColaDeEntrada> nueva; std::string mal;
    if (n) { nueva = std::make_unique<grafo::ColaDeEntrada>(); if (!nueva->abrir(tomas->lleva(), n, 4096, true)) mal = "no hay memoria para las entradas"; }
    if (mal.empty()) mal = tomas->mete(nueva.get(), de);
    if (!mal.empty()) { no(mal); return; }
    if (!de.estaba) estrena(std::move(nueva));
    std::string quien;
    if (n && n != ENTRAN) quien = ",\"de\":" + entre(de.nombre) + ",\"iguales\":" + std::to_string(de.iguales) + ",\"orden\":" + std::to_string(de.orden);
    f_.di("{\"entradas\":" + std::to_string(n) + quien + "}");
  }
  /** El grafo, a leer de esta; y la de antes, fuera en cuanto no la mire nadie */
  void estrena(std::unique_ptr<grafo::ColaDeEntrada> nueva) {
    l_->ponerTarjeta(nueva.get());
    const bool visto = espera([this] { return l_->enviar(); }, ms(1000)) && espera([this] { return vistas_.load() >= g_.escritas; }, ms(1000));
    if (!visto) (void)cola_.release();                     // el sonido está parado y puede volver: mejor perderla que quitársela de las manos
    cola_ = std::move(nueva);
  }
  /** Si la tarjeta ha cambiado de frecuencia, lo que entra, por otra cola a la suya: la de antes ya ha bajado con su rampa, y esta entra con la suya. Nunca con una tanda a medias */
  void siguela() {
    if (!cola_ || abierta_ || sinMandar_ || cambiando_) return;
    const double hz = tomas->lleva(); if (hz == cola_->fs || hz == noCabe_) return;
    auto nueva = std::make_unique<grafo::ColaDeEntrada>(); noCabe_ = 0;
    if (!nueva->abrir(hz, cola_->canales, 4096, true)) { noCabe_ = hz; f_.avisa("lo que entra de fuera calla: no se puede pasar de " + std::to_string(int(hz)) + " Hz a los del Synthi"); return; }
    tomas->otraCola(nueva.get()); estrena(std::move(nueva));
  }
  /** Lo pedido, a la cola. Si no cabe se queda, y entra con lo siguiente. */
  void manda() {
    abierta_ = false;
    const bool cabe = l_->enviar();
    if (t_->fallo) { f_.avisa(t_->fallo); t_->fallo = nullptr; }
    if (cabe && cambiando_) { cambiando_ = 0; sube_ = g_.escritas; if (!cadaUna_) tomas->quita(); }
    if (cabe) for (; sinMandar_; sinMandar_--) van_[van_.size() - sinMandar_].cual = g_.escritas - 1;
    recoge();
  }
  /** En qué bloque ha entrado cada tanda: para apuntarla, y para saber lo que ha esperado */
  void recoge() {
    const uint64_t vistas = vistas_.load(std::memory_order_acquire);
    while (van_.size() > sinMandar_ && van_.front().cual < vistas) {
      const Tanda& t = van_.front(); const Entrada& e = entro_[t.cual % ENTRADAS]; const int64_t espera = std::max<int64_t>(0, e.cuando - t.llego);
      n_.cuentas.espera = espera; peor_ = std::max(peor_, espera);
      if (apunta_) std::fprintf(apunta_, "@ %lld\n%s", (long long)e.bloque, t.texto.c_str());
      van_.pop_front();
    }
  }
  void vuelca() {
    if (!guarda_) return;
    const uint32_t hasta = puestas_.load(std::memory_order_acquire); uint32_t va = sacadas_.load(std::memory_order_relaxed);
    while (va != hasta) {
      const uint32_t de = va % ANILLO, m = std::min(hasta - va, ANILLO - de);
      if (std::fwrite(&anillo_[size_t(de) * canales_], sizeof(float) * canales_, m, guarda_) != m) sinGuardar_ += m;
      sacadas_.store(va += m, std::memory_order_release);
    }
  }
  /** Cada 5 ms: se manda aunque no se haya pedido nada (ahí se suelta la memoria), y se dice lo que haya vuelto */
  void late() {
    if (!abierta_) manda(); else recoge();
    siguela();
    const int64_t h = grafo::leer(g_.hora) / N; std::string s;
    if (h != hora_) { hora_ = h; s = "{\"hora\":" + std::to_string(h) + "}\n"; }
    for (grafo::Aviso a; g_.avisos.sacar(a);) l_->decir(a, [&](const char* x) { s += x; s += '\n'; });
    if (!s.empty()) { s.pop_back(); f_.di(s); }
    if (const std::string x = graba_.dice(); !x.empty()) f_.di(x);
    std::string faltan;
    for (auto* f = l_->faltas; f; f = f->sig) if (f->llegan) faltan += (faltan.empty() ? "\"" : ",\"") + std::string(f->nombre) + '"';
    if (faltan != faltan_) f_.di("{\"faltan\":[" + (faltan_ = faltan) + "]}");
    if (const uint32_t k = grafo::leer(g_.citasPerdidas); k != citas_) { f_.avisa("citas que no han cabido en su parámetro: " + std::to_string(k - citas_)); citas_ = k; }
    if (const uint32_t k = grafo::leer(g_.avisos.perdidos); k != perdidos_) { f_.avisa("avisos de los módulos perdidos: " + std::to_string(k - perdidos_)); perdidos_ = k; }
    vuelca();
    if (const uint32_t k = sinGuardar_; k != noGuardadas_) { f_.avisa("muestras sin guardar: " + std::to_string(k - noGuardadas_)); noGuardadas_ = k; }
    if (apunta_) std::fflush(apunta_);
    if (guarda_) std::fflush(guarda_);
  }
};
