// El programa que suena: abre la tarjeta, lee órdenes por la entrada, una por línea, y contesta por la salida, un JSON por línea. Uso y órdenes, en LEEME.md.
// Sale con 0 al cerrarse la tubería o con «fin»; con 2 si no puede abrir la tarjeta, y con 3 si la pierde (con el grafo y JACK, la espera). Siempre diciendo por qué.
#include <cstdio>                                          // sin <iostream>, que ata el programa a los sistemas más nuevos (LEEME.md)
#include <cstdlib>
#include <mutex>
#include <string>
#include <thread>
#include "nucleo.h"
#include "salida_jack.h"
#include "vivo.h"
#define MA_NO_DECODING
#define MA_NO_ENCODING
#define MA_NO_ENGINE
#define MA_NO_JACK
#define MINIAUDIO_IMPLEMENTATION
#include "terceros/miniaudio.h"

static Nucleo nucleo;
static std::mutex habla;                                   // solo entre los hilos que escriben; el del sonido no escribe nunca
static std::atomic<int> acaba{-1};
static std::atomic<bool> parada{false};
static void di(const std::string& s) { std::lock_guard<std::mutex> l(habla); std::fputs((s + "\n").c_str(), stdout); std::fflush(stdout); }
static bool lee(std::string& l) { l.clear(); int c; while ((c = std::getchar()) != EOF && c != '\n') l += (char)c; return c != EOF || !l.empty(); }
static std::string limpia(const std::string& s) { std::string r; for (char c : s) { if (c == '"' || c == '\\') r += '\\'; r += (unsigned char)c < 32 ? ' ' : c; } return r; }
static int falla(int codigo, const std::string& por) { di("{\"error\":\"" + limpia(por) + "\"}"); std::fprintf(stderr, "synthigme-sonido: %s\n", por.c_str()); return codigo; }

static void cuenta(const std::string& mas = "") {
  auto& c = nucleo.cuentas; char t[400];
  std::snprintf(t, sizeof t, "{\"cuentas\":{\"bloque\":%u,\"bloques\":%u,\"gasto_mediana\":%.1f,\"gasto_999\":%.1f,\"gasto_peor\":%.1f,\"tarde\":%u,\"huecos_avisados\":%u,\"saltos\":%u,\"muestras_perdidas\":%lld,\"otro_reloj\":%u,\"espera_ms\":%.2f",
                c.muestras.load(), c.bloques.load(), c.parte(.5), c.parte(.999), c.parte(1), c.tarde.load(), c.avisos.load(), c.saltos.load(), (long long)c.perdidas.load(), c.relojes.load(), c.espera.load() / 1e6);
  di(t + mas + "}}");
}
static void escucha() {
  for (std::string l; lee(l);) {
    if (!l.empty() && l.back() == '\r') l.pop_back();
    Orden o;
    if (l.empty()) continue;
    if (l == "fin") break;
    if (l == "cuentas") cuenta();
    else if (!lee(l.c_str(), o)) di("{\"aviso\":\"no entiendo: " + limpia(l) + "\"}");
    else if (!nucleo.cola.pon(o)) di("{\"aviso\":\"orden perdida, la cola está llena: " + limpia(l) + "\"}");
  }
  acaba = 0;                                               // si la aplicación se cierra o se cae, aquí no se queda nada sonando
}

static void avisa(const std::string& s) { di("{\"aviso\":\"" + limpia(s) + "\"}"); }
static Vivo vivo(nucleo, {di, avisa, [](const std::string& mas) { cuenta(mas); }});

// miniaudio: Windows, Mac y, en Linux, ALSA o Pulse si no hay JACK. Da los canales entrelazados
constexpr int TIRA = 8192;                                 // el bloque más grande que se admite
static float tira[CANALES][TIRA]; static int trozo = TROZO; // con el grafo, TIRA: el gasto se mide en el bloque entero
static void bloqueMini(ma_device* d, void* sale, const void*, ma_uint32 n) {
  float* f = static_cast<float*>(sale); float* p[CANALES]; const int can = int(d->playback.channels);
  for (int c = 0; c < can; c++) p[c] = tira[c];
  // el bloque entero cuenta como uno solo si cabe; si no, a trozos, y el gasto se mide en cada uno
  for (ma_uint32 i = 0; i < n; i += trozo) {
    const int m = std::min(int(n - i), trozo); nucleo.bloque(p, can, m);
    for (int j = 0; j < m; j++) for (int c = 0; c < can; c++) f[(i + j) * can + c] = p[c][j];
  }
}
static void avisoMini(const ma_device_notification* a) { if (a->type == ma_device_notification_type_stopped) parada = true; }

int main(int cuantos, char** v) {
  std::string salida = "sola", tarjeta; int bloque = 128, canales = 2; bool exclusivo = false, lista = false, conGrafo = false; std::string apunta, guarda;
  for (int i = 1; i < cuantos; i++) {
    const std::string a = v[i]; const bool hay = i + 1 < cuantos;
    if (a == "--exclusivo") exclusivo = true; else if (a == "--tarjetas") lista = true; else if (a == "--grafo") conGrafo = true;
    else if (a == "--bloque" && hay) bloque = std::atoi(v[++i]); else if (a == "--canales" && hay) canales = std::atoi(v[++i]);
    else if (a == "--tarjeta" && hay) tarjeta = v[++i]; else if (a == "--salida" && hay) salida = v[++i];
    else if (a == "--apunta" && hay) apunta = v[++i]; else if (a == "--guarda" && hay) guarda = v[++i];
    else return falla(2, "no entiendo «" + a + "»: --grafo, --apunta <fichero>, --guarda <fichero>, --bloque N, --canales N, --tarjeta <trozo del nombre>, --salida sola|jack|mini|nada, --exclusivo, --tarjetas");
  }
  if (bloque < 16 || bloque > 8192 || canales < 1 || canales > CANALES) return falla(2, "el bloque va de 16 a 8192, y los canales, de 1 a 16");
  if (salida != "sola" && salida != "jack" && salida != "mini" && salida != "nada") return falla(2, "la salida es sola, jack, mini o nada");
  if (!conGrafo && !(apunta + guarda).empty()) return falla(2, "--apunta y --guarda son del grafo: van con --grafo");
  if (conGrafo && !lista) {
    nucleo.otra = &vivo; trozo = TIRA;
    if (const std::string mal = vivo.abre(canales, apunta, guarda); !mal.empty()) return falla(2, mal);
  }
  char t[300];
#ifdef __linux__
  SalidaJack jack; bool conJack = false;
  if (!lista && (salida == "sola" || salida == "jack")) {
    const std::string mal = jack.abre(nucleo, tarjeta, bloque, canales, conJack);
    if (!mal.empty() && (conJack || salida == "jack")) { jack.cierra(); return falla(2, mal); }
    if (conJack && conGrafo) vivo.tomas = &jack;
    if (conJack && !jack.mideBloque()) di("{\"aviso\":\"la tarjeta no ha pedido sonido todavía: el bloque que se dice es el pedido\"}");
    if (conJack) std::snprintf(t, sizeof t, "{\"listo\":{\"por\":\"JACK\",\"hz\":%.0f,\"bloque\":%d,\"canales\":%d,\"tarjeta\":\"", jack.hz, jack.bloque, canales), di(t + limpia(jack.tarjeta) + "\"}}");
  }
#else
  if (salida == "jack") return falla(2, "JACK, solo en Linux");
  const bool conJack = false;
#endif
  ma_context contexto; ma_device aparato; bool conMini = false;
  if (!conJack) {
    const ma_backend nada[] = {ma_backend_null}; ma_result r;
    if ((r = ma_context_init(salida == "nada" ? nada : nullptr, salida == "nada" ? 1 : 0, nullptr, &contexto)) != MA_SUCCESS) return falla(2, std::string("no hay sonido en este ordenador: ") + ma_result_description(r));
    ma_device_info* hay; ma_uint32 k; ma_device_config c = ma_device_config_init(ma_device_type_playback); std::string nombres;
    if ((r = ma_context_get_devices(&contexto, &hay, &k, nullptr, nullptr)) != MA_SUCCESS) return falla(2, std::string("no se han podido ver las tarjetas: ") + ma_result_description(r));
    for (ma_uint32 i = 0; i < k; i++) { nombres += (i ? ", " : "") + std::string(hay[i].name); if (!tarjeta.empty() && !c.playback.pDeviceID && std::strstr(hay[i].name, tarjeta.c_str())) c.playback.pDeviceID = &hay[i].id; }
    if (lista) { di("{\"tarjetas\":\"" + limpia(nombres) + "\"}"); return 0; }
    if (!k) return falla(2, "no hay ninguna tarjeta de sonido");
    if (!tarjeta.empty() && !c.playback.pDeviceID) return falla(2, "no hay ninguna tarjeta con «" + tarjeta + "»; hay: " + nombres);
    c.playback.format = ma_format_f32; c.playback.channels = ma_uint32(canales); c.sampleRate = conGrafo ? 0 : 48000;   // 0, la de la tarjeta
     c.periodSizeInFrames = ma_uint32(bloque); c.periods = 2;
    c.playback.shareMode = exclusivo ? ma_share_mode_exclusive : ma_share_mode_shared; c.performanceProfile = ma_performance_profile_low_latency;
    c.noFixedSizedCallback = MA_TRUE; c.noPreSilencedOutputBuffer = MA_TRUE; c.wasapi.noAutoConvertSRC = MA_TRUE; c.dataCallback = bloqueMini; c.notificationCallback = avisoMini;
    c.noDisableDenormals = conGrafo;                         // de eso se ocupa vivo.h
    if ((r = ma_device_init(&contexto, &c, &aparato)) != MA_SUCCESS) return falla(2, std::string("no se ha podido abrir la tarjeta: ") + ma_result_description(r));
    nucleo.prepara(aparato.sampleRate);
    if ((r = ma_device_start(&aparato)) != MA_SUCCESS) return falla(2, std::string("la tarjeta no arranca: ") + ma_result_description(r));
    conMini = true;
    std::snprintf(t, sizeof t, "{\"listo\":{\"por\":\"%s\",\"hz\":%u,\"bloque\":%u,\"bloques\":%u,\"canales\":%d,\"tarjeta\":\"", ma_get_backend_name(contexto.backend), aparato.playback.internalSampleRate, aparato.playback.internalPeriodSizeInFrames, aparato.playback.internalPeriods, canales);
    di(t + limpia(aparato.playback.name) + "\"}}");
  }
  std::thread taller;
  if (conGrafo) { std::thread([] { vivo.lee(); }).detach(); taller = std::thread([] { vivo.atiende(); acaba = 0; }); }
  else std::thread(escucha).detach();
  const int64_t nace = ahora(); int codigo = 0;
  while ((codigo = acaba.load()) < 0) {
    std::this_thread::sleep_for(std::chrono::milliseconds(100));
    if (ahora() - std::max(nace, nucleo.ultimo.load()) > 3000000000ll) { codigo = falla(3, "la tarjeta ha dejado de pedir sonido"); break; }
    if (parada) { codigo = falla(3, "la tarjeta se ha parado o ha desaparecido"); break; }
#ifdef __linux__
    if (conJack && conGrafo) if (const auto x = jack.cables(); x.hay) di(std::string("{\"tarjeta\":{\"esta\":") + (x.esta ? "true" : "false") + ",\"callado\":" + (x.callado ? "true" : "false") + ",\"nombre\":\"" + limpia(x.tarjeta) + "\"}}");
    if (conJack) if (const uint32_t h = jack.otraHz()) di("{\"frecuencia\":{\"tarjeta\":" + std::to_string(h) + ",\"motor\":" + std::to_string(int(jack.hz)) + "}}");
    if (conJack && !jack.sigue(conGrafo)) { codigo = falla(3, jack.porque()); break; }
#endif
  }
#ifdef __linux__
  if (conJack && codigo == 0) jack.cierra();
#endif
  if (conMini && codigo == 0) { ma_device_uninit(&aparato); ma_context_uninit(&contexto); }
  if (conGrafo && codigo == 0) { taller.join(); if (const std::string mal = vivo.cierra(); !mal.empty()) codigo = falla(1, mal); }
  std::_Exit(codigo);                                      // el hilo que lee puede seguir esperando una línea: no se le espera
}
