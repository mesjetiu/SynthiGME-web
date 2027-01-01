// La carga de la prueba de Android: un oscilador con sus cuatro ondas, metido en un filtro, y a la salida, flojo. Un módulo y otro de los que más gastan.
// Son órdenes como las de una grabación, así que las entiende el lector y pasan por lo mismo que las demás.
#pragma once
#include <stdio.h>

namespace n22a {

/** La orden `i` del añadido número `k`; falso, si ya no hay más. Los números de las piezas, lejos de los de una grabación */
static inline bool lineaDeCarga(int k, int i, char* s, size_t caben) {
  const int o = 90000000 + 4 * k, g = o + 1, f = o + 2, x = o + 3; const double hz = 82.5 * (1 + k % 16) + k;   // distintas: que no salga una cuenta repetida
  switch (i) {
    case 0: snprintf(s, caben, "n %d worklet synth-oscillator 1 2 1,1 mode=\"multi\" frequency=%g", o, hz); break;
    case 1: snprintf(s, caben, "p %d.frequency %g", o, hz); break;
    case 2: snprintf(s, caben, "p %d.sineLevel 0.3", o); break;
    case 3: snprintf(s, caben, "p %d.sawLevel 0.3", o); break;
    case 4: snprintf(s, caben, "p %d.triLevel 0.3", o); break;
    case 5: snprintf(s, caben, "p %d.pulseLevel 0.3", o); break;
    case 6: snprintf(s, caben, "n %d GainNode", g); break;
    case 7: snprintf(s, caben, "+ %d 0 %d 0", o, g); break;
    case 8: snprintf(s, caben, "+ %d 1 %d 0", o, g); break;
    case 9: snprintf(s, caben, "n %d worklet synthi-filter 1 1 1 circuito.tope.alto=10.5 circuito.tope.bajo=11.4 circuito.mandoDeFrecuencia=24 circuito.frecuencia.voltiosPorOctava=1 circuito.frecuencia.poloUnidad=6484.0902741142545 circuito.frecuencia.gananciaEnCero=0.9 circuito.frecuencia.gananciaMaxima=3 circuito.frecuencia.codo=6 circuito.resonancia.mando=12 circuito.resonancia.divisor=0.06593406593406594 circuito.resonancia.pendiente=16.666666666666668 circuito.resonancia.codo=0.00015 circuito.resonancia.resistencia=90909.09090909091 circuito.chip.celda=4.427272727272727 circuito.chip.etapa=4.5 circuito.chip.ruido=0.0004 circuito.salida.tauChip=0.08452012383900928 circuito.salida.tauNivel=0.03854 circuito.salida.ganancia=4.3 mode=\"highpass\" resistenciaDeResponse=180000 entradaDeEtapa=1 oscila=2.414213562373095 realimentacionCritica=3.31370849898476 reposo=3.816454386494797", f); break;
    case 10: snprintf(s, caben, "p %d.cutoffControl %g", f, (k % 5) - 1.0); break;
    case 11: snprintf(s, caben, "p %d.response 5", f); break;
    case 12: snprintf(s, caben, "p %d.level 0.4", f); break;
    case 13: snprintf(s, caben, "+ %d 0 %d 0", g, f); break;
    case 14: snprintf(s, caben, "n %d GainNode", x); break;
    case 15: snprintf(s, caben, "p %d.gain 0.01", x); break;
    case 16: snprintf(s, caben, "+ %d 0 %d 0", f, x); break;
    case 17: snprintf(s, caben, "+ %d 0 0 0", x); break;
    default: return false;
  }
  return true;
}

}  // namespace n22a
