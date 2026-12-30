// Una envolvente con su VCA: envelopeShaper.worklet.js, cuenta por cuenta. Qué pieza del circuito es cada cosa, allí.
#pragma once
#include "mates.h"
#include "noiseGenerator.h"   // su Tope: el operacional de salida es el mismo

namespace grafo {

struct Envolvente : Modulo {
  enum { MODO, DELAY, ATTACK, DECAY, SUSTAIN, RELEASE, NIVEL_ENV, NIVEL_SENAL, PUERTA, PREGUNTA, PARAR };
  enum { ACTIVA, QUIETA };
  enum { GATED_FR, FREE_RUN, GATED, TRIGGERED, HOLD };
  static constexpr double V_UNIDAD = 4, LN10 = 2.302585092994046;
  static constexpr int PULSACION_MINIMA = 256, CADA_AVISO = 1024;

  // El circuito, en voltios y segundos: configs/modules/envelopeShaper.config.js
  struct {
    double vcc;
    struct { double alto, bajo; } tope;
    struct { double abre, cierra, pesoAlterna, tauAcoplo, tauCarga, tauDescarga, fondoCerrada, fondoAbierta; } puerta;
    struct { double mando, divisor, pendiente, reposo, vuelta, minimo; } delay;
    struct { double rc, decadasPorVoltio, menosEnAttack, diodo; } tiempos;
    struct { double techo, pico; } chip;
    struct { double ganancia, gananciaAuto, sumaAuto, divisor; } sustain;
    struct { double ganancia, sueltaAuto, reposo; } salida;
    struct { double ganancia, dbPorVoltio, tauControl, ic5, trasElMando, ic6; } vca;
  } c;
  double fs, logBase;

  // Los mandos, en voltios de su cursor, y los niveles; Ya, lo que se aplica (NAN: por estrenar)
  int modo = GATED;
  double vDelay, vAttack = 0, vDecay = 0, vSustain = 0, vRelease = 0;
  double nivelEnv = 0, nivelSenal = 0, nivelEnvYa = NAN, nivelSenalYa = NAN, aNivelEnv, aNivelSenal, aCorto;
  int rapidas = 0;                                        // muestras que quedan de fundido corto
  // El detector de puerta, los biestables y el selector
  double aAcoplo, aCarga, aDescarga, c1 = 0, c2 = 0, integrador, umbralDelay = 0;
  bool externa = false, enDelay = false, q = false, lineaAntes = false, bajoAntes = false, boton = false, nudo = false;
  int botonMinimo = 0;
  // El chip
  struct Fase { double v = NAN, x = 0, e = 1; } fases[3];
  double v = 0, meta = 0, v18 = 0, v19; bool subiendo = false;
  // El VCA
  double k, aControl, control = 0, gDe = NAN, g = 0;
  Ruido::Tope ic5, ic6;
  // De una pasada a otra: la tensión del condensador y la salida de IC3
  double curva[N]; bool abierta[N];
  // El piloto, y dormir
  bool piloto = false, encendidoAlgo = false, parado = false, quieta = false;
  int sinAvisar = 0; double turno = 0;

  // Con un NAN de por medio dan NAN, como en JavaScript, si el que puede serlo va el primero
  static double entre(double x, double min, double max) { return x < min ? min : (x > max ? max : x); }
  static double comoMucho(double x, double max) { return x > max ? max : x; }
  static double comoPoco(double x, double min) { return x < min ? min : x; }
  double paso(double tau) const { return 1 - mates::exp(-1 / (tau * fs)); }

  bool montar(Taller& t, const Campos& o) {
    fs = t.fs; logBase = o.num("logBase");
    const struct { const char* clave; double* donde; } NUMEROS[] = {
      {"vcc", &c.vcc}, {"tope.alto", &c.tope.alto}, {"tope.bajo", &c.tope.bajo},
      {"puerta.abre", &c.puerta.abre}, {"puerta.cierra", &c.puerta.cierra}, {"puerta.pesoAlterna", &c.puerta.pesoAlterna}, {"puerta.tauAcoplo", &c.puerta.tauAcoplo},
      {"puerta.tauCarga", &c.puerta.tauCarga}, {"puerta.tauDescarga", &c.puerta.tauDescarga}, {"puerta.fondoCerrada", &c.puerta.fondoCerrada}, {"puerta.fondoAbierta", &c.puerta.fondoAbierta},
      {"delay.mando", &c.delay.mando}, {"delay.divisor", &c.delay.divisor}, {"delay.pendiente", &c.delay.pendiente}, {"delay.reposo", &c.delay.reposo},
      {"delay.vuelta", &c.delay.vuelta}, {"delay.minimo", &c.delay.minimo},
      {"tiempos.rc", &c.tiempos.rc}, {"tiempos.decadasPorVoltio", &c.tiempos.decadasPorVoltio}, {"tiempos.menosEnAttack", &c.tiempos.menosEnAttack}, {"tiempos.diodo", &c.tiempos.diodo},
      {"chip.techo", &c.chip.techo}, {"chip.pico", &c.chip.pico},
      {"sustain.ganancia", &c.sustain.ganancia}, {"sustain.gananciaAuto", &c.sustain.gananciaAuto}, {"sustain.sumaAuto", &c.sustain.sumaAuto}, {"sustain.divisor", &c.sustain.divisor},
      {"salida.ganancia", &c.salida.ganancia}, {"salida.sueltaAuto", &c.salida.sueltaAuto}, {"salida.reposo", &c.salida.reposo},
      {"vca.ganancia", &c.vca.ganancia}, {"vca.dbPorVoltio", &c.vca.dbPorVoltio}, {"vca.tauControl", &c.vca.tauControl}, {"vca.ic5", &c.vca.ic5},
      {"vca.trasElMando", &c.vca.trasElMando}, {"vca.ic6", &c.vca.ic6}};
    char clave[64] = "circuito.";
    for (const auto& n : NUMEROS) {
      strncpy(clave + 9, n.clave, sizeof clave - 10);
      const Campo* x = o.dame(clave);
      if (!x) return false;   // sin un número del circuito no hay envolvente
      *n.donde = x->num;
    }
    aNivelEnv = paso(o.num("ramps.envelope")); aNivelSenal = paso(o.num("ramps.level")); aCorto = paso(0.0012);
    aAcoplo = paso(c.puerta.tauAcoplo); aCarga = paso(c.puerta.tauCarga); aDescarga = paso(c.puerta.tauDescarga);
    vDelay = -c.vcc; integrador = c.delay.reposo; v19 = c.salida.reposo / c.salida.ganancia;
    k = c.vca.dbPorVoltio * LN10 / 20; aControl = paso(c.vca.tauControl);
    ic5.techo = c.vca.ic5; ic6.techo = c.vca.ic6;
    return true;
  }

  static bool entender(const Campos& c, Mensaje& m) {
    static const struct { const char* tipo; int que; } VALORES[] = {
      {"setMode", MODO}, {"setDelay", DELAY}, {"setAttack", ATTACK}, {"setDecay", DECAY}, {"setSustain", SUSTAIN}, {"setRelease", RELEASE},
      {"setEnvelopeLevel", NIVEL_ENV}, {"setSignalLevel", NIVEL_SENAL}, {"gate", PUERTA}};
    m.x[1] = c.es("deGolpe", "momento") ? 2 : c.num("deGolpe");   // 1, cargando un patch; 2, con el sonido puesto
    for (const auto& v : VALORES) if (c.es("type", v.tipo)) { m.que = v.que; m.x[0] = c.num("value"); return c.dame("value"); }
    if (c.es("type", "avisaQuieto")) { m.que = PREGUNTA; m.x[0] = c.num("turno"); return true; }
    if (c.es("type", "stop")) { m.que = PARAR; return true; }
    return false;
  }

  void mensaje(const Mensaje& m, const Reloj&) override {
    const double x = m.x[0], dial = entre(x, 0, 10) / 10;
    if (m.que == PREGUNTA) { turno = x; return; }
    quieta = false;
    if (m.x[1] == 2) rapidas = (int)floor(0.01 * fs + 0.5); else if (m.x[1]) nivelEnvYa = NAN;
    switch (m.que) {
      case MODO:
        if (x == modo) break;
        modo = (int)x; lineaAntes = bajoAntes = false;
        break;
      case DELAY: vDelay = -c.vcc + c.delay.mando * dial; break;
      case ATTACK: vAttack = c.vcc * dial; break;
      case DECAY: vDecay = c.vcc * dial; break;
      case SUSTAIN: vSustain = c.vcc * dial; break;
      case RELEASE: vRelease = c.vcc * dial; break;
      case NIVEL_ENV: nivelEnv = entre(x, -5, 5) / 5; break;
      case NIVEL_SENAL: nivelSenal = (mates::pow(logBase, dial) - 1) / (logBase - 1); break;
      case PUERTA:
        if (x && !boton) { if (!q) nudo = false; botonMinimo = PULSACION_MINIMA; }
        boton = x;
        break;
      case PARAR: parado = true; break;
    }
  }

  // --- La puerta y el selector

  void detectar(const float* alterna, const float* puerta) {
    const auto& p = c.puerta;
    double c1 = this->c1, c2 = this->c2; bool externa = this->externa;
    const bool rectifica = alterna || c2 > 0;
    for (int i = 0; i < N; i++) {
      if (rectifica) {
        const double x = alterna ? alterna[i] * V_UNIDAD : 0;
        c1 += aAcoplo * (x - c1);
        const double rectificada = c1 - x;
        c2 += rectificada > c2 ? aCarga * (rectificada - c2) : aDescarga * ((externa ? p.fondoAbierta : p.fondoCerrada) - c2);
        if (c2 < 0) c2 = 0;
      }
      externa = (puerta ? puerta[i] * V_UNIDAD : 0) + p.pesoAlterna * c2 > (externa ? p.cierra : p.abre);
      abierta[i] = externa;
    }
    this->c1 = c1; this->c2 = c2;
  }

  bool seCierraSolo() const { return modo <= TRIGGERED && modo != GATED; }
  bool lineaCon(bool enReposo) const { return modo == FREE_RUN ? enReposo : (modo == GATED_FR ? enReposo && externa : externa); }
  void logica() {
    const bool linea = lineaCon(v <= v19);
    if (linea && !lineaAntes && integrador > umbralDelay) enDelay = true;
    lineaAntes = linea;
    if (modo == GATED && !linea) q = false;
    const bool bajo = seCierraSolo() && v <= v18;
    if (bajo && !bajoAntes) q = false;
    bajoAntes = bajo;
    const bool nudo = q || boton || botonMinimo > 0;
    if (nudo && !this->nudo) subiendo = true;
    if (!nudo) subiendo = false;
    this->nudo = nudo;
    if (nudo) encendidoAlgo = true;
  }

  // --- Las tensiones de control

  const Fase& ritmo(int fase, double v) {
    Fase& f = fases[fase];
    if (v == f.v) return f;
    f.v = v;
    const double control = entre(v, -c.tiempos.diodo, c.tope.bajo);
    f.x = mates::exp(-LN10 * c.tiempos.decadasPorVoltio * control) / (c.tiempos.rc * fs);
    f.e = mates::exp(-f.x);
    return f;
  }
  void ponerSustain(double cv) {
    const auto& s = c.sustain; const bool automatico = seCierraSolo();
    const double pide = (automatico ? s.gananciaAuto : s.ganancia) * (vSustain - cv) + (automatico ? s.sumaAuto : 0);
    const double ic11 = entre(pide, -c.tiempos.diodo, c.tope.alto);
    meta = entre(ic11 * s.divisor, 0, c.chip.pico);
    const double suelta = ic11 * c.salida.sueltaAuto;
    v18 = suelta < c.tope.alto ? suelta / c.salida.ganancia : INFINITY;
  }
  void ponerDelay(double cv) {
    const double ic4 = entre(-(vDelay + cv), -c.tope.bajo, c.tope.alto);
    umbralDelay = comoMucho(ic4 * c.delay.divisor, c.delay.reposo - c.delay.pendiente * c.delay.minimo);
  }

  // --- La curva

  /** Una muestra. Lo que pasa a mitad de ella se hace en su sitio */
  void avanzar(double cvAttack, double cvDecay, double cvRelease) {
    const auto& d = c.delay;
    double resta = 1;
    for (int vueltas = 0; resta > 0 && vueltas < 8; vueltas++) {
      const bool nudo = this->nudo, subiendo = this->subiendo; const double v = this->v;
      if (!enDelay && !nudo && v == 0) break;
      const int fase = subiendo ? 0 : (nudo ? 1 : 2);
      const double meta = subiendo ? c.chip.techo : (nudo ? this->meta : 0);
      const Fase& f = ritmo(fase, fase == 0 ? vAttack - c.tiempos.menosEnAttack + cvAttack : (fase == 1 ? vDecay + cvDecay : vRelease + cvRelease));
      double nueva = meta + (v - meta) * (resta == 1 ? f.e : mates::exp(-f.x * resta));

      double dura = resta, umbral = 0;
      enum { NADA, LLEGA, ACABA_DELAY } hasta = NADA;
      if (subiendo) { if (nueva >= c.chip.pico) umbral = c.chip.pico; }
      else if (nueva < v) {
        if (v > v18 && nueva <= v18 && q) umbral = v18;
        else if (v > v19 && nueva <= v19) umbral = v19;
      }
      if (umbral > 0) { dura = entre(mates::log((v - meta) / (umbral - meta)) / f.x, 0, resta); hasta = LLEGA; }
      if (enDelay) {
        const double baja = d.pendiente / fs, falta = comoPoco((integrador - umbralDelay) / baja, 0);
        if (falta <= dura) { dura = falta; hasta = ACABA_DELAY; }
        integrador -= baja * dura;
      }
      if (hasta == LLEGA) nueva = umbral;
      else if (hasta == ACABA_DELAY) nueva = meta + (v - meta) * mates::exp(-f.x * dura);
      this->v = nueva < 1e-9 && !nudo ? 0 : nueva;
      resta -= dura;
      if (hasta == NADA) break;
      if (hasta == ACABA_DELAY) { enDelay = false; q = lineaAntes; }
      else if (subiendo) this->subiendo = false;
      logica();
    }
    if (!enDelay && integrador < d.reposo) integrador = comoMucho(integrador + d.vuelta / fs, d.reposo);
  }

  /** Lo que llega por las tomas de control; nullptr, si nada */
  struct Tomas { const float *delay, *attack, *decay, *sustain, *release; };

  /** Una muestra entera, mirándolo todo */
  void muestra(int i, bool hayDetector, const Tomas& cv) {
    if (hayDetector) externa = abierta[i];
    if (cv.delay) ponerDelay(cv.delay[i] * V_UNIDAD);
    if (cv.sustain) ponerSustain(cv.sustain[i] * V_UNIDAD);
    logica();
    if (botonMinimo > 0) botonMinimo--;
    avanzar(cv.attack ? cv.attack[i] * V_UNIDAD : 0, cv.decay ? cv.decay[i] * V_UNIDAD : 0, cv.release ? cv.release[i] * V_UNIDAD : 0);
    curva[i] = v;
  }

  /** Las muestras seguidas, desde la `i`, en que no cambia ningún biestable: una sola exponencial. Da la primera que hay que mirar entera */
  int tramo(int i, bool hayDetector, const Tomas& tomas) {
    const bool nudo = this->nudo, subiendo = this->subiendo;
    if (enDelay || botonMinimo > 0 || nudo != (q || boton) || !(integrador >= c.delay.reposo)) return i;
    double v = this->v, v18 = this->v18;
    const bool enReposo = v <= v19, bajo = v <= v18, linea = lineaCon(enReposo);
    if (linea != lineaAntes || (modo == GATED && !linea && q)) return i;
    if ((seCierraSolo() && bajo) != bajoAntes) return i;

    const int fase = subiendo ? 0 : (nudo ? 1 : 2);
    double meta = subiendo ? c.chip.techo : (nudo ? this->meta : 0);
    const double mando = subiendo ? vAttack - c.tiempos.menosEnAttack : (nudo ? vDecay : vRelease), techo = subiendo ? c.chip.pico : INFINITY;
    const float* cv = subiendo ? tomas.attack : (nudo ? tomas.decay : tomas.release);
    const float* sustain = tomas.sustain;
    const Fase& f = ritmo(fase, mando);
    for (; i < N; i++) {
      if (hayDetector && abierta[i] != externa) break;
      if (sustain && (!i || sustain[i] != sustain[i - 1])) {
        ponerSustain(sustain[i] * V_UNIDAD);
        v18 = this->v18;
        if ((v <= v18) != bajo) break;
        if (fase == 1) meta = this->meta;
      }
      if (nudo || v != 0) {
        if (cv) ritmo(fase, mando + cv[i] * V_UNIDAD);
        const double nueva = meta + (v - meta) * f.e;
        if (nueva >= techo || (nueva <= v19) != enReposo || (nueva <= v18) != bajo) break;
        v = nueva < 1e-9 && !nudo ? 0 : nueva;
      }
      curva[i] = v;
      if (nudo) encendidoAlgo = true;
    }
    this->v = v;
    return i;
  }

  // --- El VCA

  void amplificar(float* env, const float* senal, float* sale) {
    double aEnv = aNivelEnv, aSenal = aNivelSenal;
    if (rapidas > 0) { rapidas -= N; aEnv = comoPoco(aEnv, aCorto); aSenal = comoPoco(aSenal, aCorto); }
    const double alto = c.tope.alto;
    double nivelEnvYa = this->nivelEnvYa, nivelSenalYa = this->nivelSenalYa, control = this->control;
    for (int i = 0; i < N; i++) {
      const double e = comoMucho(curva[i] * c.salida.ganancia, alto);
      nivelEnvYa += aEnv * (nivelEnv - nivelEnvYa);
      env[i] = (float)(e * nivelEnvYa / V_UNIDAD);
      nivelSenalYa += aSenal * (nivelSenal - nivelSenalYa);
      control += aControl * (e - control);
      if (fabs(control - e) < 1e-6) control = e;
      if (!senal) continue;
      if (control != gDe) { gDe = control; g = c.vca.ganancia * mates::exp(k * (control - alto)); }
      const double v5 = ic5.pasar(senal[i] * V_UNIDAD * g);
      sale[i] = (float)(ic6.pasar(v5 * nivelSenalYa * c.vca.trasElMando) / V_UNIDAD);
    }
    this->nivelEnvYa = nivelEnvYa; this->nivelSenalYa = nivelSenalYa; this->control = control;
  }
  static void sanear(Ruido::Tope& t) { if (!isfinite(t.crudo) || !isfinite(t.sale)) t.crudo = t.sale = 0; }

  /** Lo que llega por una entrada; nullptr si es silencio */
  const float* conAlgo(int i) const {
    if (!entra[i].unida()) return nullptr;
    const float* x = entra[i].ve->c[0];
    for (int j = 0; j < N; j++) if (x[j] != 0) return x;
    return nullptr;
  }

  void tocar(const Reloj&) override {
    if (parado) return;
    const float *senal = conAlgo(0), *alterna = conAlgo(1), *puerta = conAlgo(2);
    const Tomas cv = {conAlgo(3), conAlgo(4), conAlgo(5), conAlgo(6), conAlgo(7)};
    const bool suelta = !(senal || alterna || puerta || cv.delay || cv.attack || cv.decay || cv.sustain || cv.release);
    if (suelta && quieta) {
      avisarPiloto();
      if (turno && !piloto && !encendidoAlgo) { avisar(QUIETA, turno); turno = 0; }
      return;
    }
    if (isnan(nivelEnvYa)) { nivelEnvYa = nivelEnv; nivelSenalYa = nivelSenal; }
    if (!isfinite(c1 + c2) || !(alterna || c2 > 0)) c1 = c2 = 0;
    ponerDelay(0); ponerSustain(0);
    const bool hayDetector = alterna || puerta || externa || c2 > 0;
    if (hayDetector) detectar(alterna, puerta);
    for (int i = 0; i < N; i++) { i = tramo(i, hayDetector, cv); if (i < N) muestra(i, hayDetector, cv); }
    amplificar(sale[0].c[0], senal, sale[1].c[0]);

    // Un NAN que llegue por la matriz no se queda dentro
    if (!isfinite(v)) v = 0;
    if (!isfinite(integrador)) integrador = c.delay.reposo;
    if (!isfinite(control)) control = 0;
    sanear(ic5); sanear(ic6);
    quieta = suelta && enCalma();
    avisarPiloto();
  }

  bool enCalma() const {
    return v == 0 && control == 0 && c2 == 0 && !externa && !nudo && !enDelay && integrador >= c.delay.reposo
      && fabs(nivelEnvYa - nivelEnv) < 1e-6 && fabs(nivelSenalYa - nivelSenal) < 1e-6;
  }
  void avisarPiloto() {
    if ((sinAvisar += N) < CADA_AVISO) return;
    sinAvisar = 0;
    const bool encendido = nudo || encendidoAlgo;
    encendidoAlgo = false;
    if (encendido != piloto) { piloto = encendido; avisar(ACTIVA, encendido); }
  }
};
static const Ficha::Vuelta ENVOLVENTE_VUELTAS[] = {{"active", {"value"}}, {"quieto", {"turno"}}};
static const Ficha ENVOLVENTE = {"envelope-shaper", nullptr, 0, ENVOLVENTE_VUELTAS, 2, nacer<Envolvente>, Envolvente::entender};

}  // namespace grafo
