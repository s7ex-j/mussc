const test = require('node:test'),
  ok = require('node:assert/strict');
global.M = require('../js/musica.js');
global.Armonia = require('../js/armonia.js');
const Canto = require('../js/canto.js');
const n = (t, d, m) => ({ t, d, m });

test('distancias dichas en tonos', () => {
  ok.deepEqual([0, 1, 2, 3, -4, 5, 12].map(Canto.dist), [
    'igual',
    'medio tono',
    'un tono',
    'tono y medio',
    '2 tonos',
    '2 tonos y medio',
    'una octava',
  ]);
});
test('frases, aire, saltos y sílabas', () => {
  const d = Canto.prepara(
    [n(1, 0.4, 60), n(1.5, 0.4, 62), n(2, 0.4, 69), n(4, 0.5, 64), n(4.6, 0.5, 64)],
    [
      {
        t: 1,
        w: [
          { t: 1, x: 'canta' },
          { t: 2, x: 'ya' },
        ],
      },
      { t: 4, w: [{ t: 4, x: 'luna' }] },
    ],
  );
  ok.equal(d.fr.length, 2);
  ok.deepEqual(
    d.n.map(x => x.s),
    ['can-', 'ta', 'ya', 'lu-', 'na'],
  );
  ok.equal(d.fr[0].salto, 7);
  ok.equal(d.fr[0].x, 'canta ya');
  ok.deepEqual(d.fr[1].aire, [3.1, 4]);
});
test('la siguiente nota dice si sube o baja, dentro de la frase', () => {
  const d = Canto.prepara([n(0, 1, 60), n(1, 1, 60), n(2, 1, 57), n(5, 1, 70)]);
  ok.equal(Canto.ahora(d, 0.5).d, -3);
  ok.equal(Canto.ahora(d, 2.5).fin, true);
  ok.equal(Canto.ahora(d, 9), null);
});
test('cantar en otra octava cuenta como la misma nota', () => {
  const d = Canto.prepara([n(0, 4, 67)]),
    ms = Array.from({ length: 20 }, (_, i) => ({ t: 0.2 + i * 0.1, m: 55.2 }));
  ok.equal(Canto.octava(d, ms), 12);
  ok.equal(Canto.octava(d, ms.slice(0, 3)), null);
});
test('tono que acomoda la canción al registro', () => {
  const d = Canto.prepara([n(0, 1, 59), n(1, 1, 71)]);
  ok.equal(Canto.acomoda(d, [47, 69]), -2);
  ok.equal(Canto.acomoda(d, [55, 72]), 0);
  ok.equal(Canto.acomoda(d, [60, 66]), null);
});
test('cambio entre acordes: qué nota se queda y cuál se mueve', () => {
  const c = Armonia.cambio(M.leer('G'), M.leer('D'));
  ok.deepEqual(
    c.map(x => x.d),
    [0, -1, -2],
  );
});
test('vueltas que se repiten', () => {
  const as = 'Em C G D Em C G D Am B7 Em C G D Am B7'
      .split(' ')
      .map(s => ({ s, g: { Em: 'i', C: 'VI', G: 'III', D: 'VII', Am: 'iv', B7: 'V7' }[s] })),
    v = Armonia.vueltas(as);
  ok.equal(v[0].l, 4);
  ok.deepEqual(v[0].en, [0, 4, 10]);
  ok.match(v[0].fama, /pop/);
});
