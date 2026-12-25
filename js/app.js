{
  const $ = s => document.querySelector(s),
    vista = $('#vista'),
    atril = $('#atril'),
    dlg = $('#dlg'),
    { S, LS } = D;
  const esc = s =>
    String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const seg = t => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
  const P = {
      instr: 'guitarra',
      lat: false,
      simple: false,
      vista: 'letra',
      metro: false,
      g: null,
      fs: 26,
      ajuste: 0,
      gig: false, // letra gigante: una estrofa por pantalla
      gl: 4, // líneas por pantalla
      capos: {},
      ...LS.get('prefs', {}),
    },
    guardaP = () => LS.set('prefs', P);
  const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`,
    bi = (n, t, a, cl = '') => `<button type="button" class="red ${cl}" ${a} aria-label="${t}" title="${t}">${ic(n)}</button>`;
  let filtro = 'todas',
    temp = null;
  let ruta = 'inicio',
    corr = false,
    bor = null,
    marca = null,
    buscar = '',
    deshacer = [],
    trabajo = null;
  let avT;
  const aviso = (t, ms = 4500) => {
    const a = $('#aviso');
    a.textContent = t;
    a.hidden = false;
    clearTimeout(avT);
    if (ms) avT = setTimeout(() => (a.hidden = true), ms);
  };

  // Canción de ejemplo con letra propia, para ver cómo funciona todo antes de subir algo
  const EJ = (() => {
    const b = (60 / 88) * 4,
      f = [
        ['', 'Em C G D', 1],
        ['Se prende la tarde en la calle de siempre', 'Em C', 2],
        ['y suena un charango detrás del portón', 'G D', 2],
        ['Mi primo la canta, mi tía la aprende,', 'Em C', 2],
        ['yo busco en el traste la misma canción', 'G D', 2],
        ['#Coro'],
        ['Dale otra vuelta, que nadie se pierda', 'C G', 2],
        ['si falta un acorde lo digo yo', 'D Em', 2],
        ['Dale otra vuelta, que ya está más cerca', 'C G', 2],
        ['la nota que anoche se nos escapó', 'B7 Em', 2],
      ];
    let t = 0;
    const ls = f.map(([x, c, n]) => {
      if (x[0] === '#') return { s: x.slice(1) };
      const cs = c.split(' '),
        o = { x: x || 'Intro: ', t, c: [] },
        k = x ? b : b / 2;
      cs.forEach((a, i) => {
        let p = x ? Math.round((x.length * i) / cs.length) : 7 + 2 * i;
        if (x) while (p && x[p - 1] !== ' ') p--;
        o.c.push({ p, c: a, t: t + i * k });
      });
      if (!x) o.x += '      ';
      t += cs.length * k;
      return o;
    });
    return {
      id: 'ejemplo',
      titulo: 'Dale otra vuelta',
      artista: 'Canción de ejemplo',
      tono: 'Em',
      bpm: 88,
      compas: 4,
      semis: 0,
      voz: [52, 67],
      ls,
      det: null,
      fin: t,
      ejemplo: true,
    };
  })();
  const G = () => S.grupos[P.g] || Object.values(S.grupos).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))[0] || null;
  const delG = () => {
    const g = G();
    return Object.values(S.grupo).filter(c => g && c.g === g.id);
  };
  const COL = {
    naranja: '#ff9f5a',
    amarillo: '#ffe14d',
    rosa: '#ff7a90',
    turquesa: '#4fd1c5',
    celeste: '#7db8ff',
    lila: '#c3a6ff',
    lima: '#c7e06b',
  };
  const foto = (g, cl = 'av') =>
    g?.foto && /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(g.foto)
      ? `<img class="${cl}" src="${g.foto}" alt="">`
      : `<span class="${cl}" aria-hidden="true">${esc((g?.nombre || '♪').trim().slice(0, 1).toUpperCase())}</span>`;
  const edita = () => !!G()?.edita;
  const cancion = id => (id === 'ejemplo' ? EJ : D.busca(id));
  const puede = c => !c.ejemplo && (!c.grupo || !!S.grupos[c.g]?.edita);

  // ---- lo que ve cada uno
  const I = () => M.INSTR[P.instr],
    capo = c => (I().capo ? P.capos[c.id + P.instr] || 0 : 0);
  const tonoC = c => M.leerTono(c.tono) || { r: 0, m: false };
  const tonoGrupo = c => M.moverTono(tonoC(c), c.semis || 0);
  const giro = c => (c.semis || 0) + (I().tr || 0) - capo(c);
  const mio = (c, a) => M.mover(P.simple ? M.simple(a) : a, giro(c));
  const txt = (c, a) => M.escribir(mio(c, a), M.usaBem(M.moverTono(tonoC(c), giro(c))), P.lat);
  const nt = k => M.nombreTono(k, P.lat);
  const chip = (c, x, i, j) => {
    const a = M.leer(x.c);
    return a
      ? `<button class="ac g${M.grado(a, tonoC(c))}${x.d ? ' d' : ''}" data-a="acorde" data-l="${i}" data-c="${j}">${esc(txt(c, a))}</button>`
      : '';
  };
  // r: la fila de M.pliega cuando la línea vale por varias pasadas; sus rayas dicen cuántas
  function linea(c, l, i, r) {
    if (l.s) return `<h3>${esc(l.s)}</h3>`;
    let rep = '',
      abre = '';
    const w = M.rayas(l.x),
      is = `data-i="${i}" data-is="${[...new Set(r?.i || [i])].join(' ')}"`;
    if (M.soloAcordes(l)) {
      const n = /[(\[]?\s*[xX×]\s*(\d+)\s*[)\]]?\s*$/.exec(l.x),
        v = (n ? +n[1] : w.a && w.z ? w.a : 1) * (r?.v || 1);
      if (v > 1) rep = `<b class="rep" title="Se toca ${v} veces"><i>×${v}</i></b>`;
      if (n) l = { ...l, x: l.x.slice(0, n.index) };
    } else {
      r ||= { a: w.a, z: w.z };
      const q = Math.max(r.a, r.z),
        ra = (n, k) =>
          n
            ? `<em class="rep ${k}" title="Lo que va entre estas rayas se canta ${q} veces"><i>${n > 4 ? (k === 'ab' ? '//' : `// ×${n}`) : '/'.repeat(n)}</i></em>`
            : '';
      abre = ra(r.a, 'ab');
      rep = ra(r.z, 'ci');
      if (w.a || w.z) l = { ...l, x: w.x, c: (l.c || []).map(x => ({ ...x, p: Math.max(0, x.p - w.n) })) };
    }
    const cs = (l.c || []).map((x, j) => {
        let p = x.p;
        while (p < l.x.length && l.x[p] === ' ') p++;
        return { ...x, p, j };
      }),
      cls = `ln${marca && marca.i === i ? ' sig' : ''}`;
    if (cs.length && M.soloAcordes(l)) {
      let o = '',
        k = 0;
      for (const x of cs) {
        const u = chip(c, x, i, x.j);
        o += esc(l.x.slice(k, x.p)) + (rep && x === cs[cs.length - 1] ? `<span class="ju">${u}${rep}</span>` : u);
        k = x.p;
      }
      return `<div class="${cls} sa" ${is}>${o.replace(/^\s*(intro|instr(umental)?|solo|final|puente)\.?\s*:\s*/i, '')}${esc(l.x.slice(k))}</div>`;
    }
    if (!cs.length && !l.x.trim()) return `<div class="${cls} sinc" ${is}>${abre}${esc(l.x) || '&nbsp;'}${rep}</div>`;
    const pal = [...l.x.matchAll(/\s*\S+\s*/g)].map(m => [m.index, m.index + m[0].length]);
    if (!pal.length) pal.push([0, 0]);
    pal[0][0] = 0;
    pal[pal.length - 1][1] = Infinity;
    return (
      `<div class="${cls}" ${is}>` +
      pal
        .map(([a, b], n) => {
          const q = cs.filter(x => x.p >= a && x.p < b),
            co = [...new Set([a, ...q.map(x => Math.min(x.p, l.x.length))])].sort((x, y) => x - y);
          const lib = p => {
            const z = cs.filter(x => x.p >= p && x.p < Math.max(p + 1, b)),
              n = cs.find(x => x.p > p);
            return z.length && (!n || n.p - p > 7);
          };
          const ju = (abre && !n) || (rep && n === pal.length - 1); // las rayas no se separan de su palabra
          return (
            (ju ? `<span class="ju">${n ? '' : abre}` : '') +
            (l.dl?.includes(a + /^\s*/.exec(l.x.slice(a))[0].length)
              ? `<span class="pl du" data-a="dudosa" data-i="${i}" data-p="${a}" title="No se oyó claro: tócala para corregirla">`
              : '<span class="pl">') +
            co
              .map((p, k) => {
                const z = q.filter(x => Math.min(x.p, l.x.length) === p);
                return `<span class="sg">${z.length ? `<span${lib(p) ? ' class="lb"' : ''}>${z.map(x => chip(c, x, i, x.j)).join('')}</span>` : ''}<span>${esc(l.x.slice(p, Math.min(co[k + 1] ?? b, l.x.length)))}</span></span>`;
              })
              .join('') +
            '</span>' +
            (ju ? `${n === pal.length - 1 ? rep : ''}</span>` : '')
          );
        })
        .join('') +
      '</div>'
    );
  }
  // Partes de la canción: cortes en blanco, instrumentales o repeticiones. Lo que vuelve con la misma letra es el coro
  const PT = new WeakMap();
  function partes(c) {
    const m = PT.get(c.ls);
    if (m) return m;
    const bs = [];
    let b = null;
    const cierra = () => {
      if (b?.l.length) bs.push(b);
      b = null;
    };
    c.ls.forEach((l, i) => {
      if (l.s) {
        cierra();
        b = { l: [], n: l.s, s: i };
        return;
      }
      if (!l.x && !l.c?.length) return cierra();
      const v = M.veces(l),
        u = b?.l.length ? b : bs[bs.length - 1];
      if (v && u) {
        u.v = (u.v || 1) * v;
        cierra();
        return;
      }
      const ins = M.soloAcordes(l),
        ra = M.rayas(l.x),
        ab = !ins && ra.a && !ra.z;
      if (b && b.s == null && ((b.ins !== undefined && b.ins !== ins) || (ab && b.l.length))) cierra();
      b ||= { l: [] };
      b.ins = ins;
      b.l.push(i);
      if (!ins && b.s == null && ra.z && !ra.a) cierra();
    });
    cierra();
    // dos estrofas iguales seguidas son una sola que se repite
    for (let i = 1, u; i < bs.length; i++) {
      const p = bs[i - 1],
        q = bs[i];
      u = u?.b === p ? u : { b: p, l: p.l.slice() };
      if (p.ins || q.ins || p.v !== q.v || (q.n && q.n !== p.n) || !M.iguales(c.ls, u.l, q.l)) continue;
      p.l.push(...q.l);
      bs.splice(i--, 1);
    }
    const k = x => x.l.map(i => c.ls[i].x.toLowerCase().replace(/[^\p{L}]/gu, '')).join(),
      ks = bs.map(x => (x.ins ? '' : k(x)));
    let e = 0;
    bs.forEach((x, i) => {
      if (x.n) return;
      x.n = x.ins
        ? i
          ? i === bs.length - 1
            ? 'Final'
            : 'Instrumental'
          : 'Intro'
        : ks.filter(q => q === ks[i]).length > 1
          ? 'Coro'
          : i === bs.length - 1 && e > 1 && x.l.length === 1
            ? 'Final'
            : `Estrofa ${++e}`;
    });
    const de = {};
    bs.forEach((x, i) => x.l.forEach(l => (de[l] = i)));
    const o = { bs, de };
    PT.set(c.ls, o);
    return o;
  }
  // Recorrido real: cada vez que suena una parte, con su hora
  function mapa(c) {
    const o = rejilla(c),
      fin = finC(c),
      L = linT(c);
    if (o.mapa) return o.mapa;
    let out = [];
    const { bs, de } = partes(c);
    if (L.length)
      for (const { i, t } of L) {
        const p = de[i];
        if (p == null) continue;
        const u = out[out.length - 1];
        if (!u || u.p !== p) out.push({ p, n: bs[p].n, t });
      }
    // sin letra ni partes escritas no hay nada que nombrar: la barra de abajo es solo el tiempo
    if (out.length < 2 || !c.ls.some(l => l.s || (l.x && !M.soloAcordes(l)))) out = [];
    if (out[0]) out[0].t = 0;
    out.forEach((x, i) => (x.z = out[i + 1]?.t ?? fin));
    return (o.mapa = out);
  }
  // Filas de una estrofa con lo repetido escrito una sola vez. Al marcar o corregir se ve cada pasada
  const renglones = (c, b) => {
    if (marca || corr) return { n: 1, cop: 1, f: b.l.map(i => ({ i: [i] })) };
    const p = M.pliega(c.ls, b.l);
    return { ...p, n: p.n * (b.v || 1) };
  };
  const copias = (c, i) => {
    const { bs, de } = partes(c),
      b = bs[de[i]];
    return (b && !b.ins && renglones(c, b).f.find(r => r.i.includes(i))?.i) || [i];
  };
  const porN = (n, b) =>
    n > 1 ? `<b class="vez tod" data-n="${n}" data-b="${b}" title="Toda la estrofa se canta ${n} veces">×${n}</b>` : '';
  // las rayas que abren cuelgan al margen: así todos los versos empiezan en la misma línea
  const canal = h => (h.includes('rep ab') ? ` cr${/<i>\/{3,}/.test(h) ? ' c3' : ''}` : '');
  const hoja = c => {
    const { bs } = partes(c);
    const h = bs
      .map((b, n) => {
        const q = b.ins && !marca && (cuadro(c, n) || aMano(c, b)),
          p = !b.ins && renglones(c, b);
        return `<section class="parte${b.ins ? ' ins' : ''}"><h3 aria-level="2">${esc(b.n)}</h3><div>${q || (p ? p.f.map(r => linea(c, c.ls[r.i[0]], r.i[0], r.a == null ? null : r)).join('') + porN(p.n, n) : b.l.map(i => linea(c, c.ls[i], i)).join(''))}</div></section>`;
      })
      .join('');
    return `<div class="hoja${canal(h)}">${h}</div>`;
  };
  // Tramo de una parte sin letra: de dónde a dónde suena. t: una vuelta concreta; si no, la primera
  function tramo(c, n, t) {
    const L = linT(c),
      { de } = partes(c),
      a = L.findIndex(x => de[x.i] === n && (t == null || Math.abs(x.t - t) < 0.02));
    if (a < 0) return null;
    let z = a;
    while (L[z] && de[L[z].i] === n) z++;
    return [a ? L[a].t : 0, L[z]?.t ?? finC(c)];
  }
  // Intro, solo o puente como lo anota un músico: un cuadro por compás, una raya por cada pulso que se sostiene
  // (dos acordes en el mismo compás quedan «Em / Bm /»), % si el compás se repite y «×3» si vuelve toda la frase
  function cuadro(c, n, t) {
    const o = rejilla(c),
      tr = o.t.length > 0 && tramo(c, n, t);
    if (!tr) return '';
    const ms = [];
    let act = null;
    for (const [k, b] of o.unos.entries()) {
      const sg = o.unos[k + 1] ?? b + o.comp,
        h = b <= 0 ? 0 : o.t[b];
      if (h == null || h >= tr[1] - 0.25) break;
      const ps = [];
      for (let q = b; q < sg; q++) {
        const e = o.en[q],
          cam = e && (!act || e.x.c !== act.x.c);
        if (e) act = e;
        ps.push((cam || (q === b && act)) && act ? { e: act, s: act.x.c } : null);
      }
      if (h < tr[0] - 0.25) continue;
      ms.push({
        k,
        ps,
        s: ps
          .filter(Boolean)
          .map(x => x.s)
          .join(' '),
      });
    }
    if (!ms.length || !ms.some(m => m.s)) return '';
    // el detector puede adelantar un acorde un pulso: para comparar compases vale qué acordes hay y en qué orden
    return dibuja(c, ms, Armonia.dobla(ms.map(m => m.s)), o.comp);
  }
  // Los compases que alguien escribió con | / % y ×3 se ven igual que los que saca la app
  function aMano(c, b) {
    const cs = M.barras(c.ls, b.l, c.det?.compas || 4);
    const h = cs
      .map(x => {
        if (!x.gs) {
          // la misma fila de acordes varias veces seguidas también se escribe una vez
          const f = [],
            ig = i => c.ls[i].x.trim() + c.ls[i].c.map(y => y.c).join(' ');
          for (const i of x.is) {
            const u = f[f.length - 1];
            if (u && ig(u.i[0]) === ig(i)) u.v = u.i.push(i);
            else f.push({ i: [i], v: 1 });
          }
          return f.map(r => linea(c, c.ls[r.i[0]], r.i[0], r)).join('');
        }
        const ms = [],
          gs = [];
        for (const g of x.gs) {
          const a = ms.length;
          for (const m of g.ms) {
            const ps = m.ps.map(p => p && { e: { ...p, x: c.ls[p.i].c[p.j] }, s: c.ls[p.i].c[p.j].c });
            ms.push({ ps, pc: m.pc, s: ps.map(p => p?.s || '/').join(' ') });
          }
          if (g.n > 1) gs.push({ a, l: g.ms.length, n: g.n, fijo: 1 });
          else gs.push(...Armonia.dobla(ms.slice(a).map(m => m.s)).map(d => ({ ...d, a: d.a + a })));
        }
        return `<div class="ln amano" data-i="${x.is[0]}" data-is="${x.is.join(' ')}">${dibuja(c, ms, gs)}</div>`;
      })
      .join('');
    return h + (b.v > 1 ? porN(b.v, -1) : '');
  }
  // ms: compases con sus pulsos. gs: qué tramos se repiten (fijo: vienen escritos una sola vez)
  function dibuja(c, ms, gs, comp) {
    const cel = (l, igual) => {
      const m = l[0],
        ks = m.k == null ? '' : `data-k="${l.map(x => x.k).join(' ')}"`,
        n = m.ps.filter(Boolean).length;
      if (igual) return `<div class="cmp" ${ks}><em class="pc" title="Igual que el compás anterior">%</em></div>`;
      // el acorde ocupa el doble que una raya, para que se lea grande
      return `<div class="cmp" style="--comp:${(comp || m.ps.length) + n}" ${ks}>${m.ps
        .map(p => {
          const a = p && M.leer(p.s);
          return a
            ? `<i class="nu"><button class="ac${p.e.x.d ? ' d' : ''}" data-a="acorde" data-l="${p.e.i ?? ''}" data-c="${p.e.j ?? ''}">${cifra(txt(c, a), 2)}</button></i>`
            : '<i>/</i>';
        })
        .join('')}</div>`;
    };
    // con nombres largos caben menos compases por fila
    const mx =
      ms.some(m => m.ps.reduce((q, p) => q + (p ? txt(c, M.leer(p.s) || { r: 0, q: '' }).length : 0), 0) > 8) ||
      gs.every(g => g.l <= 2) ||
      (P.gig && !atril.hidden && gs.reduce((q, g) => q + g.l, 0) <= 4)
        ? 2
        : 4;
    return `<div class="cua">${gs
      .map(g => {
        let u = null;
        const h = Array.from({ length: g.l }, (_, i) => {
          const l = Array.from({ length: g.n }, (_, v) => ms[g.a + (g.fijo ? 0 : v * g.l) + i]),
            // de las vueltas, se escribe la forma más frecuente
            f = x => x.ps.map(p => (p ? p.s : '/')).join(),
            mj = l.reduce((a, x) => (l.filter(y => f(y) === f(x)).length > l.filter(y => f(y) === f(a)).length ? x : a), l[0]),
            solo = mj.ps.filter(Boolean).length === 1,
            ig = mj.pc || (i % mx && solo && f(mj) === u);
          u = f(mj);
          return cel([mj, ...l.filter(x => x !== mj)], ig);
        }).join('');
        return `<div class="gru${g.n > 1 ? ' rp' : ''}" style="--mx:${mx};--c:${Math.min(mx, g.l)}" data-ks="${g.fijo ? '' : Array.from({ length: g.n }, (_, v) => ms[g.a + v * g.l].k ?? '').join(' ')}">${h}${g.n > 1 ? `<b class="vez" title="Se toca ${g.n} veces" data-n="${g.n}">×${g.n}</b>` : ''}</div>`;
      })
      .join('')}</div>`;
  }

  // Dedos de las posturas abiertas más usadas; el resto se deduce de los trastes
  const DEDOS = {
    x32010: 'x32010',
    320003: '210003',
    xx0232: 'xx0132',
    '022000': '023000',
    '022100': '023100',
    x02210: 'x02310',
    x02220: 'x01230',
    xx0231: 'xx0231',
    x21202: 'x21304',
    '020100': '020100',
    x02020: 'x02030',
    xx0212: 'xx0213',
    320001: '320001',
    x32310: 'x32410',
    x02010: 'x02010',
    '020000': '020000',
    xx0211: 'xx0211',
    x32000: 'x32000',
    320002: '320001',
    xx0222: 'xx0111',
    xx3210: 'xx3210',
  };
  function dedos(f) {
    const m = DEDOS[f.map(x => x ?? 'x').join('')];
    if (m) return { d: [...m].map(x => (x === 'x' ? 0 : +x)), cj: null };
    const p = f.filter(x => x > 0),
      mi = Math.min(...p),
      en = f.map((x, i) => (x === mi ? i : -1)).filter(i => i >= 0);
    const cj = !f.includes(0) && p.length > 3 && en.length > 1 ? [en[0], en[en.length - 1]] : null,
      d = f.map(() => 0);
    let k = 1;
    if (cj) {
      en.forEach(i => (d[i] = 1));
      k = 2;
    }
    f.map((x, i) => [x, i])
      .filter(([x, i]) => x > 0 && !d[i])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .forEach(([x, i]) => {
        if (cj && k === 2 && x > mi + 1) k = 3;
        d[i] = Math.min(4, k++);
      });
    return { d, cj };
  }
  function diag(a, ins = P.instr) {
    const N = M.INSTR[ins];
    if (!N) return '';
    if (N.te) {
      const tn = (M.TIPOS[a.q] || [0, 4, 7]).map(x => M.mod(x + a.r)),
        on = new Set(tn),
        bl = [0, 2, 4, 5, 7, 9, 11],
        ne = [
          [1, 1],
          [3, 2],
          [6, 4],
          [8, 5],
          [10, 6],
        ],
        pt = (x, y, n) => (on.has(n) ? `<circle cx="${x}" cy="${y}" r="5" fill="${n === a.r ? '#1b4fd6' : '#16181d'}"/>` : '');
      return `<svg class="dgm" viewBox="0 0 126 66" aria-hidden="true">${bl.map((n, i) => `<rect x="${i * 18 + 0.5}" y=".5" width="17" height="64" rx="3" fill="${on.has(n) ? '#ffe14d' : '#fff'}" stroke="#16181d"/>${pt(i * 18 + 9, 55, n)}`).join('')}${ne.map(([n, i]) => `<rect x="${i * 18 - 6}" y="0" width="12" height="40" rx="2.5" fill="${on.has(n) ? '#ffe14d' : '#16181d'}" stroke="#16181d"/>${pt(i * 18, 31, n)}`).join('')}</svg>`;
    }
    const f = M.postura(a, ins);
    if (!f) return '';
    const p = f.filter(x => x > 0),
      mx = Math.max(0, ...p),
      b = mx > 4 ? Math.min(...p) : 1,
      n = f.length,
      W = (n - 1) * 15,
      x = i => 20 + i * 15,
      y = k => 20 + k * 19,
      { d, cj } = dedos(f);
    let g =
      b === 1
        ? `<rect x="19" y="16" width="${W + 2}" height="5" rx="1.5" fill="currentColor"/>`
        : `<text x="1" y="${y(0) + 15}" font-size="14" font-weight="700" fill="currentColor">${b}</text>`;
    for (let k = 0; k <= 4; k++) g += `<path d="M20 ${y(k)}h${W}" stroke="currentColor" opacity=".4"/>`;
    f.forEach((v, i) => {
      g += `<path d="M${x(i)} 20v76" stroke="currentColor" opacity=".4" stroke-width="${n === 6 ? 1.9 - i * 0.2 : 1.2}"/>`;
    });
    if (cj)
      g += `<path d="M${x(cj[0])} ${y(Math.min(...p) - b) + 9.5}H${x(cj[1])}" stroke="currentColor" stroke-width="14" stroke-linecap="round"/>`;
    f.forEach((v, i) => {
      g +=
        v > 0
          ? `<circle cx="${x(i)}" cy="${y(v - b) + 9.5}" r="7" fill="currentColor"/>${d[i] ? `<text x="${x(i)}" y="${y(v - b) + 13.5}" font-size="11" font-weight="800" text-anchor="middle" fill="var(--fd)">${d[i]}</text>` : ''}`
          : v === 0
            ? `<circle cx="${x(i)}" cy="9" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/>`
            : `<path d="M${x(i) - 3.5} 5.5l7 7m0-7l-7 7" stroke="currentColor" stroke-width="1.7"/>`;
    });
    return `<svg class="dgm" viewBox="0 0 ${W + 32} 100" aria-hidden="true">${g}</svg>`;
  }
  const notasDe = (a, k) => (M.TIPOS[a.q] || [0, 4, 7]).map(x => M.nom(a.r + x, M.usaBem(k), P.lat)).join(' ');
  const conPesos = c => {
    const m = {};
    for (const { a } of M.acordes(c.ls)) {
      const s = M.escribir(M.simple(a));
      (m[s] ||= { a: M.simple(a), w: 0 }).w++;
    }
    return Object.values(m);
  };

  // Rejilla de pulsos: la del audio o, si no hay, una regular según el pulso
  const PU = new WeakMap();
  function rejilla(c) {
    const l = c.al || c.ls,
      m = PU.get(c);
    if (m && m.l === l && m.d === c.det) return m;
    const fin = finC(c),
      bpm = c.bpm || 90,
      comp = c.det?.compas || c.compas || 4;
    let t = c.det?.pulsos;
    if (!t?.length) t = linT(c).length ? Array.from({ length: Math.ceil((fin * bpm) / 60) }, (_, i) => (i * 60) / bpm) : [];
    // dónde cae cada «uno». Un compás puede venir cortado, así que se guarda la lista y no solo el primero
    let unos = c.det?.unos;
    if (!unos?.length) {
      unos = [];
      for (let b = c.det?.fase || 0; b < t.length; b += comp) unos.push(b);
    }
    if (unos[0] > 0) unos = [unos[0] - comp, ...unos];
    const o = { l, d: c.det, t, comp, unos },
      ev = linT(c).length ? acT(c) : c.det ? c.det.acordes.map(x => ({ t: x.t, x })) : [],
      en = {};
    for (const e of ev) {
      let b = busca(t, e.t);
      if (t[b + 1] - e.t < e.t - t[b]) b++;
      if (b < 0) b = 0;
      if (en[b] && !en[b + 1]) b++;
      en[b] = e;
    }
    o.en = en;
    o.pal = palabras(c, ev);
    PU.set(c, o);
    return o;
  }
  const busca = (t, x) => {
    let a = 0,
      z = t.length - 1;
    if (!t.length || x < t[0]) return -1;
    while (a < z) {
      const m = (a + z + 1) >> 1;
      if (t[m] <= x) a = m;
      else z = m - 1;
    }
    return a;
  };
  // Hora aproximada de cada palabra: la del detector de letra o interpolada entre los acordes de su línea
  function palabras(c, ev) {
    const L = linT(c),
      out = [],
      fin = finC(c);
    L.forEach(({ i, t }, k) => {
      const l = c.ls[i];
      if (!l?.x || M.soloAcordes(l)) return;
      const z = L[k + 1]?.t ?? Math.min(fin, t + 8),
        n = l.x.length || 1,
        an = ev.filter(e => e.i === i && e.t >= t - 0.02 && e.t < z).map(e => [Math.min(n, e.x.p), e.t]),
        vel = (z - t) / n;
      if (!an.length) an.push([0, t]);
      if (an[0][0] > 0) an.unshift([0, Math.max(k ? 0 : 0, an[0][1] - an[0][0] * vel * 0.5)]);
      an.push([n + 1, Math.min(z, an[an.length - 1][1] + (n + 1 - an[an.length - 1][0]) * vel * 1.3)]);
      let q = 0;
      for (const m of l.x.matchAll(/\S+/g)) {
        if (/^\/+$/.test(m[0])) continue;
        const w = !c.al && l.w?.find(y => y[0] === m.index);
        let h = w ? w[1] : null;
        if (h == null) {
          let g = 0;
          while (g < an.length - 2 && an[g + 1][0] <= m.index) g++;
          const [a, b] = [an[g], an[g + 1]];
          h = a[1] + ((b[1] - a[1]) * (m.index - a[0])) / Math.max(1, b[0] - a[0]);
        }
        out.push({ t: h, x: m[0], k, i, q: q++ });
      }
    });
    return out;
  }
  // Vista por compases, como un cifrado: barra, acorde donde cambia y una raya por cada pulso que se sostiene
  // Nombre del acorde a la medida de su lugar: la raíz grande y lo demás más chico. n: pulsos libres hasta el siguiente
  const reg = document.createElement('canvas').getContext('2d'),
    ancho = (x, p) => ((reg.font = `${p} 100px Gabarito, sans-serif`), reg.measureText(x).width / 100);
  const cifra = (t, n) => {
    const m = /^((?:Do|Re|Mi|Fa|Sol|La|Si|[A-G])[#b]?m?(?!aj))(.*)$/.exec(t) || [, t, ''];
    return `<span class="cif" style="--l:${(ancho(m[1], 700) + ancho(m[2], 600) * 0.58 + 0.04).toFixed(2)};--n:${Math.min(n, 2)}">${esc(m[1])}${m[2] ? `<small>${esc(m[2])}</small>` : ''}</span>`;
  };
  function compases(c, prac) {
    const o = rejilla(c);
    if (!o.t.length) return '<p>Para ver los compases, la canción necesita audio o tiempos.</p>';
    let act = null,
      h = '',
      num = 0,
      mp = mapa(c),
      im = 0;
    for (const [k, b] of o.unos.entries()) {
      const sg = o.unos[k + 1] ?? b + o.comp;
      const a = b <= 0 ? 0 : o.t[b],
        z = o.t[sg] ?? Infinity;
      let cel = '';
      let tapa = -1;
      const libres = q => {
        let n = 1;
        while (q + n < sg && !cambia(q + n)) n++;
        return n;
      };
      const cambia = q => o.en[q] && (o.en[q].x.c !== act?.x.c || o.en[q].x.d);
      for (let q = b; q < sg; q++) {
        // un acorde escrito otra vez al empezar un verso no es un cambio
        const e = o.en[q]?.x.c === act?.x.c && !o.en[q]?.x.d ? null : o.en[q];
        if (e) act = e;
        const nom = e && txt(c, M.leer(act.x.c));
        if (nom?.length > 3) tapa = q + 1; // el nombre largo ocupa también la raya siguiente
        cel +=
          q >= 0 && q < o.t.length
            ? `<button class="cel${e ? ' nue' : ''}${e?.x.d ? ' d' : ''}" ${prac ? `data-q="${q}" data-p` : `id="b${q}" data-a`}="aqui" data-t="${o.t[q]}"${e ? '' : ' tabindex="-1" aria-hidden="true"'}>${
                e ? cifra(nom, libres(q)) : tapa === q ? '' : '/'
              }</button>`
            : '<span class="cel"></span>';
      }
      let tit = '';
      while (mp[im] && mp[im].t < z - 0.2) {
        tit = mp[im].n;
        im++;
      }
      num++;
      h += `<div class="med${tit ? ' ini' : ''}">${tit ? `<h3>${esc(tit)}</h3>` : ''}<small>${num}</small><div class="cels">${cel}</div><p>${
        esc(
          o.pal
            .filter(p => p.t >= a - 0.12 && p.t < z - 0.12)
            .map(p => p.x)
            .join(' '),
        ) || '&nbsp;'
      }</p></div>`;
    }
    return `<div class="meds" style="--comp:${o.comp}">${h}</div>`;
  }
  // Tarjeta de acorde: nombre, cómo se hace y qué notas tiene
  // Nombre de acorde para una tarjeta: la raíz grande, lo demás más chico, y nunca más ancho que su lugar
  const nomA = t => {
    const m = /^((?:Do|Re|Mi|Fa|Sol|La|Si|[A-G])[#b]?m?(?!aj))(.*)$/.exec(t) || [, t, ''];
    return `<b class="nA" style="--w:${(ancho(m[1], 800) + ancho(m[2], 700) * 0.56 + 0.05).toFixed(3)}">${esc(m[1])}${m[2] ? `<small>${esc(m[2])}</small>` : ''}</b>`;
  };
  const tarjA = (c, e, cl) => {
    const a0 = M.leer(e.x.c),
      a = mio(c, a0),
      g = M.grado(a0, tonoC(c)),
      d = P.instr === 'voz' ? '' : diag(a);
    return `<div class="tj ${cl}"><div>${nomA(txt(c, a0))}<span>${notasDe(a, M.moverTono(tonoC(c), giro(c)))}</span></div>${d}</div>`;
  };
  let bM = -9;
  const pulsa = (c, p) => {
    const o = rejilla(c),
      b = busca(o.t, p + 0.03);
    if (b !== bM && R.toca && b >= 0 && b === bM + 1) A.suena(o.unos.includes(b) ? 91 : 84, 0, 0.07, 0.22);
    bM = b;
  };
  // Escenario: lo que suena ahora, lo que viene, el pulso y la frase
  let esc0 = {};
  function escena(c, p, ch, prox, li, vez) {
    const e = $('#esc'),
      o = rejilla(c),
      b = busca(o.t, p + 0.03),
      ku = Math.max(0, busca(o.unos, b)),
      en = b - o.unos[ku],
      num = ku + 1;
    if (b !== esc0.b) {
      if (P.metro && R.toca && b >= 0 && b === esc0.b + 1) A.suena(en ? 84 : 91, 0, 0.07, 0.22);
      document
        .querySelectorAll('.pulsos')
        .forEach(q => [...q.children].forEach((x, i) => x.classList.toggle('si', b >= 0 && i === en)));
      const nc = $('#nCom');
      if (nc) nc.textContent = b < 0 ? '–' : num;
      const na = $('#nComA');
      if (na) na.textContent = b < 0 ? '–' : num;
      document.querySelector('.cel.ya')?.classList.remove('ya');
      const cel = document.getElementById('b' + b);
      if (cel) {
        cel.classList.add('ya');
        const m = cel.closest('.med');
        if (m !== esc0.m) {
          esc0.m?.classList?.remove('ya');
          m.classList.add('ya');
          esc0.m = m;
          if (P.vista === 'compases' && atril.hidden) sigue(m);
        }
      }
      marcaCua(o, ku, en);
      const f = $('#falta');
      if (f) {
        const n = prox?.t != null ? Math.max(0, busca(o.t, prox.t + 0.1) - b) : 0;
        f.textContent = n ? (n === 1 ? 'en 1 pulso' : `en ${n} pulsos`) : '';
      }
      esc0.b = b;
    }
    const k = ch ? ch.i + '.' + ch.j + '.' + ch.t : 'x';
    if (e && k !== esc0.k) {
      esc0.k = k;
      $('#esA').innerHTML = ch ? tarjA(c, ch, 'gr') : prox ? tarjA(c, prox, 'gr esp') : '';
      $('#esS').innerHTML = prox ? tarjA(c, prox, 'ch') : '<p class="sua">Último acorde</p>';
    }
    // resaltador: avanza por la línea palabra a palabra
    const kl = li + '.' + vez,
      z = atril.hidden ? vista : atril;
    if (kl !== esc0.l) {
      esc0.l = kl;
      const n = linT(c).findIndex(x => x.t === vez && x.i === li);
      esc0.w = o.pal.filter(x => x.k === n);
      esc0.n = -1;
      z.querySelectorAll('.dicha').forEach(x => x.classList.remove('dicha'));
      if (P.vista !== 'compases' || !atril.hidden) sigue(z.querySelector(`.hoja .ln[data-is~="${li}"]`));
      vueltas(c, z, n);
    }
    const n = (esc0.w || []).filter(x => x.t <= p + 0.05).length;
    if (n !== esc0.n) {
      esc0.n = n;
      z.querySelectorAll(`.hoja .ln[data-is~="${li}"] .pl`).forEach((x, i) => x.classList.toggle('dicha', i < n));
    }
    const mp = mapa(c);
    let q = -1;
    mp.forEach((x, i) => {
      if (x.t <= p + 0.05) q = i;
    });
    if (q !== esc0.q) {
      esc0.q = q;
      document.querySelectorAll('.secc').forEach((x, i) => x.classList.toggle('ya', i === q));
      const e2 = document.querySelectorAll('.secc')[q],
        m = $('#mapa');
      if (e2 && m && Date.now() - mano > 3000) m.scrollTo({ left: e2.offsetLeft - m.clientWidth / 3, behavior: 'smooth' });
    }
    const x = mp[q],
      cb = q >= 0 && document.querySelectorAll('.secc')[q]?.querySelector('i');
    if (cb) cb.style.width = Math.min(100, (100 * (p - x.t)) / Math.max(0.1, x.z - x.t)) + '%';
  }
  // En qué vuelta va la estrofa que se repite entera. k: lugar en la lista de líneas que suenan
  function vueltas(c, z, k) {
    const L = linT(c),
      { bs, de } = partes(c),
      n = de[L[k]?.i],
      en = x => x && de[x.i] === n;
    z.querySelectorAll('.vez.tod').forEach(e => {
      let t = '×' + e.dataset.n;
      if (R.toca && k >= 0 && +e.dataset.b === n) {
        const r = renglones(c, bs[n]).f[0].i;
        let a = k,
          f = k;
        while (en(L[a - 1])) a--;
        while (en(L[f + 1])) f++;
        const cu = (p, q) => L.slice(p, q + 1).filter(x => r.includes(x.i)).length,
          por = cu(a, f) / +e.dataset.n;
        if (por >= 1 && por % 1 === 0) t = `${Math.max(1, Math.ceil(cu(a, k) / por))} de ${e.dataset.n}`;
      }
      e.textContent = t;
    });
  }
  // Compás que suena en las partes sin letra, y en qué vuelta va
  function marcaCua(o, ku, en) {
    const z = atril.hidden ? vista : atril;
    z.querySelectorAll('.cmp.ya,.cmp .va').forEach(x => x.classList.remove('ya', 'va'));
    const m = z.querySelector(`.cmp[data-k~="${ku}"]`);
    if (!m) return;
    m.classList.add('ya');
    m.children[en]?.classList.add('va');
    const g = m.parentNode,
      v = g.querySelector('.vez');
    if (v) {
      const n = g.dataset.ks.split(' ').filter(x => +x <= ku).length;
      v.textContent = R.toca && n ? `${n} de ${v.dataset.n}` : '×' + v.dataset.n;
    }
    if (m !== esc0.cu) {
      esc0.cu = m;
      if (!atril.hidden && !P.gig) {
        const h = $('#ahoja');
        if (Date.now() - mano > 4000 || !R.toca)
          h.scrollTo({
            top: h.scrollTop + m.getBoundingClientRect().top - h.getBoundingClientRect().top - h.clientHeight * 0.18,
            behavior: 'smooth',
          });
      } else sigue(m);
    }
  }
  // ---- letra gigante: una estrofa por pantalla, tan grande como quepa
  const PG = new WeakMap();
  function paginas(c) {
    const cl = P.gl + '|' + (c.al ? 1 : 0),
      m = PG.get(c.ls);
    if (m?.cl === cl) return m.l;
    const { bs, de } = partes(c),
      L = linT(c),
      vs = [];
    if (L.length)
      for (const x of L) {
        const n = de[x.i];
        if (n == null) continue;
        const u = vs[vs.length - 1];
        if (u && u.n === n) u.l.push(x);
        else vs.push({ n, l: [x] });
      }
    else bs.forEach((b, n) => vs.push({ n, l: b.l.map(i => ({ i })) }));
    const l = [];
    for (const v of vs) {
      const b = bs[v.n];
      if (b.ins) {
        l.push({ ...v, t: l.length ? v.l[0].t : 0, nom: b.n, ins: 1 });
        continue;
      }
      // un grupo de versos entre rayas solo se pliega si entra entero en la pantalla
      const pl = k =>
          M.pliega(
            c.ls,
            v.l.map(x => x.i),
            { k, marcas: !c.al },
          ),
        en = pl(P.gl),
        u = en.f.length <= P.gl ? en : pl(1),
        n = u.n * (L.length ? 1 : b.v || 1),
        // en trozos parejos: 5 líneas de a 4 son 3 y 2, no 4 y 1
        k = Math.ceil(u.f.length / P.gl),
        q = Math.ceil(u.f.length / k),
        // si la estrofa cabe en una pantalla se queda quieta y se repite; si no, vuelven sus pantallas
        vs2 = k > 1 ? u.cop : 1;
      for (let w = 0; w < vs2; w++)
        for (let i = 0; i < u.f.length; i += q) {
          const fs = u.f.slice(i, i + q).map(r => ({ i: r.i[0], r, t: v.l[r.q[(w * r.q.length) / vs2]].t }));
          l.push({ n: v.n, l: fs, t: l.length ? fs[0].t : 0, nom: b.n, x: n, w: vs2 > 1 ? w + 1 : 0 });
        }
    }
    PG.set(c.ls, { cl, l });
    return l;
  }
  let pagA = -1;
  function pagina(c, k) {
    const l = paginas(c),
      g = l[k],
      h = $('#ahoja');
    pagA = k;
    if (!g || !h) return;
    const sg = l[k + 1],
      sl = sg && !sg.ins && c.ls[sg.l[0].i].x.replace(/\/{2,}/g, '').trim();
    const q =
      (g.ins && (cuadro(c, g.n, g.l[0].t) || aMano(c, partes(c).bs[g.n]))) ||
      g.l.map(x => linea(c, c.ls[x.i], x.i, x.r)).join('');
    h.innerHTML = `<div class="hoja gig${g.ins ? ' gi' : ''}${canal(q)}"><header><b>${esc(g.nom)}</b><span>Pantalla ${k + 1} de ${l.length}</span>${g.w ? `<b class="vez">Vuelta ${g.w} de ${g.x}</b>` : porN(g.x || 1, g.n)}</header><div class="gc"><div>${q}</div></div><footer>${sg ? `Sigue ${sl ? `<b>${esc(sl)}</b>` : `<b>${esc(sg.nom)}</b>`}` : 'Última parte'}</footer></div>`;
    ajustaG();
  }
  function ajustaG() {
    const h = $('#ahoja'),
      e = h?.querySelector('.gc'),
      d = e?.firstElementChild;
    if (!d) return;
    let a = 14,
      z = 220;
    while (z - a > 1) {
      const m = (a + z) >> 1;
      h.style.setProperty('--fs', m + 'px');
      h.style.setProperty('--k', m / 26);
      // y en los cuadros, que cada compás tenga sitio para sus acordes y sus pulsos
      const cabe = [...d.querySelectorAll('.cmp')].every(x => x.clientWidth >= 4.2 * parseFloat(getComputedStyle(x).fontSize));
      if (cabe && d.offsetHeight <= e.clientHeight && d.scrollWidth <= e.clientWidth + 1) a = m;
      else z = m;
    }
    h.style.setProperty('--fs', a + 'px');
    h.style.setProperty('--k', a / 26);
  }
  // Acompaña con el desplazamiento mientras suena, salvo que la persona esté moviendo la página
  // Al pasar de un menú a otro diálogo llega tarde el cierre del primero: no debe contar como respuesta del segundo
  dlg.addEventListener('close', e => dlg.open && e.stopImmediatePropagation(), true);
  let mano = 0;
  // mover las herramientas no cuenta: la hoja sigue acompañando
  for (const ev of ['wheel', 'touchmove'])
    addEventListener(ev, e => e.target.closest?.('#herr,#dock,dialog') || (mano = Date.now()), { passive: true });
  function sigue(m) {
    if (!m || !R.toca || !atril.hidden || Date.now() - mano < 4000) return;
    const e = $('#esc'),
      top = e && innerWidth < 1100 ? e.getBoundingClientRect().bottom : 0,
      q = m.getBoundingClientRect(),
      alto = ($('#dock').hidden ? innerHeight : $('#dock').getBoundingClientRect().top) - 14;
    if (q.top < top + 8 || q.bottom > alto - 40)
      scrollBy({
        top: q.top - top - Math.max(20, (alto - top) * 0.25),
        behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
      });
  }
  // Carátula: los acordes de la canción como los surcos de un disco
  function portada(c, cl = '') {
    let a = [];
    for (const { a: x } of M.acordes(c.ls)) {
      const g = M.grado(x, tonoC(c));
      if (a[a.length - 1] !== g) a.push(g);
      if (a.length > 40) break;
    }
    if (c.det && !a.length) a = c.det.acordes.map(x => M.grado(M.leer(x.c), tonoC(c)));
    if (!a.length) a = [0, 3, 0];
    const n = Math.min(9, Math.max(5, a.length));
    a = Array.from({ length: n }, (_, i) => a[i % a.length]);
    const h = [...(c.id + c.titulo)].reduce((q, x) => (q * 31 + x.charCodeAt(0)) >>> 0, 7),
      x = [18, 50, 82, 100][h % 4],
      y = [20, 78, 100, 52][(h >>> 3) % 4];
    return `<svg class="port ${cl}" viewBox="0 0 100 100" aria-hidden="true">${a.map((g, i) => `<circle cx="${x}" cy="${y}" r="${((124 * (n - i)) / n + 6).toFixed(1)}" fill="var(--g${g})" stroke="#16181d" stroke-width="1.6"/>`).join('')}<circle cx="${x}" cy="${y}" r="7" fill="#16181d"/></svg>`;
  }
  // ---- tiempos: línea y acorde en cada momento
  const linT = c => (c.al ? c.al.rec : c.ls.map((l, i) => ({ i, t: l.t })).filter(x => x.t != null));
  function acT(c) {
    if (c.al) return c.al.ac.map(e => ({ ...e, x: c.ls[e.i]?.c?.[e.j] })).filter(e => e.x);
    const L = linT(c),
      out = [];
    L.forEach(({ i, t }, k) => {
      const l = c.ls[i],
        f = L[k + 1] ? L[k + 1].t : t + 6;
      (l.c || []).forEach((x, j) =>
        out.push({ t: x.t ?? t + Math.min(1, x.p / Math.max(8, l.x.length)) * (f - t) * 0.92, i, j, x }),
      );
    });
    return out.sort((a, b) => a.t - b.t);
  }
  const finC = c =>
    R.yt && R.id === c.id && Video.dur() ? Video.dur() : c.det ? c.det.dur : c.fin || (linT(c).pop()?.t || 0) + 8;
  const ultimo = (l, p) => {
    let r = null;
    for (const x of l)
      if (x.t <= p + 0.02) r = x;
      else break;
    return r;
  };
  function cinta(c, gr) {
    const T = c.det || linT(c).length ? (c.det && !linT(c).length ? c.det.acordes.map(x => ({ t: x.t, x })) : acT(c)) : [];
    let xs,
      fin = finC(c);
    if (T.length) xs = T.map((e, k) => ({ x: e.x, w: Math.max(0.05, (T[k + 1] ? T[k + 1].t : fin) - (k ? e.t : 0)) }));
    else {
      xs = c.ls.flatMap(l => l.c || []).map(x => ({ x, w: 1 }));
    }
    const tot = xs.reduce((s, e) => s + e.w, 0) || 1;
    return `<div class="cinta" ${gr ? 'data-a="cinta"' : 'aria-hidden="true"'}>${xs
      .map(e => {
        const a = M.leer(e.x.c);
        return a
          ? `<i class="g${M.grado(a, tonoC(c))}" style="${gr ? 'width' : 'flex-grow:1;flex-basis'}:${((100 * e.w) / tot).toFixed(3)}%"></i>`
          : '';
      })
      .join('')}${gr && T.length ? '<div class="cabeza" id="cab1"></div>' : ''}</div>`;
  }

  const PX = 64;
  function pista(c) {
    const T = linT(c).length ? acT(c) : c.det ? c.det.acordes.map(x => ({ t: x.t, x })) : [];
    if (!T.length) return '';
    const fin = finC(c);
    return `<div class="carril"><div id="pista">${T.map((e, k) => {
      const a = M.leer(e.x.c),
        t = k ? e.t : 0,
        w = ((T[k + 1]?.t ?? fin) - t) * PX;
      return a && w > 0
        ? `<i class="g${M.grado(a, tonoC(c))}" style="left:${(t * PX).toFixed(0)}px;width:${Math.max(4, w - 3).toFixed(0)}px">${esc(txt(c, a))}</i>`
        : '';
    }).join('')}</div><b></b></div>`;
  }
  // ---- reproductor: con audio, o con pulso interno si no hay
  const au = new Audio();
  au.preservesPitch = true;
  au.preload = 'auto';
  const R = {
    id: null,
    audio: false,
    yt: false,
    toca: false,
    pos: 0,
    at: 0,
    vel: 1,
    semis: 0,
    vols: null,
    pis: null,
    dx: 0,
    linea: -1,
    j: -2,
    sig: null,
  };
  const pos = () =>
    R.sig
      ? R.toca
        ? R.pos + ((Date.now() - R.at) / 1000) * R.vel
        : R.pos
      : R.yt
        ? Video.pos()
        : R.audio
          ? au.currentTime
          : R.toca
            ? Math.min(R.pos + ((performance.now() - R.at) / 1000) * R.vel, R.fin)
            : R.pos;
  let alFin = null;
  let url;
  const fuente = (b, n = 0) => {
    Pistas.conecta(
      au,
      n,
      R.pis?.map(p => vol(p.k)),
    );
    const p = au.currentTime,
      t = R.toca;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(b);
    au.src = url;
    au.currentTime = p;
    au.playbackRate = R.vel;
    if (t) au.play().catch(() => {});
  };
  async function cargar(c) {
    if (R.id === c.id) return;
    parar();
    if (R.yt) Video.cerrar();
    Object.assign(R, {
      id: c.id,
      audio: false,
      yt: false,
      bucle: null,
      pos: 0,
      semis: 0,
      vols: null,
      pis: null,
      hecho: 'todo',
      voz: null,
      dx: 0,
      linea: -1,
      j: -2,
      fin: finC(c),
    });
    au.removeAttribute('src');
    const b = c.ejemplo ? null : await D.audio.dame(c.id);
    if (R.id !== c.id) return;
    if (b) {
      R.audio = true;
      R.pis = await pistasDe(c);
      if (R.id !== c.id) return;
      fuente(b);
      pinta();
      await afinar(c);
    } else if (c.video) {
      R.yt = true;
      pinta();
      try {
        await Video.abrir(c.video, (e, k) => {
          if (R.id !== c.id || !R.yt) return;
          if (e === 'error')
            return aviso(
              k === 101 || k === 150
                ? 'El dueño de este video no permite verlo fuera de YouTube. Busca otra versión.'
                : 'YouTube no pudo abrir este video.',
              7000,
            );
          const t = e === 'toca';
          if (e && t !== R.toca) {
            R.toca = t;
            publicar();
            botones();
          }
          if (e === 'fin') alFin?.();
          if (t && c.titulo === 'Video de YouTube' && Video.titulo()) {
            c.titulo = Video.titulo();
            guarda(c);
            pinta();
          }
        });
      } catch {
        if (R.id === c.id) aviso('No se pudo cargar YouTube. Revisa tu conexión.');
      }
      return;
    }
    pinta();
  }
  // Sube o baja el audio para que suene en el tono elegido
  const difAudio = c => {
    if (c.al) {
      const d = M.mod((c.semis || 0) - c.al.semis);
      return d > 6 ? d - 12 : d;
    }
    const k = c.det && M.leerTono(c.det.tono);
    if (!k) return c.semis || 0;
    let d = M.mod(tonoGrupo(c).r - k.r + (tonoGrupo(c).m !== k.m ? (k.m ? -3 : 3) * -1 : 0));
    return d > 6 ? d - 12 : d;
  };
  // Pistas separadas que hay en este equipo: [{k, b}], o nada
  async function pistasDe(c) {
    const l = await D.audio.dame(c.id + ':pistas');
    if (l) {
      const o = [];
      for (const k of JSON.parse(await l.text())) {
        const b = k === 'resto' || (await D.audio.dame(c.id + ':p:' + k));
        if (b) o.push({ k, b });
      }
      if (o.length > 1) return o;
    }
    // separada con una versión anterior: solo la voz
    const v = await D.audio.dame(c.id + ':voz');
    return v ? [{ k: 'voz', b: v, cruda: true }, { k: 'resto' }] : null;
  }
  const quitaPistas = id => [':voz', ':pistas', ...Pistas.SEIS.map(k => ':p:' + k)].forEach(k => D.audio.quita(id + k));
  // Deja sonando la canción en el tono pedido y, si se movió el mezclador, con sus pistas por separado
  async function afinar(c) {
    const d = M.mod2(difAudio(c) + R.dx + 5, 12) - 5,
      m = R.pis && R.vols ? 'pistas' : 'todo',
      k = d + m;
    if (!R.audio || (R.semis === d && R.hecho === m)) return;
    R.semis = d;
    R.hecho = m;
    const b = await D.audio.dame(c.id),
      sigue = () => R.id === c.id && R.semis + R.hecho === k;
    if (!b || !sigue()) return;
    if (!d && m === 'todo') return fuente(b);
    try {
      let w;
      if (m === 'pistas') {
        aviso('Preparando las pistas…', 0);
        w = await Pistas.junta(b, R.pis, d, p => sigue() && aviso(`Preparando las pistas… ${Math.round(p * 100)} %`, 0));
      } else {
        aviso('Cambiando el tono del audio…', 0);
        w = await A.tono(b, d, p => sigue() && aviso(`Cambiando el tono del audio… ${Math.round(p * 100)} %`, 0));
      }
      if (!sigue()) return;
      fuente(w, m === 'pistas' ? R.pis.length : 0);
      aviso(
        m === 'pistas' ? 'Listo: mueve cada pista como quieras.' : 'El audio ya suena en ' + nt(M.moverTono(tonoGrupo(c), R.dx)),
        3000,
      );
    } catch (e) {
      console.warn(e);
      if (!sigue()) return;
      R.semis = 0;
      R.hecho = 'todo';
      R.vols = null;
      fuente(b);
      aviso(
        m === 'pistas'
          ? 'No se pudieron mezclar las pistas en este equipo.'
          : 'No se pudo cambiar el tono del audio. Los acordes sí cambiaron.',
      );
    }
  }
  // ---- mezclador
  const MIA = { guitarra: 'guitarra', charango: 'guitarra', bajo: 'bajo', piano: 'piano', voz: 'voz' };
  const miPista = () => {
    const k = MIA[P.instr] || 'otros';
    return R.pis?.some(p => p.k === k) ? k : null;
  };
  const vol = k => R.vols?.[k] ?? 1;
  function preajuste() {
    const v = R.pis.map(p => [p.k, vol(p.k)]),
      y = miPista(),
      es = f => v.every(([k, x]) => x === f(k));
    return es(() => 1)
      ? 'todo'
      : es(k => +(k !== 'voz'))
        ? 'sinvoz'
        : y && es(k => +(k !== y))
          ? 'sinmi'
          : y && es(k => +(k === y))
            ? 'solomi'
            : '';
  }
  const mezclaH = () => {
    const y = miPista(),
      q = preajuste(),
      n = y && Arreglo.NOMBRE[y].toLowerCase();
    return `<div class="mzp" role="group" aria-label="Mezclas rápidas">${[
      ['todo', 'Todo'],
      ...(R.pis.some(p => p.k === 'voz') ? [['sinvoz', 'Sin voz']] : []),
      ...(y && y !== 'voz' ? [['sinmi', 'Sin ' + n]] : []),
      ...(y ? [['solomi', 'Solo ' + n]] : []),
    ]
      .map(([k, t]) => `<button type="button" data-a="premez" data-k="${k}" aria-pressed="${q === k}">${t}</button>`)
      .join('')}</div><div class="mzc">${R.pis
      .map(
        ({ k }) =>
          `<div><button type="button" data-a="calla" data-k="${k}" aria-pressed="${vol(k) > 0}">${Arreglo.NOMBRE[k]}</button><input type="range" class="linea" data-vol="${k}" min="0" max="1" step="0.05" value="${vol(k)}" style="--p:${100 * vol(k)}%" aria-label="Volumen de ${Arreglo.NOMBRE[k].toLowerCase()}"></div>`,
      )
      .join('')}</div>`;
  };
  function mueve(f) {
    const c = cancion(R.id);
    if (!c || !R.pis) return;
    R.vols = Object.fromEntries(R.pis.map(p => [p.k, f(p.k)]));
    R.pis.forEach((p, i) => Pistas.volumen(i, vol(p.k)));
    if (R.pis.every(p => vol(p.k) === 1) && R.hecho !== 'pistas') R.vols = null;
    document.querySelectorAll('.mzx').forEach(e => (e.innerHTML = mezclaH()));
    afinar(c);
  }
  function tocar() {
    if (R.sig) return;
    R.toca = true;
    if (R.yt) {
      Video.vel(R.vel);
      Video.play();
    } else if (R.audio) {
      au.playbackRate = R.vel;
      au.play().catch(() => {
        R.toca = false;
        aviso('El navegador no pudo reproducir este audio.');
        pinta();
      });
    } else {
      A.cx();
      if (R.pos >= R.fin - 0.1) R.pos = 0;
      R.at = performance.now();
      R.j = -2;
    }
    publicar();
    botones();
  }
  function parar() {
    if (R.sig) return;
    const p = pos();
    R.toca = false;
    if (R.yt) Video.pausa();
    else if (R.audio) au.pause();
    else R.pos = p;
    publicar();
    botones();
  }
  function ir(t) {
    if (R.sig) return;
    t = Math.max(0, t);
    if (R.yt) Video.ir(t);
    else if (R.audio) au.currentTime = t;
    else {
      R.pos = t;
      R.at = performance.now();
    }
    R.j = -2;
    publicar();
  }
  au.onended = () => {
    R.toca = false;
    publicar();
    botones();
  };
  const botones = () =>
    document.querySelectorAll('[data-a=tocar]').forEach(b => {
      b.innerHTML = ic(R.toca ? 'pause' : 'play');
      b.setAttribute('aria-label', R.toca ? 'Pausa' : 'Tocar');
    });
  let latido = 0,
    arr = false; // arrastrando la línea de tiempo
  function paso() {
    requestAnimationFrame(paso);
    const c = R.id && cancion(R.id);
    if (!c) return;
    const p = pos() - (P.ajuste || 0),
      con = linT(c).length > 0;
    let vez,
      li = R.linea,
      ch = null,
      prox = null;
    if (con && !(R.libre && !R.toca)) {
      const T = c._t && c._ls === c.ls && c._al === c.al ? c._t : ((c._ls = c.ls), (c._al = c.al), (c._t = acT(c)));
      const lp = ultimo(linT(c), p);
      li = lp?.i ?? -1;
      vez = lp?.t;
      ch = ultimo(T, p);
      prox = ch ? T[T.indexOf(ch) + 1] : T[0];
    } else if (li >= 0) {
      const l = c.ls[li],
        n = c.ls.slice(li + 1).find(x => x.c && x.c.length);
      ch = l && l.c && l.c[0] ? { i: li, j: 0, x: l.c[0] } : null;
      prox = l && l.c && l.c[1] ? { x: l.c[1] } : n ? { x: n.c[0] } : null;
    }
    if (!R.audio && !R.yt && !R.sig && R.toca && p >= R.fin) {
      R.toca = false;
      R.pos = R.fin;
      botones();
    }
    const lt = $('#linT');
    if (lt && !arr) {
      lt.value = p;
      lt.style.setProperty('--p', (100 * Math.max(0, p)) / +lt.max + '%');
    }
    const h = $('#cab1');
    if (h) h.style.left = Math.min(100, (100 * Math.max(0, p)) / finC(c)) + '%';
    const tt = $('#tt');
    if (tt) {
      const s = con || R.audio || R.yt ? seg(p) + ' / ' + seg(finC(c)) : '';
      if (tt.textContent !== s) tt.textContent = s;
    }
    if (!$('#practica').hidden) {
      if (Practica.clic()) pulsa(c, p);
      return;
    }
    const k = ch ? ch.i * 1000 + ch.j + (ch.t || 0) / 1e4 : -1;
    if (R.bucle && R.bucle[1] && R.toca && !R.sig && p + (P.ajuste || 0) >= R.bucle[1]) ir(R.bucle[0]);
    const pi = $('#pista');
    if (pi && c.id === rutaId()) pi.style.transform = `translateX(${-Math.max(0, p) * PX}px)`;
    if (R._r) esc0 = { b: -9 };
    if (P.gig && !atril.hidden) {
      const l = paginas(c);
      let k = 0;
      // con tiempos, la pantalla cambia un poco antes para alcanzar a leer
      if (l[0]?.l[0].t != null && !R.libre) l.forEach((g, i) => g.t <= p + 0.7 && (k = i));
      else
        k = Math.max(
          0,
          l.findIndex(g => g.l.some(x => (x.r?.i || [x.i]).includes(li))),
        );
      if (k !== pagA || !$('#ahoja .gig')) {
        pagina(c, k);
        esc0 = { b: -9 };
        R._l = -99;
      }
    }
    if (c.id === rutaId() || !atril.hidden) escena(c, p, ch, prox, li, vez);
    if (li !== R._l || k !== R._k || vez !== R._v || R._r) {
      const mv = li !== R._l;
      R._l = li;
      R._v = vez;
      R._k = k;
      R._r = false;
      R.linea = li;
      for (const z of [vista, atril]) {
        z.querySelectorAll('.ln.ya,.ac.on').forEach(e => e.classList.remove('ya', 'on'));
        const e = li >= 0 && z.querySelector(`.hoja .ln[data-is~="${li}"]`);
        if (e && (z === atril || c.id === rutaId())) {
          e.classList.add('ya');
          if (ch)
            z.querySelectorAll(
              `.ln[data-is~="${ch.i}"]:not(.amano) .ac[data-c="${ch.j}"],.cmp .ac[data-l="${ch.i}"][data-c="${ch.j}"]`,
            ).forEach(q => q.classList.add('on'));
          if (mv && z === atril && !atril.hidden)
            e.scrollIntoView({
              block: innerWidth > innerHeight ? 'start' : 'center',
              behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
            });
        }
      }
      const ah = $('#ahora');
      if (ah)
        ah.innerHTML =
          (ch ? tarjA(c, ch, 'ch') : prox ? tarjA(c, prox, 'ch esp') : '') +
          (prox ? `<div class="psg"><small>Sigue</small>${tarjA(c, prox, 'mi')}</div>` : '');
      if (ch && R.toca && !R.audio && !R.yt && !R.sig && k !== R.j) A.acorde(M.mover(M.leer(ch.x.c), c.semis || 0));
      R.j = k;
    }
    if (guia && Date.now() - latido > 12000) publicar();
  }

  // ---- sala en vivo: quien guía publica dónde va; los demás calculan solos
  let guia = null,
    unido = false; // guia: {lista}
  const fresco = () => {
    const v = S.vivos[guia?.g || unido || G()?.id];
    return v && !v.fin && (v.dev === D.dev || Date.now() - v.act < 90e3) ? v : null;
  };
  function publicar() {
    if (!guia) return;
    latido = Date.now();
    D.vivo(guia.g, {
      dev: D.dev,
      id: R.id,
      linea: R.linea,
      toca: R.toca,
      pos: +(pos() - (P.ajuste || 0)).toFixed(3),
      at: Date.now(),
      semis: cancion(R.id)?.semis || 0,
      vel: R.vel,
      libre: !!R.libre,
      lista: guia.lista || [],
      act: Date.now(),
    }).then(ok => {
      if (!ok && guia && !guia.mal) {
        guia.mal = 1;
        aviso('No llego a los demás equipos. Lo sigo intentando.');
      } else if (ok && guia) guia.mal = 0;
    });
  }
  function seguir() {
    const v = fresco();
    if (!unido) return;
    if (!v || v.dev === D.dev) {
      unido = false;
      R.sig = null;
      R.toca = false;
      cierraAtril();
      aviso('El ensayo en vivo terminó.');
      return;
    }
    const c = cancion(v.id);
    if (!c) return;
    if (Number.isInteger(v.semis) && (c.semis || 0) !== v.semis) {
      c.semis = v.semis;
      if (!atril.hidden) abreAtril();
    }
    const nueva = R.id !== c.id;
    if (nueva) {
      au.pause();
      if (R.yt) {
        Video.cerrar();
        R.yt = false;
      }
      R.id = c.id;
      R.audio = false;
    }
    Object.assign(R, {
      sig: true,
      toca: v.toca,
      pos: +v.pos || 0,
      at: Math.min(+v.at || Date.now(), Date.now()),
      vel: +v.vel || 1,
      libre: v.libre,
      fin: finC(c),
      linea: v.linea | 0,
      _r: true,
    });
    if (nueva || atril.hidden) abreAtril();
  }
  async function guiar(id, lista) {
    unido = false;
    R.sig = null;
    guia = { lista: lista || [id], g: cancion(id).g };
    await cargar(cancion(id));
    abreAtril();
    publicar();
  }

  // ---- atril
  let vela;
  const despierta = async () => {
    try {
      vela = await navigator.wakeLock.request('screen');
    } catch {}
  };
  function abreAtril() {
    const c = cancion(R.id);
    if (!c) return;
    atril.hidden = false;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('conatril');
    despierta();
    const sc = $('#ahoja')?.scrollTop,
      mismo = atril.dataset.id === c.id,
      ls = guia?.lista || [],
      n = ls.indexOf(c.id),
      k = capo(c);
    atril.dataset.id = c.id;
    atril.classList.toggle('grande', P.gig);
    pagA = -1;
    atril.innerHTML = `<div class="arr"><div><h2>${esc(c.titulo)}</h2><small>${I().n}, ${nt(M.moverTono(tonoC(c), giro(c)))}${k ? `, capo en traste ${k}` : ''}${I().tr ? ` (suena en ${nt(tonoGrupo(c))})` : ''}</small>${rejilla(c).t.length ? `<div class="pulsos">${Array.from({ length: rejilla(c).comp }, (_, n) => `<i>${n + 1}</i>`).join('')}</div>` : ''}</div><div class="ahora" id="ahora"></div><p class="dat">${nt(tonoGrupo(c))}${rejilla(c).t.length ? ', compás <b id="nComA">–</b>' : ''}</p>${bi('x', 'Salir del atril', 'data-a="salir"')}</div>
  <div id="ahoja" style="--fs:${P.fs}px;--k:${P.fs / 26}">${P.gig ? '' : hoja(c)}</div>
  <div class="aba">${unido ? `<b class="fila">${ic('radio')}Siguiendo a quien guía</b>` : `${bi('chevron-left', 'Línea anterior', 'data-a="lin" data-d="-1"')}<button class="f play" data-a="tocar"></button>${bi('chevron-right', 'Línea siguiente', 'data-a="lin" data-d="1"')}${puede(c) || c.ejemplo ? `<div class="step"><button data-a="semi" data-d="-1" aria-label="Bajar medio tono">${ic('minus')}</button><output>${nt(tonoGrupo(c))}</output><button data-a="semi" data-d="1" aria-label="Subir medio tono">${ic('plus')}</button></div>` : ''}`}
  <span class="g"></span>${guia && n >= 0 && ls[n + 1] ? `<button class="f" data-a="otra" data-id="${esc(ls[n + 1])}">Sigue: ${esc(cancion(ls[n + 1])?.titulo || 'otra')}${ic('skip-forward')}</button>` : ''}${guia ? `<b class="fila">${ic('radio')}En vivo</b>` : ''}
  <button data-a="gig" title="Letra gigante" aria-pressed="${P.gig}">${ic('a-large-small')}<span class="lg">Letra gigante</span></button><button class="red" data-a="fs" data-d="-3" aria-label="A−, letra más chica" title="Letra más chica">A−</button><button class="red" data-a="fs" data-d="3" aria-label="A+, letra más grande" title="Letra más grande">A+</button>${bLleno()}${bi('settings-2', 'Herramientas', 'data-a="ajustes"')}${unido || guia ? '' : `<button data-a="practicar" title="Practicar">${ic('hand')}<span class="lg">Practicar</span></button>`}</div>`;
    if (mismo && sc) $('#ahoja').scrollTop = sc;
    else
      setTimeout(() => {
        const h = $('#ahoja'),
          l = h?.querySelector('.ln.ya');
        if (l)
          h.scrollTop +=
            l.getBoundingClientRect().top -
            h.getBoundingClientRect().top -
            h.clientHeight * (innerWidth > innerHeight ? 0.06 : 0.3);
      }, 90);
    botones();
    despeja();
    R._r = true;
  }
  // En horizontal los controles se apartan mientras suena; un toque los trae de vuelta
  let quieto;
  const ladoG = x => {
    if (atril.classList.contains('solo') === x) return;
    atril.classList.toggle('solo', x);
    if (P.gig) ajustaG();
  };
  function despeja() {
    ladoG(false);
    clearTimeout(quieto);
    quieto = setTimeout(() => !atril.hidden && R.toca && !marca && ladoG(true), 3000);
  }
  atril.addEventListener('pointermove', e => e.pointerType === 'mouse' && despeja());
  atril.addEventListener('focusin', despeja);
  const echado = matchMedia('(orientation: landscape)'),
    cel = matchMedia('(orientation: landscape) and (max-height: 520px)');
  async function horizontal(si) {
    try {
      window.Equipo?.horizontal(si);
    } catch {}
    if (window.Equipo || !matchMedia('(pointer: coarse)').matches) return;
    try {
      if (si) {
        await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
        await screen.orientation?.lock?.('landscape');
      } else if (document.fullscreenElement) {
        screen.orientation?.unlock?.();
        await document.exitFullscreen();
      }
    } catch {}
  }
  // Pantalla completa: en el navegador, si la permite; en la app, ocultando las barras de Android
  let lleno = false;
  const puedeLleno = () => (window.Equipo ? !!Equipo.completa : !!document.documentElement.requestFullscreen);
  const bLleno = () => (puedeLleno() ? bi('maximize', 'Pantalla completa', `data-a="lleno" aria-pressed="${lleno}"`) : '');
  async function llena(si) {
    if (window.Equipo) {
      Equipo.completa?.(si);
      lleno = si;
    } else
      try {
        si ? await document.documentElement.requestFullscreen({ navigationUI: 'hide' }) : await document.exitFullscreen();
      } catch {}
    marcaLl();
  }
  const marcaLl = () => document.querySelectorAll('[data-a=lleno]').forEach(b => b.setAttribute('aria-pressed', lleno));
  document.addEventListener('fullscreenchange', () => {
    lleno = !!document.fullscreenElement;
    marcaLl();
  });
  // Girar el teléfono con una canción abierta lleva directo al atril
  cel.addEventListener(
    'change',
    e => e.matches && atril.hidden && rutaId() && R.id === rutaId() && !dlg.open && $('#practica').hidden && abreAtril(),
  );
  function cierraAtril() {
    horizontal(false);
    atril.hidden = true;
    atril.innerHTML = '';
    document.body.style.overflow = '';
    document.body.classList.remove('conatril');
    vela?.release?.().catch(() => {});
    vela = null;
    pinta();
  }

  // ---- vistas
  const rutaId = () => (ruta.startsWith('c-') ? ruta.slice(2) : null);
  const lista = () => {
    const q = buscar.toLowerCase(),
      t = [...(filtro === 'mias' ? [] : delG()), ...(filtro === 'grupo' ? [] : Object.values(S.mias))].filter(
        c => !q || (c.titulo + ' ' + (c.artista || '')).toLowerCase().includes(q),
      );
    return t.sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'));
  };
  const hoyS = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const proximos = () =>
    Object.values(S.ensayos)
      .filter(e => e.g === G()?.id && e.fecha >= hoyS())
      .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const fechaD = (e, o) => new Date(e.fecha + 'T' + (e.hora || '00:00')).toLocaleDateString('es-PE', o);
  const fechaL = e => fechaD(e, { weekday: 'long', day: 'numeric', month: 'long' }) + (e.hora ? ', ' + e.hora : '');
  const cuanto = e => {
    const d = Math.round((new Date(e.fecha + 'T00:00') - new Date(hoyS() + 'T00:00')) / 864e5);
    return d === 0 ? 'Es hoy' : d === 1 ? 'Es mañana' : `Faltan ${d} días`;
  };
  const tono1 = c => `<span class="tn">${nt(M.moverTono(tonoC(c), giro(c)))}</span>`;
  const ESTADO = ['Nueva', 'En ensayo', 'Lista'];
  const fila1 = (c, n) =>
    `<tr><td class="num">${n || ''}</td><td><a href="#c-${esc(c.id)}">${esc(c.titulo)}</a>${c.artista || c.ejemplo ? `<small>${esc(c.artista || 'De muestra')}</small>` : ''}</td><td class="tn">${nt(M.moverTono(tonoC(c), giro(c)))}${capo(c) ? `<small>capo ${capo(c)}</small>` : ''}</td><td class="op">${c.bpm || '–'}</td><td class="op">${finC(c) > 8 ? seg(finC(c)) : '–'}</td><td><button class="est e${c.estado || 0}" data-a="estado" data-id="${esc(c.id)}" ${puede(c) ? '' : 'disabled'}>${ESTADO[c.estado || 0]}</button></td></tr>`;
  const tabla = (l, num) =>
    `<table class="tab"><thead><tr${num ? '' : ' class="sn"'}><td></td><th>Canción</th><th>${I().tr ? 'Lees en' : 'Tono'}</th><th class="op">Pulso</th><th class="op">Dura</th><th>Cómo va</th></tr></thead><tbody>${l.map((c, i) => fila1(c, num && i + 1)).join('')}</tbody></table>`;
  const filas = l =>
    l.length
      ? tabla(l)
      : buscar
        ? '<p>Ninguna canción coincide con la búsqueda.</p>'
        : `<p style="margin-bottom:12px">Todavía no hay canciones aquí. Esta es de muestra:</p>${tabla([EJ])}`;
  const trab = () =>
    trabajo
      ? `<div class="trab">${ic('music')}<div><b id="trT">${esc(trabajo)}</b><div class="barra"><i id="prog"></i></div></div></div>`
      : '';
  const V = {
    inicio() {
      const g = G(),
        ps = proximos(),
        w = edita(),
        v = fresco(),
        e = ps[0];
      if (!g)
        return `${trab()}<div class="intro"><div><h1>Que nadie se pierda en la canción</h1><p>Sube una canción, saca sus acordes y su letra, y ensáyala con tu grupo: todos en la misma línea, cada quien en su instrumento.</p>${S.listo ? `<div class="fila">${INSTALA}<button class="f" data-a="nuevoG">${ic('users')}Crear mi grupo</button><button data-a="codigo">${ic('log-in')}Tengo un enlace</button><button data-a="anadir">${ic('plus')}Añadir canción</button></div><p><a href="#c-ejemplo">Abrir la canción de muestra</a></p>` : '<p class="sua">Cargando tu grupo…</p>'}</div><div class="papel demo" aria-hidden="true"><h2>${esc(EJ.titulo)}</h2>${hoja({ ...EJ, ls: EJ.ls.slice(1, 7) })}</div></div>${AUTOR}`;
      const dia = (x, s = '') =>
          `<div class="dia ${s}">${esc(fechaD(x, { month: 'short' }).replace('.', ''))}<b>${esc(fechaD(x, { day: 'numeric' }))}</b>${esc(fechaD(x, { weekday: 'short' }).replace('.', ''))}</div>`,
        set = x => (x.canciones || []).map(cancion).filter(Boolean);
      const dur = l => l.reduce((q, c) => q + (finC(c) > 8 ? finC(c) : 0), 0),
        l0 = e ? set(e) : delG();
      return `${trab()}<header class="gcab">${foto(g, 'gfoto')}<div class="cr"><h1>${esc(g.nombre)}</h1>${g.espera ? '<p>Falta recibir el repertorio. Pide a alguien del grupo que abra la app, de preferencia en el mismo wifi. Se completa solo.</p>' : g.desc ? `<p class="sua">${esc(g.desc)}</p>` : ''}${pil(g)}</div><div class="fila">${INSTALA}<button data-a="invitar">${ic('user-plus')}Invitar</button>${w ? `<button data-a="edG">${ic('pencil')}Personalizar</button>` : ''}${bi('ellipsis', 'Más opciones del grupo', 'data-a="masG"')}</div></header>
    <div class="dos"><section class="papel lista">${e ? `<div class="cita">${dia(e)}<div class="cr"><h2>${esc(e.tipo || 'Ensayo')}${e.lugar ? ' en ' + esc(e.lugar) : ''}</h2><p>${esc(cuanto(e))}${e.hora ? ', a las ' + esc(e.hora) : ''}${dur(l0) ? `. ${l0.length} ${l0.length === 1 ? 'canción' : 'canciones'}, ${Math.round(dur(l0) / 60)} minutos de música` : ''}</p></div>${bi('ellipsis', 'Opciones de esta fecha', `data-a="menuF" data-id="${esc(e.id)}"`)}</div>${e.nota ? `<p class="aviso1">${esc(e.nota)}</p>` : ''}${tabla(l0, true)}<div class="fila">${v && v.dev === D.dev && guia ? `<button data-a="fin">${ic('x')}Terminar en vivo</button>` : w ? `<button class="f" data-a="empezar" data-id="${esc(e.id)}">${ic('radio')}Empezar ensayo en vivo</button>` : ''}<button data-a="calentar" data-id="${esc(e.id)}">${ic('mic-vocal')}Calentar la voz</button></div>` : `<h2>No hay ensayo agendado</h2><p>${w ? 'Elige el día y las canciones, para que todos lleguen sabiendo qué toca.' : 'Cuando agenden uno, lo verás aquí con sus canciones.'}</p>${w ? `<div class="fila" style="margin:14px 0 4px"><button class="f" data-a="edEns">${ic('calendar-plus')}Agendar ensayo</button></div>` : ''}${l0.length ? `<h3 style="margin-top:22px">Repertorio</h3>${tabla(l0)}` : ''}`}</section>
    <aside aria-label="Agenda y grupo">${
      ps.length
        ? `<section class="pan"><div class="fila"><h2 class="cr">Agenda</h2>${w ? bi('calendar-plus', 'Agendar otra fecha', 'data-a="edEns"') : ''}</div>${
            ps.length > 1
              ? `<ul class="lis">${ps
                  .slice(1, 6)
                  .map(
                    x =>
                      `<li>${dia(x, 's')}<div class="cr"><h3>${esc(x.tipo || 'Ensayo')}</h3><small>${esc([x.hora, x.lugar].filter(Boolean).join(', '))}</small></div>${bi('ellipsis', 'Opciones de esta fecha', `data-a="menuF" data-id="${esc(x.id)}"`)}</li>`,
                  )
                  .join('')}</ul>`
              : '<p class="sua" style="margin-top:8px">No hay más fechas.</p>'
          }</section>`
        : ''
    }
    <section class="pan"><h2>Quién toca qué</h2>${(g.gente || []).length ? `<div class="gente">${g.gente.map(x => `<div><b>${esc(x.n)}</b><small>${esc(M.INSTR[x.i]?.n || '')}</small></div>`).join('')}</div>` : `<p class="sua">${w ? 'Agrégalos en «Personalizar».' : 'Aún no hay integrantes anotados.'}</p>`}</section></aside></div>${AUTOR}`;
    },
    canciones() {
      return `<div class="fila"><h1 class="cr">Canciones</h1><label class="busca">${ic('search')}<input id="q" type="search" placeholder="Buscar" aria-label="Buscar canción" value="${esc(buscar)}"></label></div>${
        G()
          ? `<div class="segm" style="margin-top:16px" role="group" aria-label="Filtrar">${[
              ['todas', 'Todas'],
              ['grupo', 'Del grupo'],
              ['mias', 'Solo mías'],
            ]
              .map(([k, t]) => `<button data-a="filtro" data-k="${k}" aria-pressed="${filtro === k}">${t}</button>`)
              .join('')}</div>`
          : ''
      }${trab()}<div class="papel" id="lis">${filas(lista())}</div>`;
    },
    cancion(c) {
      const dud = c.ls.reduce((n, l) => n + (l.c || []).filter(x => x.d).length, 0),
        u = [...new Map(M.acordes(c.ls).map(({ a }) => [txt(c, a), a])).entries()].slice(0, 16),
        ed = puede(c),
        v2 = rangoC(c),
        letra = c.ls.some(l => l.x && !M.soloAcordes(l)),
        nota = (i, t, b = '') => `<div class="nota">${ic(i)}<p>${t}</p>${b}</div>`;
      const avisoN = marca
        ? nota(
            'hand',
            '<b>Marca la letra.</b> Pon a tocar y pulsa «Empieza aquí» cuando entre cada línea resaltada.',
            '<div class="fila"><button class="f" data-a="marcar">Empieza aquí</button><button data-a="desmarcar">Volver una</button><button data-a="finmarca">Terminar</button></div>',
          )
        : corr && c.al
          ? nota(
              'arrow-down-up',
              '<b>Corrige el orden.</b> Pon a tocar. Si la línea resaltada no es la que suena, toca la correcta y lo arreglo desde ahí.',
              '<button data-a="corregir">Listo</button>',
            )
          : ed && R.yt && R.id === c.id && !c.det
            ? nota(
                'mic',
                'Para sacar los acordes, la app escucha el video por el micrófono mientras suena completo. No guarda el audio.',
                `<button class="f" data-a="oirVideo">Escuchar el video</button>`,
              )
            : ed && !letra && !fondo && c.det && (R.audio || temp?.id === c.id)
              ? nota(
                  'captions',
                  'Ya están los acordes. ¿Sacamos también la letra?',
                  `<button class="f" data-a="todo">Sacar la letra</button><button data-a="letra">Ya la tengo</button>`,
                )
              : dud && ed
                ? nota(
                    'wand-sparkles',
                    `${dud === 1 ? 'Hay 1 acorde dudoso' : `Hay ${dud} acordes dudosos`}, con borde punteado. Toca cada uno para corregirlo o confirmarlo.`,
                  )
                : '';
      const o = rejilla(c),
        tp = o.t.length > 0,
        vs = P.vista === 'compases' && tp ? 'compases' : 'letra',
        K = tonoGrupo(c);
      const dato = (t, v, x = '') => `<div class="dato"><small>${t}</small><b>${v}</b>${x}</div>`;
      return `<header class="enc"><a class="bt red" href="#canciones" aria-label="Volver a canciones">${ic('chevron-left')}</a><span class="cr"></span><button aria-label="Practicar" data-a="practicar">${ic('hand')}<span>Practicar</span></button><button aria-label="Partitura" data-a="partitura">${ic('file-music')}<span>Partitura</span></button>${c.grupo && ed ? `<button aria-label="En vivo" data-a="guiar" data-id="${esc(c.id)}">${ic('radio')}<span>En vivo</span></button>` : ''}<button class="f" data-a="atril">${ic('list-music')}<span>Atril</span></button>${bLleno()}${ed ? bi('ellipsis', 'Más opciones', 'data-a="menuC"') : ''}</header>
    <div class="mesa"><article class="papel">
      <div class="tit"><div class="cr"><h1>${esc(c.titulo)}</h1><p>${esc([c.artista, c.original && c.original !== M.nombreTono(K) && 'original en ' + c.original].filter(Boolean).join(', '))}</p></div><dl><div><dt>Tono</dt><dd>${nt(K)}</dd></div><div><dt>Pulso</dt><dd>${c.bpm || '–'}</dd></div><div><dt>Compás</dt><dd>${o.comp}/4</dd></div>${capo(c) ? `<div><dt>Capo</dt><dd>${capo(c)}</dd></div>` : ''}</dl></div>
      ${banda(c)}${avisoN}${
        tp
          ? `<div class="segm" role="group" aria-label="Cómo ver la canción">${[
              ['letra', 'Letra y acordes'],
              ['compases', 'Compases'],
            ]
              .map(([k, t]) => `<button data-a="vista" data-k="${k}" aria-pressed="${vs === k}">${t}</button>`)
              .join('')}</div>`
          : ''
      }
      ${vs === 'compases' ? compases(c) : c.ls.length ? hoja(c) : R.yt ? '' : nota('file-text', 'Esta canción todavía no tiene hoja.', ed ? '<button class="f" data-a="letra">Poner letra o acordes</button>' : '')}
    </article>
    <aside class="panel" aria-label="Panel del músico">${tp ? `<section id="esc" aria-label="Lo que suena ahora"><div id="esA"></div><div class="sgte"><small>Sigue <b id="falta"></b></small><div id="esS"></div></div><div class="pulsos" aria-hidden="true">${Array.from({ length: o.comp }, (_, n) => `<i>${n + 1}</i>`).join('')}</div><p class="ncom">Compás <b id="nCom">–</b></p></section>` : ''}
      <div id="herr" class="${herr ? 'ab' : ''}" tabindex="-1" role="region" aria-label="Herramientas"><header><h2>Herramientas</h2>${bi('x', 'Cerrar herramientas', 'data-a="herr"')}</header>${
        R.audio && R.id === c.id
          ? R.pis
            ? `<section class="pan mz"><h2>Pistas</h2><div class="mzx">${mezclaH()}</div>${R.pis.length < 3 && ed ? `<button data-a="separar" style="margin-top:12px">${ic('git-compare')}<span>Separar cada instrumento</span></button>` : ''}</section>`
            : fondo
              ? ''
              : `<section class="pan mz"><button data-a="separar">${ic('git-compare')}<span>Separar por instrumento</span></button><p class="sua">Voz, guitarra, bajo, batería y más, con la partitura de cada uno.</p></section>`
          : ''
      }<section class="pan aj"><div class="aj1"><span>Tono</span><div class="step"><button data-a="semi" data-d="-1" aria-label="Bajar medio tono">${ic('minus')}</button><output>${nt(K)}</output><button data-a="semi" data-d="1" aria-label="Subir medio tono">${ic('plus')}</button></div></div>
      ${tocarH(c)}
      ${I().tr || capo(c) ? `<p class="sua">${I().tr ? `${I().n} lee en ${nt(M.moverTono(K, I().tr))} y suena en ${nt(K)}.` : `Tocas posiciones de ${nt(M.moverTono(K, -capo(c)))} y suena en ${nt(K)}.`}</p>` : ''}</section>
      <section class="pan ajd"><h2>Ajustes</h2>${ajustesH(tp)}</section>
      ${
        P.instr !== 'voz' && u.length
          ? `<section class="pan"><h2>Acordes de la canción</h2><div class="dgs">${u
              .map(([n, a]) => {
                const m = mio(c, a),
                  d = diag(m);
                return `<button class="dg" data-a="oir" data-s="${esc(M.escribir(M.mover(a, c.semis || 0)))}" title="Oír ${esc(n)}"><b>${esc(n)}</b>${d || `<small>${notasDe(m, M.moverTono(tonoC(c), giro(c)))}</small>`}</button>`;
              })
              .join('')}</div></section>`
          : ''
      }
      ${v2 ? `<section class="pan"><h2>Voz</h2><p>De ${M.midi(v2[0])} a ${M.midi(v2[1])}. ${consejo(v2)}</p></section>` : ''}</div></aside></div>`;
    },
    editor() {
      const b = bor;
      return `<h1>${b.id ? 'Editar' : 'Nueva canción'}</h1><form id="fEd" class="pila" style="margin-top:20px"><div class="campos"><label>Título<input id="eT" required value="${esc(b.titulo)}"></label><label>Artista<input id="eA" value="${esc(b.artista)}"></label><label>Tono de la hoja<input id="eK" placeholder="Lo calculo si lo dejas vacío" value="${esc(b.tono)}"></label><label>Enlace (YouTube, TikTok)<input id="eL" type="url" placeholder="https://youtu.be/…" value="${esc(b.enlace)}"></label><label>Pulsos por minuto<input id="eB" inputmode="numeric" value="${esc(b.bpm)}"></label><label>Nota más grave de la voz<select id="eV1">${notasOp(b.v1)}</select></label><label>Nota más aguda de la voz<select id="eV2">${notasOp(b.v2)}</select></label></div>
    <label>Hoja<textarea id="eH" spellcheck="false" placeholder="[Em]Escribe la letra con el [G]acorde entre corchetes&#10;&#10;También puedes pegar una hoja con los acordes encima de la letra.">${esc(b.hoja)}</textarea></label><p class="sua">Un acorde va entre corchetes justo antes de la sílaba donde cambia. Una línea que empieza con # es el nombre de una parte: # Coro.</p><p class="sua">Para no copiar lo que se repite: <code>// frase //</code> si la frase va dos veces, y <code>x2</code> debajo si va toda la estrofa. Sin letra, los compases se escriben <code>| Em / Bm / | % | x3</code>. <button type="button" class="l" data-a="signos">Ver todos los signos</button></p><div class="fila"><button class="f">Guardar canción</button><button type="button" data-a="cancelar">Cancelar</button></div></form>`;
    },
    grupo() {
      const b = bor;
      return `<h1>${b.id ? 'Personalizar grupo' : 'Crear grupo'}</h1><form id="fGr" class="pila" style="margin-top:24px;max-width:680px"><div class="fila" style="gap:18px">${foto(b, 'port g')}<div class="pila" style="gap:8px"><button type="button" data-a="ponFoto">${ic('image')}${b.foto ? 'Cambiar foto' : 'Poner foto'}</button>${b.foto ? '<button type="button" class="l" data-a="sinFoto">Quitar foto</button>' : ''}</div></div>
    <label>Nombre del grupo<input id="gN" required maxlength="60" value="${esc(b.nombre)}"></label><label>Descripción<input id="gD" maxlength="140" placeholder="Dónde y cuándo se juntan, qué tocan" value="${esc(b.desc)}"></label>
    <fieldset class="cols"><legend>Color</legend>${Object.entries(COL)
      .map(
        ([n, c]) =>
          `<label title="${n}"><input type="radio" name="col" id="col-${n}" value="${n}" aria-label="${n}" ${(b.color || 'naranja') === n ? 'checked' : ''}><span style="background:${c}"></span></label>`,
      )
      .join('')}</fieldset>
    <div><b>Integrantes</b>${(b.gente || [])
      .map(
        (x, i) =>
          `<div class="per"><input data-g="${i}" data-k="n" id="gn${i}" aria-label="Nombre" placeholder="Nombre" maxlength="40" value="${esc(x.n)}"><select data-g="${i}" data-k="i" id="gi${i}" aria-label="Instrumento">${Object.entries(
            M.INSTR,
          )
            .map(([k, v]) => `<option value="${k}" ${k === x.i ? 'selected' : ''}>${v.n}</option>`)
            .join('')}</select>${bi('x', 'Quitar integrante', `data-a="quitaP" data-n="${i}"`)}</div>`,
      )
      .join('')}<button type="button" data-a="masP" style="margin-top:8px">${ic('user-plus')}Agregar integrante</button></div>
    <div class="fila"><button class="f">Guardar grupo</button><button type="button" data-a="cancelaG">Cancelar</button></div></form>`;
    },
    fecha() {
      const b = bor;
      return `<h1>${b.ens ? 'Editar fecha' : 'Agendar'}</h1><form id="fEn" class="pila" style="margin-top:24px;max-width:760px"><div class="campos"><label>Tipo<select id="nT">${['Ensayo', 'Presentación', 'Ensayo general'].map(x => `<option ${b.tipo === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Día<input type="date" id="nF" required value="${esc(b.fecha || '')}"></label><label>Hora<input type="time" id="nH" value="${esc(b.hora || '19:00')}"></label><label>Lugar<input id="nL" value="${esc(b.lugar || '')}"></label>${
        b.ens
          ? ''
          : `<label>Se repite<select id="nR">${[
              [1, 'Solo ese día'],
              [4, 'Cada semana, 4 veces'],
              [8, 'Cada semana, 8 veces'],
            ]
              .map(([n, t]) => `<option value="${n}" ${+b.rep === n ? 'selected' : ''}>${t}</option>`)
              .join('')}</select></label>`
      }</div><label>Nota para el grupo<input id="nN" value="${esc(b.nota || '')}"></label><div><b>Canciones, en el orden en que las marques</b><div id="nC">${eligeC()}</div></div><div class="fila"><button class="f">Guardar fecha</button><button type="button" data-a="cancelaG">Cancelar</button></div></form>`;
    },
    voz() {
      return vozV();
    },
  };
  // Con qué toco y a qué velocidad. Los mismos en la canción y, con otro prefijo, en el atril
  function tocarH(c, pre = '') {
    const cs = I().capo
      ? M.capos(
          conPesos(c).map(x => ({ a: M.mover(x.a, c.semis || 0), w: x.w })),
          P.instr,
        )
      : [];
    return `<label class="aj1"><span>Toco</span><select id="${pre}instr">${Object.entries(M.INSTR)
      .map(([k, x]) => `<option value="${k}" ${k === P.instr ? 'selected' : ''}>${x.n}</option>`)
      .join('')}</select></label>
      ${cs.length ? `<label class="aj1"><span>Capo</span><select id="${pre}capo">${Array.from({ length: 8 }, (_, n) => `<option value="${n}" ${n === capo(c) ? 'selected' : ''}>${n ? 'Traste ' + n : 'Sin capo'}${n === cs[0].c ? ' (más fácil)' : ''}</option>`).join('')}</select></label>` : ''}
      <label class="aj1"><span>Velocidad</span><select id="${pre}vel">${[0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1].map(x => `<option value="${x}" ${x === R.vel ? 'selected' : ''}>${Math.round(x * 100)} %</option>`).join('')}</select></label>`;
  }
  // Ajustes agrupados por lo que cambian. Los mismos en la canción y en el atril
  function ajustesH(tp, at) {
    const sw = (a, on, t, d) =>
        `<button type="button" role="switch" aria-checked="${!!on}" class="sw" data-a="${a}"><span>${t}${d ? `<small>${d}</small>` : ''}</span><i></i></button>`,
      dos = (a, on, x, y, t) =>
        `<div class="sw"><span>${t}</span><div class="segm">${[x, y].map((n, i) => `<button type="button" data-a="${a}" data-v="${i}" aria-pressed="${!!on === !!i}">${n}</button>`).join('')}</div></div>`;
    return `${tp ? `<h3>Pulso</h3>${sw('metro', P.metro, 'Metrónomo')}${sw('cuenta', P.cuenta, 'Contar antes de empezar')}` : ''}<h3>Acordes</h3>${sw('simple', P.simple, 'Acordes simples', 'Gmaj7 se muestra como G')}${dos('lat', P.lat, 'C D E', 'Do Re Mi', 'Nombres')}<h3>Pantalla</h3>${dos('claro', P.noche, 'Clara', 'Oscura', 'Hoja')}${sw('gig', P.gig, 'Letra gigante', 'En el atril, una estrofa por pantalla')}<button type="button" class="sw" data-a="signos"><span>Cómo leer la hoja<small>Qué significan / % // y ×2</small></span>${ic('chevron-right')}</button>${at ? `<div class="sw"><span>Tamaño de la letra</span><div class="fila"><button type="button" class="red" data-a="fs" data-d="-3" aria-label="A−, letra más chica">A−</button><button type="button" class="red" data-a="fs" data-d="3" aria-label="A+, letra más grande">A+</button></div></div>` : ''}${at && !unido ? `<button type="button" class="sw" data-a="ajuste"><span>Desfase de la letra<small>${P.ajuste ? `${Math.abs(P.ajuste).toFixed(1)} s ${P.ajuste > 0 ? 'después' : 'antes'}` : 'Para parlantes Bluetooth'}</small></span>${ic('chevron-right')}</button>` : ''}`;
  }
  // En el atril las herramientas se abren a un lado, sin tapar la letra ni parar la canción
  const dlgAj = () => {
    const c = cancion(R.id),
      y = dlg.scrollTop;
    dlg.classList.add('lad');
    dlg.innerHTML = `<div class="fila"><h2 class="cr">Herramientas</h2>${bi('x', 'Cerrar', 'data-a="cierra"')}</div>${unido ? '' : `<div class="aj">${tocarH(c, 'at-')}</div>`}${R.pis && !unido ? `<div class="mz"><h3>Pistas</h3><div class="mzx">${mezclaH()}</div></div>` : ''}<div class="ajd">${ajustesH(rejilla(c).t.length > 0, 1)}</div>`;
    dlg.scrollTop = y;
  };
  dlg.addEventListener('close', () => dlg.classList.remove('lad'));
  dlg.addEventListener('click', e => e.target === dlg && dlg.classList.contains('lad') && dlg.close());
  // Tras cambiar un ajuste se redibuja lo que está a la vista, sin cerrar la ventana de ajustes
  function trasAj() {
    guardaP();
    if (atril.hidden) return pinta();
    abreAtril();
    if (dlg.open && dlg.querySelector('.ajd')) {
      const f = document.activeElement?.dataset?.a;
      dlgAj();
      f && dlg.querySelector(`[data-a=${f}]`)?.focus();
    }
  }
  const notasOp = v =>
    '<option value="">No sé</option>' +
    Array.from({ length: 45 }, (_, i) => 36 + i)
      .map(m => `<option value="${m}" ${+v === m ? 'selected' : ''}>${M.midi(m)}</option>`)
      .join('');
  const eligeC = () => {
    const g = delG().sort((a, b) => a.titulo.localeCompare(b.titulo, 'es')),
      el = bor?.sel || [];
    return g.length
      ? g
          .map(c => {
            const n = el.indexOf(c.id);
            return `<label class="fila" style="padding:6px 0;font-weight:400"><input type="checkbox" id="k-${esc(c.id)}" data-sel="${esc(c.id)}" ${n >= 0 ? 'checked' : ''}>${n >= 0 ? `<b>${n + 1}.</b>` : ''} ${esc(c.titulo)}</label>`;
          })
          .join('')
      : '<p class="sua">Primero pasa alguna canción al repertorio del grupo.</p>';
  };
  const tema = () => document.documentElement.classList.toggle('noche', !!P.noche);
  function cara() {
    tema();
    const g = G(),
      gs = Object.values(S.grupos),
      id = rutaId(),
      act = id || ruta === 'editor' ? 'canciones' : ['grupo', 'fecha'].includes(ruta) ? 'inicio' : ruta;
    document.documentElement.style.setProperty('--gc', COL[g?.color] || COL.naranja);
    $('#marca').setAttribute('aria-label', `${g?.nombre || 'Mussc'}, inicio`);
    $('#marca').innerHTML =
      `${g ? foto(g) : '<img class="av" src="img/icono-192.png" alt="">'}<span>${esc(g?.nombre || 'Mussc')}</span>`;
    document
      .querySelectorAll('#lado nav a,#tabs a')
      .forEach(a =>
        a.getAttribute('href') === '#' + act ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'),
      );
    $('#pie').innerHTML =
      gs.length > 1
        ? `<label><small>Cambiar de grupo</small><select id="selG">${gs.map(x => `<option value="${esc(x.id)}" ${x.id === g.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></label>`
        : '';
    document.body.classList.toggle('encancion', !!id);
    const v = fresco(),
      vv = $('#vivo');
    vv.hidden = !(v && v.dev !== D.dev && !unido);
    if (!vv.hidden)
      vv.innerHTML = `${ic('radio')}<span>En vivo: ${esc(cancion(v.id)?.titulo || 'el grupo está tocando')}</span><button data-a="unirme">Unirme</button>`;
  }
  function dock() {
    const c = !unido && R.id && cancion(R.id),
      d = $('#dock'),
      ver = c && atril.hidden && rutaId() === c.id;
    if (c && !ver && atril.hidden && R.toca && !guia) parar();
    d.hidden = !ver;
    document.documentElement.style.setProperty('--dock', ver ? '112px' : '0px');
    $('#video').hidden = !(R.yt && c && (rutaId() === c.id || !atril.hidden));
    if (!ver) return;
    const mp = mapa(c),
      tot = finC(c) || 1,
      hay = linT(c).length || R.audio || R.yt || c.det,
      bu = R.bucle;
    d.innerHTML = `<div class="tr"><button class="f play" data-a="tocar"></button>${bi('rotate-ccw', 'Volver 5 segundos', 'data-a="salta" data-d="-5"')}<span id="tt"></span></div><div id="mapa">${mp.map((x, i) => `<button class="secc" data-a="aqui" data-t="${x.t}" style="flex:${Math.max(0.02, (x.z - x.t) / tot)} 0 auto"><i></i><span>${esc(x.n)}</span><small>${seg(x.t)}</small></button>`).join('') || (hay ? `<input type="range" class="linea" id="linT" min="0" max="${tot.toFixed(1)}" step="0.1" value="0" aria-label="Momento de la canción" style="--a:${bu ? (100 * bu[0]) / tot : 0}%;--z:${bu?.[1] ? (100 * bu[1]) / tot : bu ? (100 * bu[0]) / tot + 0.4 : 0}%">` : '<p class="sua">Sin tiempos: avanza tocando cada línea en el atril.</p>')}</div><div class="tr"><button aria-label="${bu ? (mp.length || bu[1] ? 'Repitiendo' : 'Marcar el final') : mp.length ? 'Repetir parte' : 'Repetir desde aquí'}" data-a="${mp.length ? 'bucleS' : 'bucle'}" aria-pressed="${!!bu}">${ic('repeat')}<span>${bu ? (mp.length || bu[1] ? 'Repitiendo' : 'Marcar el final') : mp.length ? 'Repetir parte' : 'Repetir desde aquí'}</span></button><button class="herrB" aria-label="Herramientas" data-a="herr" aria-expanded="${herr}" aria-controls="herr">${ic('settings-2')}<span>Herramientas</span></button></div>`;
    document.documentElement.style.setProperty('--dock', d.offsetHeight + 26 + 'px');
    botones();
    esc0 = { b: -9 };
  }
  let herr = false; // en pantallas chicas las herramientas se abren encima de la hoja
  function pinta() {
    if (['editor', 'grupo', 'fecha'].includes(ruta) && !bor) ruta = 'inicio';
    cara();
    const c = rutaId() && cancion(rutaId()),
      f = document.activeElement?.id,
      fe = f && vista.contains(document.activeElement) ? document.activeElement : null,
      sel = fe && 'selectionStart' in fe ? fe.selectionStart : null;
    const yh = R._h === ruta && $('#herr')?.scrollTop;
    if (R._h !== ruta) herr = false;
    R._h = ruta;
    vista.innerHTML = rutaId()
      ? c
        ? V.cancion(c)
        : `<p>${S.listo ? 'Esta canción ya no está en tu repertorio.' : 'Cargando…'}</p>`
      : V[ruta]();
    if (fe) {
      const e = document.getElementById(f);
      if (e) {
        e.focus();
        try {
          if (sel != null) e.setSelectionRange(sel, sel);
        } catch {}
      }
    }
    if (yh) $('#herr').scrollTop = yh;
    dock();
    R._r = true;
  }
  // Cuántos equipos del grupo están conectados directo con este
  const conTxt = g => {
    const n = S.con[g.id] || 0;
    return n
      ? `${n} ${n === 1 ? 'equipo conectado' : 'equipos conectados'}`
      : navigator.onLine === false
        ? 'Sin internet: usas tu copia'
        : 'Nadie más conectado ahora';
  };
  const conx = () =>
    document.querySelectorAll('[data-con]').forEach(e => {
      const g = G();
      if (g) {
        e.querySelector('span').textContent = conTxt(g);
        e.classList.toggle('si', !!S.con[g.id]);
      }
    });
  const pil = g => `<span class="conx ${S.con[g.id] ? 'si' : ''}" data-con>${ic('wifi')}<span>${conTxt(g)}</span></span>`;
  async function entra(cod) {
    aviso('Entrando al grupo…', 0);
    const id = await D.unirse(cod);
    if (id) {
      P.g = id;
      guardaP();
      aviso(S.grupos[id].espera ? 'Enlace guardado. Buscando a los demás equipos…' : `Entraste a ${S.grupos[id].nombre}.`);
    } else aviso('Ese enlace está incompleto o no es de un grupo. Pide que te lo envíen otra vez.', 6000);
    history.replaceState(null, '', '#inicio');
    ruteo();
  }
  // En el navegador de un Android conviene la app: hace todo el análisis
  const INSTALA =
    !window.Equipo && /Android/i.test(navigator.userAgent)
      ? `<a class="bt" href="./#instalar">${ic('download')}Instalar la app</a>`
      : '';
  const AUTOR =
    '<p class="autor">© 2026 <a href="https://github.com/s7ex-j" target="_blank" rel="noopener">Jharol Vilca Ramos</a>. Todos los derechos reservados. <a href="https://github.com/s7ex-j/mussc/blob/main/TERCEROS.md" target="_blank" rel="noopener">Créditos</a></p>';
  function ruteo() {
    const h = location.hash.slice(1) || 'inicio';
    corr = false;
    if (h.startsWith('g=')) return void entra(h.slice(2));
    if (h.startsWith('compartido')) {
      history.replaceState(null, '', '#canciones');
      recogeCompartido(h);
      return ruteo();
    }
    if (ruta !== h) {
      marca = null;
      if (ruta === 'voz') paraVoz();
    }
    // volver atrás desde el atril o la práctica también los cierra
    if (!h.startsWith('c-') && !guia && !unido) {
      if (!$('#practica').hidden) Practica.cerrar();
      if (!atril.hidden) cierraAtril();
    }
    ruta = h.startsWith('c-') || ['inicio', 'canciones', 'voz'].includes(h) ? h : 'inicio';
    bor = null;
    const c = rutaId() && cancion(rutaId());
    if (R.yt && R.id !== rutaId() && !guia) parar();
    if (c && !unido) cargar(c);
    pinta();
    scrollTo(0, 0);
  }
  const ve = h => {
    if (location.hash === '#' + h) ruteo();
    else location.hash = h;
  };
  const form = r => {
    ruta = r;
    pinta();
    scrollTo(0, 0);
  };
  // Menús en hoja: [icono, texto, acción, detalle, clase]
  const menu = (t, xs, antes = '') => {
    dlg.onclose = null;
    dlg.innerHTML = `<div class="fila"><h2 class="cr">${esc(t)}</h2>${bi('x', 'Cerrar', 'data-a="cierra"')}</div>${antes}<div class="menu">${xs
      .filter(Boolean)
      .map(
        ([i, n, a, d, cl]) =>
          `<button type="button" class="${cl || ''}" ${a}>${ic(i)}<span>${n}${d ? `<small>${d}</small>` : ''}</span></button>`,
      )
      .join('')}</div>`;
    if (!dlg.open) dlg.showModal();
  };

  // ---- crear y corregir
  const nueva = o => ({ id: D.id(), titulo: 'Sin título', artista: '', tono: 'C', semis: 0, ls: [], det: null, ...o });
  async function guarda(c, nota) {
    const ok = await D.guardar(c);
    if (!ok)
      aviso(
        c.grupo
          ? 'No se guardó en el grupo. Necesitas el enlace de administrador.'
          : 'No se pudo guardar. Copia la hoja antes de cerrar.',
      );
    else if (nota) aviso(nota);
  }
  const anota = c => {
    deshacer = [
      {
        id: c.id,
        d: JSON.stringify({
          ls: c.ls,
          al: c.al || null,
          tono: c.tono,
          semis: c.semis,
          titulo: c.titulo,
          artista: c.artista,
          bpm: c.bpm,
          voz: c.voz,
        }),
      },
      ...deshacer.filter(x => x.id === c.id),
    ].slice(0, 30);
  };
  const ERR = {
    largo: 'El audio dura más de 15 minutos. Sube solo la canción.',
    corto: 'El audio es muy corto para sacar acordes.',
    silencio: 'El audio llegó casi en silencio. Acerca el parlante y prueba otra vez.',
  };
  async function analiza(blob, nombre, id) {
    if (trabajo) return;
    trabajo = 'Escuchando la canción…';
    if (id) aviso('Analizando el audio…', 0);
    else {
      ve('canciones');
      pinta();
    }
    try {
      const det = await A.analizar(blob, p => {
        const b = $('#prog');
        if (b) b.style.width = 100 * p + '%';
        if (id) aviso(`Analizando el audio… ${Math.round(100 * p)} %`, 0);
      });
      let c = id && cancion(id);
      if (c) {
        anota(c);
        c.det = det;
        c.bpm ||= det.bpm;
        c.pis = c.mel = null;
        quitaPistas(c.id);
        for (const l of c.ls) {
          delete l.t;
          (l.c || []).forEach(x => delete x.t);
        }
        c.al = null;
        if (!c.ls.length) {
          c.tono = det.tono;
          c.semis = 0;
          c.ls = M.boceto(det);
        }
      } else c = nueva({ titulo: nombre, tono: det.tono, bpm: det.bpm, compas: det.compas, det, ls: M.boceto(det), auto: 1 });
      const g = await D.audio.pon(c.id, blob);
      await guarda(c);
      trabajo = null;
      R.id = null;
      if (id && M.acordes(c.ls).length > 3 && c.ls.some(l => l.x)) {
        ve('c-' + c.id);
        return acomodar(c, true);
      }
      aviso(
        `${id ? 'Audio agregado' : 'Boceto listo'}: el audio está en ${nt(M.leerTono(det.tono))} a ${det.bpm} pulsos por minuto.${g ? '' : ' El audio no se pudo guardar en este equipo, solo la hoja.'}`,
        7000,
      );
      ve('c-' + c.id);
      if (g) {
        pideCompleto(c);
        compasea(c, blob);
      }
    } catch (e) {
      trabajo = null;
      aviso(ERR[e.message] || 'No pude leer ese archivo de audio. Prueba con un MP3, M4A o WAV.', 7000);
      pinta();
    }
  }
  const audioDe = async c => (temp?.id === c.id ? { b: temp.b, off: temp.off } : { b: await D.audio.dame(c.id), off: 0 });
  // ---- análisis completo: solo con el audio. Separa la voz, saca la letra y vuelve a sacar los acordes sin la voz encima
  let fondo = null; // { id, t, p }
  const ETAPA = {
    pasar: 'Preparando el audio',
    modelo: 'Descargando lo necesario, solo esta vez',
    separar: 'Separando la voz de los instrumentos',
    letra: 'Escuchando la letra',
  };
  const banda = c =>
    afina?.id === c.id && fondo?.id !== c.id
      ? `<div class="trab fon">${ic('clock')}<div><b>Ubicando los compases</b><div class="barra"><i id="afP" style="width:${100 * afina.p}%"></i></div><small>Ya puedes tocar: los compases se acomodan solos al terminar.</small></div></div>`
      : fondo?.id === c.id
        ? `<div class="trab fon">${ic('captions')}<div><b id="foT">${esc(fondo.t)}</b><div class="barra"><i id="foP" style="width:${100 * fondo.p}%"></i></div><small>Puedes ir viendo los acordes. No cierres la app hasta que termine.</small></div></div>`
        : '';
  const celular = () =>
    /Android|iPhone|iPad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 2 && !matchMedia('(pointer: fine)').matches);
  // Vuelve a ubicar los compases con una red que oye dónde cae el «uno». Corre sola después de los acordes
  let afina = null; // { id, p }
  async function compasea(c0, b) {
    const id = c0.id,
      antes = JSON.stringify(c0.ls),
      yo = (afina = { id, p: 0 });
    if (rutaId() === id) pinta();
    const act = await A.compas(b, p => {
      yo.p = p;
      const e = $('#afP');
      if (e && afina === yo) e.style.width = 100 * p + '%';
    });
    const c = cancion(id);
    if (act && c && !c.completa && fondo?.id !== id) {
      const det = await A.analizar(b, () => {}, null, act).catch(() => null);
      if (det && !c.completa && fondo?.id !== id) {
        const igual = c.auto && JSON.stringify(c.ls) === antes;
        c.det = det;
        c.compas = det.compas;
        c.bpm = det.bpm;
        if (igual) {
          c.ls = M.boceto(det);
          c.tono = det.tono;
        }
        await guarda(c);
      }
    }
    if (afina === yo) afina = null;
    if (rutaId() === id && !dlg.open && !bor && !marca) atril.hidden && $('#practica').hidden ? pinta() : dock();
  }
  // A pedido, en una canción ya terminada: cambia solo los compases y pulsos, sin tocar letra ni acordes
  async function reubica(c, b) {
    aviso('Ubicando los compases…', 0);
    const act = await A.compas(b, p => aviso(`Ubicando los compases… ${Math.round(100 * p)} %`, 0)),
      det = act && (await A.analizar(b, () => {}, null, act).catch(() => null));
    if (!det) return aviso('No se pudo. La primera vez hace falta internet para descargar 10 MB.', 6000);
    c.det = { ...c.det, pulsos: det.pulsos, unos: det.unos, fase: det.fase, compas: det.compas };
    c.compas = det.compas;
    await guarda(c);
    pinta();
    aviso('Compases ubicados de nuevo.');
  }
  const sinMemoria = n =>
    n
      ? 'Este teléfono no tiene memoria suficiente para hacerlo.'
      : 'El navegador de un celular no tiene memoria suficiente para hacerlo. La app para Android sí puede.';
  const APK = 'https://github.com/s7ex-j/mussc/releases/latest';
  // Separar la voz sin buscar la letra: 40 MB en vez de 711
  async function pideSeparar(c) {
    if (fondo) return aviso('Ya estoy escuchando una canción. Espera a que termine.');
    const n = await A.nativo(),
      vieja = n && !Equipo.oidoSeis,
      web = !n && celular(),
      va = n ? n.ok && !vieja : !web,
      mb = n ? (n.seis ?? 59) : await A.falta(true),
      nub = Nube.lista();
    if ((va && !mb) || nub) return porInstrumento(c);
    dlg.innerHTML = `<form method="dialog" class="pila"><h2>Separar por instrumento</h2>${
      va
        ? `<p>Voz, guitarra, bajo, batería, piano y lo demás, cada uno con su volumen, y con las notas de cada instrumento para practicarlas o leerlas en partitura. La canción no sale de este equipo.</p>${mb ? `<p><b>Hay que descargar ${mb} MB una sola vez.</b></p>` : ''}<p class="sua">Es un trabajo pesado: según el equipo toma desde un par de minutos hasta un cuarto de hora. Puedes seguir usando la app, pero no la cierres.</p><div class="fila"><button class="f" value="si">${mb ? 'Descargar y separar' : 'Separar'}</button><button value="no">Ahora no</button></div>`
        : `<p>${vieja ? 'Para esto hace falta la versión nueva de la app.' : sinMemoria(n)}</p><div class="fila">${vieja || web ? `<a class="bt f" href="${APK}" target="_blank" rel="noopener">Descargar la app</a>` : ''}<button value="no">Cerrar</button></div>`
    }<button value="nube" class="lin">Hacerlo en la nube con mi propia cuenta</button></form>`;
    dlg.onclose = () => {
      dlg.onclose = null;
      if (dlg.returnValue === 'si') porInstrumento(c);
      if (dlg.returnValue === 'nube') X.nube();
    };
    dlg.returnValue = '';
    dlg.showModal();
  }
  const guardaPistas = async (id, ps) => {
    for (const p of ps) if (p.b && !(await D.audio.pon(id + ':p:' + p.k, p.b))) return false;
    await D.audio.quita(id + ':voz');
    return D.audio.pon(id + ':pistas', new Blob([JSON.stringify(ps.map(p => p.k))]));
  };
  // Pistas, notas de cada una y acordes afinados
  async function porInstrumento(c0) {
    if (fondo) return;
    const id = c0.id,
      { b, off } = await audioDe(c0);
    if (!b || off) return aviso('Primero agrega el audio de esta canción.');
    const antes = JSON.stringify(c0.ls),
      ini = Date.now();
    fondo = { id, t: 'Preparando el audio', p: 0 };
    despierta();
    if (rutaId() === id) pinta();
    let t0 = 0;
    const pon = (t, p) => {
        fondo.t = t;
        fondo.p = p;
        const e = $('#foT'),
          q = $('#foP');
        if (e && e.textContent !== t) e.textContent = t;
        if (q) q.style.width = 100 * p + '%';
      },
      av = d => {
        if (d.fase === 'seis') {
          t0 ||= Date.now();
          const f = ((Date.now() - t0) / 60000) * (1 / Math.max(0.01, d.p) - 1);
          return pon(
            'Separando los instrumentos' +
              (d.p > 0.06 ? `, ${f < 1 ? 'falta menos de un minuto' : `faltan unos ${Math.ceil(f)} minutos`}` : ''),
            d.p,
          );
        }
        pon(
          (d.t || ETAPA[d.fase] || 'Separando los instrumentos') +
            (d.fase === 'modelo' && d.mb ? ` (${Math.round(d.p * d.mb)} de ${d.mb} MB)` : ''),
          d.p,
        );
      };
    let err = null,
      bien = true;
    try {
      let ps,
        pis = null;
      if (Nube.lista()) ({ ps, pis } = await Nube.trabaja(b, av));
      else ps = await Pistas.separa(b, av);
      if (!ps.length) throw new Error('nada');
      pon('Ubicando los compases', 0);
      const act = await A.compas(b, p => fondo && pon('Ubicando los compases', p));
      pon('Afinando los acordes', 0.2);
      const det = await A.analizar(b, p => pon('Afinando los acordes', p), await Pistas.armonia(ps), act);
      pon('Escribiendo las notas de cada instrumento', 0);
      const c1 = cancion(id),
        cortes = (c1?.ls || []).flatMap(l => (l.w || []).map(w => w[1])),
        locales = await Pistas.notas(pis ? ps.filter(p => p.k === 'voz') : ps, { ...det, cortes }, p =>
          pon('Escribiendo las notas de cada instrumento', p),
        );
      pon('Guardando las pistas', 0);
      const arch = [];
      for (const [i, p] of ps.entries()) {
        arch.push({ k: p.k, b: p.arch || (await Pistas.comprime(p.b)) });
        pon('Guardando las pistas', (i + 1) / ps.length);
      }
      bien = await guardaPistas(id, arch);
      const c = cancion(id);
      if (!c) throw new Error('fue');
      anota(c);
      c.pis = { ...pis, ...locales };
      c.mel = null;
      // la letra ya puesta manda; si solo había acordes, se rehacen con lo que se oye ahora
      if (c.auto && !c.completa && JSON.stringify(c.ls) === antes) {
        c.tono = det.tono;
        c.semis = 0;
        c.ls = M.boceto(det);
        c.det = det;
      } else c.det = c.det ? { ...c.det, pulsos: det.pulsos, unos: det.unos, fase: det.fase, compas: det.compas } : det;
      c.bpm = det.bpm;
      c.compas = det.compas;
      await guarda(c);
      if (R.id === id) R.id = null;
      if (rutaId() === id) await cargar(c);
    } catch (e) {
      console.error(e);
      err = e.message;
    }
    fondo = null;
    if (rutaId() === id || !err) pinta();
    aviso(
      !err
        ? `Listo en ${Math.max(1, Math.round((Date.now() - ini) / 60000))} min: mueve cada pista, y mira sus notas en Practicar o Partitura.${bien ? '' : ' No hubo espacio para guardar las pistas; las notas sí quedaron.'}`
        : err.startsWith('nube:')
          ? err.slice(5)
          : /memor|alloc|memory/i.test(err)
            ? 'A este equipo no le alcanzó la memoria. Cierra otras apps o hazlo desde otro.'
            : err === 'red' || /fetch|modelo|network/i.test(err)
              ? 'Se cortó la descarga. Vuelve a intentarlo.'
              : 'No se pudieron separar los instrumentos en este equipo.',
      9000,
    );
  }
  // Pregunta una sola vez: descarga y trabajo corren por cuenta de este equipo
  async function pideCompleto(c) {
    if (fondo) return aviso('Ya estoy escuchando una canción. Espera a que termine.');
    const n = await A.nativo(),
      web = !n && celular(),
      mb = n ? n.mb : (await A.falta()) || 0;
    if (P.oido === 'si' && !mb && (!n || n.ok)) return completo(c);
    const puede_ = n ? n.ok : !web;
    dlg.innerHTML = `<form method="dialog" class="pila"><h2>Sacar la letra, la melodía y afinar los acordes</h2>
      ${
        puede_
          ? `<p>Este equipo separa la voz de los instrumentos y escribe la letra con sus acordes encima. Tu canción no sale de aquí, y los demás del grupo reciben la hoja lista sin descargar nada.</p>
      ${mb ? `<p><b>Hay que descargar ${mb} MB una sola vez.</b> Conviene usar wifi.</p>` : ''}
      ${n && n.libre < mb + 300 ? `<p class="aviso1">Quedan ${n.libre} MB libres en el teléfono. Haz espacio primero.</p>` : ''}
      ${n && n.gb < 5.2 ? `<p class="aviso1">Este teléfono tiene ${Math.round(n.gb)} GB de memoria: puede tardar bastante o quedarse corto. Cierra las otras apps.</p>` : ''}
      <p class="sua">Tarda unos minutos y usa bastante batería. Deja la app abierta.</p>
      <div class="fila"><button class="f" value="si">${mb ? 'Descargar y analizar' : 'Analizar'}</button><button value="no">Solo acordes</button></div>`
          : `<p>${sinMemoria(
              n,
            )} Basta con que lo haga una persona del grupo, desde un teléfono con más memoria o una computadora: a los demás les llega la hoja lista.</p>
      <div class="fila">${web ? `<a class="bt f" href="${APK}" target="_blank" rel="noopener">Descargar la app</a>` : ''}<button value="no">Seguir con los acordes</button></div>`
      }
      ${puede_ && !(n && !Equipo.oidoSeis) ? `<button value="sep" class="lin">Sin letra: separar cada instrumento y sacar sus notas (${n ? (n.seis ?? 59) : 59} MB)</button>` : ''}
      <button value="lig" class="lin">Usar la versión ligera: unos 80 MB, con más errores</button></form>`;
    dlg.onclose = () => {
      dlg.onclose = null;
      if (dlg.returnValue === 'lig') return detLetra();
      if (dlg.returnValue === 'sep') return porInstrumento(c);
      if (dlg.returnValue !== 'si') return;
      P.oido = 'si';
      guardaP();
      completo(c);
    };
    dlg.returnValue = '';
    dlg.showModal();
  }
  async function completo(c0) {
    if (fondo) return;
    const id = c0.id,
      { b, off } = await audioDe(c0);
    if (!b) return aviso('Primero agrega el audio de esta canción.');
    const antes = JSON.stringify(c0.ls);
    fondo = { id, t: 'Preparando el audio', p: 0 };
    despierta();
    if (rutaId() === id) pinta();
    const pon = (t, p) => {
      fondo.t = t;
      fondo.p = p;
      const e = $('#foT'),
        q = $('#foP');
      if (e && e.textContent !== t) e.textContent = t;
      if (q) q.style.width = 100 * p + '%';
    };
    let err = null;
    try {
      const { oido, aco, voz } = await A.escucha(b, d =>
        pon((ETAPA[d.fase] || '') + (d.fase === 'modelo' && d.mb ? ` (${Math.round(d.p * d.mb)} de ${d.mb} MB)` : ''), d.p),
      );
      if (voz && !off && !(await D.audio.dame(id + ':pistas'))) await D.audio.pon(id + ':voz', voz);
      pon('Ubicando los compases', 0);
      const act = await A.compas(b, p => fondo && pon('Ubicando los compases', p));
      pon('Buscando los acordes sin la voz encima', 0.1);
      const det = await A.analizar(b, p => pon('Buscando los acordes sin la voz encima', p), aco, act),
        corre = o => {
          if (!off) return;
          const n = det.pulsos.filter(t => t < off).length;
          det.acordes = det.acordes.filter(x => x.t >= off).map(x => ({ ...x, t: +(x.t - off).toFixed(2) }));
          det.pulsos = det.pulsos.slice(n).map(t => +(t - off).toFixed(2));
          det.unos = det.unos.map(u => u - n).filter(u => u >= 0);
          det.fase = det.unos[0] || 0;
          det.dur -= off;
          for (const p of o || []) for (const t of p) for (const w of t) ((w[1] -= off), (w[2] -= off));
        };
      const c = cancion(id);
      if (!c) throw new Error('fue');
      const mia = !c.auto || JSON.stringify(c.ls) !== antes;
      if (voz) {
        pon('Sacando la melodía', 0);
        const cortes = (oido[2] || oido[0]).flat().map(w => w[1]),
          x = Pistas.bufer(new Int16Array(await voz.arrayBuffer()), 44100),
          { voz: v } = await Pistas.notas([{ k: 'voz', b: x }], { ...det, cortes }, p => pon('Sacando la melodía', p)).catch(
            () => ({}),
          );
        if (v?.length > 21 && !off) {
          c.pis = { ...c.pis, voz: v };
          c.mel = null;
        }
      }
      if (mia && c.ls.some(l => l.x && !M.soloAcordes(l))) {
        // la hoja la escribió alguien: se respeta y solo se corrigen sus tiempos con la voz
        const pal = oido[0]
            .flat()
            .map(w => ({ text: w[0], timestamp: [w[1], w[2]] }))
            .sort((x, y) => x.timestamp[0] - y.timestamp[0]),
          al = await A.alinear(
            b,
            c.ls.map(l => (l.s ? { s: l.s } : { x: l.x, c: l.c })),
            p => pon('Acomodando tu hoja con la voz', p),
            pal,
          );
        anota(c);
        if (off) {
          for (const k of ['rec', 'ac']) al[k] = al[k].map(e => ({ ...e, t: Math.max(0, +(e.t - off).toFixed(2)) }));
          al.dur -= off;
        }
        corre(oido);
        c.det = det;
        c.al = al;
      } else {
        corre(oido);
        const V = Arma.letra(oido),
          h = Arma.hoja(V, det);
        anota(c);
        c.det = det;
        c.tono = det.tono;
        c.semis = 0;
        c.al = null;
        c.ls = h || M.boceto(det);
        c.auto = 1;
        err = h ? null : 'nada';
      }
      c.bpm = det.bpm;
      c.compas = det.compas;
      c.completa = 1;
      await guarda(c);
      if (R.id === id) R.id = null;
      if (rutaId() === id) await cargar(c);
    } catch (e) {
      console.error(e);
      err = e.message;
    }
    fondo = null;
    if (rutaId() === id || !err) pinta();
    aviso(
      !err
        ? 'Listo: letra, acordes y compases. Lo que tiene línea de puntos se oyó con duda; tócalo para corregirlo.'
        : err === 'nada'
          ? 'No oí voz en esta canción. Los acordes ya están afinados.'
          : err === 'memoria'
            ? 'A este equipo no le alcanzó la memoria. Cierra otras apps o hazlo desde otro.'
            : err === 'red' || /fetch|modelo|network/i.test(err)
              ? 'Se cortó la descarga. Vuelve a intentarlo: sigue desde donde quedó.'
              : 'No se pudo sacar la letra en este equipo. Los acordes siguen guardados.',
      9000,
    );
  }
  // Cambia una palabra en todos los versos iguales, y corre los acordes que van después
  function dudosa(e) {
    const c = actual(),
      l = c.ls[+e.dataset.i],
      m = /\S+/.exec(l.x.slice(+e.dataset.p));
    if (!m || !puede(c)) return;
    const p = +e.dataset.p + m.index,
      v = m[0].replace(/[.,;:!?]+$/, ''),
      ig = c.ls.filter(q => q.x === l.x).length;
    dlg.innerHTML = `<form method="dialog" class="pila"><h2>¿Qué dice aquí?</h2><p>${esc(l.x.slice(0, p))}<b>${esc(v)}</b>${esc(l.x.slice(p + v.length))}</p><input id="duP" value="${esc(v)}" aria-label="Palabra correcta" autocomplete="off">${ig > 1 ? `<p class="sua">Se cambia en los ${ig} versos iguales.</p>` : ''}<div class="fila"><button class="f" value="si">Guardar</button><button value="no">Cancelar</button></div></form>`;
    dlg.onclose = async () => {
      dlg.onclose = null;
      if (dlg.returnValue !== 'si') return;
      const n = $('#duP').value.trim().replace(/\s+/g, ' ');
      if (!n) return;
      anota(c);
      const d = n.length - v.length,
        mu = q => (q > p ? Math.max(p, q + d) : q);
      c.ls = c.ls.map(q =>
        q.x !== l.x
          ? q
          : {
              ...q,
              x: q.x.slice(0, p) + n + q.x.slice(p + v.length),
              c: (q.c || []).map(y => ({
                ...y,
                p: y.p >= p + v.length ? y.p + d : Math.min(y.p, p + Math.max(0, n.length - 1)),
              })),
              ...(q.w && { w: q.w.map(([a, ...z]) => [mu(a), ...z]) }),
              ...(q.dl && { dl: q.dl.filter(a => a !== p).map(mu) }),
            },
      );
      await guarda(c);
      pinta();
    };
    dlg.returnValue = '';
    dlg.showModal();
    $('#duP').select();
  }
  // Letra desde el audio: transcribe, corta en líneas y reparte encima los acordes detectados
  function detLetra() {
    const c = actual(),
      pc = !/Android|iPhone|iPad/i.test(navigator.userAgent),
      op = (v, t, d) =>
        `<label class="fila" style="flex-wrap:nowrap;padding:8px 0"><input type="radio" name="md" value="${v}" style="width:22px;min-height:22px;flex:none;accent-color:var(--gc)" ${(v === 'small') === pc ? 'checked' : ''}><span>${t}<small style="display:block">${d}</small></span></label>`;
    dlg.innerHTML = `<form method="dialog" class="pila"><h2>Detectar la letra</h2><p>Se hace en este equipo: tu canción no sale de aquí. La primera vez descarga el modelo, así que mejor con wifi.</p><div>${op('small', 'Más precisa', 'Descarga unos 250 MB. Recomendada en computadora.')}${op('base', 'Más ligera', 'Descarga unos 80 MB. Recomendada en celular.')}</div>${c.ls.some(l => l.x && !M.soloAcordes(l)) ? '<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600">Esta canción ya tiene letra</legend><label class="fila" style="flex-wrap:nowrap;padding:8px 0"><input type="radio" name="uso" value="hoja" checked style="width:22px;min-height:22px"><span>Conservarla y usar la voz para corregir tiempos y estrofas</span></label><label class="fila" style="flex-wrap:nowrap;padding:8px 0"><input type="radio" name="uso" value="nueva" style="width:22px;min-height:22px"><span>Reemplazarla por la que detecte</span></label></fieldset>' : ''}<div class="fila"><button class="f" value="si">Detectar</button><button value="no">Cancelar</button></div></form>`;
    dlg.onclose = async () => {
      dlg.onclose = null;
      if (dlg.returnValue !== 'si') return;
      const modelo = dlg.querySelector('[name=md]:checked').value,
        conHoja = dlg.querySelector('[name=uso]:checked')?.value === 'hoja',
        { b, off } = await audioDe(c);
      if (!b) return aviso('Primero agrega el audio de esta canción.');
      try {
        aviso('Preparando el detector de letra…', 0);
        const pal = await A.letra(b, modelo, d =>
          aviso(
            d.fase === 'modelo'
              ? `Descargando el modelo: ${Math.round(d.p * 100)} % de ${d.mb} MB`
              : `Escuchando la letra: ${Math.round(d.p * 100)} %`,
            0,
          ),
        );
        if (off && !conHoja)
          pal.forEach(w => {
            w.timestamp = w.timestamp.map(t => t - off);
          });
        if (conHoja) {
          const al = await A.alinear(
            b,
            c.ls.map(l => (l.s ? { s: l.s } : { x: l.x, c: l.c })),
            p => aviso(`Acomodando la hoja con la voz… ${Math.round(100 * p)} %`, 0),
            pal,
          );
          anota(c);
          if (off) {
            for (const k of ['rec', 'ac']) al[k] = al[k].map(e => ({ ...e, t: Math.max(0, +(e.t - off).toFixed(2)) }));
            al.dur -= off;
          }
          c.al = al;
          await guarda(c);
          R.id = null;
          await cargar(c);
          pinta();
          return aviso('Listo: tiempos y estrofas corregidos con la voz.', 6000);
        }
        let ls = M.lineas(pal.filter(w => w.timestamp[0] >= 0));
        if (!ls.length)
          return aviso('No reconocí letra en este audio. Puede que la voz esté muy tapada; pega la letra a mano.', 7000);
        anota(c);
        if (c.det) {
          ls = M.repartir(ls, c.det.acordes, c.det.dur);
          c.tono = c.det.tono;
        }
        c.al = null;
        c.ls = ls.map(({ f, ...l }) => l);
        await guarda(c);
        pinta();
        aviso('Letra lista. Revísala: al cantar siempre se escapan palabras. Corrígela en «Editar hoja».', 9000);
      } catch (e) {
        console.error(e);
        aviso('No se pudo detectar la letra en este equipo. Prueba la opción más ligera o pega la letra.', 8000);
      }
    };
    dlg.returnValue = '';
    dlg.showModal();
  }
  // YouTube: suena en su reproductor oficial y se escucha por el micrófono. El audio se descarta al terminar.
  async function oirVideo() {
    const c = actual();
    if (!R.yt || mr) return;
    let st;
    try {
      st = await A.mic();
    } catch {
      return aviso('Necesito el micrófono para escuchar el video. Actívalo en los permisos del navegador.', 7000);
    }
    parar();
    const pz = [],
      g = $('#graba');
    mr = new MediaRecorder(st);
    mr.ondataavailable = e => pz.push(e.data);
    let t0 = 0,
      off = null,
      usar = false;
    mr.onstart = () => {
      t0 = performance.now();
    };
    const iv = setInterval(() => {
        const p = Video.pos();
        if (off == null && Video.toca() && p > 0.05 && t0) off = (performance.now() - t0) / 1000 - p;
        const e = $('#gT');
        if (e) e.textContent = `${seg(p)} de ${seg(Video.dur())}`;
      }, 100),
      corta = si => {
        usar = si;
        clearInterval(iv);
        alFin = null;
        Video.pausa();
        g.hidden = true;
        mr?.stop();
      };
    mr.onstop = async () => {
      st.getTracks().forEach(t => t.stop());
      const b = new Blob(pz, { type: mr.mimeType });
      mr = null;
      if (!usar) return;
      try {
        aviso('Analizando lo que escuché…', 0);
        const det = await A.analizar(b, p => aviso(`Analizando lo que escuché… ${Math.round(100 * p)} %`, 0)),
          o = Math.max(0, off || 0),
          n = det.pulsos.filter(t => t < o).length;
        temp = { id: c.id, b, off: o };
        const act = det.acordes.filter(x => x.t < o).pop();
        det.acordes = det.acordes.filter(x => x.t >= o).map(x => ({ ...x, t: +(x.t - o).toFixed(2) }));
        if (act && (!det.acordes.length || det.acordes[0].t > 0.3)) det.acordes.unshift({ ...act, t: 0 });
        det.pulsos = det.pulsos.slice(n).map(t => +(t - o).toFixed(2));
        det.fase = M.mod(((det.fase - n) % det.compas) + det.compas) % det.compas;
        det.unos = det.unos?.map(u => u - n).filter(u => u >= 0);
        det.dur = Video.dur() || det.dur - o;
        anota(c);
        c.det = det;
        c.bpm = det.bpm;
        c.compas = det.compas;
        if (M.acordes(c.ls).length > 3 && c.ls.some(l => l.x)) {
          await guarda(c);
          return acomodar(c, true);
        }
        c.tono = det.tono;
        c.semis = 0;
        c.ls = M.boceto(det);
        await guarda(c);
        pinta();
        aviso(`Listo: está en ${nt(M.leerTono(det.tono))} a ${det.bpm} pulsos por minuto.`, 7000);
      } catch (e) {
        aviso(ERR[e.message] || 'No pude sacar los acordes. Sube el volumen y prueba otra vez.', 7000);
      }
    };
    g.hidden = false;
    g.innerHTML = `${ic('mic')}<p>Escuchando el video. Sube el volumen y no hables encima. <span id="gT"></span></p><button data-g="si">Terminar aquí</button><button data-g="no">Cancelar</button>`;
    g.onclick = e => {
      const b = e.target.closest('[data-g]');
      if (b) corta(b.dataset.g === 'si');
    };
    alFin = () => corta(true);
    mr.start(1000);
    Video.ir(0);
    setTimeout(() => {
      R.vel = 1;
      tocar();
    }, 400);
  }
  // Lo que llega desde «Compartir» del celular: un enlace o un audio
  async function recibe({ texto = '', blob, nombre }) {
    if (blob && blob.size) return analiza(blob, (nombre || 'Audio compartido').replace(/\.\w+$/, ''));
    const u = (/https?:\/\/\S+/.exec(texto) || [])[0],
      id = Video.idDe(texto);
    if (!u) return texto.trim() ? aBorrador(texto, '') : null;
    const ya = id && [...Object.values(S.mias), ...delG()].find(c => c.video === id);
    if (ya) return ve('c-' + ya.id);
    const c = nueva({
      titulo: id ? 'Video de YouTube' : texto.replace(u, '').trim().slice(0, 80) || 'Canción por enlace',
      enlace: u.replace(/^http:/, 'https:'),
      ...(id && { video: id }),
    });
    await guarda(c);
    ve('c-' + c.id);
    if (!id)
      aviso(
        'Guardé el enlace. TikTok no deja sonar sus videos aquí: ábrelo en otro equipo y usa «Escuchar por el micrófono», o sube el audio.',
        9000,
      );
  }
  async function recogeCompartido(h) {
    try {
      if (h.startsWith('compartido=')) return recibe({ texto: decodeURIComponent(h.slice(11)) });
      if (h === 'compartido-audio') {
        const q = await fetch('_compartido/audio');
        if (!q.ok) return aviso('No pude leer ese audio. Guárdalo en el teléfono y súbelo desde «Añadir canción».', 7000);
        return recibe({ blob: await q.blob(), nombre: decodeURIComponent(q.headers.get('X-Nombre') || '') });
      }
      const k = await caches.open('compartido'),
        d = await k.match('datos'),
        a = await k.match('archivo'),
        i = d && (await d.json());
      await caches.delete('compartido');
      if (i) recibe({ texto: [i.title, i.text, i.url].filter(Boolean).join(' '), blob: a && (await a.blob()), nombre: i.nombre });
    } catch {
      aviso('No pude leer lo que compartiste.');
    }
  }
  // Encaja la hoja con el audio: tiempos por línea y acorde, sin marcar nada
  async function acomodar(c, sin) {
    const { b, off } = await audioDe(c);
    if (!b) return aviso('Primero agrega el audio de esta canción.');
    if (!sin) anota(c);
    parar();
    try {
      aviso('Acomodando la hoja con el audio…', 0);
      const al = await A.alinear(
        b,
        c.ls.map(l => (l.s ? { s: l.s } : { x: l.x, c: l.c })),
        p => aviso(`Acomodando la hoja con el audio… ${Math.round(100 * p)} %`, 0),
      );
      if (off) {
        for (const k of ['rec', 'ac']) al[k] = al[k].map(e => ({ ...e, t: Math.max(0, +(e.t - off).toFixed(2)) }));
        al.dur -= off;
      }
      c.al = al;
      c.bpm ||= al.bpm;
      await guarda(c);
      if (R.id === c.id) R.id = null;
      await cargar(c);
      pinta();
      const s = al.semis;
      aviso(
        al.igual < 0.45
          ? 'La hoja y el audio se parecen poco. Revisa que sean la misma canción o usa «Marcar a mano».'
          : `Listo: la hoja ya avanza con el audio.${s ? ` La grabación está ${Math.abs(s)} ${Math.abs(s) === 1 ? 'semitono' : 'semitonos'} ${s > 0 ? 'arriba' : 'abajo'} de tu hoja, así que la paso a ${nt(tonoGrupo(c))}.` : ''}`,
        9000,
      );
    } catch {
      aviso('No se pudo acomodar sola. Usa «Marcar a mano».', 7000);
    }
  }
  // La persona toca la línea que de verdad suena ahora: se corrige esa pasada y las que siguen igual
  function corrige(c, i) {
    const l = c.ls[i];
    if (!l.c || !l.c.length) return aviso('Elige una línea que tenga acordes.');
    const f = k => (c.ls[k]?.c || []).map(x => x.c).join(' '),
      rec = c.al.rec.map(e => ({ ...e })),
      p = pos() - (P.ajuste || 0);
    let k = 0;
    rec.forEach((e, q) => {
      if (e.t <= p + 0.02) k = q;
    });
    let ac = c.al.ac.map(e => ({ ...e }));
    const fin = q => rec[q + 1]?.t ?? finC(c),
      d = i - rec[k].i;
    if (!d) return;
    anota(c);
    if (f(i) !== f(rec[k].i)) {
      const a = rec[k].t,
        z = fin(k);
      ac = [
        ...ac.filter(e => e.t < a - 0.01 || e.t >= z - 0.01),
        ...l.c.map((x, j) => ({ i, j, t: +(a + ((z - a) * j) / l.c.length).toFixed(2) })),
      ].sort((x, y) => x.t - y.t);
      rec[k].i = i;
    } else
      for (let q = k; q < rec.length && c.ls[rec[q].i + d] && f(rec[q].i) === f(rec[q].i + d); q++) {
        const a = rec[q].t,
          z = fin(q);
        for (const e of ac) if (e.t >= a - 0.01 && e.t < z - 0.01) e.i += d;
        rec[q].i += d;
      }
    c.al = { ...c.al, rec, ac };
    guarda(c);
    pinta();
    aviso('Corregido desde aquí.');
  }
  async function deZip(f, cual) {
    // lee un archivo dentro de un .docx o .mxl
    const b = new Uint8Array(await f.arrayBuffer()),
      v = new DataView(b.buffer);
    let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw 0;
    let o = v.getUint32(e + 16, true);
    for (let k = v.getUint16(e + 10, true); k--;) {
      const m = v.getUint16(o + 10, true),
        z = v.getUint32(o + 20, true),
        n = v.getUint16(o + 28, true),
        nom = new TextDecoder().decode(b.subarray(o + 46, o + 46 + n)),
        L = v.getUint32(o + 42, true);
      if (cual(nom)) {
        const i = L + 30 + v.getUint16(L + 26, true) + v.getUint16(L + 28, true),
          d = b.subarray(i, i + z);
        return m
          ? new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
          : new TextDecoder().decode(d);
      }
      o += 46 + n + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
    }
    throw 0;
  }
  async function leeWord(f) {
    const x = await deZip(f, n => n === 'word/document.xml');
    return [...new DOMParser().parseFromString(x, 'text/xml').getElementsByTagName('w:p')]
      .map(p =>
        [...p.getElementsByTagName('*')]
          .map(t =>
            t.nodeName === 'w:t'
              ? t.textContent
              : t.nodeName === 'w:tab' && t.parentNode.nodeName === 'w:r'
                ? '\t'
                : t.nodeName === 'w:br'
                  ? '\n'
                  : '',
          )
          .join(''),
      )
      .join('\n');
  }
  async function partituraDe(f, id) {
    try {
      let p,
        xml = null;
      if (/\.midi?$/i.test(f.name)) p = Partitura.deMidi(await f.arrayBuffer());
      else {
        xml = /\.mxl$/i.test(f.name) ? await deZip(f, n => /\.(musicxml|xml)$/i.test(n) && !/META-INF/.test(n)) : await f.text();
        p = Partitura.deXml(xml);
      }
      if (!p.notas.length) throw 0;
      let c = id && cancion(id);
      if (c) anota(c);
      else {
        const h = Partitura.hoja(p);
        c = nueva({
          titulo: p.titulo || f.name.replace(/\.\w+$/, ''),
          tono: h.tono,
          bpm: p.bpm,
          compas: p.compas,
          ls: h.ls,
          fin: p.fin,
        });
      }
      c.par = { notas: p.notas, bpm: p.bpm, compas: p.compas, fin: p.fin };
      if (xml) await D.audio.pon(c.id + ':xml', new Blob([xml]));
      await guarda(c);
      ve('c-' + c.id);
      aviso(`Partitura lista: ${p.notas.length} notas. Ábrela en «Practicar solo» o «Ver partitura».`, 7000);
    } catch {
      aviso(
        'No pude leer esa partitura. Sirven MusicXML (.musicxml, .xml, .mxl) y MIDI (.mid). Una foto o un PDF hay que pasarlos antes a MusicXML.',
        9000,
      );
    }
  }
  const regla = document.createElement('canvas').getContext('2d');
  regla.font = '20px "Arial Narrow",Arial,sans-serif';
  const mide = s => regla.measureText(s).width;
  function parte(t, prop) {
    const fs = t.split('\n'),
      i = fs.findIndex(x => x.trim()),
      cb = i >= 0 && M.cabecera(fs[i]);
    const ls = M.deHoja((cb ? fs.slice(i + 1) : fs).join('\n').replace(/^\s*\n/, ''), prop ? mide : undefined);
    return { cb, ls };
  }
  function aBorrador(t, nombre, prop) {
    const { cb, ls } = parte(t, prop);
    bor = {
      titulo: cb ? cb.titulo : nombre || '',
      artista: '',
      tono: cb ? cb.tono : '',
      original: cb ? cb.original : '',
      bpm: '',
      hoja: M.aTexto(ls),
    };
    form('editor');
  }
  function rehace(vs, ns) {
    // conserva los tiempos de las líneas que siguen iguales
    const cl = l => (l.s ? '#' + l.s : l.x),
      u = new Set();
    return ns.map((n, i) => {
      let j = vs.findIndex((v, k) => !u.has(k) && cl(v) === cl(n));
      if (j < 0 && vs.length === ns.length && !u.has(i)) j = i;
      if (j < 0) return n;
      u.add(j);
      const v = vs[j];
      if (v.t != null) n.t = v.t;
      if (n.c && v.c)
        n.c.forEach((x, k) => {
          const y = v.c[k];
          if (y && y.p === x.p && y.t != null) x.t = y.t;
          if (y && y.c === x.c && y.d) x.d = 1;
        });
      return n;
    });
  }
  const VOCAL = ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim'];
  function dlgAcorde(c, i, j) {
    const x = c.ls[i].c[j],
      a = M.leer(x.c),
      k = M.usaBem(M.moverTono(tonoC(c), giro(c))),
      ed = puede(c),
      igual = c.ls.reduce((n, l) => n + (l.c || []).filter(y => y.c === x.c).length, 0);
    dlg.innerHTML = `<form method="dialog" class="pila"><div class="fila"><h2 style="flex:1">${esc(txt(c, a))}</h2><button value="no">Cerrar</button></div><div class="fila">${P.instr === 'voz' ? '' : diag(mio(c, a))}<div><p>${notasDe(mio(c, a), M.moverTono(tonoC(c), giro(c)))}</p><button type="button" class="l" data-a="oir" data-s="${esc(M.escribir(M.mover(a, c.semis || 0)))}">Oír acorde</button></div></div>
  ${ed ? `<div class="campos"><label>Cambiar por<select id="dR">${Array.from({ length: 12 }, (_, n) => `<option value="${n}" ${n === M.mod(a.r + giro(c)) ? 'selected' : ''}>${M.nom(n, k, P.lat)}</option>`).join('')}</select></label><label>Tipo<select id="dQ">${[...new Set([...VOCAL, a.q])].map(q => `<option value="${q}" ${q === a.q ? 'selected' : ''}>${{ '': 'Mayor', m: 'Menor', dim: 'Disminuido' }[q] || q}</option>`).join('')}</select></label></div><div class="fila"><button class="f" value="uno">Cambiar este</button>${igual > 1 ? `<button value="todos">Cambiar los ${igual} iguales</button>` : ''}${x.d ? '<button value="ok">Está bien así</button>' : ''}<button value="quita">Quitar</button></div>` : ''}</form>`;
    dlg.onclose = () => {
      const r = dlg.returnValue;
      dlg.onclose = null;
      if (!['uno', 'todos', 'ok', 'quita'].includes(r)) return;
      anota(c);
      const n = M.escribir(M.mover({ r: +$('#dR').value, q: $('#dQ').value, b: null }, -giro(c)), M.usaBem(tonoC(c))),
        viejo = x.c,
        is = copias(c, i).filter(q => c.ls[q].c?.[j]?.c === viejo); // lo que se ve una vez se cambia en todas sus pasadas
      if (r === 'uno')
        for (const q of is) {
          c.ls[q].c[j].c = n;
          delete c.ls[q].c[j].d;
        }
      else if (r === 'todos')
        c.ls.forEach(l =>
          (l.c || []).forEach(y => {
            if (y.c === viejo) {
              y.c = n;
              delete y.d;
            }
          }),
        );
      else if (r === 'ok') is.forEach(q => delete c.ls[q].c[j].d);
      else {
        is.forEach(q => c.ls[q].c.splice(j, 1));
        if (c.al)
          c.al = {
            ...c.al,
            ac: c.al.ac
              .filter(e => !is.includes(e.i) || e.j !== j)
              .map(e => (is.includes(e.i) && e.j > j ? { ...e, j: e.j - 1 } : e)),
          };
      }
      c.ls = c.ls.slice();
      guarda(c);
      pinta();
    };
    dlg.returnValue = '';
    dlg.showModal();
  }
  const pregunta = (t, si) =>
    new Promise(ok => {
      dlg.innerHTML = `<form method="dialog" class="pila"><p>${esc(t)}</p><div class="fila"><button class="f" value="si">${esc(si)}</button><button value="no">Cancelar</button></div></form>`;
      dlg.onclose = () => {
        dlg.onclose = null;
        ok(dlg.returnValue === 'si');
      };
      dlg.returnValue = '';
      dlg.showModal();
    });
  let mr = null;
  async function escuchar() {
    let st;
    try {
      st = await A.mic();
    } catch {
      return aviso(
        'El micrófono no está disponible aquí. Revisa el permiso del micrófono en el navegador, o sube el archivo.',
        8000,
      );
    }
    const pz = [];
    mr = new MediaRecorder(st);
    mr.ondataavailable = e => pz.push(e.data);
    const t0 = Date.now();
    let usar = false;
    mr.onstop = () => {
      st.getTracks().forEach(t => t.stop());
      clearInterval(iv);
      const b = new Blob(pz, { type: mr.mimeType });
      mr = null;
      if (usar) analiza(b, 'Grabación ' + new Date().toLocaleDateString('es-PE'));
    };
    dlg.innerHTML =
      '<form method="dialog" class="pila"><h2>Escuchando</h2><p>Pon la canción completa cerca del micrófono, sin hablar encima.</p><p class="ng" id="gT">0:00</p><div class="fila"><button class="f" value="si">Terminó, sacar acordes</button><button value="no">Cancelar</button></div></form>';
    const iv = setInterval(() => {
      const e = $('#gT');
      if (e) e.textContent = seg((Date.now() - t0) / 1000);
    }, 300);
    dlg.onclose = () => {
      dlg.onclose = null;
      usar = dlg.returnValue === 'si';
      mr?.stop();
    };
    dlg.returnValue = '';
    mr.start(1000);
    dlg.showModal();
  }

  // ---- voz
  let vz = { paso: null, ens: null, act: null, tim: [] };
  function consejo([a, b]) {
    const r = S.rango;
    if (!r) return 'Mide tu voz para saber si te queda cómoda.';
    if (a >= r[0] && b <= r[1]) return 'Entra en tu registro.';
    if (b - a > r[1] - r[0]) return 'Es más amplia que tu registro: reparte partes o cambia de octava.';
    const d = b > r[1] ? r[1] - b : r[0] - a,
      n = Math.abs(d);
    return `Para que te quede cómoda, ${d > 0 ? 'sube' : 'baja'} ${n} ${n === 1 ? 'semitono' : 'semitonos'}.`;
  }
  // De qué nota a qué nota canta la voz, en el tono de hoy. Si nadie la anotó, sale de la pista de voz
  function rangoC(c) {
    if (c.voz) return c.voz.map(x => x + (c.semis || 0));
    const l = [];
    for (const { d, m } of Arreglo.notas(c, 'voz')) for (let i = 0; i < d; i += 0.1) l.push(m);
    if (l.length < 60) return null;
    l.sort((a, b) => a - b);
    return [l[Math.floor(l.length * 0.02)], l[Math.floor(l.length * 0.985)]].map(x => x + difAudio(c));
  }
  function planVoz() {
    const r = S.rango;
    if (!r) return null;
    const e = vz.ens && S.ensayos[vz.ens],
      cs = (e ? e.canciones.map(cancion) : [cancion(vz.can)]).filter(c => c && rangoC(c)),
      vs = cs.map(rangoC),
      hi = Math.max(...vs.map(v => v[1]), -1),
      lo = Math.min(...vs.map(v => v[0]), 200),
      tope = hi > 0 ? Math.min(r[1], hi + 1) : r[1] - 2;
    // de la canción que llega más alto, su frase más alta
    let fr = null;
    for (const c of cs) {
      const L = linT(c),
        ns = Arreglo.notas(c, 'voz');
      if (!L.length || !ns.length) continue;
      const pal = rejilla(c).pal,
        f = Voz.frase(
          ns,
          L.map((x, k) => ({
            t: x.t,
            z: L[k + 1]?.t ?? x.t + 6,
            x: c.ls[x.i].x.trim(),
            w: pal.filter(p => p.k === k).map(p => ({ t: p.t, x: p.x })),
          })).filter(x => x.x),
          difAudio(c),
        );
      if (f && f.alto <= r[1] + 2 && (!fr || f.alto > fr.alto)) fr = { ...f, de: c.titulo };
    }
    return { cs, lo, tope: Math.max(tope, r[0] + 9), hi, fr, nom: e ? 'el ensayo' : cs[0]?.titulo };
  }
  const vzLog = () => S.voz || [];
  function vozV() {
    const r = S.rango,
      pl = planVoz(),
      todas = [...delG(), ...Object.values(S.mias), EJ],
      cs = todas.filter(rangoC),
      e = proximos(),
      k = vz.k || '10',
      hoy = new Date(),
      dias = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(hoy);
        d.setDate(d.getDate() - 6 + i);
        const f = d.toLocaleDateString('sv');
        return {
          n: 'DLMMJVS'[d.getDay()],
          m: vzLog()
            .filter(x => x.d === f)
            .reduce((a, x) => a + x.m, 0),
        };
      }),
      sem = dias.reduce((a, x) => a + x.m, 0),
      NEG = new Set([1, 3, 6, 8, 10]),
      bl = Array.from({ length: 49 }, (_, i) => 36 + i).filter(m => !NEG.has(m % 12)),
      pb = m => (100 * bl.filter(x => x < m).length) / bl.length,
      en = (m, v) => v && m >= v[0] && m <= v[1];
    const teclas = `<div class="tcl" aria-hidden="true">${bl.map(m => `<i class="${en(m, r) ? 'v' : ''}">${m % 12 ? '' : M.midi(m)}</i>`).join('')}${Array.from(
      { length: 49 },
      (_, i) => 36 + i,
    )
      .filter(m => NEG.has(m % 12))
      .map(m => `<b class="${en(m, r) ? 'v' : ''}" style="left:${pb(m)}%"></b>`)
      .join(
        '',
      )}<u id="aguja" hidden></u></div>${pl?.cs.length ? `<div class="tcan"><i style="left:${pb(pl.lo)}%;right:${100 - pb(pl.hi + 1)}%"></i><small>Lo que pide ${esc(pl.nom)}: ${M.midi(pl.lo)} a ${M.midi(pl.hi)}</small></div>` : ''}`;
    const med = `<section class="pan vR"><h2>Tu registro</h2>${r ? `<p><b class="gde">${M.midi(r[0])} a ${M.midi(r[1])}</b> ${r[1] - r[0]} semitonos. Se parece al de ${Voz.tipo(r)}, aunque el tipo de voz no depende solo de esto.</p>` : ''}${teclas}${
      vz.paso
        ? `<div class="pila" style="margin-top:16px"><p><b>${vz.paso === 'lo' ? 'Baja' : 'Sube'} con una «aaa» hasta tu nota más ${vz.paso === 'lo' ? 'grave' : 'aguda'} que salga cómoda y sostenla un segundo.</b></p><p class="ng" id="ng">–</p><div class="fila"><button class="f" data-a="vzok">Guardar ${vz.paso === 'lo' ? 'la grave' : 'la aguda'}: <span id="vzm">–</span></button><button data-a="vzno">Cancelar</button></div></div>`
        : `<div class="fila" style="margin-top:14px"><button class="${r ? '' : 'f'}" data-a="medir">${ic('mic')}${r ? 'Medir otra vez' : 'Medir con el micrófono'}</button></div><details><summary>Ponerlo a mano</summary><div class="campos" style="margin-top:10px"><label>Nota más grave<select id="vLo">${notasOp(r?.[0])}</select></label><label>Nota más aguda<select id="vHi">${notasOp(r?.[1])}</select></label></div><small>Al elegir una nota, suena para que la compares.</small></details>`
    }</section>`;
    if (!r)
      return `<h1>Voz</h1><p style="margin:8px 0 18px">Primero mide hasta dónde llega tu voz. Con eso, los ejercicios suben solo hasta donde puedes.</p>${med}`;
    const ps = Voz.plan(k, pl.fr),
      gr = {};
    for (const [id, x] of Object.entries(Voz.EJ)) (gr[x.g] ||= []).push([id, x]);
    const fila = cs
      .map(c => {
        const v = rangoC(c),
          d = v[1] > r[1] ? r[1] - v[1] : v[0] < r[0] ? r[0] - v[0] : 0,
          cabe = v[1] - v[0] <= r[1] - r[0];
        return `<li><span><b>${esc(c.titulo)}</b><small>${M.midi(v[0])} a ${M.midi(v[1])}</small></span><em class="${d ? 'no' : ''}">${!d ? 'Te queda' : cabe ? `${d > 0 ? 'Súbela' : 'Bájala'} ${Math.abs(d)}` : 'Más amplia que tu voz'}</em></li>`;
      })
      .join('');
    return `<h1>Voz</h1><div class="vz"><div>
  <section class="pan vI"><h2>Calentar</h2><label>Para<select id="vPara"><option value="">Uso general</option>${e.map(x => `<option value="e:${esc(x.id)}" ${vz.ens === x.id ? 'selected' : ''}>Ensayo del ${esc(fechaL(x))}</option>`).join('')}${cs.map(c => `<option value="c:${esc(c.id)}" ${vz.can === c.id ? 'selected' : ''}>${esc(c.titulo)}</option>`).join('')}</select></label>
  <div class="segm">${[
    ['5', '5 min'],
    ['10', '10 min'],
    ['20', '20 min'],
    ['enfriar', 'Enfriar'],
  ]
    .map(([v, n]) => `<button data-a="vzK" data-k="${v}" aria-pressed="${k === v}">${n}</button>`)
    .join('')}</div>
  <p>${k === 'enfriar' ? 'Para después de cantar: notas que bajan y aire, sin esfuerzo.' : (vz.ens || vz.can) && !pl.cs.length ? 'Esas canciones no tienen pista de voz ni notas anotadas en «Editar hoja y datos», así que uso tu registro.' : pl.cs.length ? `Subes hasta ${M.midi(pl.tope)}, ${pl.hi > r[1] ? `tu límite. La canción llega a ${M.midi(pl.hi)}: conviene bajarla` : `un poco más de lo que pide ${esc(pl.nom)}`}.` : `De ${M.midi(r[0] + 2)} a ${M.midi(pl.tope)}, sin llegar a tu límite.`}</p>
  <button class="f gdeB" data-a="vzEmp">${ic('play')}Empezar</button>
  <ol class="vL">${ps
    .map(x => {
      const q = x.id === 'frase' ? pl.fr : Voz.EJ[x.id];
      return `<li><b>${esc(q.n)}</b><small>${x.id === 'frase' ? `De ${esc(q.de)}: «${esc(q.d)}»` : esc(q.d)}</small></li>`;
    })
    .join('')}</ol></section>
  <section class="vE"><h2>Ejercicios sueltos</h2>${Object.entries(gr)
    .map(
      ([g, l]) =>
        `<h3>${g}</h3><div>${l.map(([id, x]) => `<button data-a="vzUno" data-k="${id}">${ic('play')}<span>${esc(x.n)}<small>${esc(x.d)}</small></span></button>`).join('')}</div>`,
    )
    .join(
      '',
    )}${pl.fr ? `<h3>De tu canción</h3><div><button data-a="vzUno" data-k="frase">${ic('play')}<span>La frase más alta<small>«${esc(pl.fr.d)}», desde cinco semitonos abajo hasta su tono</small></span></button></div>` : ''}</section></div>
  <aside aria-label="Tu voz">${med}<section class="pan"><h2>Esta semana</h2><div class="sem">${dias.map(x => `<span class="${x.m ? 'si' : ''}" title="${x.m} min"><i></i>${x.n}</span>`).join('')}</div><p>${sem ? `${sem} ${sem === 1 ? 'minuto' : 'minutos'} en ${dias.filter(x => x.m).length === 1 ? 'un día' : dias.filter(x => x.m).length + ' días'}.` : 'Todavía no has calentado con la app.'}</p></section>
  ${fila ? `<section class="pan"><h2>Cómo te quedan</h2><ul class="vQ">${fila}</ul><small>En semitonos, desde el tono de hoy.</small></section>` : ''}<p class="sua">Si raspa o duele, para y descansa. Si sigue por días, consulta a un médico.</p></aside></div>`;
  }
  function paraVoz() {
    vz.tim.forEach(clearTimeout);
    vz.tim = [];
    vz.act = null;
    A.calla();
    vz.st?.getTracks().forEach(t => t.stop());
    vz.st = null;
    vz.paso = null;
    clearInterval(vz.iv);
  }
  function sesionV(l) {
    const pl = planVoz();
    paraVoz();
    if (R.toca) parar();
    Voz.abre(l || Voz.plan(vz.k || '10', pl.fr), { rango: S.rango, tope: pl.tope, frase: pl.fr });
  }
  async function medir() {
    paraVoz();
    try {
      vz.st = await A.mic();
    } catch {
      return aviso('El micrófono no está disponible aquí. Usa «Ponerlo a mano»: elige una nota y compárala con tu voz.', 7000);
    }
    const c = A.cx(),
      an = c.createAnalyser();
    an.fftSize = 4096;
    c.createMediaStreamSource(vz.st).connect(an);
    const b = new Float32Array(4096);
    let ult = [];
    vz.m = null;
    vz.paso = 'lo';
    pinta();
    vz.iv = setInterval(() => {
      an.getFloatTimeDomainData(b);
      const m = A.altura(b, c.sampleRate),
        g = $('#ng'),
        ag = $('#aguja');
      if (!g) return;
      if (m == null || m < 30 || m > 90) {
        ult = [];
        return;
      }
      g.textContent = M.midi(Math.round(m));
      ag.hidden = false;
      ag.style.left = Math.max(0, Math.min(99, (100 * (m - 35.5)) / 49)) + '%';
      ult.push(m);
      if (ult.length > 7) ult.shift();
      if (ult.length === 7 && Math.max(...ult) - Math.min(...ult) < 1) {
        const s = Math.round(ult.slice().sort((x, y) => x - y)[3]);
        if (vz.m == null || (vz.paso === 'lo' ? s < vz.m : s > vz.m)) {
          vz.m = s;
          $('#vzm').textContent = M.midi(s);
        }
      }
    }, 70);
  }

  // ---- acciones
  const actual = () => cancion(atril.hidden ? rutaId() || R.id : R.id);
  const X = {
    audio: e => {
      $('#fAudio').dataset.id = e.dataset.id || '';
      $('#fAudio').click();
    },
    word: e => {
      const h = $('#fHoja');
      h.dataset.id = e.dataset.id || '';
      h.click();
    },
    escuchar,
    cierra: () => dlg.close(),
    vista: e => {
      P.vista = e.dataset.k;
      guardaP();
      pinta();
    },
    bucleS: () => {
      const c = cancion(R.id),
        p = pos() - (P.ajuste || 0);
      if (R.bucle) R.bucle = null;
      else {
        const x = mapa(c)
          .filter(q => q.t <= p + 0.05)
          .pop();
        if (!x) return;
        R.bucle = [x.t + (P.ajuste || 0), x.z + (P.ajuste || 0) - 0.05];
        aviso(`Repito ${x.n} hasta que lo quites.`, 2500);
      }
      dock();
    },
    cuenta: () => {
      P.cuenta = !P.cuenta;
      trasAj();
    },
    gig: () => {
      P.gig = !P.gig;
      trasAj();
    },
    ajustes: () => {
      dlg.onclose = null;
      dlgAj();
      if (!dlg.open) dlg.showModal();
    },
    claro: e => {
      P.noche = e.dataset.v ? e.dataset.v === '1' : !P.noche;
      tema();
      trasAj();
    },
    estado: e => {
      const c = cancion(e.dataset.id);
      if (!puede(c)) return;
      c.estado = ((c.estado || 0) + 1) % 3;
      guarda(c);
      pinta();
    },
    herr: () => {
      herr = !herr;
      const e = $('#herr'),
        b = $('.herrB');
      e?.classList.toggle('ab', herr);
      b?.setAttribute('aria-expanded', herr);
      (herr ? e : b)?.focus({ preventScroll: true });
    },
    metro: () => {
      P.metro = !P.metro;
      trasAj();
    },
    lleno: () => llena(!lleno),
    premez: e => {
      const k = e.dataset.k,
        y = miPista();
      mueve(p => +(k === 'todo' || (k === 'sinvoz' ? p !== 'voz' : k === 'sinmi' ? p !== y : p === y)));
    },
    calla: e => mueve(p => (p === e.dataset.k ? (vol(p) ? 0 : 1) : vol(p))),
    mezclador: () => {
      dlg.onclose = null;
      dlg.innerHTML = `<div class="pila"><div class="fila"><h2 class="cr">Pistas</h2>${bi('x', 'Cerrar', 'data-a="cierra"')}</div><div class="mzx">${mezclaH()}</div></div>`;
      dlg.showModal();
    },
    separar: () => pideSeparar(actual()),
    // Los ejemplos se dibujan con el mismo código que la hoja: si cambia uno, cambia el otro
    signos: () => {
      const v = (t, d) => {
          const c = { id: '_', ls: M.deHoja(t), tono: 'Em' };
          return `<li><div class="papel" inert>${hoja(c)}</div><p>${d}</p><pre>${esc(t)}</pre></li>`;
        },
        x = [marca, corr];
      marca = null;
      corr = false;
      dlg.onclose = null;
      dlg.innerHTML = `<div class="fila"><h2 class="cr">Cómo leer la hoja</h2>${bi('x', 'Cerrar', 'data-a="cierra"')}</div><p>Debajo de cada ejemplo está cómo se escribe en el editor. Lo que la app detecta sola sale con los mismos signos.</p><h3>Sin letra: intros y solos</h3><ul class="lee sig">${
        v(
          '| Em / / / | C / G / |',
          '<b>Cada cuadro es un compás y cada raya, un pulso</b>La raya dice que el acorde sigue sonando. En el segundo cuadro hay dos acordes de dos pulsos.',
        ) +
        v('| Em / / / | % |', '<b>% repite el compás anterior</b>Tocas otra vez lo mismo.') +
        v('||: Em | C / G / :|| x3', '<b>×3 repite lo que está entre los puntos</b>Se toca tres veces en total.')
      }</ul><h3>Con letra</h3><ul class="lee sig">${
        v(
          '// [Em]Sale la luna //\n// [G]Vuelve la mar //',
          '<b>// frase // se canta dos veces</b>Primero una frase dos veces, después la otra. Con tres rayas, tres veces.',
        ) +
        v(
          '[Em]Sale la luna\n[G]Vuelve la mar\nx2',
          '<b>×2 abajo a la derecha repite toda la estrofa</b>Cantas las dos frases y vuelves a empezar.',
        )
      }</ul>`;
      [marca, corr] = x;
      if (!dlg.open) dlg.showModal();
      dlg.scrollTop = 0;
    },
    nube: () => {
      const n = Nube.da();
      dlg.onclose = null;
      dlg.innerHTML = `<form class="pila" id="fNu"><div class="fila"><h2 class="cr">Motor en la nube</h2>${bi('x', 'Cerrar', 'data-a="cierra"')}</div><p><b>No hace falta para usar la app.</b> Sirve si este equipo tarda mucho o se queda sin memoria al separar instrumentos: lo hace una computadora con tarjeta gráfica alquilada en tu propia cuenta de Modal.</p><ul class="lee"><li><b>Qué cambia</b>Separa los instrumentos y escribe sus notas. Los acordes y la letra los sigue sacando este equipo.</li><li><b>Costo</b>Modal da crédito gratis cada mes. La guía explica cómo poner el límite de gasto en cero.</li><li><b>Privacidad</b>La canción que separes se envía a esa cuenta, y a ninguna otra parte.</li><li><b>Es experimental</b>Todavía no se ha probado en una tarjeta gráfica real. Se instala una vez desde una computadora, con la terminal.</li></ul><p><a href="https://github.com/s7ex-j/mussc/blob/main/nube/README.md" target="_blank" rel="noopener">Guía paso a paso</a></p><label>Dirección<input id="nuU" type="url" placeholder="https://….modal.run" value="${esc(n?.url || '')}" autocomplete="off"></label><label>Llave<input id="nuL" type="password" value="${esc(n?.llave || '')}" autocomplete="off"></label><p id="nuE" role="status" class="sua">Se guardan solo en este equipo.</p><div class="fila"><button class="f">Probar y guardar</button>${n ? '<button type="button" data-a="sinNube">Dejar de usarlo</button>' : ''}</div></form>`;
      if (!dlg.open) dlg.showModal();
    },
    sinNube: () => {
      Nube.quita();
      dlg.close();
      aviso('Desde ahora se analiza en este equipo.');
    },
    aqui: e => {
      R.libre = false;
      mano = 0;
      esc0.l = null;
      ir(+e.dataset.t + (P.ajuste || 0) + 0.02);
    },
    detLetra,
    todo: () => pideCompleto(actual()),
    compasear: async () => {
      const c = actual(),
        { b, off } = await audioDe(c);
      if (b && !off) reubica(c, b);
    },
    dudosa,
    oirVideo,
    salta: e => ir(pos() + +e.dataset.d),
    filtro: e => {
      filtro = e.dataset.k;
      pinta();
    },
    anadir: () => {
      dlg.onclose = null;
      dlg.innerHTML = `<div class="fila"><h2 class="cr">Añadir canción</h2>${bi('x', 'Cerrar', 'data-a="cierra"')}</div><div class="gran">${[
        ['upload', 'Subir audio', 'MP3, M4A o WAV', 'audio'],
        ['youtube', 'Enlace de YouTube', 'Suena aquí mismo', 'porEnlace'],
        ['mic', 'Escuchar', 'Por el micrófono', 'escuchar'],
        ['file-text', 'Hoja de Word', 'Letra con acordes', 'word'],
        ['file-music', 'Partitura', 'MusicXML o MIDI', 'subirP'],
        ['pencil', 'Escribir', 'O pegar la letra', 'nueva'],
      ]
        .map(
          ([i, t, d, a]) =>
            `<button type="button" data-a="${a}" data-c="1">${ic(i)}<span>${t}<small style="display:block">${d}</small></span></button>`,
        )
        .join('')}</div>`;
      dlg.showModal();
    },
    porEnlace: () => {
      dlg.innerHTML = `<form method="dialog" class="pila"><h2>Pega el enlace</h2><label>Enlace del video<input id="lE" type="url" placeholder="https://youtu.be/…" autocomplete="off"></label><p class="sua">El video suena en su reproductor oficial y la app lo escucha por el micrófono para sacar los acordes.</p><div class="fila"><button class="f" value="si">Usar este video</button><button value="no">Cancelar</button></div></form>`;
      dlg.onclose = () => {
        dlg.onclose = null;
        const t = $('#lE').value.trim();
        if (dlg.returnValue === 'si' && t) recibe({ texto: t });
      };
      dlg.returnValue = '';
      dlg.showModal();
      $('#lE').focus();
    },
    menuC: () => {
      const c = actual(),
        au1 = R.audio || temp?.id === c.id;
      menu(c.titulo, [
        ['pencil', 'Editar hoja y datos', 'data-a="editar"'],
        ['file-text', 'Poner letra o acordes', 'data-a="letra"', 'De Word o pegada'],
        au1 && [
          'captions',
          c.ls.some(l => l.x && !M.soloAcordes(l)) ? 'Escuchar la voz' : 'Detectar la letra',
          'data-a="todo"',
          'Saca la letra o corrige tiempos y estrofas',
        ],
        au1 &&
          (R.pis?.length || 0) < 3 && [
            'git-compare',
            'Separar por instrumento',
            'data-a="separar"',
            'Para ensayar sin la voz y sacar la melodía',
          ],
        [
          'link',
          'Motor en la nube',
          'data-a="nube"',
          Nube.lista() ? 'Activo en este equipo' : 'Experimental, con tu propia cuenta',
        ],
        au1 && c.det && ['clock', 'Volver a ubicar los compases', 'data-a="compasear"'],
        au1 &&
          c.ls.some(l => l.x) &&
          M.acordes(c.ls).length > 3 && [
            'wand-sparkles',
            'Acomodar tiempos solos',
            'data-a="acomodar"',
            'Encaja la hoja con el audio',
          ],
        c.al && ['arrow-down-up', 'Corregir el orden', 'data-a="corregir"', 'Si la grabación cambia estrofas'],
        (R.audio || R.yt) && ['hand', 'Marcar tiempos a mano', 'data-a="sincro"'],
        R.yt && ['mic', 'Escuchar el video otra vez', 'data-a="oirVideo"'],
        ['upload', R.audio ? 'Cambiar el audio' : 'Agregar audio', `data-a="audio" data-id="${esc(c.id)}"`],
        ['file-music', 'Subir partitura', `data-a="subirP" data-id="${esc(c.id)}"`],
        !c.grupo && edita() && ['users', 'Pasar a ' + esc(G().nombre), 'data-a="compartir"', 'La verán todos los integrantes'],
        deshacer.length && deshacer[0].id === c.id && ['undo-2', 'Deshacer el último cambio', 'data-a="deshacer"'],
        ['trash-2', 'Eliminar canción', 'data-a="borrar"', '', 'peli'],
      ]);
    },
    masG: () => {
      const g = G();
      menu(
        g.nombre,
        [
          ['plus', 'Crear otro grupo', 'data-a="nuevoG"'],
          ['log-in', 'Entrar a otro grupo', 'data-a="codigo"'],
          ['x', 'Salir de este grupo en este equipo', 'data-a="saleG"', 'Podrás volver con el enlace', 'peli'],
        ],
        Object.keys(S.grupos).length > 1
          ? `<label style="display:block;margin-top:14px">Grupo activo<select id="selG">${Object.values(S.grupos)
              .map(x => `<option value="${esc(x.id)}" ${x.id === g.id ? 'selected' : ''}>${esc(x.nombre)}</option>`)
              .join('')}</select></label>`
          : '',
      );
    },
    saleG: async () => {
      const g = G();
      if (
        !(await pregunta(
          `¿Salir de ${g.nombre} en este equipo?${g.edita ? ' Guarda antes el enlace de administrador: sin él no podrás volver a editar el grupo.' : ''}`,
          'Salir',
        ))
      )
        return;
      D.salir(g.id);
      P.g = null;
      guardaP();
      ve('inicio');
      pinta();
    },
    invitar: () => {
      const g = G(),
        u = new URL('./', location).href + '#g=',
        k = D.clave(g.id),
        f = (t, d, v, n) =>
          `<div><h3>${t}</h3><p class="sua">${d}</p><div class="enl" style="margin-top:8px"><input id="en${n}" readonly value="${esc(v)}" aria-label="${t}"><button type="button" class="f" data-a="comparte" data-v="${esc(v)}">${ic('share-2')}Enviar</button></div></div>`;
      dlg.onclose = null;
      dlg.innerHTML = `<div class="fila"><h2 class="cr">Invitar a ${esc(g.nombre)}</h2>${bi('x', 'Cerrar', 'data-a="cierra"')}</div><div class="pila" style="margin-top:16px">${f('Para los músicos', 'Ven las canciones, la agenda y el ensayo en vivo. No necesitan cuenta. La primera vez, ten tú la app abierta para que reciban el repertorio.', u + D.codigo(g.id), 1)}${k ? f('Para administradores', 'Pueden cambiar y borrar todo. Guárdalo en un lugar seguro: no hay servidor que lo recupere.', u + k, 2) : ''}</div>`;
      dlg.showModal();
    },
    comparte: async e => {
      const v = e.dataset.v;
      try {
        if (navigator.share) return await navigator.share({ title: G().nombre, text: `Únete a ${G().nombre}`, url: v });
        await navigator.clipboard.writeText(v);
        dlg.close();
        aviso('Enlace copiado.');
      } catch (x) {
        if (x.name !== 'AbortError') aviso('No se pudo compartir. Copia el enlace a mano.');
      }
    },
    codigo: () => {
      dlg.innerHTML = `<form method="dialog" class="pila"><h2>Entrar a un grupo</h2><label>Pega el enlace que te enviaron<input id="lG" autocomplete="off"></label><div class="fila"><button class="f" value="si">Entrar</button><button value="no">Cancelar</button></div></form>`;
      dlg.onclose = () => {
        dlg.onclose = null;
        const t = $('#lG').value.trim();
        if (dlg.returnValue === 'si' && t) entra(t.split('g=').pop());
      };
      dlg.returnValue = '';
      dlg.showModal();
      $('#lG').focus();
    },
    menuF: e => {
      const x = S.ensayos[e.dataset.id],
        i = `data-id="${esc(x.id)}"`;
      menu(`${x.tipo || 'Ensayo'}, ${fechaL(x)}`, [
        ['copy', 'Copiar para WhatsApp', `data-a="copiar" ${i}`],
        ['mic-vocal', 'Calentar la voz para esta fecha', `data-a="calentar" ${i}`],
        edita() && ['radio', 'Empezar en vivo', `data-a="empezar" ${i}`],
        edita() && ['pencil', 'Editar', `data-a="edEns" ${i}`],
        edita() && ['trash-2', 'Eliminar', `data-a="borEns" ${i}`, '', 'peli'],
      ]);
    },
    ajuste: () => {
      const pin = () => {
        const e = $('#ajV');
        if (e)
          e.textContent = P.ajuste ? `${Math.abs(P.ajuste).toFixed(1)} s ${P.ajuste > 0 ? 'después' : 'antes'}` : 'Sin desfase';
      };
      dlg.onclose = null;
      dlg.innerHTML = `<div class="pila"><h2>Desfase de la letra</h2><p>Si el parlante Bluetooth llega tarde, retrasa la letra hasta que coincida con lo que oyes. Vale solo para este equipo.</p><div class="fila"><button data-a="aj" data-d="-0.1">Antes</button><b id="ajV" class="cr" style="text-align:center"></b><button data-a="aj" data-d="0.1">Después</button></div><button class="f" data-a="cierra">Listo</button></div>`;
      dlg.showModal();
      pin();
      X.pin = pin;
    },
    nueva: () => {
      bor = { titulo: '', artista: '', tono: '', bpm: '', hoja: '' };
      form('editor');
    },
    cancelar: () => {
      const i = bor?.id;
      bor = null;
      ve(i ? 'c-' + i : 'canciones');
    },
    editar: () => {
      const c = actual();
      bor = {
        id: c.id,
        titulo: c.titulo,
        artista: c.artista || '',
        tono: c.tono,
        bpm: c.bpm || '',
        enlace: c.enlace || '',
        v1: c.voz?.[0],
        v2: c.voz?.[1],
        hoja: M.aTexto(c.ls),
      };
      form('editor');
    },
    letra: () => {
      const c = actual();
      dlg.innerHTML = `<form method="dialog" class="pila"><h2>Poner la letra</h2><p>${R.audio ? 'Con una hoja que tenga acordes encima de la letra, los tiempos salen solos. Si pegas solo la letra, la marcas mientras suena.' : 'Pega la letra o trae la hoja con acordes.'}</p><button type="button" data-a="word" data-c="1" data-id="${esc(c.id)}">Traer una hoja de Word</button><label>O pégala aquí<textarea id="lT" style="min-height:200px"></textarea></label><div class="fila"><button class="f" value="si">Usar este texto</button><button value="no">Cancelar</button></div></form>`;
      dlg.onclose = () => {
        dlg.onclose = null;
        const t = $('#lT').value.trim();
        if (dlg.returnValue === 'si' && t) ponHoja(c, t);
      };
      dlg.returnValue = '';
      dlg.showModal();
    },
    acomodar: () => acomodar(actual()),
    corregir: () => {
      corr = !corr;
      pinta();
    },
    practicar: () => {
      Practica.abrir(actual(), P.instr === 'quena' || P.instr === 'zampona' ? 'melodia' : 'acordes');
    },
    partitura: () => {
      Practica.abrir(actual(), 'partitura');
    },
    subirP: e => {
      const h = $('#fPar');
      h.dataset.id = e.dataset.id || '';
      h.click();
    },
    bucle: () => {
      const p = pos();
      if (!R.bucle) R.bucle = [p, 0];
      else if (!R.bucle[1]) {
        if (p - R.bucle[0] < 1) return aviso('Avanza un poco y marca dónde termina.');
        R.bucle[1] = p;
        ir(R.bucle[0]);
      } else R.bucle = null;
      pinta();
    },
    sincro: () => {
      const c = actual();
      if (c.al) {
        anota(c);
        c.al = null;
      }
      corr = false;
      parar();
      ir(0);
      const L = c.ls.map((l, i) => i).filter(i => c.ls[i].x);
      if (!L.length) return;
      if (!marca) anota(c);
      c.ls = c.ls.map(l => {
        const { t, ...r } = l;
        if (r.c) r.c = r.c.map(({ t, ...y }) => y);
        return r;
      });
      marca = { L, k: 0, i: L[0] };
      pinta();
      $('.ln.sig')?.scrollIntoView({ block: 'center' });
    },
    marcar: () => {
      const c = actual(),
        m = marca;
      if (!R.toca) return aviso('Primero pulsa «Tocar».');
      c.ls[m.i].t = Math.max(0, +(pos() - (P.ajuste || 0) - 0.12).toFixed(2));
      m.k++;
      if (m.k >= m.L.length) return X.finmarca();
      m.i = m.L[m.k];
      document.querySelector('.ln.sig')?.classList.remove('sig');
      const e = vista.querySelector(`.ln[data-i="${m.i}"]`);
      e?.classList.add('sig');
    },
    desmarcar: () => {
      const c = actual(),
        m = marca;
      if (!m.k) return;
      m.k--;
      m.i = m.L[m.k];
      const t = c.ls[m.i].t || 0;
      delete c.ls[m.i].t;
      ir(t - 3);
      pinta();
    },
    finmarca: () => {
      const c = actual();
      marca = null;
      if (c.det && !c.ls.some(l => l.c && l.c.length) && c.ls.some(l => l.t != null)) {
        const k = M.leerTono(c.det.tono);
        c.tono = c.det.tono;
        c.ls = M.repartir(c.ls, c.det.acordes, c.det.dur);
      } else c.ls = c.ls.slice();
      guarda(c, 'Tiempos guardados. Revisa los acordes sobre la letra.');
      pinta();
    },
    tocar: () => {
      const c = cancion((atril.hidden && rutaId()) || R.id);
      if (c && R.id !== c.id) return cargar(c).then(tocar);
      if (!R.audio && !R.yt && c && !linT(c).length) {
        if (R.linea < 0) X.lin({ dataset: { d: 1 } });
        return aviso('Esta canción no tiene audio ni tiempos. Avanza tocando cada línea en el atril.');
      }
      R.libre = false;
      if (R.toca) return parar();
      if (cel.matches && atril.hidden) abreAtril();
      if (P.cuenta && !R.cont) {
        const n = rejilla(c).comp,
          b = 60 / (c.bpm || 90) / R.vel;
        R.cont = 1;
        for (let i = 0; i < n; i++) A.suena(i ? 84 : 91, i * b, 0.08, 0.3);
        setTimeout(
          () => {
            R.cont = 0;
            tocar();
          },
          n * b * 1000,
        );
        return;
      }
      if (!R.cont) tocar();
    },
    atril: async () => {
      const c = actual();
      horizontal(true);
      await cargar(c);
      abreAtril();
    },
    salir: async () => {
      if (unido) {
        unido = false;
        R.sig = null;
        R.toca = false;
        R.id = null;
        cierraAtril();
        return ruteo();
      }
      if (guia && !(await pregunta('¿Terminar el ensayo en vivo? Los demás dejarán de seguirte.', 'Terminar'))) return;
      if (guia) X.fin();
      parar();
      cierraAtril();
    },
    fin: () => {
      const g = guia?.g || G()?.id;
      guia = null;
      if (g) D.vivo(g, { fin: true, act: Date.now(), dev: D.dev });
      pinta();
    },
    lin: e => {
      const c = actual();
      if (P.gig && !atril.hidden) {
        const g = paginas(c)[pagA + +e.dataset.d];
        if (g) irLinea(g.l[0].i, g.l[0].t);
        return;
      }
      let i = R.linea;
      do i += +e.dataset.d;
      while (c.ls[i] && ((!c.ls[i].x && !(c.ls[i].c || []).length) || M.veces(c.ls[i])));
      if (c.ls[i]) irLinea(i);
    },
    semi: async e => {
      const c = actual();
      if (!puede(c) && !c.ejemplo) return aviso('Solo quien puede editar cambia el tono del grupo.');
      let s = (c.semis || 0) + +e.dataset.d;
      if (Math.abs(s) >= 12) s = 0;
      c.semis = s;
      if (!atril.hidden) abreAtril();
      else pinta();
      if (!c.ejemplo) guarda(c);
      publicar();
      clearTimeout(X.tm);
      X.tm = setTimeout(() => R.id === c.id && afinar(c), 700);
    },
    lat: e => {
      P.lat = e.dataset.v ? e.dataset.v === '1' : !P.lat;
      trasAj();
    },
    simple: () => {
      P.simple = !P.simple;
      trasAj();
    },
    fs: e => {
      if (P.gig) {
        // en letra gigante, más grande es menos líneas por pantalla
        P.gl = Math.max(1, Math.min(6, P.gl - Math.sign(+e.dataset.d)));
        guardaP();
        pagA = -1;
        return aviso(P.gl === 1 ? 'Una línea por pantalla' : `Hasta ${P.gl} líneas por pantalla`, 1800);
      }
      P.fs = Math.max(16, Math.min(60, P.fs + +e.dataset.d));
      guardaP();
      $('#ahoja').style.setProperty('--fs', P.fs + 'px');
      $('#ahoja').style.setProperty('--k', P.fs / 26);
      $('#ahoja .ln.ya')?.scrollIntoView({ block: innerWidth > innerHeight ? 'start' : 'center' });
    },
    aj: e => {
      P.ajuste = +(P.ajuste + +e.dataset.d).toFixed(1);
      guardaP();
      X.pin?.();
      publicar();
    },
    oir: e => A.acorde(M.leer(e.dataset.s)),
    acorde: e => {
      const c = actual();
      if (atril.hidden && !marca) dlgAcorde(c, +e.dataset.l, +e.dataset.c);
      else if (!atril.hidden) irLinea(+e.dataset.l);
    },
    cinta: (e, ev) => {
      const c = cancion(R.id),
        r = e.getBoundingClientRect();
      if (R.id === c.id && (R.audio || R.yt || linT(c).length)) {
        R.libre = false;
        ir(((ev.clientX - r.left) / r.width) * finC(c));
      }
    },
    deshacer: () => {
      const u = deshacer.shift(),
        c = u && cancion(u.id);
      if (!c) return;
      Object.assign(c, JSON.parse(u.d));
      guarda(c);
      marca = null;
      pinta();
      afinar(c);
    },
    compartir: async () => {
      const c = actual();
      if (await D.compartir(c, G().id)) aviso('Ya está en el repertorio del grupo.');
      else aviso('No se pudo pasar al grupo. Necesitas el enlace de administrador.');
      pinta();
    },
    borrar: async () => {
      const c = actual();
      if (!(await pregunta(`¿Eliminar «${c.titulo}»${c.grupo ? ' para todo el grupo' : ''}? No se puede recuperar.`, 'Eliminar')))
        return;
      parar();
      if (await D.borrar(c)) {
        D.audio.quita(c.id);
        quitaPistas(c.id);
        R.id = null;
        ve('canciones');
        aviso('Canción eliminada');
      } else aviso('No se pudo eliminar.');
    },
    guiar: e => guiar(e.dataset.id),
    otra: e => {
      parar();
      guiar(e.dataset.id, guia.lista);
    },
    unirme: () => {
      A.cx();
      parar();
      unido = G().id;
      seguir();
      if (cel.matches || matchMedia('(pointer: coarse)').matches) horizontal(true);
    },
    empezar: e => {
      const l = (S.ensayos[e.dataset.id].canciones || []).filter(cancion);
      if (l.length) guiar(l[0], l);
      else aviso('Esta fecha no tiene canciones.');
    },
    copiar: async e => {
      const n = S.ensayos[e.dataset.id],
        t = `${n.tipo || 'Ensayo'}: ${fechaL(n)}${n.lugar ? '\n' + n.lugar : ''}\n\n${(n.canciones || [])
          .map(cancion)
          .filter(Boolean)
          .map((c, i) => `${i + 1}. ${c.titulo} (${nt(tonoGrupo(c))})`)
          .join('\n')}${n.nota ? '\n\n' + n.nota : ''}`;
      try {
        await navigator.clipboard.writeText(t);
        aviso('Copiado. Pégalo en el grupo.');
      } catch {
        aviso('El navegador no dejó copiar.');
      }
    },
    calentar: e => {
      vz.ens = e.dataset.id;
      vz.can = null;
      ve('voz');
    },
    edEns: e => {
      const n = S.ensayos[e.dataset.id];
      bor = n ? { ...n, ens: n.id, sel: [...(n.canciones || [])] } : {};
      form('fecha');
    },
    nuevoG: () => {
      bor = { gr: 1, nombre: '', desc: '', color: 'naranja', gente: [] };
      form('grupo');
      $('#gN').focus();
    },
    edG: () => {
      const g = G();
      bor = { gr: 1, ...g, gente: (g.gente || []).map(x => ({ ...x })) };
      form('grupo');
    },
    cancelaG: () => {
      bor = null;
      ve('inicio');
    },
    masP: () => {
      bor.gente.push({ n: '', i: 'guitarra' });
      pinta();
      $('#gn' + (bor.gente.length - 1)).focus();
    },
    quitaP: e => {
      bor.gente.splice(+e.dataset.n, 1);
      pinta();
    },
    ponFoto: () => $('#fFoto').click(),
    sinFoto: () => {
      bor.foto = null;
      pinta();
    },
    borEns: async e => {
      if ((await pregunta('¿Eliminar este ensayo de la agenda?', 'Eliminar')) && !(await D.ensayo(e.dataset.id, null)))
        aviso('No se pudo eliminar.');
    },
    medir,
    vzno: () => {
      paraVoz();
      pinta();
    },
    vzok: () => {
      if (vz.m == null) return aviso('Sostén la nota un segundo.');
      if (vz.paso === 'lo') {
        vz.lo = vz.m;
        vz.m = null;
        vz.paso = 'hi';
        return pinta();
      }
      if (vz.m - vz.lo < 5) return aviso('La aguda quedó muy cerca de la grave. Sube un poco más.');
      const r = [vz.lo, vz.m];
      paraVoz();
      D.rango(r);
      pinta();
    },
    vzK: e => {
      vz.k = e.dataset.k;
      pinta();
    },
    vzEmp: () => sesionV(),
    vzUno: e => sesionV([{ id: e.dataset.k, m: 2 }]),
  };
  addEventListener('resize', () => !atril.hidden && P.gig && ajustaG());
  function irLinea(i, h) {
    const c = actual(),
      p0 = h ?? pos(),
      is = copias(c, i),
      t = linT(c)
        .filter(e => is.includes(e.i))
        .sort((a, b) => Math.abs(a.t - p0) - Math.abs(b.t - p0))[0]?.t;
    if (unido) return;
    if (t != null) {
      R.libre = false;
      ir(t + (P.ajuste || 0) + 0.01);
    } else {
      R.libre = true;
    }
    R.linea = i;
    R._r = true;
    R._l = -9;
    publicar();
  }
  document.addEventListener('click', e => {
    if (corr && atril.hidden) {
      const l = e.target.closest('.hoja .ln');
      if (l) return corrige(actual(), +l.dataset.i);
    }
    const b = e.target.closest('[data-a]');
    if (b) {
      if (!atril.hidden) despeja();
      if (dlg.open && (b.closest('.menu') || b.dataset.c)) {
        dlg.onclose = null;
        dlg.close();
      }
      if (b.type === 'submit' && b.tagName === 'BUTTON' && !b.closest('form')) e.preventDefault();
      return X[b.dataset.a]?.(b, e);
    }
    const oculto = atril.classList.contains('solo') && echado.matches;
    if (!atril.hidden) despeja();
    if (oculto) return;
    const l = e.target.closest('#ahoja .ln');
    if (l) irLinea(+l.dataset.i);
  });
  document.addEventListener('submit', async e => {
    if (e.target.id === 'fNu') {
      e.preventDefault();
      const b = e.target.querySelector('button.f'),
        m = $('#nuE');
      b.disabled = true;
      m.textContent = 'Probando…';
      try {
        await Nube.guarda($('#nuU').value, $('#nuL').value);
        dlg.close();
        aviso('Motor en la nube listo. Se usará al separar por instrumento.', 6000);
      } catch (x) {
        m.textContent = x.message.replace(/^nube:/, '');
        b.disabled = false;
      }
      return;
    }
    if (e.target.id === 'fEd') {
      e.preventDefault();
      const h = $('#eH').value,
        ls = M.deHoja(h),
        ex = $('#eK').value.trim(),
        k = M.leerTono(ex) || M.tono(M.acordes(ls)) || { r: 0, m: false };
      if (ex && !M.leerTono(ex)) return aviso('Ese tono no lo reconozco. Escribe por ejemplo Em, G o Sol.');
      let c = bor.id && cancion(bor.id);
      if (c) {
        anota(c);
        const vs = c.ls;
        c.ls = rehace(vs, ls);
        if (c.al) {
          const u = new Set(),
            cl = l => (l.s ? '#' + l.s : l.x),
            mp = vs.map((v, i) => {
              let j = ls.findIndex((n, q) => !u.has(q) && cl(n) === cl(v));
              if (j < 0 && vs.length === ls.length) j = i;
              if (j >= 0) u.add(j);
              return j;
            });
          c.al = {
            ...c.al,
            rec: c.al.rec.map(e => ({ ...e, i: mp[e.i] })).filter(e => e.i >= 0),
            ac: c.al.ac.map(e => ({ ...e, i: mp[e.i] })).filter(e => e.i >= 0 && ls[e.i].c?.[e.j]),
          };
        }
      } else c = nueva({ ls, original: bor.original || '' });
      const v1 = +$('#eV1').value,
        v2 = +$('#eV2').value;
      Object.assign(c, {
        titulo: $('#eT').value.trim() || 'Sin título',
        artista: $('#eA').value.trim(),
        tono: M.nombreTono(k),
        bpm: parseInt($('#eB').value) || null,
        enlace: $('#eL').value.trim(),
        video: Video.idDe($('#eL').value),
        voz: v1 && v2 ? [Math.min(v1, v2), Math.max(v1, v2)] : null,
      });
      bor = null;
      guarda(c, 'Canción guardada');
      parar();
      if (R.yt) Video.cerrar();
      R.yt = false;
      R.id = null;
      ve('c-' + c.id);
    }
    if (e.target.id === 'fGr') {
      e.preventDefault();
      const v = {
        nombre: $('#gN').value.trim(),
        desc: $('#gD').value.trim(),
        color: document.querySelector('[name=col]:checked')?.value || 'naranja',
        foto: bor.foto || null,
        gente: bor.gente.filter(x => x.n.trim()).map(x => ({ n: x.n.trim(), i: x.i })),
      };
      if (!v.nombre) return aviso('Ponle un nombre al grupo.');
      const nuevo = !bor.id,
        id = await D.grupo(bor.id, v);
      if (id) {
        P.g = id;
        guardaP();
        bor = null;
        ve('inicio');
        if (nuevo) X.invitar();
        else aviso('Grupo guardado');
      } else aviso('No se pudo guardar el grupo en este equipo. Revisa si tienes espacio.');
    }
    if (e.target.id === 'fEn') {
      e.preventDefault();
      const id = bor?.ens || D.id(),
        v = {
          fecha: $('#nF').value,
          hora: $('#nH').value,
          lugar: $('#nL').value.trim(),
          nota: $('#nN').value.trim(),
          tipo: $('#nT').value,
          g: G().id,
          canciones: bor?.sel || [],
        },
        rep = +($('#nR')?.value || 1);
      if (!v.canciones.length) return aviso('Marca al menos una canción.');
      let ok = await D.ensayo(id, v);
      for (let k = 1; ok && k < rep; k++) {
        const d = new Date(v.fecha + 'T12:00');
        d.setDate(d.getDate() + 7 * k);
        ok = await D.ensayo(id + k, {
          ...v,
          fecha: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
        });
      }
      if (ok) {
        bor = null;
        aviso(rep > 1 ? rep + ' fechas guardadas' : 'Fecha guardada');
        ve('inicio');
      } else aviso('No se pudo guardar el ensayo.');
    }
  });
  const campos = {
    eT: 'titulo',
    eA: 'artista',
    eK: 'tono',
    eB: 'bpm',
    eL: 'enlace',
    eH: 'hoja',
    eV1: 'v1',
    eV2: 'v2',
    nF: 'fecha',
    nH: 'hora',
    nL: 'lugar',
    nN: 'nota',
    nT: 'tipo',
    nR: 'rep',
    gN: 'nombre',
    gD: 'desc',
  };
  document.addEventListener('input', e => {
    if (e.target.dataset.vol) {
      const k = e.target.dataset.vol,
        v = +e.target.value;
      e.target.style.setProperty('--p', 100 * v + '%');
      R.vols = Object.fromEntries(R.pis.map(p => [p.k, p.k === k ? v : vol(p.k)]));
      Pistas.volumen(
        R.pis.findIndex(p => p.k === k),
        v,
      );
      return;
    }
    if (e.target.id === 'linT') {
      arr = true;
      e.target.style.setProperty('--p', (100 * e.target.value) / +e.target.max + '%');
    }
    const t = e.target;
    if (t.id === 'q') {
      buscar = t.value;
      $('#lis').innerHTML = filas(lista());
    }
    if (t.name === 'col' && bor) bor.color = t.value;
    if (t.dataset.g && bor?.gente) bor.gente[+t.dataset.g][t.dataset.k] = t.value;
    if (campos[t.id]) {
      bor ||= {};
      bor[campos[t.id]] = t.value;
    }
  });
  document.addEventListener('change', async e => {
    if (e.target.dataset.vol) return mueve(vol);
    if (e.target.id === 'linT') {
      arr = false;
      R.libre = false;
      return ir(+e.target.value + (P.ajuste || 0));
    }
    const t = e.target,
      id = t.id.replace(/^at-/, '');
    if (id === 'instr' || id === 'capo') {
      if (id === 'instr') P.instr = t.value;
      else P.capos[actual().id + P.instr] = +t.value;
      guardaP();
      pinta();
      if (!atril.hidden) trasAj();
      if (id !== t.id) document.getElementById(t.id)?.focus();
    }
    if (id === 'vel') {
      R.vel = +t.value;
      const p = pos();
      if (R.yt) Video.vel(R.vel);
      else if (R.audio) au.playbackRate = R.vel;
      else {
        R.pos = p;
        R.at = performance.now();
      }
      publicar();
    }
    if (t.dataset.sel) {
      bor ||= {};
      bor.sel ||= [];
      bor.sel = bor.sel.filter(x => x !== t.dataset.sel);
      if (t.checked) bor.sel.push(t.dataset.sel);
      $('#nC').innerHTML = eligeC();
      document.getElementById(t.id)?.focus();
    }
    if (t.id === 'vLo' || t.id === 'vHi') {
      if (t.value) A.suena(+t.value, 0, 1.6, 0.25);
      const a = +$('#vLo').value,
        b = +$('#vHi').value;
      if (a && b) {
        if (b - a < 5) aviso('La aguda debe estar por encima de la grave.');
        else {
          D.rango([a, b]);
          setTimeout(pinta, 1500);
        }
      }
    }
    if (t.id === 'vPara') {
      const [k, id] = [t.value[0], t.value.slice(2)];
      paraVoz();
      vz.ens = k === 'e' ? id : null;
      vz.can = k === 'c' ? id : null;
      pinta();
    }
    if (t.id === 'selG') {
      P.g = t.value;
      guardaP();
      if (dlg.open) dlg.close();
      ve('inicio');
    }
    if (t.id === 'fPar' && t.files[0]) {
      const f = t.files[0],
        id = t.dataset.id;
      t.value = '';
      partituraDe(f, id);
    }
    if (t.id === 'fFoto' && t.files[0]) {
      const f = t.files[0];
      t.value = '';
      try {
        const im = await createImageBitmap(f),
          cv = document.createElement('canvas');
        let k = Math.min(1, 1100 / Math.max(im.width, im.height)),
          q = 0.8,
          d;
        do {
          cv.width = im.width * k;
          cv.height = im.height * k;
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          d = cv.toDataURL('image/jpeg', q);
          k *= 0.85;
          q = 0.72;
        } while (d.length > 240000);
        bor.foto = d;
        pinta();
      } catch {
        aviso('No pude abrir esa foto. Prueba con un JPG o PNG.');
      }
    }
    if (t.id === 'fAudio' && t.files[0]) {
      analiza(t.files[0], t.files[0].name.replace(/\.\w+$/, '').replace(/[_]+/g, ' '), t.dataset.id);
      t.value = '';
    }
    if (t.id === 'fHoja' && t.files[0]) {
      const id = t.dataset.id;
      t.dataset.id = '';
      hojaDe(t.files[0], id).finally(() => (t.value = ''));
    }
  });
  async function ponHoja(c, t, prop) {
    const { cb, ls } = parte(t, prop);
    anota(c);
    const k = (cb && M.leerTono(cb.tono)) || M.tono(M.acordes(ls));
    c.ls = ls;
    c.al = null;
    if (k) {
      c.tono = M.nombreTono(k);
      c.semis = 0;
    }
    if (cb) {
      c.titulo = cb.titulo;
      c.original = cb.original || '';
    }
    await guarda(c);
    pinta();
    if (R.audio) return k ? acomodar(c, true) : X.sincro();
  }
  async function hojaDe(f, id) {
    try {
      const w = /\.docx$/i.test(f.name),
        c = id && cancion(id);
      if (c) return await ponHoja(c, w ? await leeWord(f) : await f.text(), w);
      aBorrador(w ? await leeWord(f) : await f.text(), f.name.replace(/\.\w+$/, ''), w);
      aviso('Revisa la hoja y guárdala.');
    } catch {
      aviso('No pude leer ese archivo. Guárdalo como .docx o pega el texto.');
    }
  }
  addEventListener('dragover', e => {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault();
      document.body.classList.add('sueltas');
    }
  });
  addEventListener('dragleave', () => document.body.classList.remove('sueltas'));
  addEventListener('drop', e => {
    const f = e.dataTransfer?.files[0];
    if (!f) return;
    e.preventDefault();
    document.body.classList.remove('sueltas');
    if (/\.(docx|txt|pro|cho)$/i.test(f.name)) hojaDe(f);
    else analiza(f, f.name.replace(/\.\w+$/, ''));
  });
  addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName) || dlg.open) return;
    if (marca && (e.code === 'Enter' || e.code === 'KeyM')) {
      e.preventDefault();
      return X.marcar();
    }
    if ((atril.hidden && !rutaId()) || !$('#practica').hidden) return;
    if (e.code === 'Space') {
      e.preventDefault();
      X.tocar();
    }
    if (!atril.hidden && !unido && /^Arrow(Down|Up|Right|Left)$/.test(e.code)) {
      e.preventDefault();
      X.lin({ dataset: { d: /Down|Right/.test(e.code) ? 1 : -1 } });
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !atril.hidden) despierta();
  });
  addEventListener('hashchange', ruteo);
  const mia = c => R.id === c.id;
  // Entrega un archivo: en el APK, Android pregunta dónde guardarlo; en el navegador, va a Descargas
  async function descarga(b, nombre) {
    nombre = nombre.replace(/[^\p{L}\p{N} ._-]/gu, '').trim();
    if (window.Equipo) {
      if (!Equipo.guarda)
        return aviso('Para guardar archivos, instala la versión nueva de la app desde la página de Mussc.', 7000);
      const u = new Uint8Array(await b.arrayBuffer());
      $('#aviso').hidden = true;
      if (!Equipo.guarda(window.__llave, nombre, b.type || 'application/octet-stream', A._.B64.de(u)))
        aviso('No se pudo guardar el archivo.');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    aviso(`Descargado: ${nombre}`);
  }
  Voz.une({
    esc,
    ic,
    bi,
    anota: (m, p) => D.vozDia({ d: new Date().toLocaleDateString('sv'), m, p: p == null ? null : Math.round(p * 100) }),
    vuelve: () => ruta === 'voz' && pinta(),
  });
  Practica.une({
    guardaP,
    descarga,
    esc,
    aviso,
    ic,
    tiempos: c => (linT(c).length ? acT(c) : c.det ? c.det.acordes.map(x => ({ t: x.t, x })) : []),
    fin: finC,
    P,
    nt,
    tonoGrupo,
    difAudio,
    rejilla,
    compases,
    mapa,
    tarjeta: tarjA,
    capo,
    instr: () => P.instr,
    pantalla: bLleno,
    sube: id => X.subirP({ dataset: { id } }),
    lee: () => {
      dlg.innerHTML = `<div class="fila"><h2 class="cr">Cómo leer la armonía</h2>${bi('x', 'Cerrar', 'data-a="cierra"')}</div><ul class="lee"><li><b>Altura</b> Más arriba, más agudo. La cinta blanca es la voz.</li><li><b>Color</b> Cada nota tiene el suyo, igual que en el círculo. Colores vecinos suenan emparentados.</li><li><b>Llena o hueca</b> Llena si pertenece al acorde; hueca si va de paso.</li><li><b>Escalera de arriba</b> Los acordes de abajo son reposo, los del medio se mueven, los de arriba tienen tensión y piden resolver.</li><li><b>Círculo</b> Los acordes que usa la canción, más grandes cuanto más duran. Las líneas son los cambios, más gruesas si se repiten. El gajo claro es el tono. Toca un acorde para oírlo.</li></ul>`;
      if (!dlg.open) dlg.showModal();
    },
    puede,
    rango: () => S.rango,
    // versos con sus palabras y tiempos
    versos: c => {
      const L = linT(c),
        pal = rejilla(c).pal;
      return L.map((x, k) => ({ t: x.t, w: pal.filter(p => p.k === k).map(p => ({ t: p.t, x: p.x })) })).filter(x => x.w.length);
    },
    // el audio de la canción abierta
    audio: c => mia(c) && R.audio,
    puedeSep: c => mia(c) && R.audio && !Object.keys(c.pis || {}).some(k => k !== 'voz') && puede(c),
    pistas: c => mia(c) && !!R.pis,
    separar: pideSeparar,
    donde: c => (mia(c) ? pos() - (P.ajuste || 0) : 0),
    toca: () => R.toca,
    tocar,
    parar,
    ir: t => ir(t + (P.ajuste || 0)),
    vel: v => {
      R.vel = v;
      au.playbackRate = v;
    },
    gira: (c, d) => {
      R.dx = d;
      if (mia(c)) afinar(c);
    },
    vuelve: () => {
      R.vel = 1;
      au.playbackRate = 1;
      if (!atril.hidden) document.body.style.overflow = 'hidden';
      pinta();
    },
  });
  ruteo();
  D.iniciar(
    col => {
      if (col === 'con') return conx();
      if (col === 'vivo') {
        if (unido) return seguir();
        if (guia && fresco()?.dev !== D.dev) guia = null;
        cara();
        return;
      }
      if (!atril.hidden) {
        if (unido) seguir();
        if (col === 'canciones') abreAtril();
        return;
      }
      if (marca || dlg.open || bor || trabajo || mr || !$('#practica').hidden) return cara();
      const c = rutaId() && cancion(rutaId());
      if (c && R.id !== c.id) cargar(c);
      pinta();
    },
    g => {
      if (guia?.g === g) publicar();
    },
  );
  setInterval(() => {
    if (!$('#vivo').hidden) cara();
  }, 20000);
  requestAnimationFrame(paso);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
