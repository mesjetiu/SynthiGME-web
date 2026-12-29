// El sitio del motor: `motor synthi` pone la voz de voz.h, la de la web, y `motor relleno`, que es como arranca, una onda con un ataque corto. El ruido de medir, con los dos.
// Todo esto corre en el hilo del sonido: ni memoria nueva, ni cerrojos, ni ficheros, ni escribir por la salida.
#pragma once
#include <cmath>
#include <cstdint>
#include "voz.h"

enum class Que : uint8_t { nota, fuera, altura, nivel, ruido, carga, cero, motor, corte, resonancia, onda, ataque, caida };
struct Orden { Que que; float a, b; int64_t cuando; };   // `cuando`: la hora a la que se leyó de la tubería, en ns

constexpr int TROZO = 128;          // lo más que se le pide de una vez a `procesa`: lo mismo que un worklet
constexpr int CANALES = 16;

class Motor {
  static constexpr int N = 48000;   // el mismo ruido de design/tarjetas/vuelta.py
  float ruido_[N];
  int k_ = N;
  double hz_ = 48000, fase_ = 0, paso_ = 0;
  float nota_ = -1, vel_ = 0, env_ = 0, sube_ = 0, baja_ = 0, nivel_ = .2f, nivelAhora_ = .2f, nivelRuido_ = 0;
  voz::Voz voz_; bool synthi_ = false, corre_ = false;   // corre_: elegida, o dejando caer lo último
public:
  /** Antes de abrir la tarjeta: aquí sí se puede pedir memoria. */
  void prepara(double hz) {
    voz_.nuevo(hz); hz_ = hz; sube_ = float(1 / (.002 * hz)); baja_ = float(1 / (.03 * hz));   // 2 ms de ataque y 30 de caída: no chasca y casi no retrasa
    uint32_t x = 1;
    for (int i = 0; i < N; i++) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; ruido_[i] = x & 1 ? 1.f : -1.f; }
  }
  /** Una orden, justo antes del primer trozo del bloque. */
  void orden(const Orden& o) {
    switch (o.que) {
      case Que::motor: if (synthi_ == (o.a == 1)) return; synthi_ = !synthi_; corre_ = true; nota_ = -1; voz_.teclado.sueltaTodo(); return;   // lo que sonaba, cae
      case Que::corte: voz_.ponCorte(o.a); return;
      case Que::resonancia: voz_.ponResonancia(o.a); return;
      case Que::onda: voz_.onda(int(o.a)); return;
      case Que::ataque: voz_.ponAtaque(o.a); return;
      case Que::caida: voz_.ponCaida(o.a); return;
      case Que::nota: if (synthi_) { voz_.teclado.pulsa(int(o.a)); return; } break;     // sin pulsación: en este patch no va a ningún sitio
      case Que::fuera: if (synthi_) { voz_.teclado.suelta(int(o.a)); return; } break;
      default: break;
    }
    switch (o.que) {
      case Que::nota: if (env_ == 0) fase_ = 0; nota_ = o.a; vel_ = o.b / 127; afina(440 * std::pow(2., (o.a - 69) / 12)); break;
      case Que::fuera: if (o.a == nota_) nota_ = -1; break;      // soltar una tecla que ya no es la que suena no calla la nueva
      case Que::altura: afina(o.a); break;
      case Que::nivel: nivel_ = o.a; break;
      case Que::ruido: k_ = 0; nivelRuido_ = o.a; break;
      default: break;
    }
  }
  /** Procesa n muestras (n <= TROZO) en `canales` tiras separadas. */
  void procesa(float* const* sale, int canales, int n) {
    for (int i = 0; i < n; i++) {
      env_ = nota_ >= 0 ? std::fmin(1.f, env_ + sube_) : std::fmax(0.f, env_ - baja_);
      nivelAhora_ += (nivel_ - nivelAhora_) * .002f;
      float v = env_ > 0 ? float(std::sin(6.283185307179586 * fase_)) * env_ * vel_ * nivelAhora_ : 0;
      if (corre_) { v += voz_.una() * nivelAhora_; if (!synthi_ && voz_.callada()) corre_ = false; }
      fase_ += paso_; if (fase_ >= 1) fase_ -= 1;
      if (k_ < N) v += ruido_[k_++] * nivelRuido_;
      for (int c = 0; c < canales; c++) sale[c][i] = c < 2 ? v : 0;
    }
  }
private:
  void afina(double hz) { paso_ = std::fmin(std::fmax(hz, 0.), hz_ / 2) / hz_; }
};
