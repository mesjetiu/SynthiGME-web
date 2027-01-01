// El secuenciador: el reloj, el transporte, el contador, las salidas y las palancas de grabar de sequencer.worklet.js. Qué pieza del circuito es cada cosa, allí.
// Lo que cambia: los mandos (Clock Rate, los niveles y las teclas) se suavizan, en vez de ir a escalones; dormido sigue saliendo todo; y un mando
// roto no hace nada. Y se graba lo que hay en la muestra del paso; la web, lo del final de su bloque, hasta 2,7 ms después.
// Lo que le cuenta a la ventana, igual que allí y en el mismo orden. Falta, y da error si se pide, seguir a otro en una sala (N13).
#pragma once
#include "azar.h"
#include "ficha.h"
#include "mates.h"

namespace grafo {

struct Secuenciador : Modulo {
  enum { RITMO, PALANCA, BOTON, DORMIR, AVISA, PARAR, PAPEL, MANDO, MEMORIA, COLOCAR, GRABAR };   // los mensajes
  enum { QUIETA, TIC, CUENTA, OFOF, A_CERO, PRUEBA, GRABADO, POR_DONDE, SOLO_SI_CAMBIA, OTRA_VEZ };   // los avisos, en el orden de la ficha; y los dos últimos, para `contar`
  enum Vista { EL_NUMERO, EL_OFOF, CALL };                      // lo que enseña el visor
  enum Marcha { PARADO, ADELANTE, ATRAS, PROBANDO };            // PROBANDO: Test O/P, hasta Master Reset
  enum Sale { EL_PASO, CERO, A_TOPE };                          // de dónde salen las pistas y las teclas
  enum { RUN_FORWARD, RUN_REVERSE, STOP, RESET, STEP_FORWARD, STEP_REVERSE, MASTER_RESET, TEST_OP, BOTONES };
  enum { RELOJ, E_RESET, E_FORWARD, E_REVERSE, E_STOP, PULSOS };   // las entradas que van por flanco: columnas 51 a 55
  enum { ACE = PULSOS, BDF, KEY, PALANCAS = 7 };                // lo que se graba, columnas 60 a 62; y con qué
  static constexpr int PASOS = 1024, OCTETOS = 8, DE_TANDA = 16, ESPERAN = 2048, PISTAS = 6, MANDOS = 10, SALE_MANDO = 0, SALE_RELOJ = 12, CANALES_ = 13;
  static constexpr double V_UNIDAD = 4, V_PALANCA = 12, SUAVE = 0.015;   // Stop Clock deja la entrada del reloj a 12 V (W1)

  /** Una entrada de pulsos: salta al pasar de `alto`, no vuelve a estar lista hasta bajar de `bajo`, y tras cada cambio no mira en un rato */
  struct Pulso { bool lista = true; int mira = 0; };   // `mira`: desde qué muestra, contando desde el principio del bloque

  /** Una pista o una tecla: lo que le da el paso, en unidades, por lo que da su mando, `va`, que llega a `meta` poco a poco */
  struct Voz { double base = 0, meta = 0, va = 0; };

  double minimo, razon, alto, bajo, arriba, vMando; int rebote;
  double queda[N];                         // lo que le falta a un mando por llegar, tras cada muestra
  double dial = 5, hz = 0, fase = 0;       // el reloj de dentro: alto la primera mitad de cada vuelta. No para nunca; en negativo, espera en bajo
  double tension = 0;                      // lo que da el mando, en unidades, por donde va
  int64_t hasta = -1;                      // la trama por la que va el reloj; −1, sin estrenar
  Pulso pulso[PULSOS];
  bool anda = true;                        // la palanca Run Clock / Stop Clock
  int marcha = PARADO, contador = 0;
  bool desborde = false;                   // «ofof»
  unsigned char memoria[PASOS * OCTETOS] = {};   // por paso: A a F, las teclas en los cuatro bits bajos del séptimo, y uno sin usar
  Voz voz[MANDOS];                         // A a F, y Key 1 a 4
  double tope = 7, justo = 9;              // V, y el nivel con el que sale lo grabado
  int saca = CERO;
  Azar azar; double tiembla, tecla;        // lo que se mueve lo que llega al conversor, a cada lado, y desde dónde es una llave, en V
  int palancas = 0;                        // las que graban, un bit cada una
  unsigned char porGrabar[PASOS] = {};     // con qué palancas ha pasado por cada paso un botón, hasta que empiece el bloque y se sepa qué entra
  bool apuntados = false;
  int vista = EL_NUMERO;
  double tandas[PASOS / DE_TANDA] = {};    // la última vez que la ventana escribió en cada trozo de 16 pasos: si escribe otra, lo grabado antes no le vale
  int contada = -1;                        // la última marcha que se ha contado: ver `foto`
  int luego[ESPERAN], esperan = 0;         // lo que ha pasado tras un paso por grabar: se cuenta en cuanto se graba
  bool sinContar[PASOS] = {}, debe = false;   // los pasos grabados que la ventana no sabe; y si algo no le ha llegado, por no caber
  double turno = 0;                        // la pregunta por contestar: ¿estás quieto?
  bool dormido = false, parado = false;

  bool montar(Taller& g, const Campos& o) {
    if (entradas < 8 || salidas < 1 || sale[0].canales < CANALES_) return false;
    minimo = o.num("clockMinFreq", 0.1); razon = o.num("clockMaxFreq", 50) / minimo;
    alto = o.num("extClockThreshold", 1); bajo = o.num("extClockLowThreshold", 0.5); rebote = (int)floor(o.num("extClockBlankingTime", 0.0005) * g.fs + 0.5);
    arriba = o.num("keyOnVoltage", 5) / V_UNIDAD; vMando = o.num("clockRateKnobVoltage", -12) / 10 / V_UNIDAD;
    const double q = mates::exp(-1 / (SUAVE * g.fs));
    for (int i = 0; i < N; i++) queda[i] = (i ? queda[i - 1] : 1) * q;
    tope = o.num("analogVoltageRange", 7); justo = o.num("outputUnityDial", 9);
    azar.sembrar(o.num("azar")); tiembla = o.num("adcNoise", 0.2) * tope / 255; tecla = o.num("keyThreshold", 0.6);
    for (int n = 0; n < PISTAS; n++) voz[n].meta = 1;
    girar(dial); llegar();
    return true;
  }
  void girar(double v) {
    if (!std::isfinite(v)) return;
    dial = fmin(10, fmax(0, v)); hz = minimo * mates::pow(razon, dial / 10);
  }

  /** El nivel de una pista, de 0 a 10, o los voltios de una tecla, de −5 a 5 */
  void mandar(int n, double v) {
    if (!std::isfinite(v)) return;
    voz[n].meta = n < PISTAS ? fmin(10, fmax(0, v)) / justo : fmin(5, fmax(-5, v));
  }
  /** Los mandos, ya en su sitio */
  void llegar() { tension = vMando * dial; for (Voz& v : voz) v.va = v.meta; }

  static bool entender(const Campos& c, Mensaje& m) {
    const auto es = [&](const char* t) { return c.es("type", t); };
    const auto vale = [&](int que, const char* campo) { m.que = que; m.x[0] = c.num(campo); return true; };
    if (es("setClockRate")) return vale(RITMO, "value");
    if (es("setRunClock")) return vale(PALANCA, "value");
    if (es("setDormant")) return vale(DORMIR, "value");
    if (es("avisaQuieto")) return vale(AVISA, "turno");
    if (es("stop")) { m.que = PARAR; return true; }
    if (es("button")) {
      static const char* const NOMBRES[BOTONES] = {"runForward", "runReverse", "stop", "resetSequence", "stepForward", "stepReverse", "masterReset", "testOP"};
      for (int i = 0; i < BOTONES; i++) if (c.es("value", NOMBRES[i])) { m.que = BOTON; m.x[0] = i; return true; }
      return false;
    }
    if (es("setKnob")) {
      static const char* const NOMBRES[MANDOS] = {"voltageA", "voltageB", "voltageC", "voltageD", "voltageE", "voltageF", "key1", "key2", "key3", "key4"};
      for (int i = 0; i < MANDOS; i++) if (c.es("knob", NOMBRES[i])) { m.que = MANDO; m.x[0] = i; m.x[1] = c.num("value"); return true; }
      return false;
    }
    if (es("setMemoria")) {   // un patch que se abre ya grabado, o un trozo
      const Campo* d = c.dame("datos"); const double paso = c.num("paso");
      if (!d || !d->datos || d->octetos % OCTETOS || !(paso >= 0 && paso <= PASOS) || paso != floor(paso) || paso * OCTETOS + d->octetos > PASOS * OCTETOS) return false;
      m.que = MEMORIA; m.x[0] = paso; m.x[1] = c.num("tanda"); m.datos = d->datos; m.octetos = d->octetos;
      return true;
    }
    if (es("setSwitch")) {
      static const char* const NOMBRES[PALANCAS] = {"abKey1", "b", "cdKey2", "d", "efKey3", "f", "key4"};
      for (int i = 0; i < PALANCAS; i++) if (c.es("switch", NOMBRES[i])) { m.que = GRABAR; m.x[0] = i; m.x[1] = c.num("value"); return true; }
      return false;
    }
    // N13: la sala, donde uno lo lleva y los demás le siguen. Si se pide, no se entiende, y se dice
    if (es("setPapel") && c.es("papel", "solo")) {   // al abrir un patch, o al volver al principio
      m.que = PAPEL;
      if (!c.dame("marcha.paso")) return true;
      const double paso = c.num("marcha.paso"), va = c.num("marcha.transporte"), de = c.num("marcha.salida"), ve = c.num("marcha.vista");
      if (!(paso >= 0 && paso < PASOS && va >= 0 && va <= PROBANDO && de >= 0 && de <= A_TOPE && ve >= 0 && ve <= CALL) || paso != floor(paso) || va != floor(va) || de != floor(de) || ve != floor(ve)) return false;
      m.que = COLOCAR; m.x[0] = paso; m.x[1] = va; m.x[2] = de + 4 * !!c.num("marcha.desborde") + 8 * ve; m.x[3] = c.num("hora");
      return true;
    }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj& r) override {
    alDia(r);   // con el reloj de antes, que esto puede cambiarlo
    switch (m.que) {
      case RITMO: girar(m.x[0]); if (hasta < 0) llegar(); break;
      case MANDO: mandar((int)m.x[0], m.x[1]); if (hasta < 0) llegar(); contar(SOLO_SI_CAMBIA); break;
      case COLOCAR: colocar(m.x, r); contar(OTRA_VEZ); break;
      case PAPEL: contar(OTRA_VEZ); break;
      case MEMORIA: {
        const int de = (int)m.x[0], a = de + m.octetos / OCTETOS;
        memcpy(memoria + de * OCTETOS, m.datos, m.octetos);
        for (int p = de; p < a; p++) { porGrabar[p] = 0; sinContar[p] = false; tandas[p / DE_TANDA] = m.x[1]; }
        if (saca == EL_PASO) sacar(EL_PASO);
        break;
      }
      case GRABAR: { const int bit = 1 << (int)m.x[0]; palancas = m.x[1] ? palancas | bit : palancas & ~bit; break; }
      case PALANCA: anda = m.x[0]; break;
      case BOTON: pulsar((int)m.x[0]); break;
      case DORMIR: dormido = m.x[0]; break;
      case AVISA: turno = m.x[0]; break;
      case PARAR: parado = true; break;
    }
  }

  /** Sigue por donde se le dice. Con hora, el reloj de dentro no vuelve a subir hasta entonces, un segundo como mucho, y no cuenta lo que aún venga por el cable */
  void colocar(const double* x, const Reloj& r) {
    contador = (int)x[0]; marcha = (int)x[1]; desborde = (int)x[2] & 4; vista = (int)x[2] >> 3; sacar((int)x[2] & 3);
    if (!(x[3] > 0)) return;
    fase = -hz * fmax(0, fmin(1, x[3] - r.ahora()));
    pulso[RELOJ].lista = false; pulso[RELOJ].mira = 1024;
  }

  // --- El transporte
  void pulsar(int b) {
    if (marcha == PROBANDO && b != MASTER_RESET) return;
    int que = SOLO_SI_CAMBIA;
    switch (b) {
      case RUN_FORWARD: marcha = ADELANTE; break;
      case RUN_REVERSE: marcha = ATRAS; break;
      case STOP: marcha = PARADO; break;
      case STEP_FORWARD: que = darPaso(1); break;
      case STEP_REVERSE: que = darPaso(-1); break;
      case MASTER_RESET: marcha = PARADO; contador = 0; desborde = false; vista = EL_NUMERO; sacar(CERO); que = A_CERO; break;
      case RESET: contador = 0; desborde = false; vista = EL_NUMERO; sacar(EL_PASO); que = A_CERO; break;
      case TEST_OP: marcha = PROBANDO; vista = CALL; sacar(A_TOPE); que = PRUEBA; break;
    }
    contar(que);
  }
  /** Un paso, en la muestra `i`, o de un botón: se llega, se graba y sale. Sin memoria por delante no se mueve ni graba: «ofof», hasta un Reset o cambiar de sentido. Da lo que hay que contar */
  int darPaso(int sentido, int i = -1) {
    const int va = contador + sentido;
    desborde = va < 0 || va >= PASOS;
    vista = desborde ? EL_OFOF : EL_NUMERO;
    if (desborde) return OFOF;
    contador = va;
    if (palancas && i >= 0) grabar(va, palancas, i);
    else if (palancas) { porGrabar[va] |= palancas; apuntados = true; }
    sacar(EL_PASO);
    return CUENTA;
  }

  // --- Grabar
  /** Lo que hay en una entrada en esa muestra, en V. Sin pin, 0: se borra */
  double entraEn(int k, int i) const { const Entrada& e = entra[k]; return e.unida() && !e.ve->callado[0] ? e.ve->c[0][i] * V_UNIDAD : 0; }
  /** De 0 a 7 V, al más cercano de los 256 escalones. Lo que llega nunca está quieto del todo: una nota que cae en el borde, baila (HB 83) */
  unsigned char convertir(double v) {
    v += (2 * azar.tirar() - 1) * tiembla;
    return !(v > 0) ? 0 : v >= tope ? 255 : (unsigned char)floor(v / tope * 255 + 0.5);   // un NaN, 0
  }
  /** Un conversor para A, C y E, y otro para B, D y F; las cuatro llaves, de la misma entrada */
  void grabar(int paso, int con, int i) {
    static const struct { unsigned char pistas, llave; } GRABA[PALANCAS] = {{3, 1}, {2, 0}, {4, 2}, {8, 0}, {16, 4}, {32, 0}, {0, 8}};   // A y B, B, C, D, E, F
    int pistas = 0, llaves = 0;
    for (int n = 0; n < PALANCAS; n++) if (con >> n & 1) { pistas |= GRABA[n].pistas; llaves |= GRABA[n].llave; }
    unsigned char* o = memoria + paso * OCTETOS; uint64_t antes, ahora; memcpy(&antes, o, OCTETOS); const unsigned char dos[2] = {convertir(entraEn(ACE, i)), convertir(entraEn(BDF, i))};
    for (int n = 0; n < PISTAS; n++) if (pistas >> n & 1) o[n] = dos[n & 1];
    o[PISTAS] = (unsigned char)(entraEn(KEY, i) > tecla ? o[PISTAS] | llaves : o[PISTAS] & ~llaves);
    memcpy(&ahora, o, OCTETOS); if (ahora != antes) sinContar[paso] = true;
  }
  /** Los pasos dados con un botón, con lo que entra al empezar el bloque */
  void grabarApuntados() {
    for (int p = 0; p < PASOS; p++) if (porGrabar[p]) { grabar(p, porGrabar[p], 0); porGrabar[p] = 0; }
    apuntados = false; if (saca == EL_PASO) sacar(EL_PASO);
    for (int i = 0; i < esperan; i++) decir(luego[i]);
    esperan = 0;
  }

  // --- Lo que se le cuenta a la ventana. Lo grabado en un paso, siempre antes que la marcha que dice que está en él: quien lo siga lo tendrá al llegar
  /** Por dónde va, en un número */
  int foto() const { return contador | marcha << 10 | desborde << 12 | saca << 13 | vista << 15; }
  /** Lo que acaba de pasar. Si hay pasos por grabar, no se dice hasta que se sepa qué hay en ellos */
  void contar(int que) {
    const int f = foto() | que << 20;
    if (!apuntados) decir(f);
    else if (esperan < ESPERAN) luego[esperan++] = f;
    else { debe = true; avisos->perder(); }
  }
  /** Un aviso. Desde que uno no cabe no va ninguno, hasta `ponerAlDia` */
  bool di(int que, double a = 0, double b = 0, double c = 0, double d = 0, double e = 0) {
    if (!debe && !avisar(que, a, b, c, d, e)) debe = true;
    return !debe;
  }
  void decir(int f) {
    const int que = f >> 20, p = f & 1023;
    if (que == CUENTA || que == A_CERO) di(que, p, p); else if (que == OFOF || que == PRUEBA) di(que, 1); else if (que == OTRA_VEZ) contada = -1;
    if (sinContar[p]) decirGrabado(p);
    f &= (1 << 20) - 1;
    if (f != contada && di(POR_DONDE, p, f >> 10 & 3, f >> 12 & 1, f >> 13 & 3, f >> 15)) contada = f;
  }
  void decirGrabado(int p) {
    const unsigned char* o = memoria + p * OCTETOS; double cuatro[2];
    for (int k = 0; k < 2; k++, o += 4) cuatro[k] = o[0] | o[1] << 8 | o[2] << 16 | (uint32_t)o[3] << 24;
    if (di(GRABADO, p, cuatro[0], cuatro[1], tandas[p / DE_TANDA])) sinContar[p] = false;
  }
  /** La cola estaba llena: lo grabado no se pierde, y va en cuanto quepa; de lo demás, cómo ha quedado el visor y por dónde va */
  void ponerAlDia() {
    uint32_t caben = avisos->hueco();
    if (caben < 3) return;
    debe = false;
    for (int p = 0; p < PASOS; p++) if (sinContar[p]) { if (caben-- < 3) { debe = true; return; } decirGrabado(p); }
    contada = -1; decir(foto() | (vista == EL_OFOF ? OFOF : vista == CALL ? PRUEBA : CUENTA) << 20);
  }
  /** Lo que se queda en las salidas hasta el próximo cambio */
  void sacar(int que) {
    saca = que;
    const unsigned char* o = memoria + contador * OCTETOS;
    for (int n = 0; n < MANDOS; n++) {
      const bool pista = n < PISTAS, puesta = !pista && o[PISTAS] >> (n - PISTAS) & 1;
      voz[n].base = que == CERO ? 0 : (pista ? (que == A_TOPE ? tope : o[n] / 255.0 * tope) : que == A_TOPE || puesta) / V_UNIDAD;
    }
  }
  void saltar(int k, int i) {
    if (k != RELOJ) { static const int BOTON_DE[PULSOS] = {0, RESET, RUN_FORWARD, RUN_REVERSE, STOP}; pulsar(BOTON_DE[k]); }
    else {
      di(TIC);
      contar(marcha == ADELANTE ? darPaso(1, i) : marcha == ATRAS ? darPaso(-1, i) : SOLO_SI_CAMBIA);
    }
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
    fase = fmod(fase + (r.trama - hasta) * hz / r.fs, 1); llegar(); hasta = r.trama;
  }
  bool nadaQueMirar(const float* const* x) const {
    for (int k = 0; k < PULSOS; k++) {
      if (pulso[k].mira > 0 || pulso[k].lista != (k != RELOJ || anda)) return false;
      if (x[k]) for (int i = 0; i < N; i++) if (x[k][i] != 0) return false;
    }
    return true;
  }
  /** Las pistas y las teclas, de la muestra `de` a la `a`; vienen ya a cero. La marca del final la usa la prueba para ver el contador; no quitarla */
  void pintar(int de, int a) {
    static const int CANAL[MANDOS] = {2, 3, 5, 6, 8, 9, 4, 7, 10, 11};   // las filas 100 a 109 del panel 6: A, B, K1, C, D, K2, E, F, K3, K4
    for (int n = 0; n < MANDOS; n++) {
      Voz& v = voz[n]; float* s = sale[0].c[CANAL[n]];
      if (fabs(v.meta - v.va) < 1e-7) {
        v.va = v.meta; const float x = (float)(v.base * v.va);
        if (x != 0) for (int i = de; i < a; i++) s[i] = x;
      } else {
        const double llega = v.base * v.meta, falta = v.va - v.meta, f = v.base * falta;
        for (int i = de; i < a; i++) s[i] = (float)(llega + f * queda[i - de]);
        v.va = v.meta + falta * queda[a - de - 1];
      }
    }
    /*sonda*/
  }

  void tocar(const Reloj& r) override {
    if (parado) return;
    alDia(r); hasta = r.trama + N;
    if (apuntados) grabarApuntados();
    if (debe) ponerAlDia();
    float *ck = sale[0].c[SALE_RELOJ], *vm = sale[0].c[SALE_MANDO];
    const double paso = hz / r.fs, meta = vMando * dial; const float si = (float)arriba;
    double f = fase;
    for (int i = 0; i < N; i++) { f += paso; if (f >= 1) f -= 1; ck[i] = f >= 0 && f < 0.5 ? si : 0; }
    fase = f;
    if (fabs(meta - tension) < 1e-7) { tension = meta; for (int i = 0; i < N; i++) vm[i] = (float)meta; }
    else {
      const double falta = tension - meta;
      for (int i = 0; i < N; i++) vm[i] = (float)(meta + falta * queda[i]);
      tension = meta + falta * queda[N - 1];
    }

    const float* x[PULSOS]; int cambia[PULSOS];
    for (int k = 0; k < PULSOS; k++) x[k] = entra[k].unida() && !entra[k].ve->callado[0] ? entra[k].ve->c[0] : nullptr;
    if (dormido && turno && !debe && nadaQueMirar(x) && di(QUIETA, turno)) turno = 0;
    if (!anda) x[RELOJ] = nullptr;
    const double quieta = anda ? 0 : V_PALANCA;
    for (int k = 0; k < PULSOS; k++) cambia[k] = buscar(pulso[k], x[k], k ? 0 : quieta);
    for (int de = 0;;) {
      int a = N;
      for (int k = 0; k < PULSOS; k++) if (cambia[k] < a) a = cambia[k];
      if (a > de) pintar(de, a);
      if (a == N) break;
      for (int k = 0; k < PULSOS; k++) if (cambia[k] == a) {   // a la vez, en este orden: el reloj el primero
        if (pulso[k].lista) saltar(k, a);
        pulso[k].lista = !pulso[k].lista; pulso[k].mira = a + 1 + rebote;
        cambia[k] = buscar(pulso[k], x[k], k ? 0 : quieta);
      }
      de = a;
    }
    for (Pulso& p : pulso) p.mira = p.mira > N ? p.mira - N : 0;
  }
};
static const Ficha::Vuelta SECUENCIADOR_VUELTAS[] = {{"quieto", {"turno"}}, {"tick", {}}, {"counter", {"value", {"text", Ficha::HEXA}}}, {"overflow", {{"value", Ficha::SI_NO}}}, {"reset", {"value", {"text", Ficha::HEXA}}},
  {"testMode", {{"value", Ficha::SI_NO}}}, {"grabado", {"paso", {"bytes", Ficha::OCHO}, "tanda"}}, {"marcha", {"paso", "transporte", {"desborde", Ficha::SI_NO}, "salida", "vista"}}};
static const Ficha SECUENCIADOR = {"sequencer", nullptr, 0, SECUENCIADOR_VUELTAS, 8, nacer<Secuenciador>, Secuenciador::entender};

}  // namespace grafo
