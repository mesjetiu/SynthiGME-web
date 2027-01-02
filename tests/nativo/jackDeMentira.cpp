// Una biblioteca de JACK de mentira: contesta que el bloque es de 128 y luego pide 1024, o JACK_BLOQUE, a su paso; con «256,441» cambia de uno a otro cada 40.
// Con JACK_PARADO no pide nunca. JACK_SIN=<nombre>: ese puerto no se puede crear. JACK_ANTES es la frecuencia que contesta mientras no ha pedido nada, como PipeWire, que entonces dice la que se le ha pedido; con JACK_SALTA=<hz>[,<hz>…] cambia a cada una al segundo de la otra, como PipeWire (visto con la 1.0.5): avisa por otro hilo, sigue, y la hora es la de otro reloj; con JACK_SIN_AVISO, no avisa. Con JACK_GRABA=<carpeta> deja lo que sale por cada puerto en <carpeta>/<nombre>.f32, desde la muestra 0, y los cables en
// <carpeta>/cables. A cada puerto de entrada le llega su tono (110 Hz el primero, 220 el segundo…), o con JACK_VUELTA el cable de «Out 1», del mismo programa:
// «jack», su búfer, tal como esté al leerlo; «pipewire», igual, pero en silencio si en esta vuelta no se ha pedido todavía ese «Out 1»; «pipewire2», lo mismo con dos búferes que se turnan.
// (Lo de PipeWire, leído en su pipewire-jack.c, de la 1.0.5 a la 1.4.2, y visto con la 1.0.5: nativo/LEEME.md.)
// JACK_MICROS: los puertos de los aparatos que dan sonido, en vez del de siempre, por orden y separados por «|»; el que empieza por «*» es de una tarjeta de verdad.
// Con «@<fichero>» se leen de ahí cada vez, para enchufar y desenchufar sonando. JACK_TERCO=<trozo>: a los que lo lleven en el nombre no se les puede unir nada.
// JACK_TONO=<hz>: el de la primera, en vez de 110; la segunda, el doble… JACK_PRISA=<veces>: todo va así de deprisa, para que diez minutos no lo sean.
// JACK_CABLES: cada entrada da lo que tenga unido, y si no, silencio: una continua de 0,5 si el aparato acaba en «a», 0,25 si en «b»…
// JACK_TARJETAS: por dónde se oye, en vez de lo de siempre: «Tarjeta:playback_1=7|…», con el número de cada puerto, que es otro cuando la tarjeta se va y vuelve. Con «@<fichero>» se lee
// cada vez. Lo que se hace a mano, detrás: «!», se le quitan los cables; «+2», se le une «salida_2». Con JACK_TERCO tampoco se deja unir.
#include <atomic>
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>
#include <utility>
#include <vector>
struct Puerto { std::string nombre; bool entra = false, vivo = false; int orden = 0; FILE* f = nullptr; bool pedida = false; int turno = 0; float dos[2][8192]; float* zona = dos[0]; };
static int (*proceso)(uint32_t, void*); static void* suyo; static Puerto puertas[512]; static int cuantas = 0, entradas = 0; static std::atomic<uint32_t> va{0};
static const char* vuelta() { return std::getenv("JACK_VUELTA"); }
static std::mutex m;                                       // entre apuntar un puerto y la vuelta, que aquí puede esperar
static const char* salidas[] = {"Tarjeta:playback_1", "Tarjeta:playback_2", nullptr}; static const char* micros[] = {"Micro:capture_1", "Micro:capture_2", nullptr};
static std::vector<std::pair<std::string, Puerto*>> cables;  // de un aparato a una entrada nuestra
static std::vector<std::string> aparatos() {               // con su «*» delante, si es de verdad
  std::string s = std::getenv("JACK_MICROS"); std::vector<std::string> r;
  if (s[0] == '@') { FILE* f = std::fopen(s.c_str() + 1, "r"); char x[4096]; s.assign(x, f ? std::fread(x, 1, sizeof x, f) : 0); if (f) std::fclose(f); }
  for (size_t i = 0, j; i < s.size(); i = j + 1) { j = std::min(s.find('|', i), s.size()); r.push_back(s.substr(i, j - i)); }
  return r;
}
static bool sigueAhi(const std::string& p) { if (!std::getenv("JACK_MICROS")) return true; for (const auto& x : aparatos()) if (x == p || x == "*" + p) return true; return false; }
struct Oye { std::string nombre; uint64_t cual; }; struct Va { Puerto* de; Oye a; }; static std::vector<Va> van;   // de una salida nuestra a una tarjeta
static std::vector<Oye> tarjetas() {
  const char* t = std::getenv("JACK_TARJETAS"); if (!t) return {{salidas[0], 1}, {salidas[1], 2}};
  std::string s = t; std::vector<Oye> r;
  if (s[0] == '@') { FILE* f = std::fopen(s.c_str() + 1, "r"); char x[4096]; s.assign(x, f ? std::fread(x, 1, sizeof x, f) : 0); if (f) std::fclose(f); }
  for (size_t i = 0, j; i < s.size(); i = j + 1) {
    j = std::min(s.find('|', i), s.size()); const std::string u = s.substr(i, j - i); const size_t g = u.find('='); const Oye o{u.substr(0, g), std::strtoull(u.c_str() + g + 1, nullptr, 10)}; r.push_back(o);
    const auto es = [&](const Va& v) { return v.a.nombre == o.nombre; };
    if (u.back() == '!') van.erase(std::remove_if(van.begin(), van.end(), es), van.end());
    if (const size_t m = u.find('+'); m != std::string::npos) for (auto& p : puertas) if (p.vivo && p.nombre == "SynthiGME:salida_" + u.substr(m + 1) && std::none_of(van.begin(), van.end(), [&](const Va& v) { return es(v) && v.de == &p; })) van.push_back({&p, o});
  }
  // Con el puerto se va su cable, aunque vuelva otro que se llame igual
  van.erase(std::remove_if(van.begin(), van.end(), [&](const Va& v) { return !v.de->vivo || std::none_of(r.begin(), r.end(), [&](const Oye& o) { return o.nombre == v.a.nombre && o.cual == v.a.cual; }); }), van.end());
  return r;
}
static const char* carpeta() { return std::getenv("JACK_GRABA"); }
static void apunta(const std::string& s) { if (!carpeta()) return; FILE* f = std::fopen((std::string(carpeta()) + "/cables").c_str(), "a"); std::fprintf(f, "%s\n", s.c_str()); std::fclose(f); }
extern "C" {
void* jack_client_open(const char*, int, int*, ...) { return puertas; }
int jack_client_close(void*) { std::lock_guard<std::mutex> l(m); proceso = nullptr; for (auto& p : puertas) if (p.f) { std::fclose(p.f); p.f = nullptr; } return 0; }
static std::atomic<uint32_t> lleva{0}, otroReloj{0};
static uint32_t frecuencia() { if (lleva) return lleva; const char* h = std::getenv("JACK_HZ"); return h ? std::atoi(h) : 48000; }
uint32_t jack_get_sample_rate(void*) { const char* h = std::getenv("JACK_ANTES"); return h && !va ? std::atoi(h) : frecuencia(); }
static int (*cambiaHz)(uint32_t, void*); static void* suHz;
int jack_set_sample_rate_callback(void*, int (*f)(uint32_t, void*), void* a) { cambiaHz = f; suHz = a; return 0; }
uint32_t jack_get_buffer_size(void*) { return 128; }
uint32_t jack_last_frame_time(void*) { return va + otroReloj; }
// Lo que se pide y no se escribe, que se note; lo que no se pide se queda como estaba, igual que en JACK
void* jack_port_get_buffer(void* p, uint32_t) {
  auto& q = *static_cast<Puerto*>(p); static float silencio[8192];
  if (q.entra && vuelta()) { for (auto& o : puertas) if (o.vivo && o.nombre == "SynthiGME:Out 1") return vuelta()[0] == 'j' || o.pedida ? o.zona : silencio; return silencio; }
  if (!q.entra && !q.pedida) { if (!vuelta()) for (float& x : q.dos[0]) x = NAN; else if (!std::strcmp(vuelta(), "pipewire2")) q.zona = q.dos[q.turno ^= 1]; q.pedida = true; }
  return q.zona;
}
int jack_set_process_callback(void*, int (*f)(uint32_t, void*), void* a) { proceso = f; suyo = a; return 0; }
int jack_set_xrun_callback(void*, int (*)(void*), void*) { return 0; }
void jack_on_shutdown(void*, void (*)(void*), void*) {}
void* jack_port_register(void*, const char* nombre, const char*, unsigned long que, unsigned long) {
  std::lock_guard<std::mutex> l(m); if (cuantas == 512) return nullptr;
  if (const char* sin = std::getenv("JACK_SIN"); sin && !std::strcmp(sin, nombre)) return nullptr;
  for (const auto& o : puertas) if (o.vivo && o.nombre == std::string("SynthiGME:") + nombre) return nullptr;   // ni JACK ni PipeWire dejan dos con el mismo nombre
  Puerto& p = puertas[cuantas++]; p.nombre = std::string("SynthiGME:") + nombre; p.entra = que & 1; p.orden = p.entra ? ++entradas : 0; p.vivo = true; apunta((p.entra ? "entra " : "sale ") + p.nombre);
  if (carpeta() && !p.entra) p.f = std::fopen((std::string(carpeta()) + "/" + nombre + ".f32").c_str(), "r+b");
  if (carpeta() && !p.entra && !p.f) p.f = std::fopen((std::string(carpeta()) + "/" + nombre + ".f32").c_str(), "w+b");
  return &p;
}
int jack_port_unregister(void*, void* q) {
  std::lock_guard<std::mutex> l(m); auto& p = *static_cast<Puerto*>(q); p.vivo = false; for (auto& z : p.dos) for (float& x : z) x = NAN; if (p.f) { std::fclose(p.f); p.f = nullptr; }
  if (p.entra) entradas--;
  cables.erase(std::remove_if(cables.begin(), cables.end(), [&](const auto& c) { return c.second == &p; }), cables.end());
  apunta("quita " + p.nombre); return 0;
}
const char* jack_port_name(void* p) { return static_cast<Puerto*>(p)->nombre.c_str(); }
const char** jack_get_ports(void*, const char*, const char*, unsigned long que) {
  if (que & 2 && !std::getenv("JACK_MICROS")) return micros;
  static std::vector<std::string> nombres; static std::vector<const char*> lista; nombres.clear(); lista.clear();
  if (!(que & 2)) { std::lock_guard<std::mutex> l(m); for (const auto& o : tarjetas()) nombres.push_back(o.nombre); }
  else
  for (const auto& x : aparatos()) { const bool deVerdad = x[0] == '*'; if (deVerdad || !(que & 4)) nombres.push_back(x.substr(deVerdad)); }
  for (const auto& x : nombres) lista.push_back(x.c_str());
  lista.push_back(nullptr); return lista.data();
}
int jack_connect(void*, const char* a, const char* b) {
  if (const char* t = std::getenv("JACK_TERCO"); t && std::strstr(a, t)) return -1;
  if (const char* t = std::getenv("JACK_TERCO"); t && std::strstr(b, t)) return -1;
  std::lock_guard<std::mutex> l(m); for (const auto& o : tarjetas()) for (auto& p : puertas) if (p.vivo && !p.entra && p.nombre == a && o.nombre == b) van.push_back({&p, o});
  for (auto& p : puertas) if (p.vivo && p.entra && p.nombre == b) cables.push_back({a, &p});
  apunta(std::string("une ") + a + " > " + b); return 0;
}
int jack_port_connected_to(void* p, const char* a) { std::lock_guard<std::mutex> l(m); for (const auto& c : cables) if (c.second == p && c.first == a) return sigueAhi(a); return 0; }
int jack_port_disconnect(void*, void* p) {
  std::lock_guard<std::mutex> l(m); cables.erase(std::remove_if(cables.begin(), cables.end(), [&](const auto& c) { return c.second == p; }), cables.end());
  apunta("suelta " + static_cast<Puerto*>(p)->nombre); return 0;
}
void* jack_port_by_name(void*, const char* n) { std::lock_guard<std::mutex> l(m); static uint64_t cuales[64]; static int k = 0; for (const auto& o : tarjetas()) if (o.nombre == n) { k = (k + 1) % 64; cuales[k] = o.cual; return cuales + k; } return nullptr; }
uint64_t jack_port_uuid(const void* p) { return *static_cast<const uint64_t*>(p); }
const char** jack_port_get_all_connections(void*, const void* p) {
  std::lock_guard<std::mutex> l(m); static std::vector<std::string> nombres; static std::vector<const char*> lista; nombres.clear(); lista.clear(); tarjetas();
  for (const auto& v : van) if (v.de == p) nombres.push_back(v.a.nombre);
  if (nombres.empty()) return nullptr;
  for (const auto& x : nombres) lista.push_back(x.c_str());
  lista.push_back(nullptr); return lista.data();
}
int jack_port_connected(void* p) { std::lock_guard<std::mutex> l(m); tarjetas(); return int(std::count_if(van.begin(), van.end(), [&](const Va& v) { return v.de == p; })); }
void jack_free(void*) {}
int jack_activate(void*) {
  if (std::getenv("JACK_PARADO")) return 0;
  const char* b = std::getenv("JACK_BLOQUE"); const char* otro = b ? std::strchr(b, ',') : nullptr; const uint32_t uno = b ? std::atoi(b) : 1024, dos = otro ? std::atoi(otro + 1) : uno;
  std::thread([uno, dos] {
    auto nace = std::chrono::steady_clock::now(); uint32_t hz = frecuencia(), desde = 0; const double tono = std::getenv("JACK_TONO") ? std::atof(std::getenv("JACK_TONO")) : 110; const uint64_t prisa = std::getenv("JACK_PRISA") ? std::atoi(std::getenv("JACK_PRISA")) : 1; const char* salta = std::getenv("JACK_SALTA");
    for (uint32_t k = 0;; k++) {
      const uint32_t n = k / 40 % 2 ? dos : uno;
      {
        std::lock_guard<std::mutex> l(m); if (!proceso) return;
        for (auto& p : puertas) if (!vuelta() && p.vivo && p.entra) for (uint32_t i = 0; i < n; i++) p.zona[i] = 0.5f * float(std::sin(2 * M_PI * std::fmod(tono * p.orden * (va + i) / hz, 1)));
        if (std::getenv("JACK_CABLES")) for (auto& p : puertas) if (p.vivo && p.entra) {
          float x = 0; for (const auto& c : cables) if (c.second == &p && sigueAhi(c.first)) x += 0.5f / float(1 + c.first[c.first.rfind(':') - 1] - 'a');
          std::fill(p.zona, p.zona + n, x);
        }
        for (auto& p : puertas) p.pedida = false;
        proceso(n, suyo);
        for (auto& p : puertas) if (p.vivo && p.f) { std::fseek(p.f, long(va) * 4, SEEK_SET); std::fwrite(p.zona, 4, n, p.f); }
      }
      va += n; std::this_thread::sleep_until(nace + std::chrono::nanoseconds((va - desde) * 1000000000ull / hz / prisa));
      if (salta && va - desde >= hz) {
        hz = std::atoi(salta); salta = std::strchr(salta, ','); if (salta) salta++;
        lleva = hz; otroReloj += 978709042u; if (!std::getenv("JACK_SIN_AVISO")) std::thread([hz] { cambiaHz(hz, suHz); }).join();
        std::this_thread::sleep_for(std::chrono::milliseconds(5)); desde = va; nace = std::chrono::steady_clock::now(); apunta("cambia " + std::to_string(desde) + " " + std::to_string(hz));
      }
    }
  }).detach();
  return 0;
}
}
