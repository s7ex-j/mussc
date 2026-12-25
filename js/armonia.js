// Lectura de la armonía: qué hace cada acorde en su tono, qué notas comparte con el siguiente
// y cómo se repiten los compases de una parte sin letra.
const Armonia = (() => {
  const T = a => M.TIPOS[a.q] || [0, 4, 7],
    notas = a => [...new Set(T(a).map(x => M.mod(x + a.r)))],
    menor = a => T(a).includes(3) && !T(a).includes(4),
    dism = a => menor(a) && T(a).includes(6) && !T(a).includes(7),
    dom = a => T(a).includes(4) && T(a).includes(10);
  const MAY = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'],
    MEN = ['I', '♭II', 'II', 'III', '♯III', 'IV', '♯IV', 'V', 'VI', '♯VI', 'VII', '♯VII'];
  // grado en números romanos: minúscula si es menor
  function romano(k, a) {
    const g = (k.m ? MEN : MAY)[M.mod(a.r - k.r)],
      n = menor(a) ? g.toLowerCase() : g;
    return a.q === 'm7b5' ? n + 'ø7' : n + (dism(a) ? '°' : '') + a.q.replace(/^m(?!aj)|^dim/, '');
  }
  // acordes propios del tono, con su función: r reposo, m movimiento, t tensión
  const PROPIOS = {
    may: { '0M': 'r', '9m': 'r', '4m': 'r', '5M': 'm', '2m': 'm', '7M': 't', '11d': 't' },
    men: { '0m': 'r', '3M': 'r', '5m': 'm', '2d': 'm', '8M': 'm', '10M': 'm', '7m': 't', '7M': 't', '11d': 't' },
  };
  const clase = a => (dism(a) ? 'd' : menor(a) ? 'm' : 'M');
  // { f: r|m|t|c, a: raíz hacia la que empuja, si empuja }
  function funcion(k, a) {
    const P = PROPIOS[k.m ? 'men' : 'may'],
      d = M.mod(a.r - k.r),
      f = P[d + clase(a)],
      ha = M.mod(a.r + 5),
      dh = M.mod(ha - k.r);
    // la séptima de dominante sobre otro grado pide su propia quinta
    const sec = clase(a) === 'M' && d !== 7 && (P[dh + 'M'] || P[dh + 'm']);
    if (f === 't') return { f, a: d === 11 ? k.r : ha };
    if (sec && dom(a) && !(k.m && d === 10)) return { f: 't', a: ha };
    if (f) return { f };
    if (sec) return { f: 't', a: ha };
    return { f: 'c' };
  }
  const comunes = (a, b) => notas(a).filter(x => notas(b).includes(x));
  const NOM = { r: 'Reposo', m: 'Movimiento', t: 'Tensión', c: 'Color' };
  // Una frase corta para quien no estudió armonía
  function frase(k, a, sig, nom) {
    const { f, a: ha } = funcion(k, a);
    if (f === 'r')
      return M.mod(a.r - k.r)
        ? `Suena a casa: comparte notas con ${nom({ r: k.r, q: k.m ? 'm' : '' })}.`
        : 'La casa: aquí descansa la canción.';
    if (f === 'm') return 'Sale de casa y prepara lo que viene.';
    if (f === 't') {
      const x = nom({ r: ha, q: '' });
      if (!sig) return `Empuja hacia ${x}.`;
      return M.mod(sig.r) === ha ? `Empuja hacia ${nom(sig)}, y ahí va.` : `Empuja hacia ${x}, pero sigue ${nom(sig)}.`;
    }
    return 'Viene de fuera del tono: da un color distinto.';
  }

  // Compases iguales seguidos se escriben una vez. ms: firma de cada compás.
  // Devuelve grupos [{ a, l, n }]: desde el compás a, l compases que suenan n veces
  function dobla(ms) {
    const N = ms.length,
      mj = Array(N + 1).fill(null);
    mj[N] = { c: 0 };
    for (let i = N - 1; i >= 0; i--) {
      mj[i] = { c: mj[i + 1].c + 1, l: 1, n: 1 };
      for (let l = 1; l <= 16 && i + 2 * l <= N; l++) {
        let n = 1;
        while (i + (n + 1) * l <= N && ms.slice(i, i + l).every((x, q) => x === ms[i + n * l + q])) {
          n++;
          // un solo compás repetido pocas veces se lee mejor con el signo de repetir compás
          if (l === 1 && n < 5) continue;
          if (n * l < 4) continue;
          const c = l + 0.9 + mj[i + n * l].c;
          if (c < mj[i].c) mj[i] = { c, l, n };
        }
      }
    }
    const o = [];
    for (let i = 0; i < N;) {
      const { l, n } = mj[i],
        u = o[o.length - 1];
      if (n === 1 && u?.n === 1) u.l++;
      else o.push({ a: i, l, n });
      i += l * n;
    }
    return o;
  }

  // Sílabas de una palabra en español, para poner una bajo cada nota
  function silabas(w) {
    const V = 'aeiouáéíóúüAEIOUÁÉÍÓÚÜ',
      F = 'aeoáéíóúAEOÁÉÍÓÚ',
      es = (x, i, l) => V.includes(x) || (/y/i.test(x) && !(l[i + 1] && V.includes(l[i + 1]))),
      l = [...w],
      nu = [];
    for (let i = 0; i < l.length; i++) {
      if (!es(l[i], i, l)) continue;
      if (/[uU]/.test(l[i]) && /[qgQG]/.test(l[i - 1] || '') && /[eiéíEIÉÍ]/.test(l[i + 1] || '')) continue; // que, gui
      const u = nu[nu.length - 1];
      // dos vocales juntas son una sílaba salvo que las dos sean fuertes
      if (u && u[1] === i - 1 && !(F.includes(l[i]) && F.includes(l[i - 1]))) u[1] = i;
      else nu.push([i, i]);
    }
    if (nu.length < 2) return [w];
    const o = [];
    let a = 0;
    for (let k = 1; k < nu.length; k++) {
      let z = nu[k][0];
      if (/[uU]/.test(l[z - 1] || '') && /[qgQG]/.test(l[z - 2] || '')) z--;
      const c = z - nu[k - 1][1] - 1,
        par = (l[z - 2] + l[z - 1]).toLowerCase(),
        junto = c > 1 && /^([pbcgf][rl]|[td]r|ch|ll|rr)$/.test(par),
        co = c === 0 ? z : junto ? z - 2 : z - 1;
      o.push(l.slice(a, co).join(''));
      a = co;
    }
    o.push(l.slice(a).join(''));
    return o;
  }
  // Nombre de una nota según el acorde que suena: en Em, el B7 lleva D#; en Dm, el A7 lleva C# y no Db
  function deletrea(m, a, bem) {
    const n = M.nom(m, bem);
    if (!a) return n;
    const L = 'CDEFGAB',
      S = [0, 2, 4, 5, 7, 9, 11],
      i = T(a).findIndex(x => M.mod(x + a.r) === M.mod(m));
    if (i < 0) return n;
    const iv = T(a)[i],
      paso = { 0: 0, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: a.q === 'dim7' ? 6 : 5, 10: 6, 11: 6 }[iv],
      r = L.indexOf(M.nom(a.r, bem)[0]),
      q = (r + paso) % 7,
      al = M.mod(m - S[q] + 6) - 6;
    return Math.abs(al) > 1 ? n : L[q] + (al === 1 ? '#' : al === -1 ? 'b' : '');
  }
  return { notas, menor, dism, romano, funcion, comunes, frase, dobla, silabas, deletrea, NOM };
})();
if (typeof module !== 'undefined') module.exports = Armonia;
