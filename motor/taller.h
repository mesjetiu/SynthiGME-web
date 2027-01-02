// El lado de fuera del grafo: aquí se crean las piezas, se conectan y se sueltan, mientras el sonido sigue con lo que tenía. Todo lo
// que se pide se junta en una tanda, y `enviar` la deja en la cola: entra entera, entre dos bloques. Un solo hilo usa el taller.
// Aquí se pide la memoria y aquí se suelta: lo que se quita espera a que el sonido haya terminado la tanda en que se quitó.
#pragma once
#include <stdlib.h>
#include "grafo.h"

namespace grafo {

struct Cable { Nodo *de, *a; int salida, toma; Cable *sig, *otro; };   // sig, el siguiente de la toma; otro, el siguiente de los que salen
struct Caja { Caja* sig; uint64_t tanda; size_t octetos, nada; };      // delante de cada trozo de memoria
struct Nodo {
  Pieza* p = nullptr; Nodo *sig = nullptr, *ant = nullptr;
  Cable** toma = nullptr; Cable* salen = nullptr;       // las entradas y, detrás, los parámetros
  int *entra = nullptr, *sale = nullptr; void **memEntra = nullptr, **memSale = nullptr;   // sus canales, y su memoria
  void *aparte = nullptr, *curva = nullptr; Caja* suyas = nullptr;
  int pide = 2, entran = 0;                             // channelCount; cables en sus entradas
  bool explicita = false, discreta = false, sola = false, apagada = false, acabando = false;   // acabando: se apaga cuando se le acabe la cola
  uint64_t desde = 0;                                   // en qué tanda le soltaron lo último: antes de que suene no se mira su cola
  uint64_t unidas = 0;                                  // qué salidas han ido alguna vez a algo
  uint32_t vuelta = 0; int va = 0; Cable* sigue = nullptr; Nodo* padre = nullptr;   // para ordenar
};

struct Grabadora;   // recordingCapture.h
struct Taller {
  Grafo& g; const double fs;
  const char* fallo = nullptr;   // lo primero que no se ha podido hacer; quien lo lea, que lo borre
  size_t enUso = 0;              // octetos pedidos y sin soltar
  int piezas = 0;
  Grabadora* grabadora = nullptr;   // por dónde se graba a fichero, si quien lo lleva tiene dónde
  uint32_t baraja = 0;           // para las pruebas: con una semilla, cada cable entra en su toma por un sitio al azar

  explicit Taller(Grafo& grafo) : g(grafo), fs(grafo.reloj.fs) { memset((void*)g.avisos.a, 0, sizeof g.avisos.a); }
  bool mal(const char* que) { if (!fallo) fallo = que; return false; }

  // --- Crear y quitar
  /** `modelo`, si la pieza no puede nacer con lo de serie */
  template <class T> T* crear(int entradas, int salidas, int params, const T* modelo = nullptr) {
    const int tomas = entradas + params;
    T* p = (T*)pedir(sizeof(T)); Nodo* n = (Nodo*)pedir(sizeof(Nodo));
    if (!p || !n) return nullptr;
    if (modelo) new (p) T(*modelo); else new (p) T();
    new (n) Nodo();
    n->p = p; p->nodo = n; p->avisos = &g.avisos;
    p->entradas = entradas; p->salidas = salidas; p->params = params;
    n->toma = varios<Cable*>(n, tomas); n->entra = varios<int>(n, entradas); n->sale = varios<int>(n, salidas);
    n->memEntra = varios<void*>(n, entradas); n->memSale = varios<void*>(n, salidas);
    p->entra = varios<Entrada>(n, entradas); p->sale = varios<Bus>(n, salidas); p->param = varios<Parametro>(n, params);
    if (!p->param || !p->sale || !p->entra || !n->memSale || !n->memEntra || !n->sale || !n->entra || !n->toma) return nullptr;
    for (int i = 0; i < entradas; i++) if (!nacer(p->entra[i].suma, n->entra[i], n->memEntra[i], 1)) return nullptr;
    for (int i = 0; i < salidas; i++) if (!nacer(p->sale[i], n->sale[i], n->memSale[i], 1)) return nullptr;
    if (entradas && p->sigueCanales()) {
      const size_t mas = p->aparte(1);
      if (mas && !(n->aparte = pedir(mas))) return nullptr;
      p->recolocada(n->aparte, 1);
    }
    if (p->conCola() && !ordenar({Orden::COLA, p, 0, 0, 0, 0, nullptr})) return nullptr;
    (ultimo ? ultimo->sig : primero) = n; n->ant = ultimo; ultimo = n;
    piezas++; cambiado = true;
    return p;
  }
  /** Memoria de una pieza, a cero, que se suelta con ella: para las líneas de retardo, tablas y demás de un módulo. Al crearla. */
  void* para(Pieza* p, size_t octetos) {
    void* m = pedir(octetos);
    if (m) { Caja* c = caja(m); c->sig = p->nodo->suyas; p->nodo->suyas = c; }
    return m;
  }
  /** Hojas para enseñarle a la ventana cosas grandes (Hojas, en grafo.h), con sitio en cada una para tantos números. De 3 a 8. Al crearla. */
  bool hojas(Pieza* p, int cuantas, int simples, int enteros) {
    auto* h = (Hojas*)para(p, sizeof(Hojas)); auto* s = (float*)para(p, (size_t)cuantas * simples * sizeof(float)); auto* e = (int32_t*)para(p, (size_t)cuantas * enteros * sizeof(int32_t));
    if (!h || !s || !e) return false;
    new (h) Hojas(); h->empezar(cuantas);
    for (int i = 0; i < cuantas; i++) h->hoja[i] = {s + (size_t)i * simples, e + (size_t)i * enteros, 0, 0};
    p->hojas = h;
    return true;
  }
  /** Los canales de una salida que no sigue a su entrada. Al crearla. */
  bool salida(Pieza* p, int cual, int canales) {
    if (canales < 1 || canales > CANALES) return mal("no caben los canales");
    tirar(p->nodo->memSale[cual]);
    return nacer(p->sale[cual], p->nodo->sale[cual], p->nodo->memSale[cual], canales);
  }
  void sola(Pieza* p) { p->nodo->sola = true; }   // se calcula aunque su salida no vaya a ningún sitio (los worklets)
  void apagada(Pieza* p) { p->nodo->apagada = true; }   // no cuenta hasta que le entre algo. Al crearla.
  void destino(Pieza* p) { fin = p->nodo; g.destino = p; }
  /** Ya no existe: se le sueltan los cables, y desde aquí no se la puede nombrar */
  void quitar(Pieza* p) {
    Nodo* n = p->nodo;
    if (n == fin) { mal("el destino no se quita"); return; }
    while (n->salen) cortar(n->salen);
    for (int i = 0; i < p->entradas + p->params; i++) while (n->toma[i]) cortar(n->toma[i]);
    (n->ant ? n->ant->sig : primero) = n->sig; (n->sig ? n->sig->ant : ultimo) = n->ant;
    piezas--; cambiado = true;
    if (n->acabando) acabando--;
    tirarla(n);
  }

  // --- Los cables. Repetir uno no hace nada, como en el navegador.
  bool conectar(Pieza* de, int salida, Pieza* a, int entrada = 0) { return a && entrada >= 0 && entrada < a->entradas ? unir(de, salida, a, entrada) : mal("esa entrada no existe"); }
  bool conectarAParametro(Pieza* de, int salida, Pieza* a, int cual) { return a && cual >= 0 && cual < a->params ? unir(de, salida, a, a->entradas + cual) : mal("ese parámetro no existe"); }
  bool soltar(Pieza* de, int salida, Pieza* a, int entrada = 0) { return a && entrada >= 0 && entrada < a->entradas ? separar(de, salida, a, entrada) : mal("esa entrada no existe"); }
  bool soltarDeParametro(Pieza* de, int salida, Pieza* a, int cual) { return a && cual >= 0 && cual < a->params ? separar(de, salida, a, a->entradas + cual) : mal("ese parámetro no existe"); }
  /** channelCount, channelCountMode ('explicit' o 'max') y channelInterpretation ('discrete' o 'speakers') */
  bool canales(Pieza* p, int cuantos, bool explicita, bool discreta) {
    Nodo* n = p->nodo;
    if (cuantos < 1 || cuantos > CANALES) return mal("no caben los canales");
    n->pide = cuantos; n->explicita = explicita; n->discreta = discreta; cambiado = true;
    return ordenar({Orden::MEZCLA, p, (int)explicita | (int)discreta << 1, 0, 0, 0, nullptr});
  }

  // --- Los parámetros, con los nombres de las citas del navegador
  bool valor(Pieza* p, int cual, float v) { return deParam({Orden::VALOR, p, cual, v, 0, 0, nullptr}); }
  bool ponerEn(Pieza* p, int cual, float v, double t) { return deParam({Orden::CITA, p, cual, v, t, 0, nullptr}); }
  bool irHacia(Pieza* p, int cual, float v, double t, double tau) { return deParam({Orden::RAMPA, p, cual, v, t, tau, nullptr}); }
  bool cancelar(Pieza* p, int cual, double t) { return deParam({Orden::CANCELAR, p, cual, 0, t, 0, nullptr}); }
  bool porBloque(Pieza* p, int cual, bool si = true) { return deParam({Orden::POR_BLOQUE, p, cual, (float)si, 0, 0, nullptr}); }

  /** Un mensaje; sus datos se copian */
  bool mensaje(Pieza* p, Mensaje m) {
    auto* c = (Mensaje*)deTanda(sizeof(Mensaje) + (m.octetos + 15) / 16 * 16);
    if (!c) return false;
    if (m.octetos) m.datos = memcpy((void*)(c + 1), m.datos, m.octetos);
    *c = m;
    return ordenar({Orden::MENSAJE, p, 0, 0, 0, 0, c});
  }
  bool mensaje(Pieza* p, int que, double x = 0, double y = 0) { return mensaje(p, {que, {x, y, 0, 0}, nullptr, 0, false}); }
  /** La curva de un conformador: se copia, y vive hasta que le den otra */
  bool curva(Pieza* p, const float* c, int puntos) {
    const int octetos = puntos * (int)sizeof(float);
    void* m = pedir(octetos + 1);
    auto* x = (Mensaje*)deTanda(sizeof(Mensaje));
    if (!m || !x) return false;
    memcpy(m, c, octetos);
    tirar(p->nodo->curva); p->nodo->curva = m;
    p->nodo->desde = g.escritas + 1;   // con otra curva, otra cola
    *x = {0, {}, m, octetos, false};
    return ordenar({Orden::MENSAJE, p, 0, 0, 0, 0, x});
  }

  // --- Mandarlo
  /** Deja en la cola lo pedido desde la última vez, y apaga lo que haya acabado de sonar: conviene llamarlo aunque no se pida nada. Falso, si no cabe: se queda aquí, y entrará junto con lo que se pida después. */
  bool enviar() {
    limpiar();
    apagarAcabadas();
    if (!cambiado && !cuantas) return true;
    if (g.escritas - leer(g.vistas) >= Grafo::TANDAS) return false;
    auto* t = (Tanda*)deTanda(sizeof(Tanda));
    if (!t || (cambiado && !planear(t))) return false;
    t->orden = ordenes; t->cuantas = cuantas;
    tirar(ordenes);
    ordenes = nullptr; cuantas = caben = 0; cambiado = false;
    g.cola[g.escritas % Grafo::TANDAS] = t;
    dejar(g.escritas, g.escritas + 1);
    return true;
  }
  /** Suelta lo quitado que el sonido ya no mira. Lo hace `enviar`; aparte, para cuando no hay nada que mandar. */
  void limpiar() {
    const uint64_t vistas = leer(g.vistas);
    while (basura && basura->tanda <= vistas) { Caja* c = basura; basura = c->sig; soltarla(c); }
    if (!basura) colaBasura = nullptr;
  }
  /** Todo fuera. Con el sonido parado. */
  void cerrar() {
    while (primero) { Nodo* n = primero; primero = n->sig; for (Cable* c = n->salen; c;) { Cable* o = c->otro; tirar(c); c = o; } tirarla(n); }
    tirar(ordenes); tirar(actual);
    while (basura) { Caja* c = basura; basura = c->sig; soltarla(c); }
    ultimo = fin = nullptr; colaBasura = nullptr; ordenes = nullptr; actual = nullptr; cuantas = caben = piezas = acabando = 0; cambiado = false;
    g.plano = nullptr; g.destino = nullptr; g.vistas = g.escritas;
  }

 private:
  Nodo *primero = nullptr, *ultimo = nullptr, *fin = nullptr;
  Caja *basura = nullptr, *colaBasura = nullptr;
  Orden* ordenes = nullptr; int cuantas = 0, caben = 0;
  Plano* actual = nullptr; Plano::Cambio* cambios = nullptr; int cuantosCambios = 0, cabenCambios = 0;
  Nodo** orden = nullptr; int enOrden = 0; uint32_t vuelta = 0, serie = 0;
  bool cambiado = false;
  int acabando = 0;   // cuántas

  // --- La memoria
  static Caja* caja(void* m) { return (Caja*)m - 1; }
  void* pedir(size_t n) {
    Caja* c = (Caja*)malloc(sizeof(Caja) + n);
    if (!c) { mal("no hay memoria"); return nullptr; }
    memset(c, 0, sizeof(Caja) + n);   // a mano, y no con calloc: así las páginas las da el sistema aquí, y no al tocarlas el sonido
    c->octetos = n; enUso += n;
    return c + 1;
  }
  void soltarla(Caja* c) { enUso -= c->octetos; free(c); }
  /** Se suelta cuando el sonido haya terminado la tanda que se está preparando */
  void tirar(void* m) {
    if (!m) return;
    Caja* c = caja(m);
    c->sig = nullptr; c->tanda = g.escritas + 1;
    (colaBasura ? colaBasura->sig : basura) = c; colaBasura = c;
  }
  void* deTanda(size_t n) { void* m = pedir(n); tirar(m); return m; }
  template <class T> T* varios(Nodo* n, int cuantos) {
    T* t = (T*)para(n->p, (cuantos + 1) * sizeof(T));
    if (t) for (int i = 0; i < cuantos; i++) new (t + i) T();
    return t;
  }
  bool nacer(Bus& b, int& canales, void*& m, int n) {
    if (!(m = pedir(n * N * sizeof(float)))) return false;
    b.forma((float*)m, canales = n);
    return true;
  }
  void tirarla(Nodo* n) {
    Pieza* p = n->p;
    for (int i = 0; i < p->entradas; i++) tirar(n->memEntra[i]);
    for (int i = 0; i < p->salidas; i++) tirar(n->memSale[i]);
    tirar(n->aparte); tirar(n->curva);
    for (Caja* c = n->suyas; c;) { Caja* s = c->sig; tirar(c + 1); c = s; }
    tirar(p); tirar(n);
  }

  // --- Las órdenes y los cables
  bool ordenar(const Orden& o) {
    if (cuantas == caben) {
      const int mas = caben ? 2 * caben : 16;
      auto* n = (Orden*)pedir(mas * sizeof(Orden));
      if (!n) return false;
      if (cuantas) memcpy(n, ordenes, cuantas * sizeof(Orden));
      tirar(ordenes);
      ordenes = n; caben = mas;
    }
    ordenes[cuantas++] = o;
    return true;
  }
  bool deParam(const Orden& o) { return o.cual >= 0 && o.cual < o.p->params ? ordenar(o) : mal("ese parámetro no existe"); }
  static Cable* buscar(Nodo* de, int salida, Nodo* a, int toma) {
    for (Cable* c = a->toma[toma]; c; c = c->sig) if (c->de == de && c->salida == salida) return c;
    return nullptr;
  }
  bool unir(Pieza* de, int salida, Pieza* a, int toma) {
    if (!de || salida < 0 || salida >= de->salidas) return mal("esa salida no existe");
    Nodo *n = de->nodo, *b = a->nodo;
    if (buscar(n, salida, b, toma)) return true;
    auto* c = (Cable*)pedir(sizeof(Cable));
    if (!c) return false;
    // La salida de un worklet que nunca ha ido a nada, Chromium no la llena: si esto cierra un lazo, el primer bloque lee silencio
    if (n->sola && salida < 64 && !(n->unidas >> salida & 1)) { if (!ordenar({Orden::CALLAR, de, salida, 0, 0, 0, nullptr})) return false; n->unidas |= 1ull << salida; }
    *c = {n, b, salida, toma, nullptr, n->salen};
    n->salen = c;
    Cable** p = &b->toma[toma]; while (*p && !(baraja && azar() & 1)) p = &(*p)->sig;
    c->sig = *p; *p = c;
    if (toma < a->entradas) { b->entran++; encender(b); }
    return cambiado = true;
  }
  bool separar(Pieza* de, int salida, Pieza* a, int toma) {
    Cable* c = de ? buscar(de->nodo, salida, a->nodo, toma) : nullptr;
    if (!c) return mal("ese cable no está");
    cortar(c);
    return cambiado = true;
  }
  void cortar(Cable* c) {
    Nodo *de = c->de, *a = c->a;
    Cable** p = &a->toma[c->toma]; while (*p != c) p = &(*p)->sig; *p = c->sig;
    p = &de->salen; while (*p != c) p = &(*p)->otro; *p = c->otro;
    if (c->toma < a->p->entradas && !--a->entran) apagar(a);
    tirar(c);
  }
  /**
   * La que se queda sin nada en sus entradas, Chromium la apaga, y con ella las de detrás a las que solo llegaba ella: no se
   * calculan, y las citas de sus parámetros esperan. Como allí: solo si le han quitado algo, y no si va a un parámetro. La que tiene cola, cuando se le acaba.
   */
  void apagar(Nodo* n) {
    if (n->apagada || n->entran > 1) return;
    if (n->p->conCola()) { if (!n->acabando) { n->acabando = true; acabando++; } n->desde = g.escritas + 1; return; }
    apagarYa(n);
  }
  void apagarYa(Nodo* n) {
    n->apagada = true;
    for (Cable* c = n->salen; c; c = c->otro) if (c->toma < c->a->p->entradas) apagar(c->a);
  }
  /** Con un bloque de retraso, como allí: lo ve al acabar un bloque y lo apaga antes del siguiente */
  void apagarAcabadas() {
    if (!acabando) return;
    const uint64_t vistas = leer(g.vistas);
    const double visto = (leer(g.hora) - N) / fs;
    for (Nodo* n = primero; n; n = n->sig) if (n->acabando && vistas >= n->desde && leer(n->p->hasta) < visto) { n->acabando = false; acabando--; apagarYa(n); cambiado = true; }
  }
  void encender(Nodo* n) {
    if (n->acabando && n->entran) { n->acabando = false; acabando--; }
    if (!n->apagada || !n->entran) return;
    n->apagada = false;
    for (Cable* c = n->salen; c; c = c->otro) if (c->toma < c->a->p->entradas) encender(c->a);
  }
  uint32_t azar() { baraja = baraja * 1664525u + 1013904223u; return baraja >> 16; }
  static bool vale(const Cable* c) { return !c->de->apagada || c->toma >= c->a->p->entradas; }

  // --- El plano
  bool planear(Tanda* t) {
    cambios = nullptr; cuantosCambios = cabenCambios = 0;
    if (!(orden = (Nodo**)deTanda((piezas + 1) * sizeof(Nodo*)))) return false;
    vuelta++; enOrden = 0;
    if (fin) visitar(fin);
    for (Nodo* n = primero; n; n = n->sig) if (n->sola && !n->salen) visitar(n);
    if (!recontar()) return false;
    size_t tomas = 0, cables = 0;
    for (int i = 0; i < enOrden; i++) {
      Nodo* n = orden[i]; const int suyas = n->p->entradas + n->p->params;
      tomas += suyas;
      for (int k = 0; k < suyas; k++) for (Cable* c = n->toma[k]; c; c = c->sig) if (vale(c)) {
        cables++;
        const int de = c->de->sale[c->salida];
        if (k < n->p->entradas ? !n->discreta && deCine(de, n->entra[k]) : deCine(de, 1)) mal("una mezcla de 4 o 6 canales, que no está");
      }
    }
    const size_t a = sizeof(Plano) + enOrden * sizeof(Plano::Paso), b = a + tomas * sizeof(Toma);
    char* m = (char*)pedir(b + cables * sizeof(Bus*));
    if (!m) return false;
    Plano* p = (Plano*)m; Toma* x = (Toma*)(m + a); const Bus** y = (const Bus**)(m + b);
    *p = {++serie, enOrden, cuantosCambios, (Plano::Paso*)(p + 1), cambios};
    for (int i = 0; i < enOrden; i++) {
      Nodo* n = orden[i];
      p->paso[i] = {n->p, x};
      for (int k = 0; k < n->p->entradas + n->p->params; k++, x++) {
        x->de = y;
        for (Cable* c = n->toma[k]; c; c = c->sig) if (vale(c)) *y++ = &c->de->p->sale[c->salida];
        x->cables = (int)(y - x->de);
      }
    }
    tirar(actual);
    actual = t->plano = p;
    return true;
  }
  /** Los canales salen de los que entran. Cada cambio se lleva hasta el final antes de mirar otro, como allí: en un lazo no paran de girar si no. */
  bool recontar() {
    for (Nodo* n = primero; n; n = n->sig) for (int k = 0; k < n->p->entradas; k++) if (!recontar(n, k)) return false;
    return true;
  }
  bool recontar(Nodo* n, int k) {
    Pieza* p = n->p;
    int c = n->explicita ? n->pide : 1;
    if (!n->explicita) for (Cable* l = n->toma[k]; l; l = l->sig) if (vale(l) && l->de->sale[l->salida] > c) c = l->de->sale[l->salida];
    if (c == n->entra[k]) return true;
    if (!cambiar(p, &p->entra[k].suma, n->memEntra[k], c)) return false;
    n->entra[k] = c;
    if (k || !p->sigueCanales()) return true;
    for (int s = 0; s < p->salidas; s++) { if (!cambiar(p, &p->sale[s], n->memSale[s], c)) return false; n->sale[s] = c; }
    const size_t mas = p->aparte(c);
    tirar(n->aparte); n->aparte = nullptr;
    if ((mas && !(n->aparte = pedir(mas))) || !apuntar({p, nullptr, n->aparte, c})) return false;
    for (Cable* l = n->salen; l; l = l->otro) if (l->toma < l->a->p->entradas && !recontar(l->a, l->toma)) return false;
    return true;
  }
  bool cambiar(Pieza* p, Bus* b, void*& m, int canales) {
    tirar(m);
    return (m = pedir(canales * N * sizeof(float))) && apuntar({p, b, m, canales});
  }
  bool apuntar(const Plano::Cambio& c) {
    if (cuantosCambios == cabenCambios) {
      const int mas = cabenCambios ? 2 * cabenCambios : 64;
      auto* n = (Plano::Cambio*)deTanda(mas * sizeof(Plano::Cambio));
      if (!n) return false;
      if (cuantosCambios) memcpy(n, cambios, cuantosCambios * sizeof(Plano::Cambio));
      cambios = n; cabenCambios = mas;
    }
    cambios[cuantosCambios++] = c;
    return true;
  }
  /**
   * El orden: desde el destino hacia atrás, cada una después de lo que le entra (primero las entradas, luego los parámetros),
   * que es como tira Chromium. En un lazo, la que se vuelve a encontrar ya visitada da su bloque anterior.
   */
  void visitar(Nodo* raiz) {
    const auto entrar = [this](Nodo* n, Nodo* padre) { n->vuelta = vuelta; n->va = -1; n->sigue = nullptr; n->padre = padre; };
    if (raiz->vuelta == vuelta) return;
    entrar(raiz, nullptr);
    for (Nodo* n = raiz; n;) {
      const int tomas = n->p->entradas + n->p->params;
      while (!n->sigue && ++n->va < tomas) n->sigue = n->toma[n->va];
      Cable* c = n->sigue;
      if (!c) { orden[enOrden++] = n; n = n->padre; continue; }
      n->sigue = c->sig;
      if (vale(c) && c->de->vuelta != vuelta) { entrar(c->de, n); n = c->de; }
    }
  }
};

}  // namespace grafo
