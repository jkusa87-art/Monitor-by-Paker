/* Monitor by Paker — obliczenia testu wydajności (osobny wątek). Liczby całkowite, zmiennoprzecinkowe i praca na pamięci w stałych proporcjach. */
'use strict';
const mem = new Uint32Array(1 << 18);
let sink = 0;
function round(seed) {
  let h = seed | 0;
  for (let i = 0; i < 40000; i++) { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h = Math.imul(h, 0x9E3779B1) + i | 0; }
  let n = 0;
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const cr = x / 6 - 1.5, ci = y / 6 - 1; let a = 0, b = 0, k = 0;
    while (k < 200 && a * a + b * b < 4) { const t = a * a - b * b + cr; b = 2 * a * b + ci; a = t; k++; }
    n += k;
  }
  let p = h & 0x3FFFF;
  for (let i = 0; i < 12000; i++) { p = (Math.imul(p, 1103515245) + 12345 + mem[p]) & 0x3FFFF; mem[p] = mem[p] + n + i | 0; }
  sink ^= h ^ n ^ p;
}
onmessage = (e) => {
  const ms = Math.min(Math.max(+e.data.ms || 0, 200), 600000), t0 = performance.now(); let n = 0;
  for (let i = 0; i < 60; i++) round(i);              // rozgrzewka: silnik kończy optymalizację przed pomiarem
  const t1 = performance.now();
  while (performance.now() - t1 < ms) { round(n); n++; }
  postMessage({ rate: n / ((performance.now() - t1) / 1000), sink, warm: t1 - t0 });
};
