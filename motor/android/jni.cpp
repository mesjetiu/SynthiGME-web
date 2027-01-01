// La prueba N22a en Android: prueba.h sonando por AAudio (baja latencia, búfer de dos ráfagas), y sus cuentas por logcat cada 10 s, con la etiqueta N22a.
// La llaman MotorOrden.java (empezar y parar) desde una orden de adb: LEEME.md.
#include <aaudio/AAudio.h>
#include <android/log.h>
#include <dlfcn.h>
#include <jni.h>
#include <sched.h>
#include <unistd.h>
#include <algorithm>
#include <cstdio>
#include <string>
#include <vector>
#if defined __x86_64__
#include <xmmintrin.h>
#endif
#include "prueba.h"

#define DI(...) __android_log_print(ANDROID_LOG_INFO, "N22a", __VA_ARGS__)

namespace {
using n22a::ahoraNs;

/** Los números diminutos, con sus cuentas, como en el PC: cada hilo de sonido los deja a su manera */
inline void conDiminutos() {
#if defined __x86_64__
  _mm_setcsr(_mm_getcsr() & ~0x8040u);
#elif defined __aarch64__
  uint64_t f; asm volatile("mrs %0, fpcr" : "=r"(f)); f &= ~(1ull << 24); asm volatile("msr fpcr, %0" ::"r"(f));
#endif
}

/** Mediana, p99 y peor de unos valores, a décimas (hasta 10.000, que el peor sí dice) */
struct Cuenta {
  std::vector<uint32_t> h = std::vector<uint32_t>(100001); int64_t n = 0; double peor = 0, suma = 0;
  void poner(double v) { n++; suma += v; peor = std::max(peor, v); h[(size_t)std::clamp(v * 10, 0.0, 100000.0)]++; }
  double por(double parte) const { int64_t va = 0; for (size_t i = 0; i < h.size(); i++) if ((va += h[i]) >= n * parte && n) return i / 10.0; return -1; }
  double mediana() const { return por(0.5); }
  double media() const { return n ? suma / n : -1; }
};
struct Cuentas { Cuenta bloque, latencia, orden, tarde; int64_t noCaben = 0; };   // µs; ms; ms; bloques; noCaben: los que han tardado más de lo que duran

n22a::Prueba* prueba = nullptr; AAudioStream* salida = nullptr; char* texto = nullptr;
std::thread contable; std::atomic<bool> contando{false};
int64_t empezo = 0; std::atomic<int> desconectada{0};
std::atomic<uint32_t> nucleo[16];   // cuántas veces ha caído el sonido en cada núcleo

/** La pista de Android (ADPF): el hilo dice lo que tarda y lo que querría tardar, y el aparato sube o baja el reloj con eso. Hace falta Android 13 */
struct Pista {
  void* (*gestor)() = nullptr; void* (*abrir)(void*, const int32_t*, size_t, int64_t) = nullptr; int (*decir)(void*, int64_t) = nullptr; void (*cerrar)(void*) = nullptr;
  int parte = 0;   // en tanto por ciento de lo que dura la petición, lo que se querría tardar; 0, sin pista
  std::atomic<int> hilo{0}; std::atomic<void*> sesion{nullptr};
  void crear(int64_t dura) {   // fuera del hilo del sonido, cuando ya se sabe cuál es
    const int32_t h = hilo.load(); if (!parte || !h || sesion.load()) return;
    void* b = dlopen("libandroid.so", RTLD_NOW); if (!b) return;
    gestor = (decltype(gestor))dlsym(b, "APerformanceHint_getManager"); abrir = (decltype(abrir))dlsym(b, "APerformanceHint_createSession");
    decir = (decltype(decir))dlsym(b, "APerformanceHint_reportActualWorkDuration"); cerrar = (decltype(cerrar))dlsym(b, "APerformanceHint_closeSession");
    void* g = gestor && abrir && decir && cerrar ? gestor() : nullptr; void* x = g ? abrir(g, &h, 1, dura * parte / 100) : nullptr;
    DI("{\"pista\":%s,\"quiereUs\":%lld}", x ? "true" : "false", (long long)(dura * parte / 100 / 1000));
    if (!x) parte = 0;
    sesion.store(x);
  }
  void fuera() { if (void* x = sesion.exchange(nullptr)) cerrar(x); hilo = 0; }
} pista;

/** Los núcleos más rápidos del aparato, para dejar ahí el hilo del sonido: sin esto, Android lo pasea también por los pequeños */
cpu_set_t grandes; bool enGrandes = false; std::atomic<int> puesto{-1};   // puesto: lo que ha contestado el sistema
int buscarGrandes() {
  long mejor = 0; int cuantos = 0; CPU_ZERO(&grandes);
  for (int i = 0; i < 16; i++) {
    char s[96]; snprintf(s, sizeof s, "/sys/devices/system/cpu/cpu%d/cpufreq/cpuinfo_max_freq", i);
    FILE* f = fopen(s, "r"); if (!f) continue;
    long v = 0; if (fscanf(f, "%ld", &v) == 1 && v >= mejor) { if (v > mejor) { CPU_ZERO(&grandes); cuantos = 0; } mejor = v; CPU_SET(i, &grandes); cuantos++; }
    fclose(f);
  }
  return cuantos;
}

aaudio_data_callback_result_t sonar(AAudioStream*, void* p, void* datos, int32_t m) {
  conDiminutos();
  const int64_t de = ahoraNs(); const int c = sched_getcpu(); if (c >= 0 && c < 16) nucleo[c].fetch_add(1, std::memory_order_relaxed);
  static_cast<n22a::Prueba*>(p)->llenar(static_cast<float*>(datos), m);
  if (!pista.hilo.load(std::memory_order_relaxed)) { pista.hilo = gettid(); if (enGrandes) puesto = sched_setaffinity(0, sizeof grandes, &grandes); }
  if (void* x = pista.sesion.load(std::memory_order_acquire)) pista.decir(x, std::max<int64_t>(1, ahoraNs() - de));
  return AAUDIO_CALLBACK_RESULT_CONTINUE;
}
void caer(AAudioStream*, void*, aaudio_result_t e) { desconectada++; DI("{\"error\":\"%s\"}", AAudio_convertResultToText(e)); }

std::string linea(const char* que, Cuentas& c, double t) {
  n22a::Prueba& p = *prueba; char s[960], n[160]; int k = 0;
  for (auto& x : nucleo) k += snprintf(n + k, sizeof n - k, "%s%u", k ? "," : "", que[0] == 't' ? x.exchange(0) : x.load());
  snprintf(s, sizeof s,
           "{\"que\":\"%s\",\"t\":%.1f,\"veces\":%d,\"huecos\":%d,\"desconectada\":%d,\"fs\":%d,\"rafaga\":%d,\"bufer\":%d,\"capacidad\":%d,\"exclusivo\":%s,\"bajaLatencia\":%s,"
           "\"pide\":[%u,%u],\"bloqueUs\":[%.1f,%.1f,%lld],\"p99Us\":%.1f,\"mediaUs\":%.1f,\"noCaben\":%lld,\"bloque\":%lld,\"carga\":%d,\"nucleos\":[%s],\"latenciaMs\":[%.1f,%.1f],\"ordenMs\":[%.1f,%.1f,%lld],\"tardeBloques\":[%.0f,%.0f],\"vueltas\":%u,\"perdidas\":%u}",
           que, t, p.veces, AAudioStream_getXRunCount(salida), desconectada.load(), AAudioStream_getSampleRate(salida), AAudioStream_getFramesPerBurst(salida),
           AAudioStream_getBufferSizeInFrames(salida), AAudioStream_getBufferCapacityInFrames(salida),
           AAudioStream_getSharingMode(salida) == AAUDIO_SHARING_MODE_EXCLUSIVE ? "true" : "false",
           AAudioStream_getPerformanceMode(salida) == AAUDIO_PERFORMANCE_MODE_LOW_LATENCY ? "true" : "false", p.minimo.load(), p.maximo.load(),
           c.bloque.mediana(), c.bloque.peor, (long long)c.bloque.n, c.bloque.por(0.99), c.bloque.media(), (long long)c.noCaben, (long long)p.bloque.load(), p.cargada.load(), n, c.latencia.mediana(), c.latencia.peor, c.orden.mediana(), c.orden.peor, (long long)c.orden.n,
           c.tarde.mediana(), c.tarde.peor, p.vueltas.load(), p.perdidas.load());
  return s;
}

/** Cada 100 ms: la latencia de la salida por sus marcas de tiempo, y de cada tanda, de cuando salió del taller a cuando suena. Cada 10 s, a logcat; y en el momento, cuándo empieza a sonar y cada hueco, con el bloque por el que iba */
void contar() {
  n22a::Prueba& p = *prueba; Cuentas tramo, todo; int64_t marco = -1, cuando = 0, dicho = ahoraNs();
  const double fs = AAudioStream_getSampleRate(salida);
  const double cabe = 1e6 * grafo::N / fs; int huecos = 0, con = 0; bool suena = false, dichoGrandes = false;
  const auto poner = [&](Cuenta Cuentas::*c, double v) { (tramo.*c).poner(v); (todo.*c).poner(v); };
  while (contando) {
    timespec z{0, 100000000}; nanosleep(&z, nullptr);
    if (enGrandes && !dichoGrandes && puesto.load() >= -1 && pista.hilo.load()) { dichoGrandes = true; DI("{\"grandes\":%d,\"puesto\":%s}", CPU_COUNT(&grandes), puesto.load() == 0 ? "true" : "false"); }
    pista.crear((int64_t)(1e9 * AAudioStream_getFramesPerBurst(salida) / fs));
    const int x = AAudioStream_getXRunCount(salida); const int64_t va = p.bloque.load();
    if (!suena && va >= 0) { suena = true; DI("{\"que\":\"suena\",\"t\":%.1f,\"bloque\":%lld,\"huecos\":%d}", (ahoraNs() - empezo) / 1e9, (long long)va, x); dicho = ahoraNs(); tramo = Cuentas(); for (auto& n : nucleo) n = 0; }
    else if (x > huecos && va >= 0) DI("{\"que\":\"hueco\",\"t\":%.1f,\"bloque\":%lld,\"cuantos\":%d,\"carga\":%d}", (ahoraNs() - empezo) / 1e9, (long long)va, x - huecos, p.cargada.load());
    huecos = x;
    // Con más carga, tramo nuevo: que no se mezclen dos escalones
    if (const int k = p.cargada.load(); k != con) { con = k; dicho = ahoraNs(); for (uint32_t b; p.bloques.sacar(b);) poner(&Cuentas::bloque, b / 1e3); tramo = Cuentas(); for (auto& n : nucleo) n = 0; }
    int64_t f, t;
    if (AAudioStream_getTimestamp(salida, CLOCK_MONOTONIC, &f, &t) == AAUDIO_OK) {
      marco = f; cuando = t;
      const int64_t ahora = ahoraNs(), escritas = AAudioStream_getFramesWritten(salida);
      poner(&Cuentas::latencia, ((cuando + (escritas - marco) * 1e9 / fs) - ahora) / 1e6);
    }
    for (n22a::Orden o; marco >= 0 && p.ordenes.sacar(o);) { poner(&Cuentas::orden, ((cuando + (o.marco - marco) * 1e9 / fs) - o.enviada) / 1e6); poner(&Cuentas::tarde, o.tarde); }
    for (uint32_t b; p.bloques.sacar(b);) { poner(&Cuentas::bloque, b / 1e3); if (b / 1e3 > cabe) { tramo.noCaben++; todo.noCaben++; } }
    if (ahoraNs() - dicho >= 10000000000LL) { dicho = ahoraNs(); DI("%s", linea("tramo", tramo, (dicho - empezo) / 1e9).c_str()); tramo = Cuentas(); }
  }
  DI("%s", linea("fin", todo, (ahoraNs() - empezo) / 1e9).c_str());
}

void parar() {
  if (!prueba) return;
  contando = false; if (contable.joinable()) contable.join();
  AAudioStream_requestStop(salida); AAudioStream_close(salida); salida = nullptr; pista.fuera();
  prueba->parar();
  if (prueba->fugas) DI("{\"fugas\":%zu}", prueba->fugas);
  if (prueba->rechazadas) DI("{\"error\":\"%lld órdenes sin entender\"}", (long long)prueba->rechazadas);
  delete prueba; prueba = nullptr; free(texto); texto = nullptr;
}

/** Lo que se le puede pedir, en el orden en que lo manda MotorOrden.java */
enum { VECES, EXCLUSIVO, DESDE, QUIETA, UNA, CARGA, RAFAGAS, PISTA, GRANDES, CUANTAS };

bool empezar(const char* s, size_t n, const jint* pide) {
  parar();
  texto = (char*)malloc(n); memcpy(texto, s, n);
  prueba = new n22a::Prueba(); prueba->s = texto; prueba->n = n; prueba->veces = std::clamp((int)pide[VECES], 1, n22a::Prueba::VOCES);
  prueba->desde = std::max(0, pide[DESDE]); prueba->quieta = pide[QUIETA]; prueba->una = pide[UNA]; prueba->carga = pide[CARGA]; pista.parte = pide[PISTA]; puesto = -1; enGrandes = pide[GRANDES] && buscarGrandes() > 0; if (pide[GRANDES] && !enGrandes) DI("{\"error\":\"no se sabe qué núcleos son los grandes\"}");
  int64_t b; double fs;
  if (!grafo::Lector::cabecera(texto, (size_t)((const char*)memchr(texto, '\n', n) - texto), fs, b)) { DI("{\"error\":\"no es una grabación\"}"); delete prueba; prueba = nullptr; return false; }
  AAudioStreamBuilder* c; AAudio_createStreamBuilder(&c);
  AAudioStreamBuilder_setDirection(c, AAUDIO_DIRECTION_OUTPUT);
  AAudioStreamBuilder_setPerformanceMode(c, AAUDIO_PERFORMANCE_MODE_LOW_LATENCY);
  AAudioStreamBuilder_setSharingMode(c, pide[EXCLUSIVO] ? AAUDIO_SHARING_MODE_EXCLUSIVE : AAUDIO_SHARING_MODE_SHARED);
  AAudioStreamBuilder_setFormat(c, AAUDIO_FORMAT_PCM_FLOAT);
  AAudioStreamBuilder_setChannelCount(c, 2);
  AAudioStreamBuilder_setSampleRate(c, (int32_t)fs);
  AAudioStreamBuilder_setUsage(c, AAUDIO_USAGE_MEDIA);
  AAudioStreamBuilder_setDataCallback(c, sonar, prueba);
  AAudioStreamBuilder_setErrorCallback(c, caer, nullptr);
  const aaudio_result_t r = AAudioStreamBuilder_openStream(c, &salida);
  AAudioStreamBuilder_delete(c);
  if (r != AAUDIO_OK) { DI("{\"error\":\"%s\"}", AAudio_convertResultToText(r)); delete prueba; prueba = nullptr; salida = nullptr; return false; }
  AAudioStream_setBufferSizeInFrames(salida, std::max(1, pide[RAFAGAS]) * AAudioStream_getFramesPerBurst(salida));
  desconectada = 0; empezo = ahoraNs();
  prueba->empezar();
  AAudioStream_requestStart(salida);
  contando = true; contable = std::thread(contar);
  Cuentas nada; DI("%s", linea("empieza", nada, 0).c_str());
  return true;
}
}  // namespace

extern "C" JNIEXPORT jboolean JNICALL Java_com_synthigme_prueba_MotorOrden_empezar(JNIEnv* e, jclass, jbyteArray g, jintArray pide) {
  if (e->GetArrayLength(pide) != CUANTAS) return false;
  jint q[CUANTAS]; e->GetIntArrayRegion(pide, 0, CUANTAS, q);
  const jsize n = e->GetArrayLength(g); jbyte* s = e->GetByteArrayElements(g, nullptr);
  const bool bien = empezar((const char*)s, (size_t)n, q);
  e->ReleaseByteArrayElements(g, s, JNI_ABORT);
  return bien;
}
extern "C" JNIEXPORT void JNICALL Java_com_synthigme_prueba_MotorOrden_cargar(JNIEnv*, jclass, jint carga) { if (prueba) prueba->carga = carga; }
extern "C" JNIEXPORT void JNICALL Java_com_synthigme_prueba_MotorOrden_parar(JNIEnv*, jclass) { parar(); }
