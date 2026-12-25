const test = require('node:test'),
  ok = require('node:assert/strict'),
  M = require('../js/musica.js');
const hoja = t => M.deHoja(t),
  pl = (t, o) => {
    const ls = hoja(t);
    return M.pliega(ls, [...ls.keys()], o);
  },
  ver = p => p.f.map(r => '/'.repeat(r.a) + r.i.join('-') + '/'.repeat(r.z)).join(' ') + (p.n > 1 ? ' x' + p.n : ''),
  bar = (t, c) => {
    const ls = hoja(t);
    return M.barras(ls, [...ls.keys()], c)
      .map(x =>
        x.gs
          ? x.gs
              .map(
                g =>
                  g.ms.map(m => (m.pc ? '%' : m.ps.map(p => (p ? ls[p.i].c[p.j].c : '/')).join(' '))).join(' | ') +
                  (g.n > 1 ? ' x' + g.n : ''),
              )
              .join(' + ')
          : 'suelta',
      )
      .join(' ; ');
  };

test('dos oraciones que se cantan dos veces cada una van entre rayas', () => {
  ok.equal(ver(pl('[Em]Luna\n[Em]Luna\n[G]Mar\n[G]Mar')), '//0-1// //2-3//');
  ok.equal(ver(pl('[Em]Luna\n[Em]¡Luna!\n[Em]Luna\n[G]Mar')), '///0-1-2/// 3');
});
test('la estrofa entera repetida lleva ×2', () => {
  ok.equal(ver(pl('[Em]Luna\n[G]Mar\n[Em]Luna\n[G]Mar')), '0-2 1-3 x2');
  ok.equal(ver(pl('[Em]A\n[Em]A\n[G]B\n[G]B\n[Em]A\n[Em]A\n[G]B\n[G]B')), '//0-4-1-5// //2-6-3-7// x2');
});
test('dos versos que vuelven dentro de una estrofa más larga', () => {
  const t = '[Em]a\n[G]b\n[Em]a\n[G]b\n[C]c';
  ok.equal(ver(pl(t)), '//0-2 1-3// 4');
  ok.equal(ver(pl(t, { k: 1 })), '0 1 2 3 4');
});
test('con otros acordes no es la misma frase; sin acordes, sí', () => {
  ok.equal(ver(pl('[Em]Luna\n[G]Luna')), '0 1');
  ok.equal(ver(pl('[Em]Luna\nLuna')), '//0-1//');
});
test('rayas escritas a mano', () => {
  ok.equal(ver(pl('// [Em]Luna //\n// [G]Mar //')), '//0// //1//');
  ok.equal(ver(pl('// [Em]Luna\n[G]Mar //')), '0 1 x2');
  ok.equal(ver(pl('// [Em]Luna\n[G]Mar //\n[C]Sol')), '//0 1// 2');
  ok.equal(ver(pl('[Em]Luna (x2)\n[G]Mar x3')), '//0// ///1///');
  ok.equal(ver(pl('[Em]Luna bis')), '//0//');
  ok.equal(M.veces(hoja('[Em]Luna\n(x2)')[1]), 2);
});
test('orden de las líneas al ubicar la grabación', () => {
  ok.deepEqual(M.recorrido(hoja('[Em]a\n[G]b\nx2\n\n// [C]c //')), [0, 1, 0, 1, 4, 4]);
  ok.deepEqual(M.recorrido(hoja('// [Em]a\n[G]b //\n[C]c')), [0, 1, 0, 1, 2]);
});
test('compases escritos a mano', () => {
  ok.equal(bar('| Em / Bm / | % | C / / G |'), 'Em / Bm / | % | C / / G');
  ok.equal(bar('| Em | Bm C | Am G F E |'), 'Em / / / | Bm / C / | Am G F E');
  ok.equal(bar('||: Em Bm | C G :|| x3'), 'Em / Bm / | C / G / x3');
  ok.equal(bar('||: Em | C :|| Am | B7 |'), 'Em / / / | C / / / x2 + Am / / / | B7 / / /');
  ok.equal(bar('INTRO: | Em | C | x4'), 'Em / / / | C / / / x4');
  ok.equal(bar('Em / / / Bm / / /'), 'Em / / / | Bm / / /');
  ok.equal(bar('Em / / Bm / /', 3), 'Em / / | Bm / /');
  ok.equal(bar('// | Em | C | //'), 'Em / / / | C / / / x2');
  ok.equal(bar('| Em / / | C / / |'), 'Em / / | C / /');
  ok.equal(bar('||: Em | C |\n| G | D :||'), 'Em / / / | C / / / | G / / / | D / / / x2');
  ok.equal(bar('| Em | C |\n| % |'), 'Em / / / | C / / / + %');
});
test('sin compases claros se deja como fila de acordes', () => {
  ok.equal(bar('Em Bm C G x3'), 'suelta');
  ok.equal(bar('Em / Bm / C'), 'suelta');
});
test('lo escrito sobrevive a editar y guardar', () => {
  for (const t of ['| Em / Bm / | % |', '||: Em Bm | C G :|| x3', 'Em / / / Bm / / /']) ok.equal(bar(M.aTexto(hoja(t))), bar(t));
});
test('# nombra una parte aunque no haya acordes entre corchetes', () => {
  ok.deepEqual(hoja('# Intro\n| Em | C |')[0], { s: 'Intro' });
});
