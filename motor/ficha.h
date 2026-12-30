// La ficha de un módulo: lo que hay que saber de él para crearlo por su nombre, hablarle y entender lo que cuenta.
#pragma once
#include "piezas.h"

namespace grafo {

/** Lo que en JavaScript es un objeto, aplanado: las opciones de un worklet o un mensaje. `{ch1: {gain: 2}}` es ch1.gain=2 */
struct Campo { const char* clave; double num; const char* texto; const void* datos; int octetos; };   // sí y no, 1 y 0; sin texto, nullptr
struct Campos {
  const Campo* c; int cuantos;
  const Campo* dame(const char* clave) const { for (int i = 0; i < cuantos; i++) if (!strcmp(c[i].clave, clave)) return c + i; return nullptr; }
  double num(const char* clave, double siFalta = 0) const { const Campo* x = dame(clave); return x ? x->num : siFalta; }
  bool es(const char* clave, const char* texto) const { const Campo* x = dame(clave); return x && x->texto && !strcmp(x->texto, texto); }
};

struct Ficha {
  struct Param { const char* nombre; float defecto, min, max; bool porBloque; };   // como en parameterDescriptors, y en su orden
  struct Vuelta { const char* tipo; const char* campos[6]; };                      // el aviso número i: su `type` y qué es cada número
  const char* nombre;   // el de registerProcessor
  const Param* params; int cuantosParams;
  const Vuelta* vueltas; int cuantasVueltas;
  Pieza* (*crear)(Taller&, const Ficha&, int entradas, int salidas, const int* canales, const Campos& opciones);
  /** Del mensaje de JavaScript al que recibe la pieza. Fuera del hilo del sonido. Falso, si no lo conoce: se dirá. */
  bool (*entender)(const Campos&, Mensaje&);
};

/** El `crear` de casi todas: T tiene `bool montar(Taller&, const Campos&)`, que lee las opciones y pide memoria con Taller::para */
template <class T> Pieza* nacer(Taller& g, const Ficha& f, int entradas, int salidas, const int* canales, const Campos& opciones) {
  T* p = modulo<T>(g, entradas, salidas, canales, f.cuantosParams);
  if (!p) return nullptr;
  for (int i = 0; i < f.cuantosParams; i++) p->param[i].empezar(f.params[i].defecto, f.params[i].min, f.params[i].max, f.params[i].porBloque);
  if (p->montar(g, opciones)) return p;
  g.quitar(p);   // a medio montar no se puede calcular
  return nullptr;
}

}  // namespace grafo
