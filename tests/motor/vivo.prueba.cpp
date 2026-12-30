// El motor, llevado desde fuera a pasos: por la entrada, órdenes (motor/apunta/LEEME.md); con «! b» entra lo que haya, suena hasta el bloque b, y contesta
// los avisos, uno por línea en JSON con su «id», y un punto. Al cerrarse la entrada, deja lo que ha sonado: un canal detrás de otro.
//   vivo <frecuencia> <bloques> <sale.f32>
#include <stdio.h>
#include <stdlib.h>
#include "../../motor/lector.h"
using namespace grafo;

int main(int argc, char** argv) {
  if (argc != 4) return fputs("vivo <frecuencia> <bloques> <sale.f32>\n", stderr), 2;
  static Grafo g; g.reloj.fs = atof(argv[1]);
  const int64_t bloques = atoll(argv[2]);
  float* sale = (float*)calloc(bloques * 2 * N, sizeof(float));
  Taller t(g); char* s = nullptr; size_t cabe = 0; int mal = 0;
  {
    Lector l(t);
    for (ssize_t n; (n = getline(&s, &cabe, stdin)) > 0;) {
      if (s[n - 1] == '\n') s[--n] = 0;
      if (*s != '!') { if (l.linea(s, n) == Lector::MAL) { fprintf(stderr, "%s\n", l.fallo); mal = 1; } continue; }
      const int64_t b = atoll(s + 1);
      while (g.reloj.trama / N < b && g.reloj.trama / N < bloques) {
        if (!l.enviar()) return fputs("no cabe la tanda\n", stderr), 1;
        if (t.fallo) { fprintf(stderr, "%s\n", t.fallo); t.fallo = nullptr; mal = 1; }
        const int64_t en = g.reloj.trama; g.bloque();
        for (int k = 0; k < 2; k++) memcpy(sale + k * bloques * N + en, g.destino->entra[0].ve->c[k], N * sizeof(float));
      }
      for (Aviso a; g.avisos.sacar(a);) {
        const Ficha* f = l.fichaDeNodo(a.de);
        if (!f) continue;   // tirado mientras el aviso venía
        printf("{\"id\":%d,\"type\":\"%s\"", a.de, f->vueltas[a.que].tipo);
        for (int i = 0; i < 6 && f->vueltas[a.que].campos[i]; i++) printf(",\"%s\":%.17g", f->vueltas[a.que].campos[i], a.x[i]);
        puts("}");
      }
      puts("."); fflush(stdout);
    }
    fprintf(stderr, "piezas %d\n", t.piezas);
  }
  t.cerrar(); free(s);
  if (t.enUso) { fputs("queda memoria sin soltar\n", stderr); mal = 1; }
  FILE* f = fopen(argv[3], "wb"); if (!f) return 1;
  fwrite(sale, sizeof(float), bloques * 2 * N, f); fclose(f); free(sale);
  return mal;
}
