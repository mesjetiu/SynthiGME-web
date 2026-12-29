// La salida en Linux: un programa de JACK, que sirve igual con PipeWire (que trae su propia biblioteca de JACK) y con un JACK de verdad.
// No se usa el JACK de miniaudio porque se une a TODAS las tarjetas, no deja elegir y no avisa de los huecos.
// La biblioteca se busca al arrancar: para compilar no hace falta tener nada de JACK, y sin ella se prueba el camino siguiente.
#pragma once
#ifdef __linux__
#include <dlfcn.h>
#include <cstdlib>
#include <string>
#include <thread>
#include "nucleo.h"

class SalidaJack {
  void *lib_ = nullptr, *cliente_ = nullptr, *puerto_[CANALES]{}; Nucleo* n_ = nullptr; int canales_ = 0, unidos_ = 0; std::atomic<bool> cayo_{false};
  template <class R, class... A> R llama(const char* f, A... a) { return reinterpret_cast<R (*)(A...)>(dlsym(lib_, f))(a...); }
  void* (*memoria_)(void*, uint32_t) = nullptr; uint32_t (*sitio_)(void*) = nullptr;
  static int proceso(uint32_t n, void* yo) {
    auto& s = *static_cast<SalidaJack*>(yo); float* p[CANALES];
    for (int c = 0; c < s.canales_; c++) p[c] = static_cast<float*>(s.memoria_(s.puerto_[c], n));
    s.n_->bloque(p, s.canales_, int(n), s.sitio_(s.cliente_)); return 0;
  }
  static int hueco(void* yo) { static_cast<SalidaJack*>(yo)->n_->cuentas.avisos++; return 0; }
  static void cae(void* yo) { static_cast<SalidaJack*>(yo)->cayo_ = true; }
public:
  std::string tarjeta; int bloque = 0; double hz = 0;
  /** Vacío si va bien; si no, por qué no. `disponible` queda en falso si aquí no hay JACK ni PipeWire. */
  std::string abre(Nucleo& n, const std::string& trozo, int bloquePedido, int canales, bool& disponible) {
    n_ = &n; canales_ = canales; disponible = false;
    setenv("PIPEWIRE_LATENCY", (std::to_string(bloquePedido) + "/48000").c_str(), 0);     // el bloque que se le pide a PipeWire; si ya viene puesto, manda ese
    for (const char* l : {"/usr/lib/x86_64-linux-gnu/pipewire-0.3/jack/libjack.so.0", "/usr/lib/aarch64-linux-gnu/pipewire-0.3/jack/libjack.so.0", "/usr/lib64/pipewire-0.3/jack/libjack.so.0", "libjack.so.0"}) {
      if (!(lib_ = dlopen(l, RTLD_NOW | RTLD_LOCAL))) continue;
      if ((cliente_ = reinterpret_cast<void* (*)(const char*, int, int*, ...)>(dlsym(lib_, "jack_client_open"))("SynthiGME", 1, nullptr))) break;    // 1: que no arranque un servidor
      dlclose(lib_); lib_ = nullptr;
    }
    if (!cliente_) return "no hay PipeWire ni JACK en marcha";
    disponible = true;
    memoria_ = reinterpret_cast<decltype(memoria_)>(dlsym(lib_, "jack_port_get_buffer")); sitio_ = reinterpret_cast<decltype(sitio_)>(dlsym(lib_, "jack_last_frame_time"));
    hz = llama<uint32_t>("jack_get_sample_rate", cliente_); bloque = int(llama<uint32_t>("jack_get_buffer_size", cliente_)); n.prepara(hz);
    llama<int>("jack_set_process_callback", cliente_, &proceso, static_cast<void*>(this)); llama<int>("jack_set_xrun_callback", cliente_, &hueco, static_cast<void*>(this)); llama<void>("jack_on_shutdown", cliente_, &cae, static_cast<void*>(this));
    for (int c = 0; c < canales; c++) if (!(puerto_[c] = llama<void*>("jack_port_register", cliente_, ("salida_" + std::to_string(c + 1)).c_str(), "32 bit float mono audio", 2ul, 0ul))) return "no se ha podido crear la salida " + std::to_string(c + 1);
    if (llama<int>("jack_activate", cliente_)) return "PipeWire o JACK no deja arrancar";
    if (trozo == "ninguna") return "";
    const char** hay = llama<const char**>("jack_get_ports", cliente_, static_cast<const char*>(nullptr), "32 bit float mono audio", trozo.empty() ? 4ul | 1ul : 1ul);     // sin nombre, solo las tarjetas de verdad; con nombre, también una salida virtual
    std::string otras;
    for (int i = 0; hay && hay[i]; i++) {
      const std::string p = hay[i], suya = p.substr(0, p.rfind(':'));
      if (tarjeta.empty() && p.find(trozo) != std::string::npos) tarjeta = suya;
      if (suya == tarjeta && unidos_ < canales && !llama<int>("jack_connect", cliente_, llama<const char*>("jack_port_name", puerto_[unidos_]), hay[i])) unidos_++;
      if (otras.find(suya) == std::string::npos) otras += (otras.empty() ? "" : ", ") + suya;
    }
    if (hay) llama<void>("jack_free", static_cast<void*>(hay));
    if (!unidos_) return trozo.empty() ? "no hay ninguna tarjeta de sonido" : "no hay ninguna tarjeta con «" + trozo + "»; hay: " + (otras.empty() ? "ninguna" : otras);
    return "";
  }
  /** El bloque de verdad, el que pide la tarjeta: antes de activarse, PipeWire contesta el pedido aunque haya otro forzado.
   *  Al unirse a la tarjeta puede cambiar, y por eso no vale el primero. Falso si en un segundo no ha pedido ninguno. */
  bool mideBloque() {
    const uint32_t antes = n_->cuentas.bloques; const int64_t t = ahora();
    while (n_->cuentas.bloques - antes < 5 && ahora() - t < 1000000000ll) std::this_thread::sleep_for(std::chrono::milliseconds(2));
    if (n_->cuentas.bloques == antes) return false;
    bloque = int(n_->cuentas.muestras); return true;
  }
  /** PipeWire no avisa de que la tarjeta se ha ido: solo suelta los cables. */
  bool sigue() { return !cayo_ && (!unidos_ || llama<int>("jack_port_connected", puerto_[0]) > 0); }
  void cierra() { if (cliente_ && !cayo_) llama<int>("jack_client_close", cliente_); cliente_ = nullptr; }
};
#endif
