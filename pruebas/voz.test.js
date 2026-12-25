const test = require('node:test'),
  ok = require('node:assert');
global.M = require('../js/musica.js');
const V = require('../js/voz.js'),
  R = [43, 67];
test('todos los ejercicios caben en el registro', () => {
  for (const [k, e] of Object.entries(V.EJ)) {
    if (!e.pat) continue;
    for (const r of [R, [48, 62], [55, 84]])
      for (const m of [0.5, 1.5, 4]) {
        const v = V.vueltas(e, r, r[1], m),
          al = Math.max(...e.pat.map(x => x[0]));
        ok.ok(v.length >= 1, k);
        ok.ok(Math.min(...v) + Math.min(...e.pat.map(x => x[0])) >= r[0], k);
        if (r[1] - r[0] >= 18) ok.ok(Math.max(...v) + al <= r[1], k + ' ' + v);
      }
  }
});
test('sube hasta el techo que pide la canción y no más', () => {
  const v = V.vueltas(V.EJ.cinco, R, 62, 2);
  ok.equal(Math.max(...v) + 7, 62);
  ok.equal(v[0], 45);
});
test('los planes duran lo que dicen', () => {
  for (const [k, a, z] of [
    [5, 4.2, 6.5],
    [10, 8.5, 12],
    [20, 17, 23],
  ]) {
    const m = V.plan(k).reduce((s, x) => s + x.m, 0);
    ok.ok(m > a - 1 && m < z, k + ' ' + m);
  }
  ok.equal(V.plan(5, true).at(-1).id, 'frase');
});
test('la frase más alta de una canción', () => {
  const l = (t, m) => [0, 1, 2, 3, 4].map(i => ({ t: t + i * 0.5, d: 0.45, m: m + (i % 3) * 2 })),
    f = V.frase(
      [...l(0, 55), ...l(4, 62), ...l(8, 57)],
      [
        { t: 0, z: 4, x: 'uno', w: [] },
        { t: 4, z: 8, x: 'dos', w: [{ t: 4, x: 'dos' }] },
        { t: 8, z: 12, x: 'tres', w: [] },
      ],
      1,
    );
  ok.equal(f.d, 'dos');
  ok.equal(f.alto, 67);
  ok.equal(f.sil[0], 'dos');
  ok.equal(f.raices.at(-1), 63);
  ok.equal(V.frase([], []), null);
});
test('afinación', () => {
  const ns = [
      { t: 0, d: 1, m: 60 },
      { t: 1, d: 1, m: 62 },
    ],
    ms = Array.from({ length: 40 }, (_, i) => ({ t: i * 0.05, m: i < 20 ? 59.8 : 63 })),
    p = V.puntua(ns, ms);
  ok.equal(p.por[0], 1);
  ok.equal(p.por[1], 0);
  ok.ok(p.p > 0.45 && p.p < 0.55);
  ok.ok(V.puntua(ns, ms.slice(0, 20)).c < -15);
  ok.equal(V.puntua(ns, []).p, null);
});
test('tipo de voz', () => {
  ok.equal(V.tipo([43, 66]), 'un barítono');
  ok.equal(V.tipo([60, 84]), 'una soprano');
});
