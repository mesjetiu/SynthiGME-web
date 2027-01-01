// Una biblioteca de JACK de mentira: contesta que el bloque es de 128 y luego pide 1024, o JACK_BLOQUE, a su paso; con «256,441» cambia de uno a otro cada 40.
// Con JACK_PARADO no pide nunca. Con JACK_GRABA=<carpeta> deja lo que sale por cada puerto en <carpeta>/<nombre>.f32, desde la muestra 0, y los cables en
// <carpeta>/cables. A cada puerto de entrada le llega su tono (110 Hz el primero, 220 el segundo…), o con JACK_VUELTA=1 lo que salió por «Out 1» en el bloque de antes.
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
struct Puerto { std::string nombre; bool entra = false, vivo = false; int orden = 0; FILE* f = nullptr; uint32_t escritas = 0; float zona[8192]; };
static int (*proceso)(uint32_t, void*); static void* suyo; static Puerto puertas[64]; static int cuantas = 0, entradas = 0; static std::atomic<uint32_t> va{0};
static std::mutex m;                                       // entre apuntar un puerto y la vuelta, que aquí puede esperar
static const char* salidas[] = {"Tarjeta:playback_1", "Tarjeta:playback_2", nullptr}; static const char* micros[] = {"Micro:capture_1", "Micro:capture_2", nullptr};
static const char* carpeta() { return std::getenv("JACK_GRABA"); }
static void apunta(const std::string& s) { if (!carpeta()) return; FILE* f = std::fopen((std::string(carpeta()) + "/cables").c_str(), "a"); std::fprintf(f, "%s\n", s.c_str()); std::fclose(f); }
extern "C" {
void* jack_client_open(const char*, int, int*, ...) { return puertas; }
int jack_client_close(void*) { std::lock_guard<std::mutex> l(m); proceso = nullptr; for (auto& p : puertas) if (p.f) { std::fclose(p.f); p.f = nullptr; } return 0; }
uint32_t jack_get_sample_rate(void*) { const char* h = std::getenv("JACK_HZ"); return h ? std::atoi(h) : 48000; }
uint32_t jack_get_buffer_size(void*) { return 128; }
uint32_t jack_last_frame_time(void*) { return va; }
// Lo que se pide y no se escribe, que se note; lo que no se pide se queda como estaba, igual que en JACK
void* jack_port_get_buffer(void* p, uint32_t) { auto& q = *static_cast<Puerto*>(p); if (!q.entra) for (float& x : q.zona) x = NAN; return q.zona; }
int jack_set_process_callback(void*, int (*f)(uint32_t, void*), void* a) { proceso = f; suyo = a; return 0; }
int jack_set_xrun_callback(void*, int (*)(void*), void*) { return 0; }
void jack_on_shutdown(void*, void (*)(void*), void*) {}
void* jack_port_register(void*, const char* nombre, const char*, unsigned long que, unsigned long) {
  std::lock_guard<std::mutex> l(m); if (cuantas == 64) return nullptr;
  Puerto& p = puertas[cuantas++]; p.nombre = std::string("SynthiGME:") + nombre; p.entra = que & 1; p.orden = p.entra ? ++entradas : 0; p.vivo = true; apunta((p.entra ? "entra " : "sale ") + p.nombre);
  if (carpeta() && !p.entra) p.f = std::fopen((std::string(carpeta()) + "/" + nombre + ".f32").c_str(), "r+b");
  if (carpeta() && !p.entra && !p.f) p.f = std::fopen((std::string(carpeta()) + "/" + nombre + ".f32").c_str(), "w+b");
  return &p;
}
int jack_port_unregister(void*, void* q) {
  std::lock_guard<std::mutex> l(m); auto& p = *static_cast<Puerto*>(q); p.vivo = false; for (float& x : p.zona) x = NAN; if (p.f) { std::fclose(p.f); p.f = nullptr; }
  if (p.entra) entradas--;
  apunta("quita " + p.nombre); return 0;
}
const char* jack_port_name(void* p) { return static_cast<Puerto*>(p)->nombre.c_str(); }
const char** jack_get_ports(void*, const char*, const char*, unsigned long que) { return que & 2 ? micros : salidas; }
int jack_connect(void*, const char* a, const char* b) { apunta(std::string("une ") + a + " > " + b); return 0; }
int jack_port_connected(void*) { return 1; }
void jack_free(void*) {}
int jack_activate(void*) {
  if (std::getenv("JACK_PARADO")) return 0;
  const char* b = std::getenv("JACK_BLOQUE"); const char* otro = b ? std::strchr(b, ',') : nullptr; const uint32_t uno = b ? std::atoi(b) : 1024, dos = otro ? std::atoi(otro + 1) : uno, hz = jack_get_sample_rate(nullptr);
  std::thread([uno, dos, hz] {
    const auto nace = std::chrono::steady_clock::now(); const bool vuelta = std::getenv("JACK_VUELTA"); static float antes[8192];
    for (uint32_t k = 0;; k++) {
      const uint32_t n = k / 40 % 2 ? dos : uno;
      {
        std::lock_guard<std::mutex> l(m); if (!proceso) return;
        for (auto& p : puertas) if (p.vivo && p.entra) for (uint32_t i = 0; i < n; i++) p.zona[i] = vuelta ? antes[i] : 0.5f * float(std::sin(2 * M_PI * std::fmod(110. * p.orden * (va + i) / hz, 1)));
        proceso(n, suyo);
        for (auto& p : puertas) if (p.vivo && p.f) { std::fseek(p.f, long(va) * 4, SEEK_SET); std::fwrite(p.zona, 4, n, p.f); }
        for (auto& p : puertas) if (p.vivo && p.nombre == "SynthiGME:Out 1") std::memcpy(antes, p.zona, n * 4);
      }
      va += n; std::this_thread::sleep_until(nace + std::chrono::nanoseconds(va * 1000000000ull / hz));
    }
  }).detach();
  return 0;
}
}
