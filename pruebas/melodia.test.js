const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  { melodia, SR } = require('../js/motor.js'),
  M = require('../js/musica.js');
globalThis.M = M;
const Partitura = new Function(fs.readFileSync(__dirname + '/../js/partitura.js', 'utf8') + ';return Partitura')();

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
test('la partitura respeta un compás cortado y sabe a qué hora suena cada pulso', () => {
  const t = Array.from({ length: 14 }, (_, i) => 1 + i * 0.5),
    { xml, hora } = Partitura.deCancion({
      titulo: 'Prueba',
      o: { t, unos: [0, 4, 6, 10], comp: 4 },
      k: { r: 0, m: false },
      bpm: 120,
      ac: [{ t: 1, a: M.leer('C') }],
      mel: [
        { t: 1, d: 0.5, m: 72 },
        { t: 3, d: 1, m: 74 },
        { t: 4, d: 2, m: 76 },
      ],
      fin: 6,
    });
  assert.equal(xml.match(/<measure /g).length, 3);
  assert.match(xml, /<measure number="2"><attributes><time><beats>2</);
  assert.match(xml, /<measure number="3"><attributes><time><beats>4</);
  assert.equal(hora(6), 4);
  for (const m of xml.split('<measure ').slice(1)) {
    const d = [...m.matchAll(/<duration>(\d+)</g)].reduce((s, x) => s + +x[1], 0);
    assert.ok(d === 16 || d === 8, String(d));
  }
});
