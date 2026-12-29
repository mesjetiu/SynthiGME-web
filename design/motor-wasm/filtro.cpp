// El filtro: synthiFilter.worklet.js, cuenta por cuenta. Lo que significa cada cosa está explicado allí.
#include "comun.h"

constexpr double V_UNIDAD = 4;
constexpr double A0 = 0.06029739095712437, A1 = 0.4125907203610563, A2 = 0.7727156537429234;
constexpr double B0 = 0.21597144456092948, B1 = 0.6043586264658363, B2 = 0.9238861386532906;
constexpr double EXCESO_EN_LO_AGUDO = 1.2, CODO = 0.85;
constexpr int PUNTOS_POR_VOLTIO = 64;

/** En el orden en que los escribe envoltorio.js. */
struct ConfiguracionDelFiltro {
  double topeAlto, topeBajo;
  double voltiosPorOctava, poloUnidad, gananciaEnCero, gananciaMaxima, codoDeFrecuencia;
  double mando, divisor, pendiente, codoDeResonancia, resistencia;
  double celda, etapa, ruido;
  double tauChip, tauNivel, ganancia;
  double pasoAlto, resistenciaDeResponse, entradaDeEtapa, oscila, realimentacionCritica, reposo;
};

struct Filtro {
  ConfiguracionDelFiltro c;
  double fs, kChip, kNivel, corrienteEnLoAgudo, corriente;
  double g, polo, vuelta, sensible, lazo, sigue;
  double s[4], y4, c11, c5, ramas[16], crudo, sale;
  double *tablaG, *tablaSuena;
  bool pasoAlto;

  void vaciar() {
    for (double& x : s) x = 0;
    for (double& x : ramas) x = 0;
    sigue = y4 = c11 = c5 = crudo = sale = 0;
  }

  void tabular() {
    const int puntos = (int)ceil((c.topeAlto + c.topeBajo) * PUNTOS_POR_VOLTIO) + 4;
    tablaG = (double*)reservar(puntos * 8);
    tablaSuena = (double*)reservar(puntos * 8);
    for (int i = 0; i < puntos; i++) {
      const double ic2 = (i - 1) / (double)PUNTOS_POR_VOLTIO - c.topeBajo;
      const double celda = c.gananciaEnCero * pow(2, -ic2 / c.voltiosPorOctava);
      const double hz = c.poloUnidad * celda / pow(1 + pow(celda / c.gananciaMaxima, c.codoDeFrecuencia), 1 / c.codoDeFrecuencia);
      const double suena = menor(hz * c.oscila, 20000);
      tablaSuena[i] = suena;
      tablaG[i] = tan(M_PI * suena / (2 * fs)) * hz / suena;
    }
  }

  void ajustar(double voltios, double ic) {
    const double p = (entre(c.reposo - voltios, -c.topeBajo, c.topeAlto) + c.topeBajo) * PUNTOS_POR_VOLTIO + 1;
    const int k = p == p ? (int)p : 1;      // p ≥ 1: truncar es Math.floor
    const double t = p - k;
    const double a = -t * (t - 1) * (t - 2) / 6;
    const double b = (t + 1) * (t - 1) * (t - 2) / 2;
    const double cc = -(t + 1) * t * (t - 2) / 2;
    const double d = (t + 1) * t * (t - 1) / 6;
    const double* T = tablaG;
    g = a * T[k - 1] + b * T[k] + cc * T[k + 1] + d * T[k + 2];
    if (ic > corrienteEnLoAgudo) {
      const double* S = tablaSuena;
      const double suena = a * S[k - 1] + b * S[k] + cc * S[k + 1] + d * S[k + 2];
      if (suena > 8000) ic += (corrienteEnLoAgudo - ic) * menor(1, (suena - 8000) / 4000);
    }
    if (ic != corriente) {
      corriente = ic;
      vuelta = ic * c.resistencia;
      sensible = c.pendiente / (1 + ic / c.codoDeResonancia) * c.divisor;
    }
    polo = 1 / (1 + g);
    const double r = c.entradaDeEtapa;
    const double etapa = pasoAlto ? polo : r * g * polo;
    const double etapas = pasoAlto ? g * etapa * etapa * etapa * etapa : -etapa * etapa * etapa * etapa / r;
    lazo = etapas * vuelta * sensible;
  }

  double frenar(double esta, double va) {
    const double lejos = va < 0 ? -va : va;
    const double desde = mayor(CODO * c.etapa, esta < 0 ? -esta : esta);
    const double mas = lejos - desde;
    sigue = va - esta;
    if (mas <= 0) return va;
    const double hueco = mayor(0, c.etapa - desde);
    const double freno = hueco / (hueco + mas);
    const double llega = desde + mas * freno;
    const double y = va < 0 ? -llega : llega;
    sigue = (y - esta) * freno;
    return y;
  }

  inline double pasarPorElTope(double x) {
    const double techo = c.topeAlto, antes = crudo;
    double saleAhora = sale, y = x;
    if (x > techo || x < -techo || antes > techo || antes < -techo) {
      y = entre(x, -techo, techo);
      const double cuesta = x - antes;
      for (double borde = -techo; borde <= techo; borde += 2 * techo) {
        const double falta = (x - borde) / cuesta;
        if (!(falta >= 0 && falta < 1)) continue;
        const double giro = (x > borde) == (borde > 0) ? -cuesta : cuesta;
        const double resto = 1 - falta;
        saleAhora += giro * falta * falta * falta / 6;
        y += giro * resto * resto * resto / 6;
      }
    }
    crudo = x;
    sale = y;
    return saleAhora;
  }

  // `pasoAlto` es fijo en cada filtro: el bucle se compila dos veces, y la cuenta es la misma
  template <bool ALTO>
  void bloque(const float* entra, const float* control, int nControl, double response, const float* nivel, int nNivel, float* fuera, int n) {
    const double ic = c.mando * response / 10 / c.resistenciaDeResponse;
    ajustar(control[0] * V_UNIDAD, ic);
    const double celda = c.celda, etapa = c.etapa, r = c.entradaDeEtapa, ruido = c.ruido, ganancia = c.ganancia, alto = c.topeAlto;
    const double codo = CODO * etapa, kC = kChip, kN = kNivel;
    double g = this->g, polo = this->polo, vuelta = this->vuelta, sensible = this->sensible, lazo = this->lazo;
    double s0 = s[0], s1 = s[1], s2 = s[2], s3 = s[3], y4 = this->y4, c11 = this->c11, c5 = this->c5;
    double nivelAhora = nivel[0];
    uint64_t d0 = azar0, d1 = azar1;
    auto [a, a0, a1, a2, b, b0, b1, b2, p, p0, p1, p2, q, q0, q1, q2] = *reinterpret_cast<double (*)[16]>(ramas);

    for (int i = 0; i < n; i++) {
      if (nControl > 1 && i > 0 && control[i] != control[i - 1]) {
        ajustar(control[i] * V_UNIDAD, ic);
        g = this->g; polo = this->polo; vuelta = this->vuelta; sensible = this->sensible; lazo = this->lazo;
      }
      const double x1 = entre(entra ? -(double)entra[i] * V_UNIDAD : 0, -alto, alto) + (tirar(d0, d1) * 2 - 1) * ruido;

      const double na0 = a + A0 * (x1 - a0), na1 = a0 + A1 * (na0 - a1), na2 = a1 + A2 * (na1 - a2);
      const double nb0 = b + B0 * (x1 - b0), nb1 = b0 + B1 * (nb0 - b1), nb2 = b1 + B2 * (nb1 - b2);
      a = b = x1; a0 = na0; a1 = na1; a2 = na2; b0 = nb0; b1 = nb1; b2 = nb2;

      double primera = 0, y = 0;
      for (int os = 0; os < 2; os++) {
        primera = y;
        const double x = os == 0 ? a2 : b2;
        double v = y4, l0 = 0, l1 = 0, l2 = 0, l3 = 0;
        for (int vez = 0;; vez++) {
          const double th = vuelta > 0 ? tanhDeTabla(sensible * (v - c11)) : 0;
          double e = -vuelta * th;
          double llega = ALTO ? x : r * x + e;
          auto una = [&](double sk, double& luego) __attribute__((always_inline)) {
            const double esta = ALTO ? llega + sk : sk;
            const double pide = -(esta + (ALTO ? e : llega)) * polo;
            double sigue = g * (pide > celda ? celda : pide);
            y4 = esta + sigue;
            if (__builtin_expect((y4 > codo && sigue > 0) || (y4 < -codo && sigue < 0), 0)) {
              y4 = frenar(esta, y4);
              sigue = this->sigue;
            }
            if (ALTO) {
              luego = y4 + sigue - llega;
              llega = y4;
              e = 0;
            } else {
              const double queda = y4 + sigue;
              luego = queda > etapa ? etapa : (queda < -etapa ? -etapa : queda);
              llega = r * y4;
            }
          };
          una(s0, l0); una(s1, l1); una(s2, l2); una(s3, l3);
          const double falta = y4 - v;
          if (vez == 4 || !(vuelta > 0) || (falta < 1e-5 && falta > -1e-5)) break;
          v += falta / (1 - lazo * (1 - th * th));
        }
        s0 = l0; s1 = l1; s2 = l2; s3 = l3;
        y = y4 - c11;
        c11 += y * kC;
      }

      const double nq0 = q + B0 * (primera - q0), nq1 = q0 + B1 * (nq0 - q1), nq2 = q1 + B2 * (nq1 - q2);
      const double np0 = p + A0 * (y - p0), np1 = p0 + A1 * (np0 - p1), np2 = p1 + A2 * (np1 - p2);
      q = primera; p = y; q0 = nq0; q1 = nq1; q2 = nq2; p0 = np0; p1 = np1; p2 = np2;

      if (nNivel > 1) nivelAhora = nivel[i];
      const double ic4 = (q2 + p2) / 2 * nivelAhora - c5;
      c5 += ic4 * kN;
      fuera[i] = (float)(pasarPorElTope(ic4 * ganancia) / V_UNIDAD);
    }

    azar0 = d0; azar1 = d1;
    s[0] = s0; s[1] = s1; s[2] = s2; s[3] = s3; this->y4 = y4; this->c11 = c11; this->c5 = c5;
    const double quedan[16] = { a, a0, a1, a2, b, b0, b1, b2, p, p0, p1, p2, q, q0, q1, q2 };
    for (int i = 0; i < 16; i++) ramas[i] = quedan[i];
    if (!isfinite(this->y4 + this->c5 + crudo)) vaciar();
  }
};

SALE Filtro* filtro_nuevo(const ConfiguracionDelFiltro* c, double fs) {
  Filtro* f = (Filtro*)reservar(sizeof(Filtro));
  f->c = *c;
  f->fs = fs;
  f->pasoAlto = c->pasoAlto != 0;
  const double pedida = EXCESO_EN_LO_AGUDO * c->realimentacionCritica;
  f->corrienteEnLoAgudo = pedida / (c->pendiente * c->divisor * c->resistencia - pedida / c->codoDeResonancia);
  f->corriente = NAN;
  f->tabular();
  f->kChip = 1 - exp(-1 / (c->tauChip * fs * 2));
  f->kNivel = 1 - exp(-1 / (c->tauNivel * fs));
  f->vaciar();
  return f;
}
SALE void filtro_vaciar(Filtro* f) { f->vaciar(); }
/** `entra`, nulo si no hay nada enchufado; los controles, con una muestra o con las n. */
SALE void filtro_bloque(Filtro* f, const float* entra, const float* control, int nControl, float response, const float* nivel, int nNivel, float* fuera, int n) {
  if (f->pasoAlto) f->bloque<true>(entra, control, nControl, response, nivel, nNivel, fuera, n);
  else f->bloque<false>(entra, control, nControl, response, nivel, nNivel, fuera, n);
}
