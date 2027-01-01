// La ficha de un módulo: lo que hay que saber de él para crearlo por su nombre, hablarle y entender lo que cuenta.
#pragma once
#include <stdio.h>
#include <stdlib.h>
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
  /** Si enseña hojas (Hojas, en grafo.h): su `type`, y cómo se llaman sus números simples y sus enteros */
  struct Hoja { const char* tipo = nullptr; const char* simples = nullptr; const char* enteros = nullptr; } hoja = {};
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

/** Una hoja como objeto de JSON. Cada montón de números, en base 64, como viajan de ida: {"vertices":{"f32":"…"}}; en la ventana lo deshace contexto.js */
struct HojaEnJson {
  char* s;
  HojaEnJson(const char* quien, long long cual, const Ficha::Hoja& f, const Hojas::Hoja& h) {
    const int a = h.cuantosSimples * 4, b = h.cuantosEnteros * 4;
    if (!(s = (char*)malloc(256 + (size_t)(a + 2) / 3 * 4 + (size_t)(b + 2) / 3 * 4))) return;
    int n = snprintf(s, 256, "{\"%s\":%lld,\"type\":\"%s\"", quien, cual, f.tipo);
    if (f.simples) n = monton(n, f.simples, "f32", h.simples, a);
    if (f.enteros) n = monton(n, f.enteros, "i32", h.enteros, b);
    memcpy(s + n, "}", 2);
  }
  ~HojaEnJson() { free(s); }
  HojaEnJson(const HojaEnJson&) = delete;
  HojaEnJson& operator=(const HojaEnJson&) = delete;
 private:
  int monton(int n, const char* nombre, const char* clase, const void* datos, int octetos) {
    static const char L[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const auto* d = (const uint8_t*)datos;
    n += sprintf(s + n, ",\"%s\":{\"%s\":\"", nombre, clase);
    for (int i = 0; i < octetos; i += 3) {
      const int quedan = octetos - i; const uint32_t v = d[i] << 16 | (quedan > 1 ? d[i + 1] << 8 : 0) | (quedan > 2 ? d[i + 2] : 0);
      s[n++] = L[v >> 18]; s[n++] = L[v >> 12 & 63]; s[n++] = quedan > 1 ? L[v >> 6 & 63] : '='; s[n++] = quedan > 2 ? L[v & 63] : '=';
    }
    memcpy(s + n, "\"}", 3);
    return n + 2;
  }
};
/** Lo que trae un aviso sacado de la cola, en JSON: `linea(texto)` una vez, o una por hoja que esperara. En el hilo del taller, con la pieza aún viva */
template <class F> void decirAviso(const char* quien, long long cual, const Ficha& f, Pieza* p, const Aviso& a, F&& linea) {
  if (a.que != Aviso::HOJAS) { linea((const char*)AvisoEnJson(quien, cual, f.vueltas[a.que], a).s); return; }
  while (const Hojas::Hoja* h = p->hojas->tomar()) if (const HojaEnJson j(quien, cual, f.hoja, *h); j.s) linea((const char*)j.s);
}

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
