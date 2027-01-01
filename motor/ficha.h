// La ficha de un módulo: lo que hay que saber de él para crearlo por su nombre, hablarle y entender lo que cuenta.
#pragma once
#include <stdio.h>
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
  /** Cómo lo espera la ventana. Cada campo se lleva un número del aviso; los ocho octetos, dos: cuatro en cada uno, el primero en lo más bajo */
  enum Clase { NUMERO, SI_NO, HEXA, OCHO };   // HEXA: un texto, con cuatro cifras en hexadecimal
  struct Dato { const char* nombre; Clase clase; constexpr Dato(const char* n = nullptr, Clase c = NUMERO) : nombre(n), clase(c) {} };
  struct Vuelta { const char* tipo; Dato campos[6]; };                             // el aviso número i: su `type` y sus campos
  const char* nombre;   // el de registerProcessor
  const Param* params; int cuantosParams;
  const Vuelta* vueltas; int cuantasVueltas;
  Pieza* (*crear)(Taller&, const Ficha&, int entradas, int salidas, const int* canales, const Campos& opciones);
  /** Del mensaje de JavaScript al que recibe la pieza. Fuera del hilo del sonido. Falso, si no lo conoce: se dirá. */
  bool (*entender)(const Campos&, Mensaje&);
};

/** Un aviso como objeto de JSON, con `quien`: `cual` delante. Lo que no es un número, null, que JSON no tiene otra cosa. Fuera del hilo del sonido. Devuelve su largo */
struct AvisoEnJson {
  char s[640]; int n = 0;
  AvisoEnJson(const char* quien, long long cual, const Ficha::Vuelta& v, const Aviso& a) {
    pon("{\"%s\":%lld,\"type\":\"%s\"", quien, cual, v.tipo);
    for (int i = 0, k = 0; i < 6 && k < 6 && v.campos[i].nombre; i++) {
      const double x = a.x[k++];
      pon(",\"%s\":", v.campos[i].nombre);
      switch (v.campos[i].clase) {
        case Ficha::NUMERO: std::isfinite(x) ? pon("%.17g", x) : pon("null"); break;
        case Ficha::SI_NO: pon(x ? "true" : "false"); break;
        case Ficha::HEXA: pon("\"%04x\"", (unsigned)x); break;
        case Ficha::OCHO: {
          const uint32_t cuatro[2] = {(uint32_t)x, k < 6 ? (uint32_t)a.x[k++] : 0};
          for (int o = 0; o < 8; o++) pon("%c%u", o ? ',' : '[', cuatro[o / 4] >> 8 * (o % 4) & 255);
          pon("]");
        }
      }
    }
    pon("}");
  }
 private:
  void pon(const char* que) { pon("%s", que); }
  template <class... T> void pon(const char* como, T... x) { if (n < (int)sizeof s) n += snprintf(s + n, sizeof s - n, como, x...); }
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
