// Arma la hoja a partir de lo que se oyó: une las pasadas, corta en versos, hace votar a los versos que se repiten
// y coloca encima los acordes detectados. No usa ningún texto de la persona.
const Arma = (() => {
  const nor = s =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u0302\u0304-\u036f]/g, '')
      .normalize('NFC')
      .replace(/[^\p{L}\d]/gu, '');
  // parecido entre dos palabras, de 0 a 1
  const memo = new Map();
  function par(a, b) {
    if (a === b) return 1;
    if (!a || !b) return 0;
    const k = a < b ? a + '|' + b : b + '|' + a;
    if (memo.has(k)) return memo.get(k);
    const n = a.length,
      m = b.length;
    let p = Array.from({ length: m + 1 }, (_, i) => i);
    for (let i = 1; i <= n; i++) {
      const q = [i];
      for (let j = 1; j <= m; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = q;
    }
    const v = 1 - p[m] / Math.max(n, m);
    memo.set(k, v);
    return v;
  }
  // alineación global de dos listas. sim(i, j) da el valor de juntarlas; hueco, lo que cuesta dejar una sola
  function alinea(n, m, sim, hueco = 0.35) {
    const D = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)),
      B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        if (!i && !j) continue;
        let v = -1e9,
          b = 0;
        if (i && j) {
          const s = sim(i - 1, j - 1);
          if (s > -9) {
            v = D[i - 1][j - 1] + s;
            b = 1;
          }
        }
        if (i && D[i - 1][j] - hueco > v) {
          v = D[i - 1][j] - hueco;
          b = 2;
        }
        if (j && D[i][j - 1] - hueco > v) {
          v = D[i][j - 1] - hueco;
          b = 3;
        }
        D[i][j] = v;
        B[i][j] = b;
      }
    const o = [];
    let i = n,
      j = m;
    while (i || j) {
      const b = B[i][j];
      if (b === 1) o.push([--i, --j]);
      else if (b === 2) o.push([--i, -1]);
      else o.push([-1, --j]);
    }
    return { v: D[n][m], pares: o.reverse() };
  }

  // Una pasada llega en tramos que se pisan: de cada zona se queda el tramo que la oyó más lejos de su borde
  function corrida(tramos) {
    const W = [];
    tramos.forEach((t, k) => {
      if (!t.length) return;
      const a = t[0][1],
        z = t[t.length - 1][1];
      t.forEach(([x, t0, t1, c]) => W.push({ x, n: nor(x), a: t0, z: t1, c, k, bor: Math.min(t0 - a, z - t0) }));
    });
    W.sort((p, q) => p.a - q.a);
    const rango = tramos.map(t => (t.length ? [t[0][1], t[t.length - 1][1]] : [1, 0]));
    return W.filter(
      w => w.n && !rango.some(([a, z], k) => k !== w.k && w.a > a + 0.05 && w.a < z - 0.05 && Math.min(w.a - a, z - w.a) > w.bor),
    );
  }

  // Junta las pasadas en casillas: cada casilla guarda qué palabra oyó cada pasada en ese momento
  function casillas(pas) {
    let C = pas[0].map(w => ({ a: w.a, z: w.z, v: [w] }));
    for (let p = 1; p < pas.length; p++) {
      const W = pas[p],
        N = [];
      const { pares } = alinea(
        C.length,
        W.length,
        (i, j) => {
          const d = Math.abs(C[i].a - W[j].a);
          if (d > 1.3) return -10;
          return Math.max(...C[i].v.map(q => (q ? par(q.n, W[j].n) : 0))) * 1.6 - 0.75 - d * 0.5;
        },
        0.3,
      );
      for (const [i, j] of pares) {
        const c = i >= 0 ? C[i] : { a: W[j].a, z: W[j].z, v: Array(p).fill(null) };
        c.v[p] = j >= 0 ? W[j] : null;
        N.push(c);
      }
      // las sueltas quedan en su sitio por tiempo
      C = N;
      for (let i = 1; i < C.length; i++) if (C[i].a < C[i - 1].a) C[i].a = C[i - 1].a + 0.02;
    }
    return C;
  }
  // al cantar, el modelo se come palabras mucho más de lo que inventa: el silencio pesa poco
  const NADA = 0.3;
  const gana = vs => {
    const s = new Map();
    for (const w of vs) {
      const k = w ? w.n : '';
      s.set(k, (s.get(k) || 0) + (w ? 0.35 + 0.65 * w.c : NADA));
    }
    let m = null,
      tot = 0;
    for (const [k, v] of s) {
      tot += v;
      if (!m || v > m[1]) m = [k, v];
    }
    return { n: m[0], parte: m[1] / tot };
  };

  // Corte en versos: silencios, puntuación, y que el mismo giro se corte siempre igual
  function cortes(P, dic) {
    const n = P.length,
      f = P.map((w, i) => {
        const s = P[i + 1];
        if (!s) return { h: 9, p: 1 };
        const v = w.v.filter(Boolean);
        return {
          h: Math.max(0, s.a - Math.max(w.z, w.a + 0.055 * w.n.length)),
          p: v.filter(q => /[.,;:!?]$/.test(q.x)).length / v.length + (v.some(q => /[.!?]$/.test(q.x)) ? 0.25 : 0),
        };
      }),
      ctx = (i, d) => par(P[i]?.n || '', P[d]?.n || '');
    const g = f.map((q, i) => {
      if (q.h > 1.6 || i > n - 3 || i < 1) return q;
      let h = q.h,
        p = q.p,
        w = 1;
      for (let j = 1; j < n - 2; j++) {
        if (j === i || f[j].h > 1.6) continue;
        const s = (ctx(i - 1, j - 1) + ctx(i, j) + ctx(i + 1, j + 1) + ctx(i + 2, j + 2)) / 4;
        if (s > 0.72) {
          h += Math.min(1, f[j].h);
          p += f[j].p;
          w++;
        }
      }
      return { h: h / w, p: p / w };
    });
    // un verso que ya apareció en otra parte vale más que uno nuevo
    const cono = (i, j) => {
      if (j - i < 3) return 0;
      const n = P.slice(i, j).map(w => w.n);
      let m = 0;
      for (const e of dic)
        if (Math.abs(e.n.length - n.length) < 3) m = Math.max(m, ((simL(e.n, n) - 0.7) / 0.3) * Math.min(1, 0.3 * e.v));
      return 1.5 * m;
    };
    const L = [0];
    for (const w of P) L.push(L[L.length - 1] + w.n.length + 1);
    const D = [0],
      B = [0];
    for (let j = 1; j <= n; j++) {
      D[j] = 1e9;
      for (let i = j - 1; i >= 0 && j - i <= 16; i--) {
        if (i < j - 1 && f[j - 2 - (j - 2 - i)] && f.slice(i, j - 1).some(q => q.h > 1.6)) break;
        const c = L[j] - L[i],
          q = g[j - 1],
          v =
            D[i] +
            ((c - 40) / 17) ** 2 * (c > 40 ? 1.6 : 1) +
            1.1 -
            1.7 * Math.min(1.1, q.h) -
            1.1 * Math.min(1.1, q.p) -
            (dic ? cono(i, j) : 0);
        if (v < D[j]) {
          D[j] = v;
          B[j] = i;
        }
      }
    }
    const o = [];
    for (let j = n; j > 0; j = B[j]) o.unshift([B[j], j]);
    return o;
  }

  const simL = (A, B) => {
    const { pares } = alinea(A.length, B.length, (i, j) => par(A[i], B[j]) * 1.5 - 0.6, 0.3);
    // pesan las letras: que falte «el» importa menos que cambiar «sanidad»
    let s = 0,
      t = 0;
    for (const [i, j] of pares) {
      const a = i >= 0 ? A[i].length : 0,
        b = j >= 0 ? B[j].length : 0,
        m = Math.max(a, b);
      t += m;
      if (a && b) s += (m * Math.max(0, par(A[i], B[j]) - 0.15)) / 0.85;
    }
    return s / (t || 1);
  };

  // Votación de todas las veces que se oyó un mismo verso
  function consenso(H) {
    if (H.length === 1) return H[0].map(w => ({ ...gana([w]), vs: [w] }));
    let mej = null;
    for (const a of H.slice(0, 40)) {
      let s = 0;
      for (const b of H)
        s += simL(
          a.map(w => w.n),
          b.map(w => w.n),
        );
      s += a.reduce((q, w) => q + w.c, 0) / (a.length || 1) / 4;
      if (!mej || s > mej.s) mej = { s, a };
    }
    let ref = mej.a.map(w => ({ n: w.n }));
    for (let it = 0; it < 3; it++) {
      const V = ref.map(() => []),
        I = Array.from({ length: ref.length + 1 }, () => []);
      for (const h of H) {
        const { pares } = alinea(
          ref.length,
          h.length,
          (i, j) => par(ref[i].n, h[j].n) * 1.5 - 0.6 + (ref[i].alt?.has(h[j].n) ? 0.3 : 0),
          0.3,
        );
        let u = 0;
        const ins = new Map();
        for (const [i, j] of pares) {
          if (i >= 0) {
            V[i].push(j >= 0 ? h[j] : null);
            u = i + 1;
          } else ins.set(u, [...(ins.get(u) || []), h[j]]);
        }
        for (const [k, l] of ins) I[k].push(l);
      }
      const N = [];
      for (let i = 0; i <= ref.length; i++) {
        // palabra que falta en la referencia pero que oyó la mayoría
        if (I[i].length > H.length * 0.5) {
          const vs = I[i].map(l => l[0]);
          N.push({ ...gana([...vs, ...Array(H.length - vs.length).fill(null)]), vs });
        }
        if (i < ref.length) {
          const g = gana(V[i]);
          if (g.n) N.push({ ...g, vs: V[i], alt: new Set(V[i].filter(Boolean).map(w => w.n)) });
        }
      }
      ref = N.filter(q => q.n);
    }
    return ref;
  }
  const comun = l => {
    const m = new Map();
    for (const x of l) m.set(x, (m.get(x) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const TRAS_MI =
    /^(y|e|que|me|te|se|no|si|dice|dijo|dicen|diras|es|esta|estas|ven|vino|viene|has|ha|solo|nunca|siempre|tambien|porque|pues|cuando)$/;

  function letra(oido) {
    const pas = oido.map(corrida).filter(p => p.length);
    if (!pas.length) return [];
    pas.sort((a, b) => b.length - a.length);
    const C = casillas(pas);
    // palabra provisional de cada casilla
    const P = C.map(c => {
      const g = gana(c.v);
      const w = c.v.filter(q => q && q.n === g.n).sort((a, b) => b.c - a.c)[0];
      return w && { n: g.n, a: w.a, z: w.z, v: c.v };
    }).filter(Boolean);
    P.sort((a, b) => a.a - b.a);
    const versos = cs =>
      cs.map(([i, j]) => {
        const c = P.slice(i, j);
        return { cs: c, n: c.map(w => w.n), a: c[0].a, z: c[c.length - 1].z };
      });
    let V = versos(cortes(P));
    for (let k = 0; k < 2; k++) {
      const dic = V.map(v => ({ n: v.n, v: V.filter(u => u !== v && simL(u.n, v.n) > 0.72).length })).filter(e => e.v);
      if (dic.length) V = versos(cortes(P, dic));
    }
    // grupos de versos iguales: se van juntando los más parecidos entre sí
    let G = V.map(v => [v]);
    const sm = V.map((u, i) => V.map((v, j) => (j < i ? simL(u.n, v.n) : 0))),
      ix = new Map(V.map((v, i) => [v, i])),
      de = (u, v) => sm[Math.max(ix.get(u), ix.get(v))][Math.min(ix.get(u), ix.get(v))];
    for (;;) {
      let m = null;
      for (let i = 0; i < G.length; i++)
        for (let j = 0; j < i; j++) {
          let q = 0;
          for (const u of G[i]) for (const v of G[j]) q += de(u, v);
          q /= G[i].length * G[j].length;
          if (q > 0.7 && (!m || q > m.q)) m = { q, i, j };
        }
      if (!m) break;
      G[m.j].push(...G[m.i]);
      G.splice(m.i, 1);
    }
    for (const g of G) g.sort((a, b) => a.a - b.a);
    G.sort((a, b) => a[0].a - b[0].a);
    for (const g of G) {
      const np = pas.length,
        H = [];
      for (const v of g)
        for (let p = 0; p < np; p++) {
          const h = v.cs.map(c => c.v[p]).filter(Boolean);
          if (h.length >= Math.max(1, v.cs.length * 0.5)) H.push(h);
        }
      const ref = consenso(H.length ? H : [g[0].cs.flatMap(c => c.v.filter(Boolean).slice(0, 1))]);
      for (const v of g) {
        v.g = G.indexOf(g);
        const { pares } = alinea(
          ref.length,
          v.cs.length,
          (i, j) => Math.max(par(ref[i].n, v.n[j]), ...v.cs[j].v.map(q => (q ? par(ref[i].n, q.n) - 0.05 : 0))) * 1.5 - 0.6,
          0.3,
        );
        v.p = [];
        for (const [i, j] of pares) {
          if (i < 0) continue;
          const r = ref[i],
            c = j >= 0 ? v.cs[j] : null;
          let n = r.n,
            vs = r.vs.filter(q => q && q.n === r.n),
            d = r.parte < 0.42;
          if (c) {
            // aquí se cantó otra cosa: lo oyeron igual varias pasadas y no se parece a lo de las demás veces
            const q = c.v.filter(Boolean),
              k = q.filter(w => w.n === v.n[j]);
            if (
              v.n[j] !== r.n &&
              k.length >= 2 &&
              k.length === q.length &&
              v.n[j].length > 3 &&
              par(v.n[j], r.n) < 0.45 &&
              Math.min(...k.map(w => w.c)) > 0.75
            ) {
              n = v.n[j];
              vs = k;
              d = false;
            }
          }
          const x = comun(vs.map(w => w.x.replace(/[^\p{L}\d'’-]+$/u, '').replace(/^[^\p{L}\d]+/u, ''))) || n,
            sg = vs.filter(w => /[?!]$/.test(w.x)),
            pt =
              sg.length > vs.length / 2
                ? sg[0].x.slice(-1)
                : vs.filter(w => /[.,;:]$/.test(w.x)).length >= vs.length * 0.4
                  ? ','
                  : '';
          v.p.push({ n, x, pt, d, t: c ? c.a : null, z: c ? c.z : null });
        }
        // lo que las demás veces se canta al empezar o al terminar, y aquí nadie oyó, no se agrega
        while (v.p.length && v.p[0].t == null) v.p.shift();
        while (v.p.length && v.p[v.p.length - 1].t == null) v.p.pop();
        // tiempos que faltan, entre vecinas
        v.p.forEach((w, i) => {
          if (w.t != null) return;
          const a = v.p[i - 1]?.t ?? v.a - 0.3;
          let k = i;
          while (v.p[k] && v.p[k].t == null) k++;
          const z = v.p[k]?.t ?? v.z + 0.3;
          w.t = a + (z - a) / (k - i + 1);
          w.z = w.t + 0.1;
        });
        v.p.forEach((w, i) => i && w.t <= v.p[i - 1].t && (w.t = v.p[i - 1].t + 0.04));
      }
      // ruido que parece letra: nadie más lo canta y las pasadas no se ponen de acuerdo
      if (g.length === 1) {
        const v = g[0],
          ac = v.cs.map(c => gana(c.v).parte),
          cf = v.cs.map(c => Math.max(...c.v.filter(Boolean).map(w => w.c)));
        const m = l => l.reduce((a, b) => a + b, 0) / l.length;
        const cort = v.n.filter(x => x.length <= 3).length / v.n.length,
          rep = new Set(v.n).size / v.n.length;
        v.fuera = m(cf) * m(ac) < 0.36 || m(cf) < 0.5 || (v.n.length > 4 && cort > 0.6 && rep < 0.62);
      }
    }
    V = V.filter(v => !v.fuera && v.p.length);
    // un sonido suelto que no aparece en ningún verso no es letra
    const voca = new Set(V.filter(v => v.p.length > 2).flatMap(v => v.p.map(w => w.n)));
    if (voca.size)
      V = V.filter(v => v.p.length > 2 || v.p.some(w => voca.has(w.n)) || v.p.reduce((q, w) => q + w.n.length, 0) > 12);
    // un verso cantado pocas veces puede ser un pedazo de otro muy repetido: sus palabras parecidas se corrigen con aquel
    const refs = G.filter(g => g.length > 2 && !g[0].fuera).map(g => g.reduce((a, b) => (b.p.length > a.p.length ? b : a)).p);
    for (const v of V) {
      if (G[v.g].length > 2) continue;
      let m = null;
      for (const q of refs)
        for (let i = 0; i + v.p.length <= q.length; i++) {
          const z = q.slice(i, i + v.p.length),
            e = simL(
              z.map(w => w.n),
              v.p.map(w => w.n),
            );
          if (e > 0.78 && (!m || e > m.e)) m = { e, z };
        }
      if (m)
        v.p.forEach((w, i) => {
          const z = m.z[i];
          if (w.n !== z.n && par(w.n, z.n) >= 0.5) Object.assign(w, { n: z.n, x: z.x, d: z.d });
        });
    }
    for (const v of V) {
      let x = '';
      v.w = [];
      v.d = [];
      v.p.forEach((w, i) => {
        let t = w.x;
        const s = v.p[i + 1];
        if (
          w.n === 'mi' &&
          /^(a|de|para|por|sin|en|contra|hacia|ante|sobre)$/.test(v.p[i - 1]?.n || '') &&
          (!s || w.pt || TRAS_MI.test(s.n))
        )
          t = t.replace(/i/i, 'í');
        if (x) x += ' ';
        else t = t[0].toUpperCase() + t.slice(1);
        v.w.push([x.length, +w.t.toFixed(2), +w.z.toFixed(2)]);
        if (w.d) v.d.push(x.length);
        x += t + (w.pt && (s || /[?!]/.test(w.pt)) ? w.pt : '');
      });
      v.x = x;
    }
    return V.map(v => ({ x: v.x, w: v.w, d: v.d, g: v.g, t: v.w[0][1], f: Math.max(v.z, v.w[v.w.length - 1][1] + 0.3) }));
  }

  // Partes: un bloque de versos que se repite seguido es una sección; la que vuelve igual más veces es el coro
  function secciones(V, compas) {
    const S = [],
      hueco = Math.max(5, 2.2 * compas);
    let i = 0;
    const id = V.map(v => v.g),
      corta = k => k >= V.length || (k && V[k].t - V[k - 1].f > hueco);
    while (i < V.length) {
      let m = null;
      for (let k = 1; k <= 8; k++) {
        let r = 1;
        while (i + (r + 1) * k <= V.length && Array.from({ length: k }, (_, q) => id[i + q] === id[i + r * k + q]).every(Boolean))
          r++;
        if (r > 1 && (!m || r * k > m.r * m.k)) m = { k, r };
      }
      let j = i + (m ? m.k * m.r : 1);
      if (!m)
        while (
          !corta(j) &&
          !Array.from({ length: 6 }, (_, k) => k + 1).some(
            k => j + 2 * k <= V.length && Array.from({ length: k }, (_, q) => id[j + q] === id[j + k + q]).every(Boolean),
          ) &&
          j - i < 8
        )
          j++;
      for (let q = i + 1; q < j; q++)
        if (corta(q) && V[q].t - V[q - 1].f > 2 * hueco) {
          j = q;
          break;
        }
      S.push({ i, j, k: [...new Set(id.slice(i, j))].join() });
      i = j;
    }
    const veces = {};
    S.forEach(s => (veces[s.k] = (veces[s.k] || 0) + 1));
    const coro = Object.entries(veces).sort((a, b) => b[1] - a[1])[0],
      nom = {};
    let e = 0;
    S.forEach((s, q) => {
      if (coro && coro[1] > 1 && s.k === coro[0]) s.n = 'Coro';
      else if (nom[s.k]) s.n = q === S.length - 1 ? 'Final' : nom[s.k];
      else s.n = q === S.length - 1 && S.length > 2 ? 'Final' : (nom[s.k] = `Estrofa ${++e}`);
    });
    return S;
  }

  // Hoja completa: versos con acordes en la sílaba donde cambian, y filas de acordes donde nadie canta
  function hoja(V, det) {
    const t = det.pulsos,
      med = t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) : 0.6,
      comp = det.compas * med,
      ac = det.acordes,
      en = (a, z) => ac.filter(c => c.t >= a - 0.12 && c.t < z - 0.12),
      act = s => ac.filter(c => c.t < s - 0.12).pop(),
      out = [];
    const filas = (a, z, s) => {
      let cs = en(a, z);
      const u = act(a);
      if (u && u.c && (!cs.length || cs[0].t > a + med * 0.8)) cs = [{ ...u, t: a }, ...cs];
      for (let i = 0; i < cs.length; i += 8) {
        const l = { x: i || !s ? '' : s + ': ', c: [], t: +cs[i].t.toFixed(2) };
        for (const c of cs.slice(i, i + 8)) {
          l.c.push({ p: l.x.length, c: c.c, t: +c.t.toFixed(2), ...(c.d && { d: 1 }) });
          l.x += '  ';
        }
        out.push(l);
      }
    };
    if (!V.length) return null;
    const S = secciones(V, comp),
      ini = new Map(S.map(s => [s.i, s]));
    if (V[0].t > comp * 1.5) {
      out.push({ s: 'Intro' });
      filas(0, V[0].t - 0.2);
    }
    // Si un verso trae acordes dudosos y las demás veces suena igual, mandan las demás
    const largoV = v => v.w[v.w.length - 1][1] - v.w[0][1] || 1,
      sec = V.map((v, i) => {
        const sig = V[i + 1]?.t ?? det.dur,
          z = Math.min(sig, v.f + med * 1.5);
        return en(v.t, z);
      }),
      arreglo = V.map((v, i) => {
        if (!sec[i].some(c => c.d)) return null;
        const ig = V.map((u, j) => j).filter(
            j => j !== i && V[j].g === v.g && V[j].w.length === v.w.length && Math.abs(largoV(V[j]) / largoV(v) - 1) < 0.2,
          ),
          n = {};
        for (const j of ig) (n[sec[j].map(c => c.c).join()] ||= []).push(j);
        const m = Object.values(n).sort((a, b) => b.length - a.length)[0];
        if (!m || m.length < 3 || m.length < ig.length * 0.6 || sec[m[0]].map(c => c.c).join() === sec[i].map(c => c.c).join())
          return null;
        // cada cambio se coloca en el pulso que le toca aquí
        const u = V[m[0]],
          pz = s => t.reduce((q, x, k) => (Math.abs(x - s) < Math.abs(t[q] - s) ? k : q), 0),
          a = pz(u.w[u.w.length - 1][1]),
          b = pz(v.w[v.w.length - 1][1]);
        return sec[m[0]].map(c => ({ c: c.c, t: t[pz(c.t) - a + b] ?? c.t }));
      });
    arreglo.forEach((l, i) => {
      if (!l) return;
      const z = Math.max(...sec[i].map(c => c.t), ...l.map(c => c.t)) + 0.05;
      for (let k = ac.length - 1; k >= 0; k--) if (ac[k].t >= V[i].t - 0.12 && ac[k].t <= z) ac.splice(k, 1);
      ac.push(...l);
      ac.sort((p, q) => p.t - q.t);
    });
    V.forEach((v, i) => {
      if (ini.has(i)) out.push({ s: ini.get(i).n });
      const sig = V[i + 1]?.t ?? det.dur,
        cola = sig - v.f,
        fin = cola > comp * 1.4 ? v.f + med * 1.5 : sig,
        c = [];
      const pos = s => {
        let k = 0;
        while (v.w[k + 1] && v.w[k + 1][1] <= s + 0.02) k++;
        const [p, a, z] = v.w[k],
          q = v.w[k + 1],
          lp = (q ? q[0] - 1 : v.x.length) - p,
          du = Math.min((q ? q[1] : 1e9) - a, Math.max(z - a, 0.15 * lp));
        if (q && q[1] - s < 0.2 && s - a > 0.12) return q[0];
        const r = Math.min(1, Math.max(0, (s - a) / du));
        if (r < 0.3 || lp < 4) return p;
        // al comienzo de la sílaba más cercana: consonante (o grupo como «pr», «ch») seguida de vocal
        const y = v.x.slice(p, p + lp).toLowerCase(),
          m = r * (lp - 1),
          sil = [...y.matchAll(/(?:[bcdfgpt][rl]|ch|ll|rr|qu|[^aeiouáéíóúü\s])(?=[aeiouáéíóúü])/g)]
            .map(q => q.index)
            .filter(q => q > 0);
        return (
          p + (sil.length ? sil.reduce((q, z) => (Math.abs(z - m) < Math.abs(q - m) ? z : q)) : Math.min(lp - 1, Math.round(m)))
        );
      };
      let cs = en(v.t, fin);
      const u = act(v.t);
      if (u && u.c && (!cs.length || cs[0].t > v.t + 0.35)) cs = [{ ...u, t: v.t }, ...cs];
      let ult = -2;
      const fuera = [];
      for (const q of cs) {
        let p = q.t > v.f + med * 0.8 ? v.x.length + 1 + 3 * fuera.push(1) - 3 : pos(q.t);
        if (p <= ult) p = ult + 2;
        c.push({ p, c: q.c, t: +Math.max(q.t, v.t).toFixed(2), ...(q.d && { d: 1 }) });
        ult = p;
      }
      out.push({ x: v.x, c, t: v.t, f: +v.f.toFixed(2), w: v.w.map(q => [q[0], q[1]]), ...(v.d.length && { dl: v.d }) });
      if (fin < sig) {
        const largo = sig - fin > comp * 3.2;
        if (largo) out.push({ s: i === V.length - 1 && S[S.length - 1].n !== 'Final' ? 'Final' : 'Instrumental' });
        if (largo || en(fin, sig).length) filas(fin, sig - 0.2);
        if (largo && !ini.has(i + 1) && V[i + 1]) out.push({ s: S.find(s => i + 1 > s.i && i + 1 < s.j)?.n || 'Estrofa' });
      }
    });
    return out;
  }
  return { letra, hoja, secciones, nor, par };
})();
if (typeof module !== 'undefined') module.exports = Arma;
