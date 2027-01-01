// El motor, llevado desde fuera a pasos: por la entrada, órdenes (motor/apunta/LEEME.md); con «! b» entra lo que haya, suena hasta el bloque b, y contesta
// los avisos, uno por línea en JSON con su «id», y un punto. Al cerrarse la entrada, deja lo que ha sonado: un canal detrás de otro.
//   vivo <frecuencia> <bloques> <sale.f32> [canales de salida] [entra.f32] [canales de entrada]     lo que entra, entrelazado, 128 muestras antes de cada bloque
#include <stdio.h>
#include <stdlib.h>
#include "../../motor/lector.h"
using namespace grafo;

int main(int argc, char** argv) {
  if (argc < 4) return fputs("vivo <frecuencia> <bloques> <sale.f32> [canales] [entra.f32 canales]\n", stderr), 2;
  const int can = argc > 4 ? atoi(argv[4]) : 2, traen = argc > 6 ? atoi(argv[6]) : 0;
  static Grafo g; g.reloj.fs = atof(argv[1]);
  const int64_t bloques = atoll(argv[2]);
  float* sale = (float*)calloc(bloques * can * N, sizeof(float));
  ColaDeEntrada tarjeta; FILE* entra = nullptr; float trozo[CANALES * N];
  if (traen && (!(entra = fopen(argv[5], "rb")) || !tarjeta.abrir(g.reloj.fs, traen, 0, true))) return fputs("no se abre lo que entra\n", stderr), 1;
  Taller t(g); char* s = nullptr; size_t cabe = 0; int mal = 0;
  {
    Lector l(t, can); if (entra) l.ponerTarjeta(&tarjeta);
    for (ssize_t n; (n = getline(&s, &cabe, stdin)) > 0;) {
      if (s[n - 1] == '\n') s[--n] = 0;
      if (*s != '!') { if (l.linea(s, n) == Lector::MAL) { fprintf(stderr, "%s\n", l.fallo); mal = 1; } continue; }
      const int64_t b = atoll(s + 1);
      while (g.reloj.trama / N < b && g.reloj.trama / N < bloques) {
        if (!l.enviar()) return fputs("no cabe la tanda\n", stderr), 1;
        if (t.fallo) { fprintf(stderr, "%s\n", t.fallo); t.fallo = nullptr; mal = 1; }
        if (entra) { const size_t hay = fread(trozo, sizeof(float) * traen, N, entra); tarjeta.meter(trozo, (int)hay); if (hay < N) tarjeta.desenchufar(); }
        const int64_t en = g.reloj.trama; g.bloque();
        for (int k = 0; k < can; k++) memcpy(sale + k * bloques * N + en, g.destino->entra[0].ve->c[k], N * sizeof(float));
      }
      for (Aviso a; g.avisos.sacar(a);) l.decir(a, puts);
      puts("."); fflush(stdout);
    }
    fprintf(stderr, "piezas %d\n", t.piezas);
    for (const auto* f = l.faltas; f; f = f->sig) if (f->llegan) fprintf(stderr, "calla %s\n", f->nombre);
    if (g.avisos.perdidos) fprintf(stderr, "avisos perdidos: %u\n", g.avisos.perdidos), mal = 1;
  }
  t.cerrar(); free(s); if (entra) fclose(entra);
  if (tarjeta.cortes || tarjeta.saltos || tarjeta.perdidas > N * 4) fprintf(stderr, "lo de fuera: cortes %u, saltos %u, perdidas %u\n", tarjeta.cortes, tarjeta.saltos, tarjeta.perdidas), mal = 1;
  if (t.enUso) { fputs("queda memoria sin soltar\n", stderr); mal = 1; }
  FILE* f = fopen(argv[3], "wb"); if (!f) return 1;
  fwrite(sale, sizeof(float), bloques * can * N, f); fclose(f); free(sale);
  return mal;
}
