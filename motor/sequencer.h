// El secuenciador, primera parte: el reloj, el transporte y el contador de sequencer.worklet.js. Qué pieza del circuito es cada cosa, allí.
// Lo que cambia: la tensión de Clock Rate se suaviza como los demás mandos, en vez de ir a escalones; dormido sigue saliendo todo; y un mando
// roto no para el reloj. Falta, y da error si se pide: Test O/P y las salidas de las pistas (N12b); las palancas de grabar, la memoria, seguir a otro
// en una sala y los avisos del visor (N13).
#pragma once
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Secuenciador : Modulo {
  enum { RITMO, PALANCA, BOTON, DORMIR, AVISA, PARAR, NADA };   // los mensajes
  enum { QUIETA };                                              // los avisos
  enum Marcha { PARADO, ADELANTE, ATRAS };
  enum { RUN_FORWARD, RUN_REVERSE, STOP, RESET, STEP_FORWARD, STEP_REVERSE, MASTER_RESET, BOTONES };
  enum { RELOJ, E_RESET, E_FORWARD, E_REVERSE, E_STOP, PULSOS };   // las entradas que van por flanco: columnas 51 a 55. La 5, la 6 y la 7, lo que se graba (N13)
  static constexpr int PASOS = 1024, SALE_MANDO = 0, SALE_RELOJ = 12, CANALES_ = 13;
  static constexpr double V_UNIDAD = 4, V_PALANCA = 12, SUAVE = 0.015;   // Stop Clock deja la entrada del reloj a 12 V (W1)

  /** Una entrada de pulsos: salta al pasar de `alto`, no vuelve a estar lista hasta bajar de `bajo`, y tras cada cambio no mira en un rato */
  struct Pulso { bool lista = true; int mira = 0; };   // `mira`: desde qué muestra, contando desde el principio del bloque

  double minimo, razon, alto, bajo, arriba, vMando, suave; int rebote;
  double dial = 5, hz = 0, fase = 0;       // el reloj de dentro: alto la primera mitad de cada vuelta. No para nunca
  double tension = 0;                      // lo que da el mando, en unidades, por donde va
  int64_t hasta = -1;                      // la trama por la que va el reloj; −1, sin estrenar
  Pulso pulso[PULSOS];
  bool anda = true;                        // la palanca Run Clock / Stop Clock
  int marcha = PARADO, contador = 0;
  bool desborde = false;                   // «ofof»
  double turno = 0;                        // la pregunta por contestar: ¿estás quieto?
  bool dormido = false, parado = false;

  bool montar(Taller& g, const Campos& o) {
    if (entradas < 8 || salidas < 1 || sale[0].canales < CANALES_) return false;
    minimo = o.num("clockMinFreq", 0.1); razon = o.num("clockMaxFreq", 50) / minimo;
    alto = o.num("extClockThreshold", 1); bajo = o.num("extClockLowThreshold", 0.5); rebote = (int)floor(o.num("extClockBlankingTime", 0.0005) * g.fs + 0.5);
    arriba = o.num("keyOnVoltage", 5) / V_UNIDAD; vMando = o.num("clockRateKnobVoltage", -12) / 10 / V_UNIDAD;
    suave = 1 - mates::exp(-1 / (SUAVE * g.fs));
    girar(dial); tension = vMando * dial;
    return true;
  }
  void girar(double v) {
    if (!std::isfinite(v)) return;
    dial = fmin(10, fmax(0, v)); hz = minimo * mates::pow(razon, dial / 10);
  }

  static bool entender(const Campos& c, Mensaje& m) {
    const auto es = [&](const char* t) { return c.es("type", t); };
    const auto vale = [&](int que, const char* campo) { m.que = que; m.x[0] = c.num(campo); return true; };
    if (es("setClockRate")) return vale(RITMO, "value");
    if (es("setRunClock")) return vale(PALANCA, "value");
    if (es("setDormant")) return vale(DORMIR, "value");
    if (es("avisaQuieto")) return vale(AVISA, "turno");
    if (es("stop")) { m.que = PARAR; return true; }
    if (es("button")) {   // testOP, con las salidas (N12b)
      static const char* const NOMBRES[BOTONES] = {"runForward", "runReverse", "stop", "resetSequence", "stepForward", "stepReverse", "masterReset"};
      for (int i = 0; i < BOTONES; i++) if (c.es("value", NOMBRES[i])) { m.que = BOTON; m.x[0] = i; return true; }
      return false;
    }
    // Lo que manda la ventana al abrir, que con la memoria vacía no cambia nada. Si pide más, no se entiende, y se dice
    m.que = NADA;
    if (es("setKnob")) return true;                    // N12b: sin nada grabado, las salidas son 0 con cualquier mando
    if (es("setSwitch")) return !c.num("value");       // N13: grabar
    // N13: la sala. Lo que llega al abrir, un aparato solo y la marcha por estrenar, es como nace
    if (es("setPapel")) return c.es("papel", "solo") && !c.num("marcha.paso") && !c.num("marcha.transporte") && !c.num("marcha.desborde");
    if (es("setMemoria")) {                            // N13: lo grabado
      const Campo* d = c.dame("datos");
      if (!d || !d->datos) return false;
      for (int i = 0; i < d->octetos; i++) if (((const unsigned char*)d->datos)[i]) return false;
      return true;
    }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj& r) override {
    alDia(r);   // con el reloj de antes, que esto puede cambiarlo
    switch (m.que) {
      case RITMO: girar(m.x[0]); if (hasta < 0) tension = vMando * dial; break;
      case PALANCA: anda = m.x[0]; break;
      case BOTON: pulsar((int)m.x[0]); break;
      case DORMIR: dormido = m.x[0]; break;
      case AVISA: turno = m.x[0]; break;
      case PARAR: parado = true; break;
    }
  }

  // --- El transporte
  void pulsar(int b) {
    switch (b) {
      case RUN_FORWARD: marcha = ADELANTE; break;
      case RUN_REVERSE: marcha = ATRAS; break;
      case STOP: marcha = PARADO; break;
      case STEP_FORWARD: darPaso(1); break;
      case STEP_REVERSE: darPaso(-1); break;
      case MASTER_RESET: marcha = PARADO; [[fallthrough]];   // y las salidas, a cero (N12b)
      case RESET: contador = 0; desborde = false; break;     // y las salidas, lo que haya en el 0 (N12b)
    }
  }
  /** Un paso. Sin memoria por delante no se mueve: «ofof», hasta un Reset o cambiar de sentido */
  void darPaso(int sentido) {
    const int va = contador + sentido;
    desborde = va < 0 || va >= PASOS;
    if (!desborde) contador = va;   // y aquí se graba (N13) y se saca lo que queda en él (N12b)
  }
  void saltar(int k) {
    if (k != RELOJ) { static const int BOTON_DE[PULSOS] = {0, RESET, RUN_FORWARD, RUN_REVERSE, STOP}; pulsar(BOTON_DE[k]); }
    else if (marcha) darPaso(marcha == ADELANTE ? 1 : -1);
  }

  /** La primera muestra en que la entrada cambia, o N. Sin pin, `x` es nullptr y vale siempre `quieta` voltios. Un NaN no es ni alto ni bajo */
  int buscar(const Pulso& p, const float* x, double quieta) const {
    int i = p.mira;
    if (!x) return i < N && (p.lista ? quieta >= alto : quieta < bajo) ? i : N;
    if (p.lista) { while (i < N && !(x[i] * V_UNIDAD >= alto)) i++; }
    else while (i < N && !(x[i] * V_UNIDAD < bajo)) i++;
    return i < N ? i : N;
  }
  /** Lo que haya pasado sin que se le calcule, el reloj lo ha seguido andando */
  void alDia(const Reloj& r) {
    if (hasta < 0 || r.trama <= hasta) return;
    fase = fmod(fase + (r.trama - hasta) * hz / r.fs, 1); tension = vMando * dial; hasta = r.trama;
  }
  bool nadaQueMirar(const float* const* x) const {
    for (int k = 0; k < PULSOS; k++) {
      if (pulso[k].mira > 0 || pulso[k].lista != (k != RELOJ || anda)) return false;
      if (x[k]) for (int i = 0; i < N; i++) if (x[k][i] != 0) return false;
    }
    return true;
  }
  /** Las doce salidas que dependen del paso, de la muestra `de` a la `a`: N12b. Lo de dentro lo usa la prueba para ver el contador; no quitarlo */
  void pintar(int de, int a) { (void)de; (void)a; /*sonda*/ }

  void tocar(const Reloj& r) override {
    if (parado) return;
    alDia(r); hasta = r.trama + N;
    float *ck = sale[0].c[SALE_RELOJ], *vm = sale[0].c[SALE_MANDO];
    const double paso = hz / r.fs, meta = vMando * dial; const float si = (float)arriba;
    double f = fase;
    for (int i = 0; i < N; i++) { f += paso; if (f >= 1) f -= 1; ck[i] = f < 0.5 ? si : 0; }
    fase = f;
    if (fabs(meta - tension) < 1e-7) { tension = meta; for (int i = 0; i < N; i++) vm[i] = (float)meta; }
    else for (int i = 0; i < N; i++) { tension += (meta - tension) * suave; vm[i] = (float)tension; }

    const float* x[PULSOS]; int cambia[PULSOS];
    for (int k = 0; k < PULSOS; k++) x[k] = entra[k].unida() && !entra[k].ve->callado[0] ? entra[k].ve->c[0] : nullptr;
    if (dormido && turno && nadaQueMirar(x)) { avisar(QUIETA, turno); turno = 0; }
    if (!anda) x[RELOJ] = nullptr;
    const double quieta = anda ? 0 : V_PALANCA;
    for (int k = 0; k < PULSOS; k++) cambia[k] = buscar(pulso[k], x[k], k ? 0 : quieta);
    for (int de = 0;;) {
      int a = N;
      for (int k = 0; k < PULSOS; k++) if (cambia[k] < a) a = cambia[k];
      if (a > de) pintar(de, a);
      if (a == N) break;
      for (int k = 0; k < PULSOS; k++) if (cambia[k] == a) {   // a la vez, en este orden: el reloj el primero
        if (pulso[k].lista) saltar(k);
        pulso[k].lista = !pulso[k].lista; pulso[k].mira = a + 1 + rebote;
        cambia[k] = buscar(pulso[k], x[k], k ? 0 : quieta);
      }
      de = a;
    }
    for (Pulso& p : pulso) p.mira = p.mira > N ? p.mira - N : 0;
  }
};
static const Ficha::Vuelta SECUENCIADOR_VUELTAS[] = {{"quieto", {"turno"}}};
static const Ficha SECUENCIADOR = {"sequencer", nullptr, 0, SECUENCIADOR_VUELTAS, 1, nacer<Secuenciador>, Secuenciador::entender};

}  // namespace grafo
