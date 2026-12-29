// Va por delante de todo al compilar para Linux (compilar.sh, con -include), para que el programa arranque en sistemas anteriores a este.
// Desde glibc 2.38, sscanf, strtol y las de su familia pasan a ser otras (__isoc23_*, que además entienden «0b101»). Aquí se piden las de siempre…
#include <features.h>
#undef __GLIBC_USE_C2X_STRTOL
#undef __GLIBC_USE_C23_STRTOL
#define __GLIBC_USE_C2X_STRTOL 0
#define __GLIBC_USE_C23_STRTOL 0
#include <stdlib.h>
// …y a la biblioteca de C++, que viene ya compilada y pide la nueva, se le da la de siempre.
extern "C" __attribute__((weak)) unsigned long __isoc23_strtoul(const char* s, char** fin, int base) { return strtoul(s, fin, base); }
