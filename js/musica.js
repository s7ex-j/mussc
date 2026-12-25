// Teoría musical: acordes, tonos, cejilla, digitaciones e importación de hojas. Sin dependencias del navegador.
const M = (() => {
  const SOS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const BEM = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const LAT = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
  const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const TIPOS = {
    '': [0, 4, 7],
    m: [0, 3, 7],
    7: [0, 4, 7, 10],
    m7: [0, 3, 7, 10],
    maj7: [0, 4, 7, 11],
    sus4: [0, 5, 7],
    sus2: [0, 2, 7],
    dim: [0, 3, 6],
    aug: [0, 4, 8],
    6: [0, 4, 7, 9],
    m6: [0, 3, 7, 9],
    add9: [0, 4, 7, 2],
    9: [0, 4, 7, 10, 2],
    m9: [0, 3, 7, 10, 2],
    '7sus4': [0, 5, 7, 10],
    m7b5: [0, 3, 6, 10],
    dim7: [0, 3, 6, 9],
    5: [0, 7],
    maj9: [0, 4, 7, 11, 2],
    mmaj7: [0, 3, 7, 11],
  };
  const mod = n => ((n % 12) + 12) % 12;
  const mod2 = (n, k) => ((n % k) + k) % k;
  const nota = s => {
    let n = NAT[s[0]];
    for (const a of s.slice(1)) n += a === '#' ? 1 : -1;
    return mod(n);
  };
  const RE =
    /^([A-G][#b]?)(maj7|maj9|M7|mmaj7|m7b5|min7|min|m7|m9|m6|m|dim7|dim|°|aug|\+|7sus4|sus4|sus2|sus|add9|9|7|6|5)?(?:\/([A-G][#b]?))?$/;
  const LRE = /^(Do|Re|Mi|Fa|Sol|La|Si)([#b]?)(.*)$/;
  const ALIAS = { M7: 'maj7', min7: 'm7', min: 'm', '°': 'dim', '+': 'aug', sus: 'sus4' };
  function leer(txt) {
    // "Em7/G" o "Mim7" -> {r,q,b}
    let s = txt.trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    const l = LRE.exec(s);
    if (l) {
      const inv = Object.fromEntries(Object.entries(LAT).map(([a, b]) => [b, a]));
      s = inv[l[1]] + l[2] + l[3].replace(/\/(Do|Re|Mi|Fa|Sol|La|Si)/, (_, x) => '/' + inv[x]);
    }
    const m = RE.exec(s);
    if (!m) return null;
    const q = m[2] || '';
    return { r: nota(m[1]), q: ALIAS[q] || q, b: m[3] ? nota(m[3]) : null };
  }
  const BEMOLES = new Set([1, 3, 5, 8, 10]); // mayores que se escriben con bemoles
  const usaBem = k => BEMOLES.has(k.m ? mod(k.r + 3) : k.r);
  const nom = (n, bem, lat) => {
    const s = (bem ? BEM : SOS)[mod(n)];
    return lat ? LAT[s[0]] + s.slice(1) : s;
  };
  const escribir = (a, bem, lat) => nom(a.r, bem, lat) + a.q + (a.b != null ? '/' + nom(a.b, bem, lat) : '');
  const mover = (a, n) => ({ r: mod(a.r + n), q: a.q, b: a.b == null ? null : mod(a.b + n) });
  const leerTono = s => {
    const a = leer(s || '');
    return a ? { r: a.r, m: a.q[0] === 'm' && !a.q.startsWith('maj') } : null;
  };
  const nombreTono = (k, lat) => nom(k.r, usaBem(k), lat) + (k.m ? 'm' : '');
  const moverTono = (k, n) => ({ r: mod(k.r + n), m: k.m });
  const menor = q => /^(m(?!aj)|dim)/.test(q);
  const simple = a => ({ r: a.r, q: a.q.startsWith('dim') || a.q === 'm7b5' ? 'dim' : menor(a.q) ? 'm' : '', b: null });
  // Papel del acorde dentro del tono: 1 a 7 (0 si es ajeno). No cambia al transportar.
  const GRADO = [1, 2, 2, 3, 3, 4, 0, 5, 6, 6, 7, 7];
  const grado = (a, k) => (k ? GRADO[mod(a.r - k.r)] : 0);

  // Tono más probable. lista: [{a, w}] con w = duración o número de apariciones
  const MAY = {
    0: ['', 1.35],
    2: ['m', 1],
    4: ['m', 0.9],
    5: ['', 1.1],
    7: ['', 1.15],
    9: ['m', 1.05],
    11: ['dim', 0.5],
    10: ['', 0.45],
  };
  const MEN = { 0: ['m', 1.35], 3: ['', 1], 5: ['m', 1.05], 7: ['m', 0.95], 8: ['', 1.05], 10: ['', 1.05], 2: ['dim', 0.5] };
  function tono(lista) {
    if (!lista.length) return null;
    const tot = lista.reduce((s, x) => s + x.w, 0);
    let mejor = null;
    for (let r = 0; r < 12; r++)
      for (const m of [false, true]) {
        const T = m ? MEN : MAY;
        let p = 0;
        for (const { a, w } of lista) {
          const g = T[mod(a.r - r)],
            q = simple(a).q,
            sus = /^(sus|5|7sus)/.test(a.q);
          if (g && (g[0] === q || sus)) p += w * g[1];
          else if (m && mod(a.r - r) === 7 && q === '')
            p += w * 1.25; // dominante de menor armónica
          else p -= w * 0.5;
        }
        p /= tot;
        const es = a => a.r === r && menor(a.q) === m;
        if (es(lista[0].a)) p += 0.07;
        if (es(lista[lista.length - 1].a)) p += 0.13;
        if (!mejor || p > mejor.p) mejor = { r, m, p };
      }
    return { r: mejor.r, m: mejor.m };
  }

  // ---- Instrumentos. tr: semitonos que hay que sumar para que lea y suene igual que el grupo
  const INSTR = {
    // mi: notas reales de las cuerdas al aire; ra: de qué nota a qué nota llega para tocar melodías
    guitarra: { n: 'Guitarra', cu: [4, 9, 2, 7, 11, 4], mi: [40, 45, 50, 55, 59, 64], ra: [40, 79], capo: 1 },
    charango: { n: 'Charango', cu: [7, 0, 4, 9, 4], mi: [67, 72, 76, 69, 76], ra: [67, 88], capo: 1 },
    piano: { n: 'Piano', te: 1, ra: [53, 88] },
    bajo: { n: 'Bajo', cu: [4, 9, 2, 7], mi: [28, 33, 38, 43], ra: [28, 55], bajo: 1 },
    quena: { n: 'Quena', ra: [67, 91] },
    zampona: { n: 'Zampoña', ra: [62, 83] },
    voz: { n: 'Voz' },
    saxoalto: { n: 'Saxo alto', tr: 9, ra: [49, 80] },
    saxotenor: { n: 'Saxo tenor', tr: 2, ra: [44, 75] },
    trompeta: { n: 'Trompeta o clarinete', tr: 2, ra: [54, 82] },
    flauta: { n: 'Flauta o violín', ra: [60, 93] },
  };
  // Quena en Sol: agujeros de arriba abajo (pulgar y seis de adelante). 1 tapado, 0 abierto, .5 a la mitad
  function quena(m) {
    const n = mod(m - 7),
      ab = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6][n];
    return { h: [1, 1, 1, 1, 1, 1, 1].map((_, i) => 1 - Math.max(0, Math.min(1, ab - (6 - i)))), oct: Math.floor((m - 67) / 12) };
  }
  // Zampoña malta en Sol mayor / Mi menor: siete tubos en arca y seis en ira
  const ARCA = [62, 66, 69, 72, 76, 79, 83],
    IRA = [64, 67, 71, 74, 78, 81];
  const tubo = m =>
    ARCA.includes(m) ? { f: 0, n: ARCA.indexOf(m) + 1 } : IRA.includes(m) ? { f: 1, n: IRA.indexOf(m) + 1 } : null;
  // Lleva una melodía al registro del instrumento. Lo que aún se sale baja o sube una octava
  function registro(ms, ins) {
    const ra = INSTR[ins]?.ra;
    if (!ra || !ms.length) return ms;
    let mj = [-1, 0];
    for (let k = -4; k <= 4; k++) {
      const v = ms.filter(m => m + 12 * k >= ra[0] && m + 12 * k <= ra[1]).length - Math.abs(k) * 0.01;
      if (v > mj[0]) mj = [v, k];
    }
    return ms.map(m => {
      m += 12 * mj[1];
      while (m < ra[0]) m += 12;
      while (m > ra[1]) m -= 12;
      return m;
    });
  }
  // Cuánto hay que mover la canción para que salga sin medios agujeros o sin notas que falten. ns: [{m, d}]
  function comodo(ns, ins) {
    if (ins !== 'quena' && ins !== 'zampona') return 0;
    const v = k =>
      ns.reduce((s, n) => s + ([0, 2, 4, 5, 7, 9, 11].includes(mod(n.m + k - 7)) ? n.d : 0), 0) /
      (ns.reduce((s, n) => s + n.d, 0) || 1);
    let mj = 0;
    for (const k of [-1, 1, -2, 2, -3, 3, -4, 4, -5, 5, 6]) if (v(k) > v(mj) + 0.04) mj = k;
    return mj;
  }
  const FACIL = {
    guitarra: {
      G: 0,
      C: 0,
      D: 0,
      Em: 0,
      Am: 0,
      E: 0,
      A: 0,
      Dm: 0.2,
      D7: 0.2,
      G7: 0.2,
      E7: 0.1,
      A7: 0.1,
      C7: 0.6,
      B7: 0.6,
      Bm: 1.3,
      F: 1.2,
    },
    charango: {
      Am: 0,
      C: 0,
      F: 0.2,
      G: 0.3,
      Em: 0.2,
      Dm: 0.4,
      D: 0.4,
      A: 0.3,
      E: 0.7,
      Bm: 0.9,
      G7: 0.2,
      E7: 0.3,
      A7: 0.3,
      D7: 0.4,
      B7: 0.8,
      Bb: 0.9,
      Gm: 0.8,
    },
  };
  // Opciones de cejilla para que suenen los acordes `ac` (ya en el tono del grupo)
  function capos(ac, ins) {
    const f = FACIL[ins];
    if (!f) return [];
    const out = [];
    for (let c = 0; c <= 7; c++) {
      let p = 0;
      for (const { a, w } of ac) {
        const s = mover(simple(a), -c),
          n = [SOS, BEM].map(t => t[s.r] + s.q).find(x => x in f);
        p += w * (n ? f[n] : 2);
      }
      out.push({ c, p: p / ac.reduce((s, x) => s + x.w, 0) + c * 0.06 });
    }
    return out.sort((x, y) => x.p - y.p);
  }

  const GUI = {
    C: 'x32010',
    D: 'xx0232',
    E: '022100',
    F: '133211',
    G: '320003',
    A: 'x02220',
    B: 'x24442',
    Am: 'x02210',
    Bm: 'x24432',
    Cm: 'x35543',
    Dm: 'xx0231',
    Em: '022000',
    Fm: '133111',
    Gm: '355333',
    C7: 'x32310',
    D7: 'xx0212',
    E7: '020100',
    F7: '131211',
    G7: '320001',
    A7: 'x02020',
    B7: 'x21202',
    Am7: 'x02010',
    Bm7: 'x24232',
    Dm7: 'xx0211',
    Em7: '020000',
    Cmaj7: 'x32000',
    Dmaj7: 'xx0222',
    Fmaj7: 'xx3210',
    Gmaj7: '320002',
    Amaj7: 'x02120',
    Emaj7: '021100',
    Dsus4: 'xx0233',
    Asus4: 'x02230',
    Esus4: '022200',
    Gsus4: '330013',
    Csus4: 'x33011',
    Dsus2: 'xx0230',
    Asus2: 'x02200',
    Cadd9: 'x32030',
    Gadd9: '300203',
  };
  const cache = {};
  // Digitación: arreglo de trastes por cuerda (null = no se toca), de la más grave a la más aguda
  function postura(a, ins) {
    const I = INSTR[ins];
    if (!I || !I.cu) return null;
    const clave = ins + a.r + a.q;
    if (clave in cache) return cache[clave];
    if (I.bajo) {
      let mejor = null;
      I.cu.forEach((o, s) => {
        const f = mod(a.r - o);
        if (!mejor || f < mejor.f) mejor = { s, f };
      });
      return (cache[clave] = I.cu.map((_, s) => (s === mejor.s ? mejor.f : null)));
    }
    if (ins === 'guitarra') {
      const g = GUI[SOS[a.r] + a.q] || GUI[BEM[a.r] + a.q];
      if (g) return (cache[clave] = [...g].map(x => (x === 'x' ? null : +x)));
      const mE = {
          '': [0, 2, 2, 1, 0, 0],
          m: [0, 2, 2, 0, 0, 0],
          7: [0, 2, 0, 1, 0, 0],
          m7: [0, 2, 0, 0, 0, 0],
          maj7: [0, 2, 1, 1, 0, 0],
          sus4: [0, 2, 2, 2, 0, 0],
        }[a.q],
        mA = {
          '': [null, 0, 2, 2, 2, 0],
          m: [null, 0, 2, 2, 1, 0],
          7: [null, 0, 2, 0, 2, 0],
          m7: [null, 0, 2, 0, 1, 0],
          maj7: [null, 0, 2, 1, 2, 0],
          sus4: [null, 0, 2, 2, 3, 0],
        }[a.q];
      if (mE) {
        const e = mod(a.r - 4),
          l = mod(a.r - 9),
          [f, b] = e && (e <= l || !l) ? [e, mE] : [l, mA];
        return (cache[clave] = b.map(x => (x == null ? null : x + f)));
      }
    }
    const tonos = (TIPOS[a.q] || TIPOS['']).map(x => mod(a.r + x)),
      n = I.cu.length;
    let mejor = null;
    for (let base = 0; base <= 9; base++) {
      const ops = I.cu.map((o, s) => {
        const r = [];
        for (let f = base ? base : 0; f <= base + 3; f++) if (tonos.includes(mod(o + f))) r.push(f);
        if (base && tonos.includes(o)) r.push(0);
        if (ins === 'guitarra' && s < 2) r.push(null);
        return r;
      });
      const rec = (s, fr) => {
        if (s === n) {
          const son = fr.map((f, i) => (f == null ? null : mod(I.cu[i] + f))),
            vis = new Set(son);
          if (fr[0] != null && fr[1] == null && n === 6) return;
          let c = 0;
          tonos.forEach((t, i) => {
            if (!vis.has(t)) c += i === 2 ? 4 : 12;
          });
          const p = fr.filter(f => f > 0),
            min = Math.min(...p, 99),
            en = fr.filter(f => f === min).length;
          const dedos = fr.includes(0) ? p.length : p.length > 4 || (p.length === 4 && en > 1) ? p.length - en + 1 : p.length;
          if (dedos > 4) return;
          c += dedos * 0.8 + (p.length ? (Math.max(...p) - min) * 0.7 + min * 0.45 : 0) + fr.filter(f => f == null).length * 0.7;
          if (n === 6 && son.find(x => x != null) !== a.r) c += 5;
          if (!mejor || c < mejor.c) mejor = { c, fr: fr.slice() };
          return;
        }
        for (const f of ops[s]) {
          fr.push(f);
          rec(s + 1, fr);
          fr.pop();
        }
      };
      rec(0, []);
    }
    return (cache[clave] = mejor && mejor.fr);
  }

  // ---- Hoja de canción: líneas {x: texto, c: [{p, c, t?, d?}], t?} o {s: 'Coro', t?}
  const limpia = x =>
    x
      .replace(/^[\s*]*(intro|instr(umental)?|puente|final|solo|outro|coro|estrofa|verso|interludio)\b[\s.:]*/i, '')
      .replace(/[(\[]?\s*[xX×]\s*\d+\s*[)\]]?/g, '')
      .replace(/[\s\/|\-–—.,:()%]+/g, '');
  const soloAcordes = l => !!l.c && (l.c.length > 0 || /[|%]/.test(l.x)) && limpia(l.x) === '';

  // ---- signos de repetición y compases escritos a mano
  // Una línea que solo dice «x2», «(x3)» o «bis» repite toda la estrofa que tiene encima
  const veces = l => {
    if (!l || l.s || l.c?.length) return 0;
    const m = /^\s*[(\[]?\s*(?:[xX×]\s*(\d{1,2})|(bis))\s*[)\]]?\s*$/i.exec(l.x || '');
    return m ? (m[2] ? 2 : Math.max(1, +m[1])) : 0;
  };
  // «// frase //» se canta dos veces y «/// frase ///», tres. Devuelve la frase limpia y cuántas rayas abren y cierran
  function rayas(x) {
    const a = /^\s*(\/{2,4})(?!\/)\s*/.exec(x),
      n = a?.[0].length || 0,
      z = /\s*(\/{2,4})\s*$/.exec(x.slice(n));
    return { a: a?.[1].length || 0, z: z?.[1].length || 0, x: x.slice(n, z ? n + z.index : undefined), n };
  }
  // Escribe una vez lo que se canta igual varias veces seguidas. is: líneas de una estrofa, en orden.
  // Devuelve { n, cop, f }: la estrofa entera va n veces (cop de ellas venían copiadas) y cada fila de f trae sus líneas (i),
  // en qué lugar de la lista estaban (q), las rayas que la abren y cierran (a, z) y las veces que suena (v)
  function pliega(ls, is, { k: tope = 4, marcas = true } = {}) {
    const e = is.map((i, q) => {
      const r = rayas(ls[i].x);
      return {
        i: [i],
        q: [q],
        a: marcas ? r.a : 0,
        z: marcas ? r.z : 0,
        v: 1,
        x: r.x
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, ' ')
          .trim(),
        c: (ls[i].c || []).map(y => y.c).join(' '),
      };
    });
    let n = 1,
      cop = 1,
      ab = false;
    for (const l of e) {
      if (l.a && l.z) l.v = l.a;
      else if (l.a) ab = true;
      else if (l.z && !ab) l.v = l.z;
      else if (l.z) {
        ab = false;
        continue;
      } else continue;
      if (l.v > 1) l.a = l.z = 0;
    }
    const u = e.length - 1;
    if (u > 0 && e[0].a && e[u].z && !e.slice(1, u).some(l => l.a || l.z)) {
      n = e[0].a;
      e[0].a = e[u].z = 0;
    }
    // la copia puede venir sin acordes, pero si trae otros ya no es lo mismo
    const ig = (p, q) =>
        p && q && (p.x || p.c) && p.x === q.x && p.v === q.v && p.a === q.a && p.z === q.z && (p.c === q.c || !q.c),
      une = (l, m) => {
        l.i.push(...m.i);
        l.q.push(...m.q);
      };
    let f = e;
    if (e.some(l => !ig(e[0], l)))
      for (let p = 2; p * 2 <= e.length; p++)
        if (e.length % p === 0 && e.every((l, q) => ig(e[q % p], l))) {
          cop = e.length / p;
          n *= cop;
          f = e.slice(0, p);
          e.slice(p).forEach((l, q) => une(f[q % p], l));
          break;
        }
    const o = [];
    for (let i = 0; i < f.length;) {
      let m = { k: 1, r: 1 };
      for (let k = 1; k <= tope && i + 2 * k <= f.length; k++) {
        const g = f.slice(i, i + k);
        if (g.some(l => !l.x) || (k > 1 && g.some((l, q) => l.v > 1 || l.a || l.z || ig(l, g[q + 1])))) continue;
        let r = 1;
        while (g.every((l, q) => ig(l, f[i + r * k + q]))) r++;
        if (r > 1 && (r - 1) * k > (m.r - 1) * m.k) m = { k, r };
      }
      const g = f.slice(i, i + m.k);
      for (let q = m.k; q < m.k * m.r; q++) une(g[q % m.k], f[i + q]);
      if (m.r > 1) {
        if (m.k === 1) g[0].v *= m.r;
        else {
          g[0].a = m.r;
          g[m.k - 1].z = m.r;
        }
      }
      o.push(...g);
      i += m.k * m.r;
    }
    return { n, cop, f: o.map(({ i, q, a, z, v }) => ({ i, q, a: v > 1 ? v : a, z: v > 1 ? v : z, v })) };
  }
  const iguales = (ls, a, b) =>
    a.length === b.length && a.every((i, q) => pliega(ls, [i, b[q]], { marcas: false }).f.length === 1);
  // Compases escritos a mano: «| Em / Bm / | % |», «||: C | G :|| x3» o «Em / / / Bm / / /».
  // is: líneas de acordes seguidas. Devuelve trozos { is, gs } con gs = [{ n, ms: [{ ps, pc }] }], o { is } si no hay compases.
  // En ps, cada pulso es { i, j } (línea y acorde) o null si sigue sonando el anterior
  function barras(ls, is, comp = 4) {
    const parte = i => {
      const l = ls[i],
        r = rayas(l.x),
        x = l.x,
        fin = r.a && r.z ? r.n + r.x.length : x.length,
        t = [],
        cs = (l.c || []).map((c, j) => ({ p: c.p, j })).sort((a, b) => a.p - b.p),
        re = /(\|\|?:)|(:\|\|?)|(\|\|?)|(%)|([\/.])|[(\[]?\s*[xX×]\s*(\d{1,2})\s*[)\]]?|[^\s]/y;
      let p = r.a && r.z ? r.n : 0,
        k = 0;
      const et = /^\s*\p{L}+\s*\d*\s*[.:]\s*/u.exec(x.slice(p, cs[0]?.p));
      if (et) p += et[0].length;
      const pon = h => {
        while (cs[k] && cs[k].p <= h) t.push({ i, j: cs[k++].j });
      };
      while (p < fin) {
        pon(p);
        re.lastIndex = p;
        const m = /\s/.test(x[p]) ? null : re.exec(x);
        if (!m) {
          p++;
          continue;
        }
        if (m[1]) t.push('[');
        else if (m[2]) t.push(']');
        else if (m[3]) t.push('|');
        else if (m[4]) t.push('%');
        else if (m[5]) t.push('/');
        else if (m[6]) t.push(+m[6]);
        else if (/[-–—]/.test(m[0]) && /\|/.test(x)) t.push('/');
        p += m[0].length;
      }
      pon(Infinity);
      const barra = t.some(q => '|[]%'.includes(q)),
        ps = t.filter(q => q === '/' || q.j != null);
      if (!barra) {
        // sin barras solo se entiende si hay una raya por pulso y los compases salen completos
        if (!ps.includes('/') || ps[0] === '/' || ps.length % comp) return null;
        const o = [];
        ps.forEach((q, n) => o.push(...(n && n % comp === 0 ? ['|', q] : [q])));
        t.splice(0, t.length, ...o, ...t.filter(q => typeof q === 'number'));
      }
      if (r.a && r.z) t.push(r.a);
      return t;
    };
    const out = [];
    let s = null,
      g = null;
    const nuevo = (r = 0) => {
      g = { n: 1, ms: [], r };
      s.gs.push(g);
    };
    for (const i of is) {
      const t = parte(i);
      if (!t) {
        if (out.length && !out[out.length - 1].gs) out[out.length - 1].is.push(i);
        else out.push({ is: [i] });
        s = null;
        continue;
      }
      if (!s) {
        s = { is: [], gs: [] };
        out.push(s);
        g = null;
      }
      s.is.push(i);
      if (!g?.r) nuevo();
      const g0 = s.gs.length - 1;
      let b = [],
        cerr = null;
      const cierra = () => {
        if (b.length)
          g.ms.push(b[0] === '%' ? { ps: [], pc: 1 } : { ps: b.map(q => (q === '/' ? null : q)), sol: !b.includes('/') });
        b = [];
      };
      for (const q of t) {
        if (q === '|') cierra();
        else if (q === '[') {
          cierra();
          nuevo(1);
        } else if (q === ']') {
          cierra();
          g.n = 2;
          cerr = g;
          nuevo();
          continue;
        } else if (typeof q === 'number') {
          cierra();
          if (cerr) cerr.n = q;
          else if (g.r) continue;
          else for (const h of s.gs.slice(g0)) h.n *= q;
          nuevo();
        } else b.push(q);
        if (q !== '|') cerr = null;
      }
      cierra();
    }
    for (const x of out) {
      if (!x.gs) continue;
      x.gs = x.gs.filter(h => h.ms.length).map(({ n, ms }) => ({ n, ms }));
      const ms = x.gs.flatMap(h => h.ms),
        c = Math.max(0, ...ms.filter(m => !m.sol).map(m => m.ps.length)) || comp;
      let ant = null;
      for (const m of ms) {
        if (m.pc) m.ps = ant?.ps || [null];
        else if (m.sol) {
          // solo nombres: el compás se reparte parejo entre ellos
          const u = m.ps,
            d = Math.max(c, u.length);
          m.ps = Array(d).fill(null);
          u.forEach((q, n) => (m.ps[Math.floor((n * d) / u.length)] = q));
        }
        delete m.sol;
        ant = m;
      }
    }
    return out.filter(x => !x.gs || x.gs.length);
  }
  function deTexto(txt) {
    // formato [Em]letra
    return txt
      .replace(/\r/g, '')
      .split('\n')
      .map(f => {
        const s = /^\s*#\s*(.+)$/.exec(f);
        if (s) return { s: s[1].trim() };
        let x = '',
          c = [],
          i = 0;
        const re = /\[([^\]]+)\]/g;
        let m;
        while ((m = re.exec(f))) {
          const a = leer(m[1]);
          if (!a) continue;
          x += f.slice(i, m.index);
          c.push({ p: x.length, c: escribir(a, m[1].includes('b')) });
          i = re.lastIndex;
        }
        return { x: (x + f.slice(i)).trimEnd(), c };
      });
  }
  const aTexto = ls =>
    ls
      .map(l => {
        if (l.s) return '# ' + l.s;
        let o = '',
          i = 0;
        for (const a of l.c) {
          o += l.x.slice(i, a.p).padEnd(Math.max(0, a.p - i)) + '[' + a.c + ']';
          i = Math.max(i, a.p);
        }
        return o + l.x.slice(i);
      })
      .join('\n');
  // Hoja con acordes encima de la letra (Word, Cifra Club...). ancho(s) mide el texto; fija: letra monoespaciada
  function deHoja(txt, ancho = s => s.length) {
    const fs = txt
        .replace(/\r/g, '')
        .replace(/\u00a0/g, ' ')
        .split('\n'),
      out = [];
    let pend = null;
    const tok = f => {
      const r = [],
        re = /[^\s\/|\-–—(),:*]+(?:\/[A-G][#b]?(?![\w]))?/g;
      let m;
      while ((m = re.exec(f))) r.push({ i: m.index, s: m[0], a: leer(m[0]) });
      return r;
    };
    const suelta = f => {
      let x = '',
        c = [],
        i = 0;
      for (const t of tok(f))
        if (t.a) {
          x += f.slice(i, t.i);
          c.push({ p: x.length, c: escribir(t.a, /[A-G]b/.test(t.s)) });
          i = t.i + t.s.length;
        }
      return { x: (x + f.slice(i)).trimEnd(), c };
    };
    const vaciar = () => {
      if (pend) {
        out.push(suelta(pend.f));
        pend = null;
      }
    };
    for (const f0 of fs) {
      const f = f0.replace(/\t/g, '    ').trimEnd();
      if (/\[[A-G][^\]]{0,7}\]/.test(f)) {
        vaciar();
        out.push(...deTexto(f));
        continue;
      }
      const nom = /^\s*#\s*(.+)$/.exec(f);
      if (nom) {
        vaciar();
        out.push({ s: nom[1].trim() });
        continue;
      }
      const sec =
        /^\s*[\[(]?\s*((?:pre[- ]?)?(?:intro|coro|estrofa|verso|puente|final|outro|solo)\s*\d*)\s*[\])]?\s*:?\s*$/i.exec(f);
      if (sec) {
        vaciar();
        out.push({ s: sec[1] });
        continue;
      }
      const ts = tok(f),
        ac = ts.filter(t => t.a);
      if (ac.length && limpia(ts.reduceRight((s, t) => (t.a ? s.slice(0, t.i) + s.slice(t.i + t.s.length) : s), f)) === '') {
        vaciar();
        if (/^\s*[a-záéíóú]+\s*[:.]/i.test(f) || /[-–—|%]|[xX×]\s*\d|\/\s+\/|^\s*\/\//.test(f)) out.push(suelta(f));
        else pend = { f, ac };
      } else if (f.trim() && pend) {
        const c = pend.ac.map(t => {
          const x0 = ancho(pend.f.slice(0, t.i));
          let p = 0;
          while (p < f.length && ancho(f.slice(0, p + 1)) <= x0 + 0.01) p++;
          return { p, c: escribir(t.a, /[A-G]b/.test(t.s)) };
        });
        out.push({ x: f, c });
        pend = null;
      } else {
        vaciar();
        if (f.trim() || (out.length && out[out.length - 1].x !== '')) out.push({ x: f, c: [] });
      }
    }
    vaciar();
    while (out.length && out[out.length - 1].x === '' && !out[out.length - 1].c.length) out.pop();
    // «frase x2» o «frase (bis)» es lo mismo que «// frase //»
    for (const l of out) {
      const m = !l.s && !soloAcordes(l) && /\S(\s+[(\[]?\s*(?:[xX×]\s?([2-4])|bis)\s*[)\]]?\s*)$/i.exec(l.x);
      if (!m || /^\s*\/\//.test(l.x)) continue;
      const r = '/'.repeat(+m[2] || 2),
        h = l.x.length - m[1].length;
      l.c = l.c.map(y => ({ ...y, p: Math.min(y.p, h) + r.length + 1 }));
      l.x = `${r} ${l.x.slice(0, h)} ${r}`;
    }
    return out;
  }
  // Título del tipo "CLAMA A MI (Fm) - Arreglo en Em"
  function cabecera(f) {
    const o = /\(([A-G][#b]?m?)\)/.exec(f),
      e = /\ben\s+([A-G][#b]?m?)\b/.exec(f);
    if (!o && !e) return null;
    const t = f.split(/[(]|\s[-–—]\s/)[0].trim();
    return {
      titulo: t === t.toUpperCase() && t.length > 3 ? t[0] + t.slice(1).toLowerCase() : t,
      original: o && o[1],
      tono: (e || o)[1],
    };
  }
  const acordes = ls => ls.flatMap(l => (l.c || []).map(x => ({ a: leer(x.c), w: 1 }))).filter(x => x.a);

  // Reparte los acordes detectados (con tiempo) sobre líneas de letra ya marcadas
  function repartir(ls, det, fin) {
    const con = ls.filter(l => l.x && l.t != null);
    if (!con.length) return ls;
    const dur = con.map((l, i) => (con[i + 1] ? con[i + 1].t : fin) - l.t),
      med = dur.slice().sort((a, b) => a - b)[dur.length >> 1];
    const en = (a, b) => det.filter(d => d.t >= a - 0.25 && d.t < b - 0.25);
    const fila = (cs, t, s) => {
      const o = { x: '', c: [], t };
      if (s) o.x = s + ': ';
      for (const d of cs) {
        o.c.push({ p: o.x.length, c: d.c, t: d.t, ...(d.d && { d: 1 }) });
        o.x += '  ';
      }
      return o;
    };
    const filas = (cs, s) => {
      const r = [];
      for (let i = 0; i < cs.length; i += 8) r.push(fila(cs.slice(i, i + 8), cs[i].t, i ? '' : s));
      return r;
    };
    const out = [];
    let k = 0;
    const intro = en(0, con[0].t).filter(d => d.c);
    if (intro.length) out.push(...filas(intro, 'Intro'));
    for (const l of ls) {
      if (!l.x || l.t == null) {
        out.push(l);
        continue;
      }
      const largo = l.f ? l.t + dur[k] - l.f > 4 : dur[k] > med * 1.9 && dur[k] > 6,
        f = l.f ? (largo ? l.f + 0.4 : l.t + dur[k]) : l.t + (largo ? med : dur[k]);
      let cs = en(l.t, f);
      const act = det.filter(d => d.t < l.t - 0.25).pop();
      if (act && (!cs.length || cs[0].t > l.t + 0.7)) cs = [{ ...act, t: l.t }, ...cs];
      const ini = [0];
      for (const m of l.x.matchAll(/\s+(?=\S)/g)) ini.push(m.index + m[0].length);
      const usado = new Set(),
        c = [];
      for (const d of cs) {
        const q = Math.max(0, (d.t - l.t) / (f - l.t)) * l.x.length;
        const libres = ini.filter(p => !usado.has(p) && p >= (c.length ? c[c.length - 1].p : 0));
        if (!libres.length) libres.push(l.x.length + 2 * c.length);
        if (l.w) {
          const q = l.w.filter(w => !usado.has(w[0]) && w[0] >= (c.length ? c[c.length - 1].p : 0));
          if (q.length) {
            const w = q.reduce((a, b) => (Math.abs(b[1] - d.t) < Math.abs(a[1] - d.t) ? b : a));
            usado.add(w[0]);
            c.push({ p: w[0], c: d.c, t: d.t, ...(d.d && { d: 1 }) });
            continue;
          }
        }
        const p = libres.reduce((a, b) => (Math.abs(b - q) < Math.abs(a - q) ? b : a));
        usado.add(p);
        c.push({ p, c: d.c, t: d.t, ...(d.d && { d: 1 }) });
      }
      out.push({ x: l.x, c, t: l.t });
      if (largo) {
        const r = en(f, l.t + dur[k]);
        if (r.length) out.push(...filas(r, 'Instrumental'));
      }
      k++;
    }
    return out;
  }
  // Palabras con tiempo -> líneas de letra. Corta en silencios y descarta repeticiones inventadas por el modelo
  function lineas(pal) {
    const w = [];
    for (const q of pal) {
      const x = q.text.trim(),
        t = q.timestamp?.[0];
      if (!x || t == null || /^[\[(♪*]/.test(x) || /[\])♪*]$/.test(x)) continue;
      const z = q.timestamp[1] ?? t + 0.4,
        k = w.length,
        ig = n =>
          k >= n * 4 &&
          [1, 2, 3, 4].every(
            r =>
              w
                .slice(k - n * r, k - n * (r - 1) || undefined)
                .map(e => e.x.toLowerCase())
                .join() ===
              w
                .slice(k - n)
                .map(e => e.x.toLowerCase())
                .join(),
          );
      if (ig(1) || ig(2)) {
        if (w[k - 1].x.toLowerCase() === x.toLowerCase() || w[k - 2]?.x.toLowerCase() === x.toLowerCase()) continue;
      }
      w.push({ x, t, z: Math.max(z, t + 0.05) });
    }
    const ls = [];
    let l = null;
    const cierra = () => {
      if (l) {
        const { n, ...r } = l;
        ls.push(r);
        l = null;
      }
    };
    w.forEach((q, i) => {
      const a = w[i - 1],
        hueco = a ? q.t - a.z : 9;
      if (l && (hueco > 0.65 || (l.x.length > 26 && (hueco > 0.22 || /[.,;:!?]$/.test(a.x))) || l.x.length > 46)) cierra();
      if (!l) l = { x: '', c: [], t: +q.t.toFixed(2), w: [] };
      if (l.x) l.x += ' ';
      l.w.push([l.x.length, +q.t.toFixed(2)]);
      l.x += l.x ? q.x : q.x[0].toUpperCase() + q.x.slice(1);
      l.f = +q.z.toFixed(2);
    });
    cierra();
    return ls.filter(x => x.x.length > 1);
  }
  // Orden en que se tocan las líneas, abriendo las repeticiones // ... // (2 veces) y /// ... /// (3 veces)
  function recorrido(ls) {
    const out = [];
    let bl = null,
      ini = 0,
      corte = false;
    ls.forEach((l, i) => {
      const v = veces(l);
      if (v) {
        if (bl) out.push(...bl.l);
        bl = null;
        const e = out.slice(ini);
        for (let k = 1; k < v; k++) out.push(...e);
        corte = true;
        return;
      }
      if (l.s || (!l.x && !l.c?.length)) corte = true;
      if (l.s || !l.c || !l.c.length) return;
      if (corte) {
        ini = out.length + (bl ? bl.l.length : 0);
        corte = false;
      }
      const x = l.x.trim();
      if (soloAcordes(l)) {
        if (bl) {
          out.push(...bl.l);
          bl = null;
        }
        out.push(i);
        return;
      }
      const a = /^(\/{2,4})/.exec(x),
        z = /(\/{2,4})$/.exec(x);
      if (a) {
        if (bl) out.push(...bl.l);
        bl = { n: a[1].length, l: [] };
      }
      if (bl) bl.l.push(i);
      else out.push(i);
      if (z && bl && x.length > z[1].length) {
        for (let k = 0; k < bl.n; k++) out.push(...bl.l);
        bl = null;
      }
    });
    if (bl) out.push(...bl.l);
    return out;
  }
  // Boceto sin letra: una fila cada 4 compases
  function boceto(d) {
    const porFila = d.compas * 4,
      out = [];
    let act = null;
    for (let b = d.fase - (d.fase ? d.compas : 0); b < d.pulsos.length; b += porFila) {
      const a = d.pulsos[Math.max(0, b)],
        z = d.pulsos[b + porFila] ?? d.dur + 1,
        l = { x: '', c: [], t: a };
      let cs = d.acordes.filter(x => x.t >= a - 0.02 && x.t < z - 0.02);
      if (act && (!cs.length || cs[0].t > a + 0.1)) cs = [{ ...act, t: a }, ...cs];
      for (const c of cs) {
        l.c.push({ p: l.x.length, c: c.c, t: c.t, ...(c.d && { d: 1 }) });
        l.x += '  ';
        act = c;
      }
      if (l.c.length) out.push(l);
    }
    return out;
  }
  const midi = n => SOS[mod(n)] + (Math.floor(n / 12) - 1);
  return {
    SOS,
    TIPOS,
    mod,
    mod2,
    leer,
    escribir,
    mover,
    leerTono,
    nombreTono,
    moverTono,
    usaBem,
    nom,
    simple,
    grado,
    tono,
    INSTR,
    quena,
    tubo,
    registro,
    comodo,
    capos,
    postura,
    soloAcordes,
    veces,
    rayas,
    pliega,
    iguales,
    barras,
    deTexto,
    aTexto,
    deHoja,
    cabecera,
    acordes,
    repartir,
    lineas,
    recorrido,
    boceto,
    midi,
  };
})();
if (typeof module !== 'undefined') module.exports = M;
