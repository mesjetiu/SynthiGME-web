// Lo que comparten el filtro y el oscilador: la memoria, el azar y la tangente hiperbólica de una tabla.
// Vale para WebAssembly y para nativo. Las cuentas son las de los worklets, en su mismo orden y en doble precisión.
#pragma once
#include <math.h>
#include <stdint.h>

#ifdef __wasm__
#define SALE extern "C" __attribute__((visibility("default")))
#else
#define SALE extern "C"
#endif

constexpr int MUESTRAS = 128;

// Una reserva que solo crece: en el hilo del sonido no se pide memoria, se reparte al montar
alignas(16) static char reserva[4 << 20];
static uint32_t usado = 0;
SALE void* reservar(uint32_t octetos) {
  uint32_t desde = usado;
  usado += (octetos + 15) & ~15u;
  return usado <= sizeof reserva ? reserva + desde : nullptr;
}

// El de Math.random en V8 (xorshift128+), con el estado en el módulo
static uint64_t azar0 = 0x9E3779B97F4A7C15ull, azar1 = 0xD1B54A32D192ED03ull;
SALE void sembrar(double a, double b) {
  azar0 = (uint64_t)(a * 9007199254740992.0) * 2654435769ull + 1;
  azar1 = (uint64_t)(b * 9007199254740992.0) * 3266489917ull + 1;
}
static inline double tirar(uint64_t& s0, uint64_t& s1) {
  uint64_t x = s0, y = s1;
  s0 = y;
  x ^= x << 23; x ^= x >> 17; x ^= y; x ^= y >> 26;
  s1 = x;
  return (double)(x >> 11) * (1.0 / 9007199254740992.0);
}
/** Para que en las comparaciones el worklet tire los mismos dados: ocupa el sitio de Math.random. */
SALE double azar() { return tirar(azar0, azar1); }

constexpr int TANH_PUNTOS = 64, TANH_HASTA = 10;
static double TANH[TANH_PUNTOS * TANH_HASTA + 4];
SALE void tablas() {
  for (int i = 0; i < TANH_PUNTOS * TANH_HASTA + 4; i++) TANH[i] = ::tanh((i - 1) / (double)TANH_PUNTOS);
}
static inline double tanhDeTabla(double x) {
  const double a = x < 0 ? -x : x;
  if (!(a < TANH_HASTA)) return x > 0 ? 1 : (x < 0 ? -1 : x);
  const double p = a * TANH_PUNTOS + 1;
  const int k = (int)p;
  const double t = p - k, u = t - 1, v = t - 2;
  const double y = u * v * ((t + 1) * TANH[k] / 2 - t * TANH[k - 1] / 6) + t * (t + 1) * (u * TANH[k + 2] / 6 - v * TANH[k + 1] / 2);
  return x < 0 ? -y : y;
}

// Math.max y Math.min: con un NaN, NaN
static inline double mayor(double a, double b) { return a != a || a > b ? a : b; }
static inline double menor(double a, double b) { return a != a || a < b ? a : b; }
static inline double entre(double x, double min, double max) { return x < min ? min : (x > max ? max : x); }
