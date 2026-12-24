const test = require('node:test'),
  assert = require('node:assert'),
  Arma = require('../js/arma.js');

// Lo que oirían tres pasadas de una canción inventada, cada una con sus propios errores
const verso = (t, x, p = 0.45) => x.split(' ').map((w, i) => [w, t + i * p, t + i * p + 0.3, 0.9]);
const pasada = cambia =>
  [
    [10, 'La luna baja al río temprano,'],
    [16, 'canta conmigo la madrugada.'],
    [22, 'La luna baja al río temprano,'],
    [28, 'canta conmigo la madrugada.'],
    [40, 'Traigo una carta vieja en la mano,'],
    [46, 'canta conmigo la madrugada.'],
  ].map(([t, x], i) => verso(t, cambia(x, i)));
const oido = [
  pasada((x, i) => (i === 1 ? x.replace('canta', 'manta') : x)),
  pasada((x, i) => (i === 3 ? x.replace('conmigo ', '') : i === 1 ? x.replace('canta', 'santa') : x)),
  pasada((x, i) => (i === 0 ? x.replace('temprano', 'temprana') : x)),
];
test('las repeticiones corrigen lo que una pasada oyó mal', () => {
  const V = Arma.letra(oido);
  assert.equal(V.length, 6);
  assert.deepEqual(
    V.map(v => v.x),
    [
      'La luna baja al río temprano',
      'Canta conmigo la madrugada',
      'La luna baja al río temprano',
      'Canta conmigo la madrugada',
      'Traigo una carta vieja en la mano',
      'Canta conmigo la madrugada',
    ],
  );
});
test('coloca cada acorde sobre la palabra que suena y separa las partes', () => {
  const pulsos = Array.from({ length: 110 }, (_, i) => i * 0.5),
    det = {
      pulsos,
      compas: 4,
      dur: 55,
      acordes: [
        { t: 0, c: 'Am' },
        { t: 10, c: 'C' },
        { t: 11, c: 'G' },
        { t: 16, c: 'Am' },
      ],
    },
    h = Arma.hoja(Arma.letra(oido), det),
    l = h.find(q => /^La luna/.test(q.x));
  assert.equal(h[0].s, 'Intro');
  assert.deepEqual(
    l.c.map(c => [c.c, l.x.slice(c.p).split(' ')[0]]),
    [
      ['C', 'La'],
      ['G', 'baja'],
    ],
  );
});
