import { FS } from '../../tests/mocks/motorDeAudio.js';

const dB = (v) => (v > 0 ? 20 * Math.log10(v) : -99).toFixed(0);

/** Los tonos más fuertes de un trozo, en Hz. */
export function tonos(x, cuantos = 6) {
  const n = 16384, re = new Float64Array(n), im = new Float64Array(n);
  for (let k = 0; k < n; k++) re[k] = (x[k] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * k / n));
  for (let k = 0, j = 0; k < n; k++) { if (k < j) [re[k], re[j]] = [re[j], re[k]]; let m = n >> 1; while (m >= 1 && j & m) { j ^= m; m >>= 1; } j |= m; }
  for (let l = 2; l <= n; l <<= 1) for (let k = 0; k < n; k += l) for (let j = 0; j < l / 2; j++) {
    const a = -2 * Math.PI * j / l, c = Math.cos(a), s = Math.sin(a), p = k + j, q = p + l / 2;
    const r = re[q] * c - im[q] * s, t = re[q] * s + im[q] * c;
    re[q] = re[p] - r; im[q] = im[p] - t; re[p] += r; im[p] += t;
  }
  const m = Array.from({ length: n / 2 }, (_, k) => Math.hypot(re[k], im[k]) * 4 / n);
  return m.map((v, k) => [v, k * FS / n]).filter(([v], k) => k > 2 && v >= m[k - 1] && v > (m[k + 1] ?? 0)).sort((a, b) => b[0] - a[0]).slice(0, cuantos).map(([v, f]) => `${f.toFixed(0)}(${dB(v)})`);
}
