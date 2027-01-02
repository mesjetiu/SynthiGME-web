// La salida en Linux: un programa de JACK, que sirve igual con PipeWire (que trae su propia biblioteca de JACK) y con un JACK de verdad.
// No se usa el JACK de miniaudio porque se une a TODAS las tarjetas, no deja elegir y no avisa de los huecos.
// La biblioteca se busca al arrancar: para compilar no hace falta tener nada de JACK, y sin ella se prueba el camino siguiente.
#pragma once
#ifdef __linux__
#include <dlfcn.h>
#include <algorithm>
#include <cctype>
#include <cstdlib>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#include "nucleo.h"
#include "tomas.h"

class SalidaJack final : public Tomas {
  static constexpr int BLOQUE_MAS = 8192;
  void *lib_ = nullptr, *cliente_ = nullptr, *puerto_[CANALES]{}, *toma_[SALEN]{}; Nucleo* n_ = nullptr; int canales_ = 0, unidos_ = 0; std::atomic<bool> cayo_{false}; std::atomic<uint32_t> hzAhora_{0}; uint32_t dicha_ = 0; std::string trozo_;
  // Lo que mira el hilo del sonido. Se cambia desde fuera, y antes de tirar nada se espera a que haya dado una vuelta (`vuelta`)
  struct Entra { grafo::ColaDeEntrada* cola = nullptr; void* puerto[ENTRAN]{}; uint32_t bloque = 0; Micro quien; std::vector<std::string> unidos; } entra_[2];   // los dos últimos, solo de fuera
  std::atomic<Entra*> llega_{nullptr}; std::atomic<bool> lista_{false}, hayTomas_{false}, cadaUna_{false}; std::atomic<uint32_t> vueltas_{0};
  float nadie_[BLOQUE_MAS]{};
  // Lo último que salió por cada puerto, para el cable que va de una salida nuestra a una entrada nuestra (`repone`)
  struct Boca { uint32_t hay = 0; float x[BLOQUE_MAS]; }; std::unique_ptr<Boca[]> bocas_{new Boca[CANALES + SALEN]};
  void guarda(int boca, const float* z, uint32_t n) { Boca& b = bocas_[boca]; std::memcpy(b.x, z, n * sizeof(float)); b.hay = n; }
  /** En un JACK, quien lee una entrada unida a una salida nuestra encuentra lo del bloque anterior. En PipeWire, silencio, si en esta vuelta no se ha pedido antes esa
   *  salida; y pidiéndola, lo que haya en su búfer. Así que se pide y se deja en ella lo del bloque anterior, antes de leer nada: lo mismo en los dos, y una sola vez */
  void repone(int boca, float* z, uint32_t n) {
    const Boca& b = bocas_[boca]; const uint32_t k = std::min(n, b.hay), falta = n - k;
    for (uint32_t i = 0; i < falta; i++) z[i] = k ? b.x[0] : 0;   // solo si la tarjeta ha pasado a un bloque mayor: ahí ya hay un corte con su rampa
    std::memcpy(z + falta, b.x + b.hay - k, k * sizeof(float));
  }
  template <class R, class... A> R llama(const char* f, A... a) { return reinterpret_cast<R (*)(A...)>(dlsym(lib_, f))(a...); }
  void* (*memoria_)(void*, uint32_t) = nullptr; uint32_t (*sitio_)(void*) = nullptr, (*lleva_hz_)(void*) = nullptr;
  float* zona(void* puerto, uint32_t n) { auto* z = static_cast<float*>(memoria_(puerto, n)); return z ? z : nadie_; }
  static int proceso(uint32_t n, void* yo) {
    auto& s = *static_cast<SalidaJack*>(yo); float *dos[CANALES], *todas[SALEN];
    if (n > BLOQUE_MAS) return 0;
    if (!s.lista_.load()) { for (int c = 0; c < s.canales_; c++) std::memset(s.zona(s.puerto_[c], n), 0, n * sizeof(float)); s.vueltas_++; return 0; }   // todavía no se sabe la frecuencia
    // La frecuencia, en cada bloque: el aviso llega por otro hilo, y antes de que se siga. Lo visto, en nativo/LEEME.md
    uint32_t hz = s.lleva_hz_(s.cliente_); if (!hz) hz = s.hzAhora_; else if (hz != s.hzAhora_) s.hzAhora_ = hz;
    const bool hay = s.hayTomas_.load(), cadaUna = hay && s.cadaUna_.load(); Entra* e = s.llega_.load();
    for (int c = 0; c < s.canales_; c++) { dos[c] = s.zona(s.puerto_[c], n); if (e) s.repone(c, dos[c], n); }
    if (hay) for (int c = 0; c < SALEN; c++) { todas[c] = s.zona(s.toma_[c], n); if (e) s.repone(CANALES + c, todas[c], n); }
    // Lo que entra, antes de calcular: así lo de este bloque se oye en este bloque, si es múltiplo de 128 (el colchón, en motor/entrada.h)
    if (e && hz != uint32_t(e->cola->fs)) { if (e->bloque) e->cola->desenchufar(); e->bloque = 0; }   // acaba de cambiar de frecuencia: lo que entra calla, con su rampa, hasta que venga la cola de la nueva (`otraCola`)
    else if (e) {
      const float* x[ENTRAN]; for (int k = 0; k < e->cola->canales; k++) x[k] = static_cast<const float*>(s.memoria_(e->puerto[k], n));
      if (e->bloque != n) { e->cola->desenchufar(); e->bloque = n; }   // la tarjeta ha cambiado de paso: otro retraso, con su rampa
      e->cola->colchon = s.n_->colchon(int(n), hz);
      e->cola->meter(x, int(n));
    }
    if (cadaUna) for (int c = 0; c < s.canales_; c++) std::memset(dos[c], 0, n * sizeof(float));
    else if (hay) for (int c = 0; c < SALEN; c++) std::memset(todas[c], 0, n * sizeof(float));
    if (cadaUna) s.n_->bloque(todas, SALEN, int(n), s.sitio_(s.cliente_), hz); else s.n_->bloque(dos, s.canales_, int(n), s.sitio_(s.cliente_), hz);
    for (int c = 0; c < s.canales_; c++) s.guarda(c, dos[c], n);
    if (hay) for (int c = 0; c < SALEN; c++) s.guarda(CANALES + c, todas[c], n);
    s.vueltas_++; return 0;
  }
  /** Que el hilo del sonido haya acabado con lo que tuviera en la mano. Si no anda, no tiene nada */
  void vuelta() { const uint32_t v = vueltas_; const int64_t t = ahora(); while (vueltas_ == v && ahora() - t < 500000000ll) std::this_thread::sleep_for(std::chrono::microseconds(200)); }
  void* nace(const std::string& nombre, unsigned long que) { return llama<void*>("jack_port_register", cliente_, nombre.c_str(), "32 bit float mono audio", que, 0ul); }
  void tira(void*& p) { if (p) llama<int>("jack_port_unregister", cliente_, p); p = nullptr; }
  /** Los puertos de una tarjeta que tenga `trozo` en el nombre, con los nuestros, por orden. Cuántos se han unido; en `cual`, su nombre, y en `otras`, los que hay.
   *  Sin nombre, solo las tarjetas de verdad; con nombre, también una virtual */
  int une(const std::string& trozo, void* const* nuestros, int cuantos, std::string& cual, std::string& otras) {
    const char** hay = llama<const char**>("jack_get_ports", cliente_, static_cast<const char*>(nullptr), "32 bit float mono audio", (trozo.empty() ? 4ul : 0ul) | 1ul); int unidos = 0;
    for (int i = 0; hay && hay[i]; i++) {
      const std::string p = hay[i], suya = p.substr(0, p.rfind(':')); const char* nuestro = unidos < cuantos ? llama<const char*>("jack_port_name", nuestros[unidos]) : "";
      if (cual.empty() && p.find(trozo) != std::string::npos) cual = suya;
      if (suya == cual && unidos < cuantos && !llama<int>("jack_connect", cliente_, nuestro, hay[i])) unidos++;
      if (otras.find(suya) == std::string::npos) otras += (otras.empty() ? "" : ", ") + suya;
    }
    if (hay) llama<void>("jack_free", static_cast<void*>(hay));
    return unidos;
  }
  struct Aparato { std::string nombre; long llego; std::vector<std::string> puertos; };
  static bool numero(const std::string& s, size_t de) { return de < s.size() && s.find_first_not_of("0123456789", de) == std::string::npos; }
  /** Sin espacios de más, como lo manda la ventana */
  static std::string limpio(const std::string& s) { std::string r; for (const char c : s) if (!std::isspace(static_cast<unsigned char>(c))) r += c; else if (!r.empty() && r.back() != ' ') r += ' '; if (!r.empty() && r.back() == ' ') r.pop_back(); return r; }
  /** Los que dan sonido, sin lo que suena por las tarjetas («monitor_») ni lo nuestro. Dos que se llaman igual vienen con el mismo nombre, y PipeWire le pone un número detrás a cada
   *  puerto del segundo («capture_FL-73»): ahí empieza otro. El número crece con la llegada, así que por él se sabe cuál es cuál; por dónde salen en la lista, no: va por prioridad */
  std::vector<Aparato> dan(bool deVerdad) {
    const char** hay = llama<const char**>("jack_get_ports", cliente_, static_cast<const char*>(nullptr), "32 bit float mono audio", (deVerdad ? 4ul : 0ul) | 2ul); std::vector<Aparato> r; std::vector<std::string> cortos;
    for (int i = 0; hay && hay[i]; i++) {
      const std::string p = hay[i]; const size_t dos = p.rfind(':'); const std::string suyo = p.substr(0, dos); std::string corto = p.substr(dos + 1); long llego = -1;
      if (corto.rfind("monitor_", 0) == 0 || suyo.rfind("SynthiGME", 0) == 0) continue;
      if (const size_t g = corto.rfind('-'); g != std::string::npos && numero(corto, g + 1)) { llego = std::atol(corto.c_str() + g + 1); corto.resize(g); }
      if (r.empty() || r.back().nombre != suyo || (llego < 0) != (r.back().llego < 0) || std::find(cortos.begin(), cortos.end(), corto) != cortos.end()) { r.push_back({suyo, llego, {}}); cortos.clear(); }
      r.back().puertos.push_back(p); cortos.push_back(corto);
    }
    if (hay) llama<void>("jack_free", static_cast<void*>(hay));
    return r;
  }
  /** El micrófono pedido: el que se llama así; si no hay, el que lo lleve dentro del nombre, si es uno solo; y si no, salvo que solo valga ese, el de la tarjeta. En `quien`, el
   *  elegido. Falso si no hay ninguno */
  bool elige(Micro& quien, bool soloEse, Aparato& el) {
    const std::string de = limpio(quien.nombre); const int pedido = quien.orden; quien = {}; std::vector<Aparato> son, trozos;
    if (!de.empty()) for (auto& a : dan(false)) {
      const std::string n = limpio(a.nombre); const bool otro = pedido && n.size() > de.size() + 1 && n[de.size()] == '-' && numero(n, de.size() + 1);   // de otro programa, el número va en el nombre
      if (n == de || (otro && n.rfind(de, 0) == 0)) { if (otro) a.llego = std::atol(n.c_str() + de.size() + 1); son.push_back(a); } else if (n.find(de) != std::string::npos) trozos.push_back(a);
    }
    std::stable_sort(son.begin(), son.end(), [](const Aparato& a, const Aparato& b) { return a.llego < b.llego; });
    const int iguales = int(son.size()), cual = pedido > 0 && pedido <= iguales ? pedido : 1;
    if (son.empty() && trozos.size() == 1) son = trozos;
    if (son.empty() && !soloEse) son = dan(true);
    if (son.empty()) return false;
    el = son[cual - 1]; quien = {limpio(el.nombre), cual, iguales}; return true;
  }
  /** Une esos puertos a los de `e`, por orden, y apunta los que se han dejado */
  bool enchufa(const std::vector<std::string>& puertos, Entra& e, size_t cuantos) {
    std::vector<std::string> van;
    for (const auto& p : puertos) if (van.size() < cuantos && !llama<int>("jack_connect", cliente_, p.c_str(), llama<const char*>("jack_port_name", e.puerto[van.size()]))) van.push_back(p);
    e.unidos = van; return !van.empty();
  }
  /** Cuántos de los que se unieron siguen ahí: al desenchufarlo se van sus cables, y el mismo vuelto a enchufar es otro */
  size_t siguen(const Entra& e) { size_t n = 0; for (size_t k = 0; k < e.unidos.size(); k++) n += llama<int>("jack_port_connected_to", e.puerto[k], e.unidos[k].c_str()) > 0; return n; }
  // --- Los cables de las dos de siempre. Las dieciséis los lleva la ventana; estos, nadie más. Se apuntan los que haya, los pusiera quien los pusiera: lo que se va con su
  // tarjeta vuelve con ella, y lo que se quita a mano, quitado queda. Se distingue por el número del puerto: una tarjeta que vuelve trae otros, aunque se llamen igual
  static constexpr int A_MANO = 5;                         // repasos con el puerto ahí y sin su cable: al irse una tarjeta, primero se van los cables
  struct Cable { std::string a; uint64_t cual; int sin = 0; bool ido = false; }; std::vector<Cable> lleva_[CANALES]; std::mutex cables_; std::string dicho_, sinEl_;
  uint64_t cualEs(const std::string& p) { void* q = llama<void*>("jack_port_by_name", cliente_, p.c_str()); return q ? llama<uint64_t>("jack_port_uuid", static_cast<const void*>(q)) : 0; }
  static std::string aparato(const std::string& p) { return p.substr(0, p.rfind(':')); }
  /** Con `cables_` cogido. Cuántos hay puestos */
  size_t repasaCables() {
    size_t puestos = 0;
    for (int c = 0; c < canales_; c++) {
      const char** hay = llama<const char**>("jack_port_get_all_connections", cliente_, static_cast<const void*>(puerto_[c])); std::vector<std::string> son; for (int i = 0; hay && hay[i]; i++) son.push_back(hay[i]);
      if (hay) llama<void>("jack_free", static_cast<void*>(hay));
      auto& l = lleva_[c];
      for (const auto& p : son) { const auto x = std::find_if(l.begin(), l.end(), [&](const Cable& k) { return k.a == p; }); if (x == l.end()) l.push_back({p, cualEs(p)}); else if (x->ido || x->sin) *x = {p, cualEs(p)}; }
      for (size_t i = 0; i < l.size(); i++) {
        Cable& k = l[i]; if (std::find(son.begin(), son.end(), k.a) != son.end()) continue;
        const uint64_t es = cualEs(k.a);
        if (!es) k.ido = true;
        else if (!k.ido && es == k.cual) { if (++k.sin >= A_MANO) l.erase(l.begin() + long(i--)); }
        else if (k.ido = true; !llama<int>("jack_connect", cliente_, llama<const char*>("jack_port_name", puerto_[c]), k.a.c_str())) { k = {k.a, es}; puestos++; }   // si no se deja, al repaso siguiente
      }
      puestos += son.size();
    }
    return puestos;
  }
  /** La frecuencia, la que lleve la tarjeta cuando ya esté pidiendo: antes, PipeWire contesta la que va en PIPEWIRE_LATENCY, aunque vaya a otra, y se sonaría desafinado.
   *  Si en un segundo no ha pedido nada, la que diga */
  void empieza() {
    const uint32_t v = vueltas_; const int64_t t = ahora(); while (vueltas_ - v < 5 && ahora() - t < 1000000000ll) std::this_thread::sleep_for(std::chrono::milliseconds(2));
    hz = llama<uint32_t>("jack_get_sample_rate", cliente_); n_->prepara(hz); hzAhora_ = dicha_ = uint32_t(hz); lista_ = true;
  }
  static int hueco(void* yo) { static_cast<SalidaJack*>(yo)->n_->cuentas.avisos++; return 0; }
  static int cambiaHz(uint32_t hz, void* yo) { auto& s = *static_cast<SalidaJack*>(yo); if (s.lista_) s.n_->aLaTarjeta.prepara(hz); return 0; }
  static void cae(void* yo) { static_cast<SalidaJack*>(yo)->cayo_ = true; }
public:
  std::string tarjeta; int bloque = 0; double hz = 0;
  /** Vacío si va bien; si no, por qué no. `disponible` queda en falso si aquí no hay JACK ni PipeWire. */
  std::string abre(Nucleo& n, const std::string& trozo, int bloquePedido, int canales, bool& disponible) {
    n_ = &n; canales_ = canales; trozo_ = trozo; disponible = false;
    setenv("PIPEWIRE_LATENCY", (std::to_string(bloquePedido) + "/48000").c_str(), 0);     // el bloque que se le pide a PipeWire; si ya viene puesto, manda ese
    for (const char* l : {"/usr/lib/x86_64-linux-gnu/pipewire-0.3/jack/libjack.so.0", "/usr/lib/aarch64-linux-gnu/pipewire-0.3/jack/libjack.so.0", "/usr/lib64/pipewire-0.3/jack/libjack.so.0", "libjack.so.0"}) {
      if (!(lib_ = dlopen(l, RTLD_NOW | RTLD_LOCAL))) continue;
      if ((cliente_ = reinterpret_cast<void* (*)(const char*, int, int*, ...)>(dlsym(lib_, "jack_client_open"))("SynthiGME", 1, nullptr))) break;    // 1: que no arranque un servidor
      dlclose(lib_); lib_ = nullptr;
    }
    if (!cliente_) return "no hay PipeWire ni JACK en marcha";
    disponible = true;
    memoria_ = reinterpret_cast<decltype(memoria_)>(dlsym(lib_, "jack_port_get_buffer")); sitio_ = reinterpret_cast<decltype(sitio_)>(dlsym(lib_, "jack_last_frame_time")); lleva_hz_ = reinterpret_cast<decltype(lleva_hz_)>(dlsym(lib_, "jack_get_sample_rate"));
    bloque = int(llama<uint32_t>("jack_get_buffer_size", cliente_));
    llama<int>("jack_set_process_callback", cliente_, &proceso, static_cast<void*>(this)); llama<int>("jack_set_xrun_callback", cliente_, &hueco, static_cast<void*>(this)); llama<int>("jack_set_sample_rate_callback", cliente_, &cambiaHz, static_cast<void*>(this)); llama<void>("jack_on_shutdown", cliente_, &cae, static_cast<void*>(this));
    for (int c = 0; c < canales; c++) if (!(puerto_[c] = nace("salida_" + std::to_string(c + 1), 2))) return "no se ha podido crear la salida " + std::to_string(c + 1);
    if (llama<int>("jack_activate", cliente_)) return "PipeWire o JACK no deja arrancar";
    if (trozo == "ninguna") { empieza(); return ""; }
    std::string otras; unidos_ = une(trozo, puerto_, canales, tarjeta, otras);
    if (!unidos_) return trozo.empty() ? "no hay ninguna tarjeta de sonido" : "no hay ninguna tarjeta con «" + trozo + "»; hay: " + (otras.empty() ? "ninguna" : otras);
    empieza(); return "";
  }
  /** El bloque de verdad, el que pide la tarjeta: antes de activarse, PipeWire contesta el pedido aunque haya otro forzado.
   *  Al unirse a la tarjeta puede cambiar, y por eso no vale el primero. Falso si en un segundo no ha pedido ninguno. */
  bool mideBloque() {
    const uint32_t antes = n_->cuentas.bloques; const int64_t t = ahora();
    while (n_->cuentas.bloques - antes < 5 && ahora() - t < 1000000000ll) std::this_thread::sleep_for(std::chrono::milliseconds(2));
    if (n_->cuentas.bloques == antes) return false;
    bloque = int(n_->cuentas.muestras); return true;
  }
  /** Cada décima: los cables, y si hay algo que decir de ellos. Con las dieciséis se llevan igual, que hacen falta al volver a estéreo, pero lo dice la ventana */
  struct Dicho { bool hay = false, esta = false, callado = false; std::string tarjeta; };
  Dicho cables() {
    std::lock_guard<std::mutex> l(cables_); if (!unidos_) return {};
    const size_t puestos = repasaCables(); if (cadaUna_) return {};
    std::string falta; bool duda = false; for (int c = 0; c < canales_; c++) for (const auto& k : lleva_[c]) { duda = duda || k.sin; if (k.ido && (falta.empty() || aparato(k.a) == tarjeta)) falta = aparato(k.a); }
    if (duda) return {};
    // Un programa que se cierra no es para decirlo, si se sigue oyendo por la tarjeta
    const std::string hoy = !puestos ? "callado" : !falta.empty() && falta == tarjeta ? "falta" : "";
    if (hoy.empty() ? dicho_.empty() : hoy + falta == dicho_) return {};
    dicho_ = hoy.empty() ? "" : hoy + falta; if (!hoy.empty()) sinEl_ = falta;
    return {true, hoy.empty(), !puestos, hoy.empty() && sinEl_.empty() ? tarjeta : sinEl_};
  }
  /** Cada décima: la frecuencia nueva de la tarjeta, una vez por cambio, o 0. Y su filtro, por si no ha llegado el aviso */
  uint32_t otraHz() { const uint32_t h = hzAhora_; if (h == dicha_) return 0; n_->aLaTarjeta.prepara(h); return dicha_ = h; }
  /** PipeWire no avisa de que la tarjeta se ha ido: solo suelta los cables. Con el grafo no importa (`espera`): se sigue y se la espera. */
  bool sigue(bool espera) { return !cayo_ && (espera || !unidos_ || cadaUna_ || llama<int>("jack_port_connected", puerto_[0]) > 0); }

  // --- Las tomas (tomas.h). De serie, como en electron/patchbay.cjs: las que quepan en la tarjeta, por orden, y el micrófono, a los primeros amplificadores
  std::string crea() override {
    for (int c = 0; c < SALEN; c++) if (!(toma_[c] = nace(TOMAS_SALEN[c], 2))) { const std::string mal = std::string("no se ha podido crear la salida ") + TOMAS_SALEN[c]; for (auto& p : toma_) tira(p); return mal; }
    for (int c = 0; c < SALEN; c++) bocas_[CANALES + c].hay = 0;
    hayTomas_ = true;
    if (unidos_) { std::string cual = tarjeta, otras; une(tarjeta, toma_, SALEN, cual, otras); }
    return "";
  }
  /** La primera `vuelta`, para que les haya dado silencio: la que vio `reparte` pudo empezar antes del cambio, y un puerto que no se escribe repite lo último que dio */
  void quita() override { vuelta(); hayTomas_ = false; vuelta(); for (auto& p : toma_) tira(p); }
  void reparte(bool cadaUna) override {
    if (std::lock_guard<std::mutex> l(cables_); !cadaUna && unidos_ && !repasaCables()) {   // se fue mientras: la que haya; y si no hay, a esperarla
      bool ida = false; for (const auto& s : lleva_) for (const auto& k : s) ida = ida || k.ido;
      std::string cual, otras; if (const int k = ida ? une(trozo_, puerto_, canales_, cual, otras) : 0) { unidos_ = k; tarjeta = sinEl_ = cual; for (auto& s : lleva_) s.clear(); }
    }
    cadaUna_ = cadaUna; vuelta();
  }
  /** De un micrófono a otro, por los mismos puertos: no puede haber dos que se llamen igual, así que no se abren los nuevos con los de antes puestos. Lo de antes baja con su
   *  rampa, se cambian los cables sin que lea nadie, y lo nuevo entra con la suya */
  std::string mete(grafo::ColaDeEntrada* cola, Micro& quien) override {
    Entra *antes = llega_, *e = antes == entra_ ? entra_ + 1 : entra_; const int n = cola ? cola->canales : 0;
    if (!cola) { llega_ = nullptr; vuelta(); if (antes) for (auto& p : antes->puerto) tira(p); return ""; }
    const bool eran = antes && antes->cola->canales == ENTRAN, son = n == ENTRAN, mismos = antes && !eran && !son, suena = mismos && siguen(*antes) > 0; Aparato el;
    if (eran && son) { quien.estaba = true; return ""; }
    const std::string pedido = quien.nombre; const size_t caben = son ? 8 : n; const bool hay = elige(quien, suena && !pedido.empty(), el);
    const auto sigue = [&](const std::string& por) { quien = antes->quien; quien.estaba = true; return por + (pedido.empty() ? "" : " «" + pedido + "»"); };
    if (suena && !hay) return sigue("no se encuentra el micrófono");
    el.puertos.resize(std::min(el.puertos.size(), caben));
    if (suena && n == antes->cola->canales && el.puertos == antes->unidos && siguen(*antes) == el.puertos.size()) { antes->quien = quien; quien.estaba = true; return ""; }
    *e = {cola, {}, 0, {}, {}}; const auto deAntes = [&](int k) { return mismos && antes->puerto[k] == e->puerto[k]; };
    for (int k = 0; k < n; k++) if (!(e->puerto[k] = mismos && antes->puerto[k] ? antes->puerto[k] : nace(son ? TOMAS_ENTRAN[k] : "entrada_" + std::to_string(k + 1), 1))) {
      for (int i = 0; i < k; i++) if (!deAntes(i)) tira(e->puerto[i]);
      const std::string mal = "no se ha podido crear la entrada " + std::to_string(k + 1); if (!suena) return mal;
      quien = antes->quien; quien.estaba = true; return mal;
    }
    if (mismos) { llega_ = nullptr; vuelta(); antes->cola->desenchufar(); for (int k = 0; k < antes->cola->canales; k++) llama<int>("jack_port_disconnect", cliente_, antes->puerto[k]); }
    if (!hay || !enchufa(el.puertos, *e, caben)) {
      if (hay && suena) {
        enchufa(std::vector<std::string>(antes->unidos), *antes, antes->cola->canales); llega_ = antes;
        for (int k = 0; k < n; k++) if (!deAntes(k)) tira(e->puerto[k]);
        return sigue("no se ha podido unir el micrófono");
      }
      quien = {};
    }
    e->quien = quien; llega_ = e; vuelta();
    if (antes) for (int k = 0; k < ENTRAN; k++) if (!deAntes(k)) tira(antes->puerto[k]);
    return "";
  }
  double lleva() override { return hzAhora_; }
  void otraCola(grafo::ColaDeEntrada* cola) override {
    Entra *antes = llega_, *e = antes == entra_ ? entra_ + 1 : entra_; n_->aLaTarjeta.prepara(cola->fs);   // que no esté sin su filtro cuando empiece a entrar
    *e = {cola, {}, 0, antes->quien, antes->unidos}; std::copy(antes->puerto, antes->puerto + ENTRAN, e->puerto); llega_ = e;   // `bloque` no se copia: lo escribe el hilo del sonido
    vuelta(); antes->cola->desenchufar();
  }
  std::string porque() { return "la tarjeta ha desaparecido, o PipeWire se ha cerrado"; }
  void cierra() { if (cliente_ && !cayo_) llama<int>("jack_client_close", cliente_); cliente_ = nullptr; }
};
#endif
