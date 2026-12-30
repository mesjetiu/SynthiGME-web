// El azar de un módulo: ocupa el sitio de Math.random. Cada uno lleva el suyo, y con la misma semilla da siempre los mismos números.
#pragma once
#include <stdint.h>

namespace grafo {

/** mulberry32, igual que `azar` en tests/motor/modulo.comparar.mjs: de ahí que el worklet y el módulo tiren los mismos dados */
struct Azar {
  uint32_t s = 0;
  /** En `montar`: `azar.sembrar(o.num("azar"))`. Quien cree el módulo le da la semilla en esa opción, distinta a cada uno. */
  void sembrar(double semilla) { s = (uint32_t)(int64_t)semilla; }
  double tirar() {
    uint32_t t = s += 0x6D2B79F5u;
    t = (t ^ (t >> 15)) * (t | 1);
    t ^= t + (t ^ (t >> 7)) * (t | 61);
    return (t ^ (t >> 14)) / 4294967296.0;
  }
};

}  // namespace grafo
