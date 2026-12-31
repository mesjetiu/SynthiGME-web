// La prueba N22a en Android: prueba.h sonando por AAudio (baja latencia, búfer de dos ráfagas), y sus cuentas por logcat cada 10 s, con la etiqueta N22a.
// La llaman MotorOrden.java (empezar y parar) desde una orden de adb: LEEME.md.
#include <aaudio/AAudio.h>
#include <android/log.h>
#include <jni.h>
#include <algorithm>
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

/** Mediana y peor de unos valores, a décimas */
struct Cuenta {
  std::vector<uint32_t> h = std::vector<uint32_t>(20001); int64_t n = 0; double peor = 0;
  void poner(double v) { n++; peor = std::max(peor, v); h[(size_t)std::clamp(v * 10, 0.0, 20000.0)]++; }
  double mediana() const { int64_t va = 0; for (size_t i = 0; i < h.size(); i++) if ((va += h[i]) * 2 >= n && n) return i / 10.0; return -1; }
  void cero() { std::fill(h.begin(), h.end(), 0); n = 0; peor = 0; }
};
struct Cuentas { Cuenta bloque, latencia, orden, tarde; };   // µs; ms; ms; bloques

n22a::Prueba* prueba = nullptr; AAudioStream* salida = nullptr; char* texto = nullptr;
std::thread contable; std::atomic<bool> contando{false};
int64_t empezo = 0; std::atomic<int> desconectada{0};

aaudio_data_callback_result_t sonar(AAudioStream*, void* p, void* datos, int32_t m) {
  conDiminutos();
  static_cast<n22a::Prueba*>(p)->llenar(static_cast<float*>(datos), m);
  return AAUDIO_CALLBACK_RESULT_CONTINUE;
}
void caer(AAudioStream*, void*, aaudio_result_t e) { desconectada++; DI("{\"error\":\"%s\"}", AAudio_convertResultToText(e)); }

std::string linea(const char* que, Cuentas& c, double t) {
  n22a::Prueba& p = *prueba; char s[640];
  snprintf(s, sizeof s,
           "{\"que\":\"%s\",\"t\":%.1f,\"veces\":%d,\"huecos\":%d,\"desconectada\":%d,\"fs\":%d,\"rafaga\":%d,\"bufer\":%d,\"capacidad\":%d,\"exclusivo\":%s,\"bajaLatencia\":%s,"
           "\"pide\":[%u,%u],\"bloqueUs\":[%.1f,%.1f,%lld],\"latenciaMs\":[%.1f,%.1f],\"ordenMs\":[%.1f,%.1f,%lld],\"tardeBloques\":[%.0f,%.0f],\"vueltas\":%u,\"perdidas\":%u}",
           que, t, p.veces, AAudioStream_getXRunCount(salida), desconectada.load(), AAudioStream_getSampleRate(salida), AAudioStream_getFramesPerBurst(salida),
           AAudioStream_getBufferSizeInFrames(salida), AAudioStream_getBufferCapacityInFrames(salida),
           AAudioStream_getSharingMode(salida) == AAUDIO_SHARING_MODE_EXCLUSIVE ? "true" : "false",
           AAudioStream_getPerformanceMode(salida) == AAUDIO_PERFORMANCE_MODE_LOW_LATENCY ? "true" : "false", p.minimo.load(), p.maximo.load(),
           c.bloque.mediana(), c.bloque.peor, (long long)c.bloque.n, c.latencia.mediana(), c.latencia.peor, c.orden.mediana(), c.orden.peor, (long long)c.orden.n,
           c.tarde.mediana(), c.tarde.peor, p.vueltas.load(), p.perdidas.load());
  return s;
}

/** Cada 100 ms: la latencia de la salida por sus marcas de tiempo, y de cada tanda, de cuando salió del taller a cuando suena. Cada 10 s, a logcat */
void contar() {
  n22a::Prueba& p = *prueba; Cuentas tramo, todo; int64_t marco = -1, cuando = 0, dicho = ahoraNs();
  const double fs = AAudioStream_getSampleRate(salida);
  const auto poner = [&](Cuenta Cuentas::*c, double v) { (tramo.*c).poner(v); (todo.*c).poner(v); };
  while (contando) {
    timespec z{0, 100000000}; nanosleep(&z, nullptr);
    int64_t f, t;
    if (AAudioStream_getTimestamp(salida, CLOCK_MONOTONIC, &f, &t) == AAUDIO_OK) {
      marco = f; cuando = t;
      const int64_t ahora = ahoraNs(), escritas = AAudioStream_getFramesWritten(salida);
      poner(&Cuentas::latencia, ((cuando + (escritas - marco) * 1e9 / fs) - ahora) / 1e6);
    }
    for (n22a::Orden o; marco >= 0 && p.ordenes.sacar(o);) { poner(&Cuentas::orden, ((cuando + (o.marco - marco) * 1e9 / fs) - o.enviada) / 1e6); poner(&Cuentas::tarde, o.tarde); }
    for (uint32_t b; p.bloques.sacar(b);) poner(&Cuentas::bloque, b / 1e3);
    if (ahoraNs() - dicho >= 10000000000LL) { dicho = ahoraNs(); DI("%s", linea("tramo", tramo, (dicho - empezo) / 1e9).c_str()); tramo = Cuentas(); }
  }
  DI("%s", linea("fin", todo, (ahoraNs() - empezo) / 1e9).c_str());
}

void parar() {
  if (!prueba) return;
  contando = false; if (contable.joinable()) contable.join();
  AAudioStream_requestStop(salida); AAudioStream_close(salida); salida = nullptr;
  prueba->parar();
  if (prueba->fugas) DI("{\"fugas\":%zu}", prueba->fugas);
  delete prueba; prueba = nullptr; free(texto); texto = nullptr;
}

bool empezar(const char* s, size_t n, int veces, bool exclusivo) {
  parar();
  texto = (char*)malloc(n); memcpy(texto, s, n);
  prueba = new n22a::Prueba(); prueba->s = texto; prueba->n = n; prueba->veces = std::clamp(veces, 1, n22a::Prueba::VOCES);
  int64_t b; double fs;
  if (!grafo::Lector::cabecera(texto, (size_t)((const char*)memchr(texto, '\n', n) - texto), fs, b)) { DI("{\"error\":\"no es una grabación\"}"); delete prueba; prueba = nullptr; return false; }
  AAudioStreamBuilder* c; AAudio_createStreamBuilder(&c);
  AAudioStreamBuilder_setDirection(c, AAUDIO_DIRECTION_OUTPUT);
  AAudioStreamBuilder_setPerformanceMode(c, AAUDIO_PERFORMANCE_MODE_LOW_LATENCY);
  AAudioStreamBuilder_setSharingMode(c, exclusivo ? AAUDIO_SHARING_MODE_EXCLUSIVE : AAUDIO_SHARING_MODE_SHARED);
  AAudioStreamBuilder_setFormat(c, AAUDIO_FORMAT_PCM_FLOAT);
  AAudioStreamBuilder_setChannelCount(c, 2);
  AAudioStreamBuilder_setSampleRate(c, (int32_t)fs);
  AAudioStreamBuilder_setUsage(c, AAUDIO_USAGE_MEDIA);
  AAudioStreamBuilder_setDataCallback(c, sonar, prueba);
  AAudioStreamBuilder_setErrorCallback(c, caer, nullptr);
  const aaudio_result_t r = AAudioStreamBuilder_openStream(c, &salida);
  AAudioStreamBuilder_delete(c);
  if (r != AAUDIO_OK) { DI("{\"error\":\"%s\"}", AAudio_convertResultToText(r)); delete prueba; prueba = nullptr; salida = nullptr; return false; }
  AAudioStream_setBufferSizeInFrames(salida, 2 * AAudioStream_getFramesPerBurst(salida));
  desconectada = 0; empezo = ahoraNs();
  prueba->empezar();
  AAudioStream_requestStart(salida);
  contando = true; contable = std::thread(contar);
  Cuentas nada; DI("%s", linea("empieza", nada, 0).c_str());
  return true;
}
}  // namespace

extern "C" JNIEXPORT jboolean JNICALL Java_com_synthigme_prueba_MotorOrden_empezar(JNIEnv* e, jclass, jbyteArray g, jint veces, jboolean exclusivo) {
  const jsize n = e->GetArrayLength(g); jbyte* s = e->GetByteArrayElements(g, nullptr);
  const bool bien = empezar((const char*)s, (size_t)n, veces, exclusivo);
  e->ReleaseByteArrayElements(g, s, JNI_ABORT);
  return bien;
}
extern "C" JNIEXPORT void JNICALL Java_com_synthigme_prueba_MotorOrden_parar(JNIEnv*, jclass) { parar(); }
