// Una biblioteca de JACK de mentira: contesta que el bloque es de 128 y luego pide 1024, o JACK_BLOQUE, a su paso. Con JACK_PARADO no pide nunca.
#include <atomic>
#include <chrono>
#include <cstdint>
#include <cstdlib>
#include <thread>
static int (*proceso)(uint32_t, void*); static void* suyo; static float zona[16][8192]; static int puertas = 0; static std::atomic<uint32_t> va{0};
static const char* puertos[] = {"Tarjeta:playback_1", "Tarjeta:playback_2", nullptr};
extern "C" {
void* jack_client_open(const char*, int, int*, ...) { return zona; }
int jack_client_close(void*) { return 0; }
uint32_t jack_get_sample_rate(void*) { return 48000; }
uint32_t jack_get_buffer_size(void*) { return 128; }
uint32_t jack_last_frame_time(void*) { return va; }
void* jack_port_get_buffer(void* p, uint32_t) { return p; }
int jack_set_process_callback(void*, int (*f)(uint32_t, void*), void* a) { proceso = f; suyo = a; return 0; }
int jack_set_xrun_callback(void*, int (*)(void*), void*) { return 0; }
void jack_on_shutdown(void*, void (*)(void*), void*) {}
void* jack_port_register(void*, const char*, const char*, unsigned long, unsigned long) { return zona[puertas++]; }
const char* jack_port_name(void*) { return "SynthiGME:salida"; }
const char** jack_get_ports(void*, const char*, const char*, unsigned long) { return puertos; }
int jack_connect(void*, const char*, const char*) { return 0; }
int jack_port_connected(void*) { return 1; }
void jack_free(void*) {}
int jack_activate(void*) {
  if (std::getenv("JACK_PARADO")) return 0;
  const char* b = std::getenv("JACK_BLOQUE"); const uint32_t n = b ? std::atoi(b) : 1024;
  std::thread([n] {
    const auto nace = std::chrono::steady_clock::now();
    for (;;) { proceso(n, suyo); va += n; std::this_thread::sleep_until(nace + std::chrono::nanoseconds(va * 1000000000ull / 48000)); }
  }).detach();
  return 0;
}
}
