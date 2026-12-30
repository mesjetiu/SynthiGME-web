// Piezas de circuito que comparten varios módulos. En sus worklets está cada una copiada, con las mismas cuentas: si allí cambia en uno,
// aquí cambia para todos.
#pragma once
#include <math.h>

namespace grafo {

/** Un operacional que topa: recorte duro con las esquinas redondeadas, una muestra tarde */
struct Tope {
  double techo, crudo = 0, sale = 0;
  double pasar(double x) {
    const double antes = crudo;
    double fuera = sale, y = x;
    if (x > techo || x < -techo || antes > techo || antes < -techo) {
      y = x > techo ? techo : (x < -techo ? -techo : x);
      const double pendiente = x - antes;
      for (double borde = -techo; borde <= techo; borde += 2 * techo) {
        const double falta = (x - borde) / pendiente;
        if (!(falta >= 0 && falta < 1)) continue;
        const double giro = (x > borde) == (borde > 0) ? -pendiente : pendiente, resto = 1 - falta;
        fuera += giro * falta * falta * falta / 6;
        y += giro * resto * resto * resto / 6;
      }
      fuera = fuera > techo ? techo : (fuera < -techo ? -techo : fuera);
      y = y > techo ? techo : (y < -techo ? -techo : y);
    }
    crudo = x; sale = y;
    return fuera;
  }
  /** Tras una muestra rota, de cero */
  void sanear() { if (!isfinite(crudo) || !isfinite(sale)) crudo = sale = 0; }
};

/** La red pasiva de Colour (ruido) y de Filter (canal de salida), nudo a nudo. La posición, de −1 a 1 */
struct RedDeFiltro {
  double G, gc, mando, j1 = 0, j2 = 0, A, B, su, s1, s2, posicion;
  void poner(double p) {
    const double giro = ((p < -1 ? -1 : (p > 1 ? 1 : p)) + 1) / 2;
    const double gx = 1 / fmax(1, mando * giro), gy = 1 / fmax(1, mando * (1 - giro));
    A = 1 / (G + gx + gc);
    B = 1 / (2 * G + gy + gc);
    const double D = 1 / (gc + G - gc * gc * A - G * G * B);
    su = D * G * (gc * A + G * B);
    s1 = D * (gc * A - 1);
    s2 = D * G * B;
    posicion = p;
  }
  double pasar(double u) {
    const double S = su * u + s1 * j1 + s2 * j2, X = A * (G * u + j1 + gc * S), Y = B * (G * u + j2 + G * S);
    j1 = 2 * gc * (X - S) - j1;
    j2 = 2 * gc * Y - j2;
    return S;
  }
  double entrada() const {
    const double R = 1 / G, x = R + mando * (posicion + 1) / 2, y = R + mando * (1 - posicion) / 2;
    return x * y / (x + y);
  }
};

}  // namespace grafo
