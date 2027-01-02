// Un disco malo, para el programa de verdad (LD_PRELOAD): lo que se escriba en un .wav espera mientras exista el fichero FRENO, y pasados LLENO octetos ya no cabe
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
ssize_t write(int f, const void* d, size_t n) {
  static ssize_t (*de)(int, const void*, size_t); static long van; if (!de) de = dlsym(RTLD_NEXT, "write");
  char a[64], r[4096]; snprintf(a, sizeof a, "/proc/self/fd/%d", f); const ssize_t k = readlink(a, r, sizeof r - 1);
  if (k > 4 && !memcmp(r + k - 4, ".wav", 4)) {
    const char *freno = getenv("FRENO"), *lleno = getenv("LLENO");
    while (freno && !access(freno, F_OK)) usleep(10000);
    if (lleno && n != 44 && (van += n) > atol(lleno)) { errno = ENOSPC; return -1; }
  }
  return de(f, d, n);
}
