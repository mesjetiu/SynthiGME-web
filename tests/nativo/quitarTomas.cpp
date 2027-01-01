// Quitar las tomas en el peor momento: en cuanto el sonido dice que ya calla, con su bloque (media rampa) sin entregar todavía. Lo mira tomas.test.js en lo que queda grabado de «Out 1».
#include "../../nativo/salida_jack.h"
struct Medio : Fuente {
  std::atomic<int> paso{0};                                // 0, suena; 1, que calle; 2, callado
  void prepara(double) override {}
  void suena(float* const* sale, int canales, int n) override {
    const int p = paso; for (int c = 0; c < canales; c++) for (int i = 0; i < n; i++) sale[c][i] = p == 0 || (p == 1 && i < n / 2) ? 0.5f : 0;
    if (p == 1) { paso = 2; std::this_thread::sleep_for(std::chrono::milliseconds(20)); }
  }
};
int main() {
  const auto espera = [](int k) { std::this_thread::sleep_for(std::chrono::milliseconds(k)); };
  static Nucleo n; static Medio m; n.otra = &m; static SalidaJack j; bool hay;
  if (const auto mal = j.abre(n, "", 4096, 2, hay); !mal.empty()) { std::puts(mal.c_str()); return 1; }
  j.crea(); j.reparte(true); espera(300); m.paso = 1; while (m.paso != 2) std::this_thread::yield();
  j.reparte(false); j.quita(); espera(100); j.cierra(); return 0;
}
