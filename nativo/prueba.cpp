// Lo que se puede probar sin tarjeta. Una línea por fallo, y sale con error si hay alguno.
#include <thread>
#include <vector>
#include "nucleo.h"
static int fallos = 0;
#define VALE(x) do { if (!(x)) { std::printf("FALLO, línea %d: %s\n", __LINE__, #x); fallos++; } } while (0)
static Nucleo n; static Cola cola;
static std::vector<float> suena(int bloque, int veces) {
  std::vector<float> a(bloque), b(bloque), todo; float* p[] = {a.data(), b.data()};
  for (int i = 0; i < veces; i++) { n.bloque(p, 2, bloque); todo.insert(todo.end(), a.begin(), a.end()); }
  return todo;
}
static void manda(const char* l) { Orden o; VALE(lee(l, o)); VALE(n.cola.pon(o)); }
static float salto(const std::vector<float>& v) { float m = std::fabs(v[0]); for (size_t i = 1; i < v.size(); i++) m = std::fmax(m, std::fabs(v[i] - v[i - 1])); return m; }
int main() {
  Orden o;
  VALE(lee("nota 60 100", o) && o.que == Que::nota && o.a == 60 && o.b == 100);
  for (const char* mal : {"", "nota", "nota 60", "nota 200 100", "nota 60 100 7", "nivel 2", "nivel nan", "carga 99", "cantar 1", "cero 1"}) VALE(!lee(mal, o));
  n.prepara(48000);
  for (float v : suena(100, 3)) VALE(v == 0);
  manda("nota 69 127");
  auto v = suena(1000, 48);                                   // 440 Hz, a trozos que no son múltiplos de 128
  int cruces = 0; float alto = 0;
  for (size_t i = 1; i < v.size(); i++) { cruces += v[i - 1] < 0 && v[i] >= 0; alto = std::fmax(alto, std::fabs(v[i])); }
  VALE(cruces >= 438 && cruces <= 441); VALE(alto > .19f && alto < .201f);
  VALE(salto(v) < .02f);                                      // ni al empezar ni entre trozos chasca
  manda("fuera 60"); v = suena(480, 10); VALE(std::fabs(v[4799]) + std::fabs(v[4770]) > 0);   // no era esa tecla
  manda("fuera 69"); v = suena(480, 10); VALE(salto(v) < .2f * .06f + .02f); VALE(v.back() == 0);
  manda("ruido 0.5"); v = suena(128, 400); VALE(std::fabs(v[0]) == .5f && std::fabs(v[47999]) == .5f && v[48000] == 0);
  // El recuento: huecos de la tarjeta y lo que gasta la carga
  n.cuentas.cero(); float a[480], b[480]; float* p[] = {a, b};
  n.bloque(p, 2, 480, 0); n.bloque(p, 2, 480, 480); n.bloque(p, 2, 480, 1440);
  VALE(n.cuentas.saltos == 1 && n.cuentas.perdidas == 480 && n.cuentas.bloques == 3);
  // Al cambiar de tarjeta la hora es la de otro reloj, y la misma vuelta puede pedirse dos veces: ni hueco ni muestras perdidas. Y son 32 bits: a las 25 horas vuelve a empezar
  n.cuentas.cero(); n.bloque(p, 2, 480, 3825522198); VALE(n.cuentas.saltos == 0 && n.cuentas.relojes == 1);
  n.bloque(p, 2, 480, 3825522198); n.bloque(p, 2, 480, 512); n.bloque(p, 2, 480, 992); n.bloque(p, 2, 480, 90000000);
  VALE(n.cuentas.saltos == 0 && n.cuentas.perdidas == 0 && n.cuentas.relojes == 4);
  n.cuentas.cero(); n.bloque(p, 2, 480, 4294967200); n.cuentas.cero(); n.bloque(p, 2, 480, 384); VALE(n.cuentas.saltos == 0 && n.cuentas.relojes == 0);
  std::this_thread::sleep_for(std::chrono::milliseconds(100)); n.bloque(p, 2, 480, 864 + 4800); VALE(n.cuentas.saltos == 1 && n.cuentas.perdidas == 4800);   // parada de verdad
  manda("carga 50"); manda("cero"); suena(480, 20); VALE(n.cuentas.parte(.5) >= 50 && n.cuentas.bloques == 20);
  // La voz del Synthi: en el programa sale la de voz.h, sin tocarla (igual.mjs dice que es la de la web), y al volver al relleno cae y se calla
  for (const char* mal : {"motor", "motor 1", "motor otro", "onda", "onda 2", "onda sierra 1", "corte 11", "corte", "resonancia -1", "ataque 5 5"}) VALE(!lee(mal, o));
  manda("carga 0"); n.prepara(48000);
  for (const char* l : {"motor synthi", "corte 6", "onda pulso", "ataque 3", "caida 6", "nota 60 1"}) manda(l);
  v = suena(480, 20); manda("fuera 60"); { const auto w = suena(480, 40); v.insert(v.end(), w.begin(), w.end()); }
  static voz::Voz sola; sola.nuevo(48000); sola.ponCorte(6); sola.onda(3); sola.ponAtaque(3); sola.ponCaida(6); sola.teclado.pulsa(60);
  bool misma = true; alto = 0;
  for (size_t i = 0; i < v.size(); i++) { if (i == 9600) sola.teclado.suelta(60); misma = misma && v[i] == sola.una() * .2f; alto = std::fmax(alto, std::fabs(v[i])); }
  VALE(misma); VALE(alto > .05f && alto < .25f);
  manda("caida 5"); manda("nota 60 100"); suena(128, 100); manda("motor relleno"); v = suena(100, 10); VALE(std::fabs(v[500]) + std::fabs(v[520]) > 0);   // no se corta en seco
  v = suena(128, 1500); VALE(v.back() == 0 && v[v.size() - 77] == 0);
  manda("nota 69 127"); v = suena(128, 40); VALE(v[4000] != 0); manda("fuera 69"); suena(128, 40);
  // La cola: llena, lo dice; y entre dos hilos no pierde ni desordena
  int caben = 0; while (cola.pon({Que::nota, 0, 0, 0})) caben++; VALE(caben == 1024); while (cola.quita(o)) {}
  std::thread t([] { for (int i = 0; i < 200000;) if (cola.pon({Que::nota, 0, 0, i})) i++; else std::this_thread::yield(); });
  int64_t espero = 0; while (espero < 200000) if (cola.quita(o)) { if (o.cuando != espero) { VALE(!"desorden en la cola"); break; } espero++; }
  t.join();
  std::puts(fallos ? "con fallos" : "todo bien"); return fallos != 0;
}
