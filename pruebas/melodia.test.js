const test = require('node:test'),
  assert = require('node:assert'),
  { melodia, SR } = require('../js/motor.js'),
  M = require('../js/musica.js');
globalThis.M = M;
const Arreglo = (globalThis.Arreglo = require('../js/arreglo.js')),
  Partitura = require('../js/partitura.js');

// Una voz sintética con vibrato: arpegio, nota repetida y silencio
const NOTAS = [
  [0.5, 0.5, 64],
  [1, 0.5, 67],
  [1.5, 0.5, 71],
  [2, 0.9, 71],
  [3.5, 0.5, 69],
  [4, 1, 52],
];
function canta() {
  const x = new Float32Array(SR * 6);
  for (const [t, d, m] of NOTAS) {
    let f = 0;
    for (let i = 0; i < d * 0.94 * SR; i++) {
      const s = i / SR;
      f += (2 * Math.PI * 440 * 2 ** ((m + 0.25 * Math.sin(2 * Math.PI * 5.5 * s) - 69) / 12)) / SR;
      const e = Math.min(1, s / 0.02, (d * 0.94 - s) / 0.02);
      for (let h = 1; h < 7; h++) x[Math.round(t * SR) + i] += ((0.3 * e) / h) * Math.sin(h * f);
    }
  }
  return x;
}
test('saca las notas cantadas con su comienzo', () => {
  const n = melodia(canta(), { pulsos: Array.from({ length: 13 }, (_, i) => i / 2), cortes: [2] });
  assert.deepEqual(
    n.map(x => x.m),
    NOTAS.map(x => x[2]),
  );
  n.forEach((x, i) => assert.ok(Math.abs(x.t - NOTAS[i][0]) < 0.06, `${x.t} y ${NOTAS[i][0]}`));
});
test('digitación de quena y tubos de zampoña', () => {
  assert.deepEqual(M.quena(67).h, [1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(M.quena(74).h, [1, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(M.quena(77).h, [1, 0.5, 0, 0, 0, 0, 0]);
  assert.equal(M.quena(79).oct, 1);
  assert.deepEqual(M.tubo(62), { f: 0, n: 1 });
  assert.deepEqual(M.tubo(64), { f: 1, n: 1 });
  assert.equal(M.tubo(65), null);
  // Fa menor sale cómoda un semitono más abajo, en Mi menor
  assert.equal(
    M.comodo(
      [53, 56, 58, 60, 63].map(m => ({ m, d: 1 })),
      'zampona',
    ),
    -1,
  );
});
const o = { t: Array.from({ length: 14 }, (_, i) => 1 + i * 0.5), unos: [0, 4, 6, 10], comp: 4 },
  suma = x => [...x.matchAll(/<duration>(\d+)</g)].reduce((s, q) => s + +q[1], 0);
test('la partitura respeta un compás cortado y sabe a qué hora suena cada pulso', () => {
  const R = Arreglo.rejas(o, 6, 120),
    ns = [
      { t: 1, d: 0.5, m: 72 },
      { t: 3, d: 1, m: 74 },
      { t: 4, d: 2, m: 76 },
    ],
    { xml, hora } = Partitura.deCancion({
      titulo: 'Prueba',
      o,
      k: { r: 0, m: false },
      bpm: 120,
      ac: [{ t: 1, a: M.leer('C') }],
      ev: Arreglo.para(ns, 'flauta', R),
      ins: 'flauta',
      fin: 6,
    });
  assert.equal(xml.match(/<measure /g).length, 3);
  assert.match(xml, /<measure number="2"><attributes><time><beats>2</);
  assert.match(xml, /<measure number="3"><attributes><time><beats>4</);
  assert.equal(hora(6), 4);
  for (const m of xml.split('<measure ').slice(1)) assert.ok([8, 16].includes(suma(m)), String(suma(m)));
});
test('la guitarra sale tocable: una nota por cuerda, en su tablatura', () => {
  // un Em rasgueado, con una nota de más que no cabe en la mano
  const R = Arreglo.rejas(o, 6, 120),
    ns = [40, 47, 52, 55, 59, 64, 79].map(m => ({ t: 1, d: 1, m })),
    ev = Arreglo.para(ns, 'guitarra', R);
  assert.equal(ev.length, 1);
  assert.equal(new Set(ev[0].cu.map(x => x.s)).size, ev[0].cu.length);
  assert.ok(ev[0].cu.length >= 5);
  ev[0].cu.forEach((x, i) => assert.equal(M.INSTR.guitarra.mi[x.s] + x.f, ev[0].ms[i]));
  const { xml } = Partitura.deCancion({ titulo: 'x', o, k: { r: 4, m: true }, bpm: 120, ev, ins: 'guitarra', fin: 6 });
  assert.match(xml, /<sign>TAB<\/sign>/);
  assert.match(xml, /<staff-lines>6</);
  assert.match(xml, /<string>6<\/string><fret>0</);
});
test('limpia armónicos y deja el bajo a una sola voz', () => {
  const b = Arreglo.depura(
    [
      [0, 1, 33, 0.8],
      [0.02, 0.9, 45, 0.5],
      [1, 0.5, 38, 0.7],
      [1, 0.04, 60, 0.9],
    ],
    'bajo',
  );
  assert.deepEqual(
    b.map(n => n.m),
    [33, 38],
  );
  assert.deepEqual(Arreglo.abre(Arreglo.cierra(b)), b);
});
