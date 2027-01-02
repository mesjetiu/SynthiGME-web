// Las tomas del Synthi: dieciséis que salen y catorce que entran, con los nombres y en el orden de src/assets/js/multicanal.js (TOMAS). Lo comprueba tests/nativo/tomas.test.js
#pragma once
#include <string>
#include "../motor/entrada.h"

static constexpr int SALEN = 16, ENTRAN = 14;
static const char* const TOMAS_SALEN[SALEN] = {"Pan 1-4 L", "Pan 1-4 R", "Pan 5-8 L", "Pan 5-8 R", "Out 1", "Out 2", "Out 3", "Out 4", "Out 5", "Out 6", "Out 7", "Out 8", "Send 1", "Send 2", "Send 3", "Send 4"};
static const char* const TOMAS_ENTRAN[ENTRAN] = {"input_amp_1", "input_amp_2", "input_amp_3", "input_amp_4", "input_amp_5", "input_amp_6", "input_amp_7", "input_amp_8", "Return_1", "Return_2", "Return_3", "Return_4", "Mic_1", "Mic_2"};

/** Un micrófono: el que se pide, y el que ha entrado de verdad. `nombre` es el entero, o vacío, el de la tarjeta; `orden`, cuál de los que se llaman igual, desde 1, por
 *  orden de llegada, o 0 si no se sabe que haya varios. De vuelta, `nombre` vacío es que no entra nadie, e `iguales`, cuántos se llaman como el pedido: 0, es otro; `estaba`, que no se ha
 *  tocado nada: o ya estaba puesto ese, o no ha podido ser y sigue el de antes, que es el que dice `nombre` */
struct Micro { std::string nombre; int orden = 0, iguales = 0; bool estaba = false; };

/** Lo que una tarjeta con puertos sueltos sabe hacer mientras suena. Se le pide desde el hilo del taller, que puede esperar; las que contestan, vacío si va bien. */
struct Tomas {
  virtual ~Tomas() = default;
  virtual std::string crea() = 0;                          // las dieciséis, calladas todavía
  virtual void quita() = 0;
  virtual void reparte(bool cadaUna) = 0;                  // por cuáles sale: las dieciséis, o las dos de siempre. Al volver, ya es así
  /** Lo que entra, a esta cola, y la de antes se suelta, salvo que no se haya tocado nada (`quien.estaba`), o no se pueda; sin cola, nada. En `quien`, el que se quiere; al
   *  volver, el que ha entrado */
  virtual std::string mete(grafo::ColaDeEntrada* cola, Micro& quien) = 0;
  virtual double lleva() = 0;                              // la frecuencia que lleva ahora, que puede cambiar sonando
  virtual void otraCola(grafo::ColaDeEntrada* cola) = 0;   // lo que entra, a esta, por los mismos puertos y cables. Al volver, en la de antes ya no escribe nadie
};
