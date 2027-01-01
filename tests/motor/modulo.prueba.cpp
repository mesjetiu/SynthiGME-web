// Toca un módulo del motor, solo, como se lo diga un texto, y deja lo que suena y lo que avisa. La otra mitad, y quien escribe el
// texto, modulo.comparar.mjs.
//   modulos fichas                               los módulos que hay, con sus parámetros
//   modulos mates < parejas                      de cada x, y en doble: exp(x), x^y, la tanh(x) de C, log(x), tanh(x) y tan(x) (mates.test.js)
//   modulos <señales> <sale> [medir|vacio]  < texto    señales y sale: muestras en simple, seguidas. Los avisos, por la salida corriente.
//                                                Con `medir`, en sale van los ns de cada bloque, en doble.
//                                                Con `vacio`, también, con un módulo que no hace nada en su sitio: lo que cuesta el banco.
// El texto, una cosa por línea, con tabuladores:
//   fs F · bloques B · crear nombre entradas salidas canales… · opcion clave valor · mezcla canales explicita discreta
//   ignora                                       los mensajes que no entienda; si no, se para
//   señal canales largo desde                    un trozo de <señales>, que se repite; canal tras canal
//   @ b                                          lo de detrás entra antes del bloque b
//   valor param v · enchufa señal e|p cual · suelta señal e|p cual · mensaje clave valor clave valor…
// Un valor es un número, o "texto, o *desde:octetos, un trozo de <señales>.
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include "../../motor/taller.h"
#include "../../motor/modulos.h"
using namespace grafo;

static bool sonando = false;
#ifndef SIN_VIGILAR   // que al calcular no se pida memoria ni se suelte
extern "C" {
void* __libc_malloc(size_t); void* __libc_calloc(size_t, size_t); void* __libc_realloc(void*, size_t); void __libc_free(void*);
static void vigilar() { if (sonando) { sonando = false; fputs("memoria en el hilo del sonido\n", stderr); abort(); } }
void* malloc(size_t n) { vigilar(); return __libc_malloc(n); }
void* calloc(size_t n, size_t m) { vigilar(); return __libc_calloc(n, m); }
void* realloc(void* p, size_t n) { vigilar(); return __libc_realloc(p, n); }
void free(void* p) { vigilar(); __libc_free(p); }
}
#endif

[[noreturn]] static void mal(const char* que, const char* cual = "") { fprintf(stderr, "%s %s\n", que, cual); exit(1); }

/** Lo que se enchufa: un trozo de memoria que da vueltas */
struct Senal : Pieza {
  const float* m = nullptr; int largo = 1;
  bool sigueCanales() const override { return false; }
  bool calla(const Reloj&) const override { return false; }
  void calcular(const Reloj& r) override {
    for (int k = 0; k < sale[0].canales; k++) for (int i = 0; i < N; i++) sale[0].c[k][i] = m[k * largo + (r.trama + i) % largo];
  }
};

/** El que no hace nada, con las tomas y los parámetros del que se mide */
struct Vacio : Modulo { bool montar(Taller&, const Campos&) { return true; } };

constexpr int TROZOS = 256;
struct Linea {
  char* t[TROZOS]; int n = 0;
  explicit Linea(char* s) { for (char* p = strtok(s, "\t\n"); p && n < TROZOS; p = strtok(nullptr, "\t\n")) t[n++] = p; if (n == TROZOS) mal("línea muy larga"); }
  bool es(const char* que) const { return n && !strcmp(t[0], que); }
  double num(int i) const { if (i >= n) mal("falta un número en", t[0]); return strtod(t[i], nullptr); }
  int ent(int i) const { return (int)num(i); }
};

static char* datos = nullptr;
static Campo campo(char* clave, char* valor) {
  if (*valor == '"') return {strdup(clave), 0, strdup(valor + 1), nullptr, 0};
  if (*valor == '*') { char* fin; const long de = strtol(valor + 1, &fin, 10); return {strdup(clave), 0, nullptr, datos + de, (int)strtol(fin + 1, nullptr, 10)}; }
  return {strdup(clave), strtod(valor, nullptr), nullptr, nullptr, 0};
}

int main(int argc, char** argv) {
  if (argc == 2 && !strcmp(argv[1], "fichas")) {
    for (const Ficha* const* f = MODULOS; *f; f++) for (int i = 0; i < (*f)->cuantosParams; i++) {
      const Ficha::Param& p = (*f)->params[i];
      printf("%s\t%s\t%.9g\t%.9g\t%.9g\t%d\n", (*f)->nombre, p.nombre, p.defecto, p.min, p.max, p.porBloque);
    }
    return 0;
  }
  if (argc == 2 && !strcmp(argv[1], "mates")) {
    for (double v[2]; fread(v, 8, 2, stdin) == 2;) { const double r[6] = {mates::exp(v[0]), mates::pow(v[0], v[1]), ::tanh(v[0]), mates::log(v[0]), mates::tanh(v[0]), mates::tan(v[0])}; fwrite(r, 8, 6, stdout); }
    return 0;
  }
  if (argc < 3) mal("faltan los ficheros");
  const bool medir = argc > 3, vacio = medir && !strcmp(argv[3], "vacio");
  FILE* f = fopen(argv[1], "rb");
  if (!f) mal("no se puede leer", argv[1]);
  fseek(f, 0, SEEK_END); const long octetos = ftell(f); rewind(f);
  datos = (char*)malloc(octetos + 1);
  if (fread(datos, 1, octetos, f) != (size_t)octetos) mal("no se puede leer", argv[1]);
  fclose(f);
  FILE* fuera = fopen(argv[2], "wb");
  if (!fuera) mal("no se puede escribir", argv[2]);

  static Grafo g; static Campo opciones[TROZOS]; static Pieza* senales[TROZOS];
  Taller* t = nullptr; const Ficha* ficha = nullptr; Pieza* m = nullptr;
  int cuantasOpciones = 0, cuantasSenales = 0, entradas = 0, salidas = 0, canales[CANALES] = {}, mezcla[3] = {2, 0, 0};
  int64_t bloques = 0, va = 0; bool ignora = false;

  const auto montar = [&] {   // con todas las opciones leídas
    if (m || !ficha) return;
    m = (vacio ? nacer<Vacio> : ficha->crear)(*t, *ficha, entradas, salidas, canales, {opciones, cuantasOpciones});
    if (!m) mal("no se ha podido crear", ficha->nombre);
    t->canales(m, mezcla[0], mezcla[1], mezcla[2]);
  };
  const auto tocar = [&](int64_t hasta) {
    montar();
    for (; va < hasta; va++) {
      if (!t->enviar()) mal("no cabe la tanda");
      timespec a, b;
      clock_gettime(CLOCK_MONOTONIC, &a);
      sonando = true; g.bloque(); sonando = false;
      clock_gettime(CLOCK_MONOTONIC, &b);
      const double ns = (b.tv_sec - a.tv_sec) * 1e9 + (b.tv_nsec - a.tv_nsec);
      if (medir) fwrite(&ns, sizeof ns, 1, fuera);
      else for (int s = 0; s < salidas; s++) for (int k = 0; k < canales[s]; k++) fwrite(m->sale[s].c[k], sizeof(float), N, fuera);
      for (Aviso x; g.avisos.sacar(x);) {
        if (x.que < 0 || x.que >= ficha->cuantasVueltas) mal("un aviso que no está en la ficha");
        const Ficha::Vuelta& v = ficha->vueltas[x.que];
        printf("%lld\t%s", (long long)va, v.tipo);
        for (int i = 0; i < 6 && v.campos[i]; i++) printf("\t%s\t%.17g", v.campos[i], x.x[i]);
        putchar('\n');
      }
    }
    if (t->fallo) mal(t->fallo);
    if (g.citasPerdidas || g.avisos.perdidos) mal("citas o avisos perdidos");
  };
  const auto param = [&](const char* nombre) {
    for (int i = 0; i < ficha->cuantosParams; i++) if (!strcmp(ficha->params[i].nombre, nombre)) return i;
    mal("no hay ese parámetro:", nombre);
  };

  static char texto[1 << 16];
  while (fgets(texto, sizeof texto, stdin)) {
    const Linea l(texto);
    if (!l.n) continue;
    if (l.es("fs")) { g.reloj.fs = l.num(1); t = new Taller(g); }
    else if (l.es("ignora")) ignora = true;   // los mensajes que no conoce, como hace el worklet
    else if (l.es("bloques")) bloques = l.ent(1);
    else if (l.es("crear")) {
      if (!(ficha = fichaDe(l.t[1]))) mal("no hay ese módulo:", l.t[1]);
      entradas = l.ent(2); salidas = l.ent(3);
      for (int i = 0; i < salidas; i++) canales[i] = l.ent(4 + i);
    }
    else if (l.es("opcion")) opciones[cuantasOpciones++] = campo(l.t[1], l.t[2]);
    else if (l.es("mezcla")) for (int i = 0; i < 3; i++) mezcla[i] = l.ent(1 + i);
    else if (l.es("señal")) {
      Senal* s = t->crear<Senal>(0, 1, 0);
      t->salida(s, 0, l.ent(1)); s->largo = l.ent(2); s->m = (const float*)datos + l.ent(3);
      senales[cuantasSenales++] = s;
    }
    else if (l.es("@")) tocar(l.ent(1));
    // Sin pasar por las citas: allí, como en Chromium, el redondeo de la hora deja a veces la primera muestra con el valor de antes
    else if (l.es("valor")) { Parametro& p = m->param[param(l.t[1])]; const float v = (float)l.num(2); p.valor = v < p.min ? p.min : (v > p.max ? p.max : v); }
    else if (l.es("enchufa") || l.es("suelta")) {
      Pieza* s = senales[l.ent(1)]; const bool si = l.es("enchufa");
      if (*l.t[2] == 'e') si ? t->conectar(s, 0, m, l.ent(3)) : t->soltar(s, 0, m, l.ent(3));
      else si ? t->conectarAParametro(s, 0, m, param(l.t[3])) : t->soltarDeParametro(s, 0, m, param(l.t[3]));
    }
    else if (l.es("mensaje")) {
      Campo c[TROZOS / 2]; int n = 0;
      for (int i = 1; i + 1 < l.n; i += 2) c[n++] = campo(l.t[i], l.t[i + 1]);
      const Campos campos{c, n};
      Mensaje x{};
      const bool entiende = ficha->entender && ficha->entender(campos, x);
      if (!entiende && !ignora) mal("no entiende el mensaje", campos.dame("type") ? campos.dame("type")->texto : "");
      x.deGolpe = campos.num("deGolpe");
      if (entiende) t->mensaje(m, x);
      for (int i = 0; i < n; i++) { free((void*)c[i].clave); free((void*)c[i].texto); }
    }
    else mal("no entiendo", l.t[0]);
  }
  tocar(bloques);
  fclose(fuera);
  t->cerrar();
  if (t->enUso) mal("queda memoria sin soltar");
  delete t; free(datos);
  return 0;
}
