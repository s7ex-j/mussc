const test = require('node:test'),
  ok = require('node:assert');
global.M = require('../js/musica.js');
global.Armonia = require('../js/armonia.js');
const L = require('../js/lienzo.js'),
  ac = ['Em', 'C', 'C', 'G', 'D', 'Em'].map((c, i) => ({ t: i * 2, a: M.leer(c) }));
test('une acordes iguales, mide y cuenta los cambios', () => {
  const d = L.prepara({
    pistas: {
      voz: [
        { t: 0.1, d: 1, m: 64 },
        { t: 1.2, d: 0.5, m: 66 },
      ],
    },
    ac,
    k: { r: 4, m: true },
    o: {},
    fin: 12,
  });
  ok.equal(d.as.length, 5);
  ok.equal(d.as[1].z, 6);
  ok.equal(d.est.get('4m'), 4);
  ok.equal(d.cam.length, 4);
  ok.deepEqual(
    d.l[0].v.map(n => n.de),
    [true, false],
  );
  ok.equal(d.en(5), 1);
  ok.equal(d.en(-1), -1);
});
test('relativos en el mismo gajo y vecinos a una quinta', () => {
  ok.equal(L.lug(L.casa(M.leer('C'))), L.lug(L.casa(M.leer('Am'))));
  ok.equal(L.lug(L.casa(M.leer('G'))), 1);
  ok.deepEqual(L.casa(M.leer('Bdim')), { r: 7, m: false });
});
