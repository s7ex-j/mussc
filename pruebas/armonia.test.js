const test = require('node:test'),
  ok = require('node:assert');
global.M = require('../js/musica.js');
const A = require('../js/armonia.js'),
  l = M.leer,
  em = { r: 4, m: true },
  c = { r: 0, m: false };
test('grados', () => {
  ok.deepEqual(
    ['Em', 'B7', 'C', 'Gmaj7', 'F#m7b5'].map(x => A.romano(em, l(x))),
    ['i', 'V7', 'VI', 'IIImaj7', 'iiø7'],
  );
  ok.deepEqual(
    ['C', 'Am', 'Dm7', 'G7', 'Bdim', 'Bb'].map(x => A.romano(c, l(x))),
    ['I', 'vi', 'ii7', 'V7', 'vii°', '♭VII'],
  );
});
test('funciones', () => {
  const f = (k, x) => A.funcion(k, l(x)).f;
  ok.equal(['C', 'Am', 'Em', 'F', 'Dm', 'G7', 'Bdim'].map(x => f(c, x)).join(''), 'rrrmmtt');
  ok.equal(['Em', 'G', 'Am', 'C', 'D', 'B7', 'Bm'].map(x => f(em, x)).join(''), 'rrmmmtt');
  ok.deepEqual(A.funcion(c, l('A7')), { f: 't', a: 2 });
  ok.deepEqual(A.funcion(c, l('C7')), { f: 't', a: 5 });
  ok.equal(f(c, 'Fm'), 'c');
});
test('notas en común', () => ok.deepEqual(A.comunes(l('C'), l('Em')), [4, 7]));
test('repeticiones', () => {
  ok.deepEqual(A.dobla([...'abababcd']), [
    { a: 0, l: 2, n: 3 },
    { a: 6, l: 2, n: 1 },
  ]);
  ok.deepEqual(A.dobla([...'aabb']), [{ a: 0, l: 4, n: 1 }]);
  ok.deepEqual(A.dobla([...'aaaaaaaa']), [{ a: 0, l: 1, n: 8 }]);
  ok.deepEqual(A.dobla([...'abcdabce']), [{ a: 0, l: 8, n: 1 }]);
  ok.deepEqual(A.dobla([...'xabcdabcdabcd']), [
    { a: 0, l: 1, n: 1 },
    { a: 1, l: 4, n: 3 },
  ]);
  ok.deepEqual(A.dobla([]), []);
});
test('sílabas', () => {
  for (const x of [
    'des-pa-cio',
    'gui-ta-rra',
    'que',
    'rí-o',
    'can-ción',
    'es-tre-lla',
    'ma-ña-na',
    'nos',
    'ins-tan-te',
    'si-guien-te',
    'co-ra-zón',
    'le-er',
    'ciu-dad',
    'a-le-lu-ya',
    'muy',
  ])
    ok.equal(A.silabas(x.replace(/-/g, '')).join('-'), x);
});
test('nombres de nota según el acorde', () => {
  ok.equal(A.deletrea(61, l('A7'), true), 'C#');
  ok.equal(A.deletrea(63, l('B7'), false), 'D#');
  ok.equal(A.deletrea(68, l('E'), true), 'G#');
  ok.equal(A.deletrea(70, l('Gm'), true), 'Bb');
  ok.equal(A.deletrea(61, l('C'), true), 'Db');
});
