// El banco de motor/entraOtraFrecuencia.probar.mjs: dos clientes de JACK en un programa. «Tonos» da una senoidal por puerto, hecha muestra a muestra a la frecuencia que lleve la
// tarjeta en ese bloque, y «Oreja» graba lo que sale por la tarjeta, también a la suya: por el camino no remuestrea nadie más que el motor. El último canal, el testigo, va de
// Tonos a la tarjeta sin pasar por el motor: lo que tenga de sucio es de PipeWire, y de él al primer tono, lo que tarda el motor.
//   <tarjeta> <nivel de cada uno> <Hz de cada tono...>      y por la entrada: une | graba <fichero> | para | cuenta | fin
// «cuenta» dice cuántas veces el reloj de la tarjeta se ha saltado algo entre dos bloques a la misma frecuencia, desde la vez anterior
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <dlfcn.h>
#include <poll.h>
#include <string>
#include <time.h>
#include <unistd.h>
#include <vector>

static void* lib; template <class R, class... A> R llama(const char* f, A... a) { return reinterpret_cast<R (*)(A...)>(dlsym(lib, f))(a...); }
static void* (*zona)(void*, uint32_t); static uint32_t (*lleva)(void*), (*sitio)(void*);
static int64_t ahora() { timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000000000ll + t.tv_nsec; }

struct Cabeza { int32_t n, hz; uint32_t trama, perdidos; int64_t ns; };
static constexpr size_t ANILLO = size_t(1) << 26; static std::vector<char> anillo(ANILLO); static std::atomic<uint64_t> puesto{0}, sacado{0};
static std::atomic<bool> grabando{false}; static uint32_t perdidos = 0;
static void mete(uint64_t& a, const void* x, size_t n) { const size_t de = a % ANILLO, m = std::min(n, ANILLO - de); memcpy(&anillo[de], x, m); memcpy(&anillo[0], static_cast<const char*>(x) + m, n - m); a += n; }

static std::vector<double> hz, fase; static double nivel; static std::vector<void*> da, oye; static void *tonos, *oreja;
static std::atomic<uint32_t> saltos{0};
static int suena(uint32_t n, void*) {
  const double fs = lleva(tonos); static double antes = 0; static uint32_t toca = 0; const uint32_t va = sitio(tonos);
  if (fs == antes && va != toca) saltos++;
  antes = fs; toca = va + n;
  for (size_t k = 0; k < da.size(); k++) { auto* s = static_cast<float*>(zona(da[k], n)); if (!s) continue; for (uint32_t i = 0; i < n; i++) { s[i] = float(nivel * std::sin(2 * M_PI * fase[k])); fase[k] += hz[k] / fs; fase[k] -= std::floor(fase[k]); } }
  return 0;
}
static int escucha(uint32_t n, void*) {
  static const std::vector<float> nada(8192);
  if (!grabando || n > nada.size()) return 0;
  uint64_t a = puesto; const size_t cabe = sizeof(Cabeza) + oye.size() * n * 4; if (a + cabe - sacado > ANILLO) { perdidos++; return 0; }
  const Cabeza c{int32_t(n), int32_t(lleva(oreja)), sitio(oreja), perdidos, ahora()}; mete(a, &c, sizeof c);
  for (void* p : oye) { const void* x = zona(p, n); mete(a, x ? x : nada.data(), n * 4); }
  puesto = a; return 0;
}
static void* abre(const char* nombre, int (*f)(uint32_t, void*)) { int mal = 0; void* c = llama<void*>("jack_client_open", nombre, 1, &mal); if (!c) { fprintf(stderr, "sin JACK: %d\n", mal); exit(1); } llama<int>("jack_set_process_callback", c, f, static_cast<void*>(nullptr)); return c; }
static void* puerto(void* c, const std::string& n, unsigned long que) { return llama<void*>("jack_port_register", c, n.c_str(), "32 bit float mono audio", que, 0ul); }

int main(int argc, char** argv) {
  if (argc < 4 || !(lib = dlopen("libjack.so.0", RTLD_NOW))) { fprintf(stderr, "%s\n", argc < 4 ? "faltan datos" : dlerror()); return 2; }
  zona = reinterpret_cast<decltype(zona)>(dlsym(lib, "jack_port_get_buffer")); lleva = reinterpret_cast<decltype(lleva)>(dlsym(lib, "jack_get_sample_rate")); sitio = reinterpret_cast<decltype(sitio)>(dlsym(lib, "jack_last_frame_time"));
  const std::string tarjeta = argv[1]; nivel = atof(argv[2]); for (int i = 3; i < argc; i++) hz.push_back(atof(argv[i]));
  hz.push_back(hz[0]); fase.assign(hz.size(), 0);   // el testigo, igual que el primero
  tonos = abre("Tonos", suena); oreja = abre("Oreja", escucha); const int CANALES = 17;
  for (size_t k = 0; k + 1 < hz.size(); k++) da.push_back(puerto(tonos, "tono_" + std::to_string(k + 1), 2));
  da.push_back(puerto(tonos, "testigo", 2));
  for (int k = 0; k < CANALES; k++) oye.push_back(puerto(oreja, "oye_" + std::to_string(k + 1), 1));
  llama<int>("jack_activate", tonos); llama<int>("jack_activate", oreja); puts("listo"); fflush(stdout);
  const auto une = [](void* c, const std::string& a, const std::string& b) { const int r = llama<int>("jack_connect", c, a.c_str(), b.c_str()); return !r || r == 17; };   // 17: ya lo estaban
  const auto saca = [](FILE* f) { uint64_t de = sacado; const uint64_t a = puesto; while (de < a) { const size_t i = de % ANILLO, m = std::min<size_t>(a - de, ANILLO - i); if (f && fwrite(&anillo[i], 1, m, f) != m) { perror("grabar"); exit(3); } de += m; } sacado = de; };
  std::string resto; FILE* f = nullptr; bool uniendo = false, fin = false;
  while (!fin) {
    pollfd p{0, POLLIN, 0}; poll(&p, 1, 5); saca(f);
    if (uniendo) {
      bool todo = une(tonos, "Tonos:testigo", tarjeta + ":playback_AUX" + std::to_string(CANALES - 1)); for (int k = 0; todo && k < CANALES; k++) todo = une(oreja, tarjeta + ":monitor_AUX" + std::to_string(k), "Oreja:oye_" + std::to_string(k + 1));
      if (todo) { uniendo = false; puts("unido"); fflush(stdout); }
    }
    if (!p.revents) continue;
    char b[4096]; const ssize_t n = read(0, b, sizeof b); if (n <= 0) break; resto.append(b, size_t(n));
    for (size_t i; (i = resto.find('\n')) != std::string::npos; resto.erase(0, i + 1)) {
      const std::string s = resto.substr(0, i);
      if (s == "une") uniendo = true; else if (s == "fin") fin = true;
      else if (s == "cuenta") { printf("saltos %u\n", saltos.exchange(0)); fflush(stdout); }
      else if (s.rfind("graba ", 0) == 0) { saca(nullptr); if (!(f = fopen(s.c_str() + 6, "wb"))) { perror("grabar"); return 3; } grabando = true; }
      else if (s == "para") { grabando = false; usleep(30000); saca(f); if (f) fclose(f); f = nullptr; puts("parado"); fflush(stdout); }
    }
  }
  llama<int>("jack_client_close", tonos); llama<int>("jack_client_close", oreja); return 0;
}
