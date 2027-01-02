// Solo para las pruebas. Con -shared, una capa delante de la biblioteca de JACK (la de verdad, al lado, como libjack.so.9) que apunta cada vuelta de quien la use: a qué hora
// de la tarjeta, cuándo ha empezado y acabado, y lo que ha dejado, o encontrado, en cada puerto. Queda en memoria, en $TESTIGO.<pid>, en rueda: 8192 vueltas de hasta 256.
// Sin -shared, los dos programas con que se compara: «oye», dieciséis entradas y nada más; «tono», dieciséis tonos como los de grabar.probar.mjs, sin el motor.
#include <dlfcn.h>
#include <fcntl.h>
#include <sys/mman.h>
#include <time.h>
#include <unistd.h>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
using Hace = int (*)(uint32_t, void*);
#ifdef CAPA
namespace {
constexpr int PUERTOS = 18, N = 256, VUELTAS = 8192;
struct Vuelta { int64_t cual, sitio, n, hora, empieza, acaba, cpu, nada; float x[PUERTOS][N]; };   // cual: desde 1, y se pone lo último
Vuelta* v = nullptr; int64_t van = 0; void *puerto[PUERTOS]{}, *suyo = nullptr, *cliente = nullptr; float* da[PUERTOS]{}; Hace hace = nullptr;
template <class F> F de(const char* f) { static void* lib = dlopen("libjack.so.9", RTLD_NOW | RTLD_LOCAL); if (!lib) { std::fprintf(stderr, "testigo: %s\n", dlerror()); std::abort(); } return reinterpret_cast<F>(dlsym(lib, f)); }
uint32_t (*sitio)(void*); int (*horas)(void*, uint32_t*, uint64_t*, uint64_t*, float*); void* (*memoria)(void*, uint32_t);
int64_t reloj(clockid_t c) { timespec t; clock_gettime(c, &t); return t.tv_sec * 1000000000ll + t.tv_nsec; }
int vuelta(uint32_t n, void*) {
  Vuelta& w = v[van % VUELTAS]; __atomic_store_n(&w.cual, 0, __ATOMIC_RELEASE); uint32_t f; uint64_t ahora = 0, luego; float p;
  w.sitio = sitio(cliente); w.n = n; horas(cliente, &f, &ahora, &luego, &p); w.hora = int64_t(ahora) * 1000; for (auto& x : da) x = nullptr;
  w.empieza = reloj(CLOCK_MONOTONIC); const int64_t c = reloj(CLOCK_THREAD_CPUTIME_ID); const int r = hace(n, suyo); w.cpu = reloj(CLOCK_THREAD_CPUTIME_ID) - c; w.acaba = reloj(CLOCK_MONOTONIC);
  for (int k = 0; k < PUERTOS; k++) if (da[k] && n <= N) std::memcpy(w.x[k], da[k], n * 4); else std::memset(w.x[k], 0, sizeof w.x[k]);
  __atomic_store_n(&w.cual, ++van, __ATOMIC_RELEASE); return r;
}
}
extern "C" {
void* jack_port_register(void* c, const char* nombre, const char* tipo, unsigned long que, unsigned long b) {
  void* p = de<void* (*)(void*, const char*, const char*, unsigned long, unsigned long)>("jack_port_register")(c, nombre, tipo, que, b);
  for (auto& x : puerto) if (!x) { x = p; break; }
  return p;
}
int jack_port_unregister(void* c, void* p) { for (auto& x : puerto) if (x == p) x = nullptr; return de<int (*)(void*, void*)>("jack_port_unregister")(c, p); }
void* jack_port_get_buffer(void* p, uint32_t n) { void* z = memoria(p, n); for (int k = 0; k < PUERTOS; k++) if (puerto[k] == p) da[k] = static_cast<float*>(z); return z; }
int jack_set_process_callback(void* c, Hace h, void* yo) {
  hace = h; suyo = yo; cliente = c; sitio = de<decltype(sitio)>("jack_last_frame_time"); horas = de<decltype(horas)>("jack_get_cycle_times"); memoria = de<decltype(memoria)>("jack_port_get_buffer");
  const std::string f = std::string(std::getenv("TESTIGO") ? std::getenv("TESTIGO") : "/dev/shm/testigo") + "." + std::to_string(getpid()); const int d = open(f.c_str(), O_RDWR | O_CREAT | O_TRUNC, 0600);
  if (d < 0 || posix_fallocate(d, 0, sizeof(Vuelta) * VUELTAS)) { std::fprintf(stderr, "testigo: no cabe en %s\n", f.c_str()); std::abort(); }
  v = static_cast<Vuelta*>(mmap(nullptr, sizeof(Vuelta) * VUELTAS, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_POPULATE, d, 0)); close(d);
  return de<int (*)(void*, Hace, void*)>("jack_set_process_callback")(c, &vuelta, nullptr);
}
}
#else
static void *puerto[16], *(*memoria)(void*, uint32_t); static bool tono; static double hz[16]; static int64_t i0 = 0;
static int proceso(uint32_t n, void*) {
  for (int k = 0; k < 16; k++) { auto* z = static_cast<float*>(memoria(puerto[k], n)); if (tono && z) for (uint32_t i = 0; i < n; i++) z[i] = float((0.02 + 0.002 * k) * std::sin(2 * M_PI * std::fmod(hz[k] * double(i0 + i) / 48000, 1))); }
  i0 += n; return 0;
}
int main(int c, char** a) {
  tono = c > 1 && !std::strcmp(a[1], "tono"); for (int k = 0; k < 16; k++) hz[k] = k == 11 ? 203.37 : k == 3 ? 131.71 : 100 + 10 * k;
  void* lib = dlopen("libjack.so.0", RTLD_NOW); if (!lib) return std::fprintf(stderr, "%s\n", dlerror()), 1;
  auto f = [&](const char* q) { return dlsym(lib, q); };
  void* j = reinterpret_cast<void* (*)(const char*, int, int*, ...)>(f("jack_client_open"))(tono ? "Tono" : "Oye", 1, nullptr); if (!j) return std::fprintf(stderr, "no hay JACK\n"), 1;
  memoria = reinterpret_cast<decltype(memoria)>(f("jack_port_get_buffer"));
  for (int k = 0; k < 16; k++) puerto[k] = reinterpret_cast<void* (*)(void*, const char*, const char*, unsigned long, unsigned long)>(f("jack_port_register"))(j, ("x" + std::to_string(k + 1)).c_str(), "32 bit float mono audio", tono ? 2 : 1, 0);
  reinterpret_cast<int (*)(void*, Hace, void*)>(f("jack_set_process_callback"))(j, &proceso, nullptr); if (reinterpret_cast<int (*)(void*)>(f("jack_activate"))(j)) return 1;
  for (char x; read(0, &x, 1) > 0;) {}                      // hasta que se cierre la tubería
  reinterpret_cast<int (*)(void*)>(f("jack_client_close"))(j); return 0;
}
#endif
