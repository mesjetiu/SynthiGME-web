// El hilo que escribe lo grabado (motor/recordingCapture.h) en un WAV de 16 bits, el mismo que hace la web. El del sonido no toca el disco, ni el del taller,
// que tiene órdenes que atender. La cabecera y el disco, al día cada cuarto de segundo: un fichero a medias se abre. Lo que dice, en LEEME.md.
#pragma once
#include <cerrno>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fcntl.h>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#ifdef _WIN32
#include <io.h>
#include <windows.h>
#else
#include <unistd.h>
#endif
#include "../motor/recordingCapture.h"

#ifndef MAXIMO_GRABADO   // octetos de un fichero; los tests, con menos
#define MAXIMO_GRABADO (0xFFFFFFFFull - 44 - (1 << 20))
#endif

class Grabar {
  using Reloj = std::chrono::steady_clock; using ms = std::chrono::milliseconds; using G = grafo::Grabadora;
public:
  static constexpr uint64_t MAXIMO = MAXIMO_GRABADO;   // la cabecera cuenta en 32 bits: al llenarse se sigue en otro fichero
  G cola;
  ~Grabar() { cierra(); std::free(cola.a); }

  /** Empieza a escribir en `ruta`, que no puede existir. Cómo ha ido lo dice `dice` */
  void empieza(const std::string& ruta, int canales, double hz) {
    if (hilo_.joinable()) { if (!hecho_) { di("{\"graba\":false,\"porque\":\"ya se está grabando\"}"); return; } hilo_.join(); }
    ruta_ = ruta; canales_ = canales; hz_ = uint32_t(std::lround(hz)); hecho_ = para_ = false; hilo_ = std::thread([this] { escribe(); });
  }
  /** Lo que quede se escribe, y se cierra */
  void para() { para_ = true; }
  void cierra() { if (hilo_.joinable()) { para_ = ya_ = true; hilo_.join(); } }
  /** Lo que haya que decir, por líneas */
  std::string dice() { std::lock_guard<std::mutex> l(m_); std::string s; s.swap(dicho_); return s; }

private:
  std::thread hilo_; std::mutex m_; std::string dicho_, ruta_, este_, mal_; std::atomic<bool> hecho_{true}, para_{false}, ya_{false};
  int canales_ = 2, f_ = -1, partes_ = 0; uint32_t hz_ = 48000; uint64_t bytes_ = 0, tramas_ = 0; std::vector<int16_t> trozo_;

  void di(const std::string& s) { std::lock_guard<std::mutex> l(m_); if (!dicho_.empty()) dicho_ += '\n'; dicho_ += s; }
  static std::string entre(const std::string& x) { std::string r = "\""; for (const char c : x) { if (c == '"' || c == '\\') r += '\\'; r += static_cast<unsigned char>(c) < ' ' ? ' ' : c; } return r + '"'; }
#ifdef _WIN32
  static int abrir(const std::string& r) { std::wstring w(r.size() + 1, 0); MultiByteToWideChar(CP_UTF8, 0, r.c_str(), -1, &w[0], int(w.size())); return _wopen(w.c_str(), _O_WRONLY | _O_CREAT | _O_EXCL | _O_BINARY, 0666); }
  static long pon(int f, const void* d, size_t n) { return _write(f, d, unsigned(n)); }
  static bool ve(int f, int64_t a, int desde) { return _lseeki64(f, a, desde) >= 0; }
  static bool asienta(int f) { return !_commit(f); }
  static int suelta(int f) { return _close(f); }
#else
  static int abrir(const std::string& r) { return ::open(r.c_str(), O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0666); }
  static long pon(int f, const void* d, size_t n) { return ::write(f, d, n); }
  static bool ve(int f, int64_t a, int desde) { return ::lseek(f, a, desde) >= 0; }
  static bool asienta(int f) { return !::fsync(f); }
  static int suelta(int f) { return ::close(f); }
#endif
  bool falla() { if (mal_.empty()) mal_ = std::strerror(errno); return false; }
  bool todo(const void* d, size_t n) { for (auto* p = static_cast<const char*>(d); n;) { const long k = pon(f_, p, n); if (k < 0 && errno == EINTR) continue; if (k <= 0) return falla(); p += k; n -= size_t(k); } return true; }
  bool cabecera() {
    unsigned char c[44] = "RIFF"; const auto num = [&c](int en, uint32_t x, int octetos) { for (int i = 0; i < octetos; i++) c[en + i] = static_cast<unsigned char>(x >> 8 * i); };
    num(4, uint32_t(36 + bytes_), 4); std::memcpy(c + 8, "WAVEfmt ", 8); num(16, 16, 4); num(20, 1, 2); num(22, uint32_t(canales_), 2); num(24, hz_, 4); num(28, hz_ * canales_ * 2, 4);
    num(32, uint32_t(canales_ * 2), 2); num(34, 16, 2); std::memcpy(c + 36, "data", 4); num(40, uint32_t(bytes_), 4);
    return (ve(f_, 0, SEEK_SET) || falla()) && todo(c, 44) && (ve(f_, 0, SEEK_END) || falla());
  }
  /** Primero lo grabado y después la cabecera: lo que ella diga, está */
  bool alDia() { return (asienta(f_) || falla()) && cabecera(); }
  bool nace() {
    const size_t punto = ruta_.rfind('.'); este_ = ruta_;
    if (partes_) este_.insert(punto == std::string::npos ? ruta_.size() : punto, "-" + std::to_string(partes_ + 1));
    bytes_ = 0; if ((f_ = abrir(este_)) < 0) return falla();
    partes_++; return cabecera();
  }
  bool acabaEste() { const bool bien = alDia() && (asienta(f_) || falla()); const int f = f_; f_ = -1; return (!suelta(f) || falla()) && bien; }
  bool echa(size_t n) {
    if (bytes_ + n * 2 > MAXIMO && (!acabaEste() || !nace())) return false;
    if (!todo(trozo_.data(), n * 2)) return false;
    bytes_ += n * 2; tramas_ += n / canales_; return true;
  }
  bool silencio(uint64_t tramas) { std::fill(trozo_.begin(), trozo_.end(), int16_t(0)); for (uint64_t k = tramas * canales_; k;) { const size_t n = size_t(std::min<uint64_t>(k, trozo_.size())); if (!echa(n)) return false; k -= n; } return true; }
  /** Todo lo que hubiera. Lo que falta, silencio en su sitio */
  bool vuelca(bool fin) {
    const uint64_t hasta = cola.puestas.load(std::memory_order_acquire); uint64_t va = cola.sacadas.load(std::memory_order_relaxed);
    for (;;) {
      const uint32_t h = cola.huecosSacados.load(std::memory_order_relaxed); const bool hay = h != cola.huecosPuestos.load(std::memory_order_acquire); const auto hueco = cola.hueco[h % G::HUECOS];
      if (hay && hueco.donde == va && (va < hasta || fin)) { if (!silencio(hueco.tramas)) return false; cola.huecosSacados.store(h + 1, std::memory_order_release); continue; }
      if (va == hasta) return true;
      const size_t n = size_t(std::min<uint64_t>((hay ? std::min(hasta, hueco.donde) : hasta) - va, trozo_.size()));
      for (size_t i = 0; i < n; i++) { double v = cola.a[(va + i) % G::CABEN]; v = v != v ? 0 : std::max(-1., std::min(1., v)); trozo_[i] = int16_t(std::floor((v < 0 ? v * 32768 : v * 32767) + 0.5)); }   // como la web
      if (!echa(n)) return false;
      cola.sacadas.store(va += n, std::memory_order_release);
    }
  }
  void escribe() {
    mal_.clear(); partes_ = 0; tramas_ = 0; trozo_.assign(size_t(canales_) * 4096, 0);
    if (!cola.a && (cola.a = static_cast<float*>(std::malloc(G::CABEN * sizeof(float))))) std::memset(cola.a, 0, G::CABEN * sizeof(float));   // tocada ya, que no la estrene el hilo del sonido
    if (!cola.a) mal_ = "no hay memoria";
    if (!mal_.empty() || !nace()) { if (f_ >= 0) { suelta(f_); f_ = -1; } di("{\"graba\":false,\"porque\":" + entre(mal_) + "}"); hecho_ = true; return; }
    cola.canales = canales_; cola.sacadas = cola.puestas.load(); cola.huecosSacados = cola.huecosPuestos.load(); cola.faltan = 0; cola.acabada = false;
    cola.abierta.store(true, std::memory_order_release);
    di("{\"graba\":" + entre(este_) + ",\"pistas\":" + std::to_string(canales_) + ",\"hz\":" + std::to_string(hz_) + "}");
    uint64_t faltan = 0; auto toca = Reloj::now() + ms(250), pedido = Reloj::time_point::max(); bool bien = true;
    while (bien) {
      if (para_ && pedido == Reloj::time_point::max()) pedido = Reloj::now();
      // Parar es cosa del módulo, en su muestra justa. Si no llega (la tarjeta parada, o nadie grababa), no se le espera siempre
      const bool fin = cola.acabada.load(std::memory_order_acquire) || ya_ || (para_ && Reloj::now() - pedido > ms(1000));
      if (fin) cola.abierta = false;
      bien = vuelca(fin);
      if (const uint64_t k = cola.faltan; k != faltan) { faltan = k; di("{\"graba\":{\"faltan\":" + std::to_string(k) + "}}"); }
      if (!bien || fin) break;
      if (Reloj::now() >= toca) { bien = alDia(); toca = Reloj::now() + ms(250); }
      std::this_thread::sleep_for(ms(20));
    }
    cola.abierta = false;
    if (f_ >= 0) { const std::string antes = mal_; acabaEste(); if (!antes.empty()) mal_ = antes; }   // también si no cabía: con lo que haya cabido se abre
    di("{\"graba\":{\"fin\":" + entre(ruta_) + ",\"partes\":" + std::to_string(partes_) + ",\"muestras\":" + std::to_string(tramas_) + ",\"faltan\":" + std::to_string(faltan) + (mal_.empty() ? "" : ",\"mal\":" + entre(mal_)) + "}}");
    hecho_ = true;
  }
};
