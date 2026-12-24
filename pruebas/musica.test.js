const { test } = require('node:test');
const assert = require('node:assert');
const M = require('../js/musica.js');
const { analizar, alinear, SR } = require('../js/motor.js');

// Pista sintetizada: tríada y bajo con armónicos, un golpe en cada pulso
function pista(acordes, bpm, porAcorde = 4) {
  const p = 60 / bpm,
    x = new Float32Array(Math.ceil(acordes.length * porAcorde * p * SR));
  acordes.forEach((c, i) => {
    const a = M.leer(c),
      ns = [36 + a.r, ...M.TIPOS[a.q].map(t => 60 + ((a.r + t) % 12))];
    for (let b = 0; b < porAcorde; b++) {
      const t0 = Math.floor((i * porAcorde + b) * p * SR);
      for (let k = 0; k < p * SR && t0 + k < x.length; k++) {
        const t = k / SR,
          e = Math.exp(-3 * t);
        for (const n of ns) {
          const f = 440 * 2 ** ((n - 69) / 12);
          for (let h = 1; h < 5; h++) x[t0 + k] += (e * 0.12 * Math.sin(2 * Math.PI * f * h * t)) / h;
        }
        if (k < 250) x[t0 + k] += 0.3 * Math.sin(k * k) * (1 - k / 250);
      }
    }
  });
  return x;
}

test('detecta tono y acordes', () => {
  const r = analizar(pista('Em C G D Em C G D Em C G D Em Em'.split(' '), 100));
  assert.equal(r.tono, 'Em');
  assert.ok(Math.abs(r.bpm - 100) <= 2, 'pulso ' + r.bpm);
  assert.deepEqual(
    r.acordes.slice(0, 4).map(a => a.c),
    ['Em', 'C', 'G', 'D'],
  );
});

test('encaja una hoja con repeticiones aunque esté en otro tono', () => {
  const hoja = M.deTexto('// [Em]uno [C]dos //\n[G]tres [D]cuatro');
  const r = alinear(pista('Fm C# Fm C# G# D#'.split(' '), 100), hoja);
  assert.equal(r.semis, 1);
  assert.deepEqual(
    r.rec.map(e => e.i),
    [0, 0, 1],
  );
});

test('lee una hoja con acordes encima', () => {
  const h = M.deHoja('INTRO: Em (x2) / C - G\nEm      G\nuna línea de letra');
  assert.ok(M.soloAcordes(h[0]));
  assert.deepEqual(
    h[1].c.map(c => [c.p, c.c]),
    [
      [0, 'Em'],
      [8, 'G'],
    ],
  );
});

test('transporta con la escritura correcta', () => {
  const k = M.moverTono(M.leerTono('Em'), 1);
  assert.equal(M.nombreTono(k), 'Fm');
  assert.equal(M.escribir(M.mover(M.leer('G'), 1), M.usaBem(k)), 'Ab');
  assert.deepEqual(M.postura(M.leer('C'), 'charango'), [0, 0, 0, 3, 0]);
});

test('arma líneas de letra desde palabras con tiempo', () => {
  const w = 'hola que tal'.split(' ').map((x, i) => ({ text: ' ' + x, timestamp: [i * 0.4, i * 0.4 + 0.3] }));
  const l = M.lineas([...w, { text: ' adiós', timestamp: [4, 4.5] }]);
  assert.deepEqual(
    l.map(x => x.x),
    ['Hola que tal', 'Adiós'],
  );
});
