// Motor de audio. Corre en un Worker: detecta pulso, acordes y tono, y cambia el tono de la pista.
if (typeof importScripts === 'function') importScripts('musica.js');
const MU = typeof M !== 'undefined' ? M : require('./musica.js');
const SR = 11025;

function crearFFT(n) {
  const cos = new Float64Array(n / 2),
    sen = new Float64Array(n / 2),
    rev = new Uint32Array(n),
    bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sen[i] = Math.sin((2 * Math.PI * i) / n);
  }
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const re = new Float64Array(n),
    im = new Float64Array(n),
    mag = new Float32Array(n / 2),
    win = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  return (x, ini) => {
    for (let i = 0; i < n; i++) {
      re[rev[i]] = (x[ini + i] || 0) * win[i];
      im[i] = 0;
    }
    for (let t = 2; t <= n; t *= 2) {
      const h = t / 2,
        p = n / t;
      for (let i = 0; i < n; i += t)
        for (let j = 0; j < h; j++) {
          const a = i + j,
            b = a + h,
            c = cos[j * p],
            s = sen[j * p],
            tr = re[b] * c + im[b] * s,
            ti = im[b] * c - re[b] * s;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
    }
    for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
    return mag;
  };
}

function pulsos(x) {
  const N = 1024,
    H = 256,
    fps = SR / H,
    fft = crearFFT(N),
    nf = Math.max(1, Math.floor(x.length / H)),
    flujo = new Float32Array(nf),
    B = 40;
  let ant = new Float32Array(B);
  const lim = Array.from({ length: B + 1 }, (_, i) => Math.round(3 * Math.pow(500 / 3, i / B)));
  for (let f = 0; f < nf; f++) {
    const m = fft(x, f * H - N / 2),
      act = new Float32Array(B);
    for (let b = 0; b < B; b++) {
      let s = 0;
      const z = Math.max(lim[b + 1], lim[b] + 1);
      for (let i = lim[b]; i < z; i++) s += m[i];
      act[b] = Math.log1p((10 * s) / (z - lim[b]));
      if (f) flujo[f] += Math.max(0, act[b] - ant[b]);
    }
    ant = act;
  }
  const w = Math.round(fps / 2),
    o = new Float32Array(nf);
  let ac = 0;
  const cum = new Float64Array(nf + 1);
  for (let i = 0; i < nf; i++) cum[i + 1] = ac += flujo[i];
  let var_ = 0;
  for (let i = 0; i < nf; i++) {
    const a = Math.max(0, i - w),
      b = Math.min(nf, i + w);
    o[i] = Math.max(0, flujo[i] - (cum[b] - cum[a]) / (b - a));
    var_ += o[i] ** 2;
  }
  const sd = Math.sqrt(var_ / nf) || 1;
  for (let i = 0; i < nf; i++) o[i] /= sd;
  const auto = L => {
    let s = 0;
    const e = Math.floor(L),
      fr = L - e;
    for (let i = e + 1; i < nf; i++) s += o[i] * (o[i - e] * (1 - fr) + o[i - e - 1] * fr);
    return s / nf;
  };
  let mejor = { p: -1, bpm: 90 };
  for (let bpm = 50; bpm <= 190; bpm += 0.5) {
    const L = (60 * fps) / bpm;
    const p = (auto(L) + 0.5 * auto(2 * L) + 0.25 * auto(4 * L)) * Math.exp(-0.5 * (Math.log2(bpm / 98) / 0.75) ** 2);
    if (p > mejor.p) mejor = { p, bpm };
  }
  const per = (60 * fps) / mejor.bpm,
    D = new Float32Array(nf),
    P = new Int32Array(nf).fill(-1);
  const su = new Float32Array(nf);
  for (let i = 0; i < nf; i++) su[i] = o[i] + 0.5 * ((o[i - 1] || 0) + (o[i + 1] || 0));
  for (let i = 0; i < nf; i++) {
    let m = 0,
      q = -1;
    for (let j = Math.max(0, Math.round(i - 2 * per)); j <= i - per / 2; j++) {
      const v = D[j] - 90 * Math.log((i - j) / per) ** 2;
      if (v > m) {
        m = v;
        q = j;
      }
    }
    D[i] = su[i] + m;
    P[i] = q;
  }
  let i = nf - 1;
  for (let j = Math.max(0, Math.round(nf - 1.5 * per)); j < nf; j++) if (D[j] > D[i]) i = j;
  const r = [];
  while (i >= 0) {
    r.push(i / fps);
    i = P[i];
  }
  r.reverse();
  while (r.length && r[0] > (per / fps) * 0.8) r.unshift(r[0] - per / fps);
  const ds = r
      .slice(1)
      .map((t, k) => t - r[k])
      .sort((a, b) => a - b),
    med = ds[ds.length >> 1] || 0.6;
  return { t: r, bpm: Math.round(60 / med) };
}

const CORTE = 45,
  P0 = 33,
  NP = 64; // La1 a Do7
function croma(x, ts, avisa) {
  // Dos ventanas: la larga distingue los graves; la corta no mezcla un pulso con el siguiente
  const N = 8192,
    H = 512,
    fft = crearFFT(N),
    NC = 4096,
    corta = crearFFT(NC),
    nf = Math.ceil(x.length / H),
    hz = SR / N,
    mags = [],
    cort = [];
  let sx = 0,
    sy = 0;
  for (let f = 0; f < nf; f++) {
    cort.push(Float32Array.from(corta(x, f * H - NC / 2).subarray(0, 850)));
    const m = f % 2 ? null : fft(x, f * H - N / 2);
    mags.push(m ? Float32Array.from(m.subarray(0, 420)) : mags[f - 1]);
    if (f % 6 === 0)
      for (let i = 150; i < 1200; i++)
        if (m[i] > m[i - 1] && m[i] > m[i + 1] && m[i] > 1) {
          const a = m[i - 1],
            b = m[i],
            c = m[i + 1],
            d = (0.5 * (a - c)) / (a - 2 * b + c),
            s = 12 * Math.log2(((i + d) * hz) / 440),
            g = 2 * Math.PI * s;
          sx += Math.sqrt(b) * Math.cos(g);
          sy += Math.sqrt(b) * Math.sin(g);
        }
    if (f % 200 === 0) avisa(0.25 + (0.5 * f) / nf);
  }
  const des = Math.atan2(sy, sx) / (2 * Math.PI);
  const cent = Array.from({ length: NP }, (_, p) => (440 * 2 ** ((P0 + p - 69 + des) / 12)) / hz);
  const nota = (m, c, g) => {
    const a = Math.max(1, c * 0.5 * 0.0577),
      i0 = Math.ceil(c - a),
      i1 = Math.floor(c + a);
    let v = 0,
      w = 0;
    for (let i = Math.min(i0, Math.round(c)); i <= Math.max(i1, Math.round(c)); i++) {
      const k = 1 - Math.abs(i - c) / (a + 1);
      v += k * m[i];
      w += k;
    }
    return Math.sqrt((g * v) / w);
  };
  const semi = mags.map((m, f) => {
    const s = new Float32Array(NP);
    for (let p = 0; p < NP; p++) {
      const k = Math.min(1, Math.max(0, (P0 + p - CORTE) / 6)); // de grave a agudo pasa de una ventana a la otra
      s[p] = (k < 1 ? (1 - k) * nota(m, cent[p], 1) : 0) + (k > 0 ? k * nota(cort[f], cent[p] / 2, 2) : 0);
    }
    return s;
  });
  // perfil armónico de cada nota
  const arm = [0, 12, 19, 24, 28, 31, 34, 36],
    E = Array.from({ length: NP }, (_, n) => {
      const e = [];
      arm.forEach((h, k) => {
        if (n + h < NP) e.push([n + h, 0.75 ** k]);
      });
      return e;
    });
  const out = [];
  for (let b = 0; b < ts.length; b++) {
    const t0 = ts[b],
      t1 = ts[b + 1] ?? t0 + (ts[b] - (ts[b - 1] ?? t0 - 0.6)),
      f0 = Math.round(((t0 + 0.06) * SR) / H),
      f1 = Math.max(f0 + 1, Math.round(((t1 - 0.02) * SR) / H)),
      s = new Float32Array(NP);
    for (let f = f0; f < f1; f++) if (semi[f]) for (let p = 0; p < NP; p++) s[p] += semi[f][p] / (f1 - f0);
    const y = new Float32Array(NP);
    let en = 0;
    for (let p = 0; p < NP; p++) {
      let m = 0,
        q = 0,
        n = 0;
      for (let i = Math.max(0, p - 9); i <= Math.min(NP - 1, p + 9); i++) {
        m += s[i];
        q += s[i] ** 2;
        n++;
      }
      m /= n;
      const sd = Math.sqrt(Math.max(1e-9, q / n - m * m));
      y[p] = Math.max(0, (s[p] - m) / sd) * Math.sqrt(sd);
      en += s[p];
    }
    let a = Float32Array.from(y, v => v + 1e-3);
    for (let it = 0; it < 25; it++) {
      const r = new Float32Array(NP);
      for (let n = 0; n < NP; n++) for (const [i, w] of E[n]) r[i] += a[n] * w;
      for (let n = 0; n < NP; n++) {
        let u = 0,
          d = 1e-6;
        for (const [i, w] of E[n]) {
          u += w * y[i];
          d += w * r[i];
        }
        a[n] *= u / d;
      }
    }
    const ag = new Float32Array(12),
      gr = new Float32Array(12);
    for (let p = 0; p < NP; p++) {
      const m = P0 + p,
        c = m % 12;
      ag[c] += a[p] * Math.min(1, Math.max(0, (m - 44) / 10)) * Math.min(1, Math.max(0, (88 - m) / 14));
      gr[c] += a[p] * Math.min(1, Math.max(0, (56 - m) / 8));
    }
    out.push({ ag, gr, en });
  }
  return { out, cents: Math.round(des * 100) };
}

const VOC = [
  ['', 0],
  ['m', 0],
  ['7', 0.05],
  ['m7', 0.05],
  ['maj7', 0.06],
  ['sus4', 0.07],
  ['dim', 0.09],
];
const EST = [];
for (let r = 0; r < 12; r++) for (const [q, pen] of VOC) EST.push({ r, q, pen, tonos: MU.TIPOS[q].map(x => (x + r) % 12) });
function emisiones(cr, tono) {
  const K = EST.length,
    med = cr.map(c => c.en).sort((a, b) => a - b)[cr.length >> 1];
  return cr.map(({ ag, gr, en }) => {
    let q = 0,
      g = 0;
    for (let i = 0; i < 12; i++) {
      q += ag[i] ** 2;
      g = Math.max(g, gr[i]);
    }
    q = Math.sqrt(q) || 1;
    g = g || 1;
    const v = new Float32Array(K + 1);
    EST.forEach((e, k) => {
      let s = 0;
      for (const t of e.tonos) s += ag[t];
      s /= q * Math.sqrt(e.tonos.length);
      let b = (0.22 * gr[e.r]) / g;
      b += (0.06 * gr[(e.r + 7) % 12]) / g;
      if (tono) {
        const d = MU.mod(e.r - tono.r),
          m = MU.simple(e).q;
        const ok = tono.m
          ? { 0: 'm', 3: '', 5: 'm', 7: 'm', 8: '', 10: '', 2: 'dim' }
          : { 0: '', 2: 'm', 4: 'm', 5: '', 7: '', 9: 'm', 11: 'dim' };
        b += ok[d] === m ? 0.06 : tono.m && d === 7 && m === '' ? 0.05 : 0;
      }
      v[k] = s + b - e.pen;
    });
    v[K] = en < med * 0.12 ? 2 : 0.2;
    return v;
  });
}
// Las partes que se repiten se escuchan juntas: lo que en una pasada tapa la voz, en otra se oye.
function repeticiones(cr, em) {
  const n = cr.length,
    V = cr.map(({ ag, gr }) => {
      const v = new Float32Array(24);
      let a = 1e-6,
        b = 1e-6;
      for (let i = 0; i < 12; i++) {
        a += ag[i] ** 2;
        b += gr[i] ** 2;
      }
      for (let i = 0; i < 12; i++) {
        v[i] = (0.8 * ag[i]) / Math.sqrt(a);
        v[12 + i] = (0.6 * gr[i]) / Math.sqrt(b);
      }
      return v;
    }),
    W = 10,
    S = Array.from({ length: n }, () => new Float32Array(n));
  for (let d = 8; d < n; d++) {
    const q = new Float32Array(n - d);
    for (let i = 0; i + d < n; i++) for (let k = 0; k < 24; k++) q[i] += V[i][k] * V[i + d][k];
    let ac = 0;
    const c = new Float64Array(n - d + 1);
    q.forEach((x, i) => (c[i + 1] = ac += x));
    for (let i = 0; i + d < n; i++) {
      const a = Math.max(0, i - W),
        b = Math.min(n - d, i + W + 1);
      // tramo centrado, que empieza aquí o que termina aquí: así no se cuela la parte vecina
      const z = Math.max(
        (c[b] - c[a]) / (b - a),
        i + W < n - d ? (c[i + W] - c[i]) / W - 0.01 : 0,
        i >= W ? (c[i + 1] - c[i + 1 - W]) / W - 0.01 : 0,
      );
      S[i][i + d] = S[i + d][i] = z;
    }
  }
  const K = em[0]?.length || 0;
  return em.map((e, i) => {
    const l = [];
    for (let j = 0; j < n; j++) {
      const v = S[i][j];
      if (v > UMB && v >= (S[i][j - 1] || 0) && v >= (S[i][j + 1] || 0)) l.push([v, j]);
    }
    l.sort((a, b) => b[0] - a[0]);
    const u = l.slice(0, 7),
      o = e.slice();
    let w = 1;
    for (const [v, j] of u) {
      const p = Math.min(1, (v - UMB) / 0.06);
      w += p;
      for (let k = 0; k < K; k++) o[k] += p * em[j][k];
    }
    const g = Math.min(GAN, w ** 0.5) / w;
    for (let k = 0; k < K; k++) o[k] *= g;
    return o;
  });
}
const UMB = 0.84,
  GAN = 1.8,
  PEN = 0.8; // cuánto cuesta cambiar de acorde
// Con compás, cada estado es acorde + pulso: el compás puede cortarse en un pasaje, pero le cuesta.
function viterbi(cr, tono, compas) {
  const n = cr.length,
    K = EST.length;
  if (!n) return [];
  let em = emisiones(cr, tono);
  if (compas) em = repeticiones(cr, em);
  const C = compas || 1,
    cuesta = q => PEN * (!compas ? 0.42 : q === 0 ? 0.2 : C === 4 && q === 2 ? 0.36 : 0.52),
    CORTA = 1,
    A = K + 1;
  let D = new Float32Array(A * C);
  for (let q = 0; q < C; q++) for (let k = 0; k <= K; k++) D[q * A + k] = em[0][k];
  const back = [];
  for (let i = 1; i < n; i++) {
    const m = [];
    for (let q = 0; q < C; q++) {
      let b = q * A;
      for (let k = 1; k <= K; k++) if (D[q * A + k] > D[b]) b = q * A + k;
      m.push(b);
    }
    const N = new Float32Array(A * C),
      B = new Int16Array(A * C);
    for (let q = 0; q < C; q++) {
      const pre = (q + C - 1) % C;
      let mej = D[m[pre]] - cuesta(q),
        de = m[pre];
      // compás cortado: se llega al 1 desde otro pulso, y siempre con cambio de acorde
      if (C > 1 && q === 0)
        for (let r = 0; r < C; r++)
          if (r !== pre && D[m[r]] - cuesta(0) - CORTA > mej) {
            mej = D[m[r]] - cuesta(0) - CORTA;
            de = m[r];
          }
      for (let k = 0; k <= K; k++) {
        const s = pre * A + k,
          t = q * A + k;
        if (D[s] >= mej) {
          N[t] = D[s];
          B[t] = s;
        } else {
          N[t] = mej;
          B[t] = de;
        }
        N[t] += em[i][k];
      }
    }
    D = N;
    back.push(B);
  }
  let k = 0;
  for (let j = 1; j < D.length; j++) if (D[j] > D[k]) k = j;
  const cam = [k];
  for (let i = back.length - 1; i >= 0; i--) cam.push((k = back[i][k]));
  cam.reverse();
  const pul = cam.map(x => Math.floor(x / A));
  cam.forEach((x, i) => (cam[i] = x % A));
  // tramos con su margen frente a la mejor alternativa de otra fundamental
  const tr = [];
  cam.forEach((s, i) => {
    const u = tr[tr.length - 1];
    if (u && u.s === s) u.n++;
    else tr.push({ s, i, n: 1 });
  });
  for (const u of tr) {
    if (u.s === K) continue;
    const sum = new Float32Array(K);
    for (let i = u.i; i < u.i + u.n; i++) for (let j = 0; j < K; j++) sum[j] += em[i][j] / u.n;
    const e = EST[u.s],
      base = MU.simple(e).q;
    let alt = 0;
    EST.forEach((f, j) => {
      if (f.r !== e.r || MU.simple(f).q !== base) alt = Math.max(alt, sum[j]);
    });
    u.margen = sum[u.s] - alt;
  }
  const res = tr.map(u => ({ ...u, a: u.s === K ? null : { r: EST[u.s].r, q: EST[u.s].q, b: null } }));
  res.pul = pul;
  return res;
}

// Encaja una hoja ya escrita sobre el audio: devuelve cuándo suena cada línea y cada acorde, con repeticiones.
// Es un recorrido de izquierda a derecha por los acordes de la hoja; saltar o repetir líneas cuesta.
// Palabras oídas en la voz -> cuánto apoya cada pulso a cada línea de la hoja. Distingue estrofas con los mismos acordes.
const normal = s =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 1);
function cerca(a, b) {
  if (a === b) return 1;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return 0;
  let f = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const g = [i];
    for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    f = g;
  }
  return f[b.length] <= Math.floor(Math.max(a.length, b.length) / 4) ? 0.7 : 0;
}
function apoyo(ts, ls, pal, ancho = 2.5) {
  const voc = ls.map(l => (l.x && !MU.soloAcordes(l) ? [...new Set(normal(l.x))] : null)),
    textos = [...new Map(voc.filter(Boolean).map(v => [v.join(' '), v])).values()],
    oido = pal.flatMap(p => normal(p.text).map(w => ({ w, t: p.timestamp[0] }))),
    memo = {};
  for (const { w } of oido) {
    if (memo[w]) continue;
    const q = voc.map(v => (v ? Math.max(0, ...v.map(z => cerca(w, z))) : 0)),
      n = textos.filter(v => v.some(z => cerca(w, z))).length;
    memo[w] = q.map(v => (n ? v / n : 0)); // una palabra que está en todas las líneas casi no decide
  }
  return ts.map(t => {
    const v = oido.filter(o => Math.abs(o.t - t - 0.3) < ancho),
      hay = v.length > 1;
    return voc.map((q, i) => {
      if (!q) return hay ? -0.12 : 0.06;
      if (!v.length) return -0.1;
      return 0.9 * Math.min(1, v.reduce((s, o) => s + memo[o.w][i] * (1 - Math.abs(o.t - t - 0.3) / (ancho * 1.4)), 0) / 1.6);
    });
  });
}
function alinear(x, ls, avisa = () => {}, pal = null, ancho) {
  avisa(0.05);
  const p = pulsos(x);
  avisa(0.2);
  const { out: cr } = croma(x, p.t, avisa),
    n = cr.length,
    em = emisiones(cr);
  const voz = pal && pal.length > 8 ? apoyo(p.t, ls, pal, ancho) : null;
  const orden = MU.recorrido(ls),
    cad = [],
    ini = [];
  orden.forEach((i, v) => {
    ini[v] = cad.length;
    ls[i].c.forEach((c, j) => {
      const a = MU.leer(c.c);
      if (a) cad.push({ i, j, v, a: MU.simple(a) });
    });
  });
  const N = cad.length;
  if (!N) throw new Error('sin acordes');
  const primero = cad.map((c, k) => !k || cad[k - 1].v !== c.v),
    final = cad.map((c, k) => k === N - 1 || cad[k + 1].v !== c.v);
  const idx = (a, d) => EST.findIndex(e => e.r === MU.mod(a.r + d) && e.q === a.q);
  const corre = (d, atras) => {
    const e = cad.map(c => idx(c.a, d)),
      SAL = 3.2,
      B = [];
    let D = new Float32Array(N).fill(-1e9);
    for (let k = 0; k < N; k++) if (primero[k]) D[k] = em[0][e[k]] - (k ? SAL : 0) + (voz ? voz[0][cad[k].i] : 0);
    for (let b = 1; b < n; b++) {
      const S = new Float32Array(N),
        P = new Int16Array(N); // salto barato hacia adelante, más caro hacia atrás según cuánto se retrocede
      const ad = new Float32Array(N),
        aq = new Int16Array(N),
        re = new Float32Array(N),
        rq = new Int16Array(N);
      let v = -1e9,
        q0 = 0;
      for (let k = 0; k < N; k++) {
        ad[k] = v;
        aq[k] = q0;
        if (final[k] && D[k] > v) {
          v = D[k];
          q0 = k;
        }
      }
      v = -1e9;
      for (let k = N - 1; k >= 0; k--) {
        v -= 0.02;
        if (final[k] && D[k] > v) {
          v = D[k];
          q0 = k;
        }
        re[k] = v;
        rq[k] = q0;
      }
      for (let k = 0; k < N; k++) {
        let m = D[k],
          q = k;
        const pr = (j, c) => {
          if (D[j] - c > m) {
            m = D[j] - c;
            q = j;
          }
        };
        if (k) pr(k - 1, 0);
        if (k > 1) pr(k - 2, 0.9);
        if (k + 1 < N && cad[k + 1].v === cad[k].v) pr(k + 1, 1.1);
        if (primero[k]) {
          if (ad[k] - 2.6 > m) {
            m = ad[k] - 2.6;
            q = aq[k];
          }
          if (re[k] - SAL > m) {
            m = re[k] - SAL;
            q = rq[k];
          }
        }
        S[k] = m + em[b][e[k]] + (voz ? voz[b][cad[k].i] : 0);
        P[k] = q;
      }
      D = S;
      if (atras) B.push(P);
    }
    let k = 0;
    for (let j = 1; j < N; j++) if (D[j] - (final[j] ? 0 : 1) > D[k] - (final[k] ? 0 : 1)) k = j;
    if (!atras) return D[k];
    const cam = [k];
    for (let i = B.length - 1; i >= 0; i--) cam.push((k = B[i][k]));
    return cam.reverse();
  };
  let d = 0,
    mj = -Infinity;
  for (let s = 0; s < 12; s++) {
    const v = corre(s);
    if (v > mj) {
      mj = v;
      d = s;
    }
    avisa(0.8 + s / 80);
  }
  const cam = corre(d, true),
    rec = [],
    ac = [];
  cam.forEach((k, b) => {
    const c = cad[k],
      ant = b ? cad[cam[b - 1]] : null,
      salto = b && k !== cam[b - 1],
      t = +Math.max(0, p.t[b]).toFixed(2);
    if (!ant || ant.v !== c.v || (salto && k < cam[b - 1] && primero[k] && final[cam[b - 1]])) rec.push({ i: c.i, t });
    if (!b || salto) ac.push({ i: c.i, j: c.j, t });
  });
  // cuánto coincide la hoja con lo que suena, frente al mejor acorde posible en cada pulso
  let ig = 0;
  cam.forEach((k, b) => {
    let m = 0;
    for (let j = 1; j < EST.length; j++) if (em[b][j] > em[b][m]) m = j;
    const e = EST[m];
    if (e.r === MU.mod(cad[k].a.r + d) && MU.simple(e).q === cad[k].a.q) ig++;
  });
  avisa(1);
  return { rec, ac, semis: d > 6 ? d - 12 : d, igual: +(ig / n).toFixed(2), dur: +(x.length / SR).toFixed(2), bpm: p.bpm };
}

function analizar(x, avisa = () => {}) {
  avisa(0.05);
  const p = pulsos(x);
  avisa(0.25);
  const { out: cr, cents } = croma(x, p.t, avisa);
  avisa(0.8);
  let tr = viterbi(cr);
  const pesos = t => t.filter(u => u.a).map(u => ({ a: u.a, w: u.n }));
  let tono = MU.tono(pesos(tr));
  let mejor = { p: -1, compas: 4, fase: 0 };
  for (const compas of [4, 3])
    for (let f = 0; f < compas; f++) {
      let s = 0,
        tot = 0;
      for (const u of tr)
        if (u.i) {
          tot++;
          if (u.i % compas === f) s++;
        }
      const v = (tot ? s / tot : 0) - (compas === 3 ? 0.12 : 0) - 1 / compas;
      if (v > mejor.p) mejor = { p: v, compas, fase: f };
    }
  tr = viterbi(cr, tono, mejor.compas);
  tono = MU.tono(pesos(tr)) || { r: 0, m: false };
  const bem = MU.usaBem(tono);
  avisa(1);
  return {
    dur: +(x.length / SR).toFixed(2),
    bpm: p.bpm,
    compas: mejor.compas,
    fase: mejor.fase,
    unos: tr.pul.flatMap((q, i) => (q ? [] : i)),
    pulsos: p.t.map(t => +Math.max(0, t).toFixed(2)),
    cents,
    tono: MU.nombreTono(tono),
    acordes: tr
      .filter(u => u.a)
      .filter((u, i, l) => !i || l[i - 1].s !== u.s)
      .map(u => ({ t: +Math.max(0, p.t[u.i]).toFixed(2), c: MU.escribir(u.a, bem), ...(u.margen < 0.07 && { d: 1 }) })),
  };
}

// Cambia el tono sin cambiar la duración: estira con WSOLA y vuelve a muestrear
function cambiarTono(chs, sr, semis, avisa = () => {}) {
  const r = 2 ** (semis / 12),
    n = chs[0].length,
    W = Math.round(sr * 0.06) & ~1,
    H = W / 2,
    S = Math.round(sr * 0.012),
    largo = Math.floor(n * r);
  const win = Float32Array.from({ length: W }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W)),
    mid = new Float32Array(n);
  for (const c of chs) for (let i = 0; i < n; i++) mid[i] += c[i];
  const est = chs.map(() => new Float32Array(largo + W));
  let prev = 0;
  for (let o = 0, k = 0; o < largo; o += H, k++) {
    const ideal = Math.round(o / r);
    let pos = ideal;
    if (k) {
      const ref = prev + H;
      let mj = -Infinity;
      const cor = (d, paso) => {
        let s = 0,
          e = 1e-6;
        for (let i = 0; i < H; i += paso) {
          const b = mid[ideal + d + i] || 0;
          s += (mid[ref + i] || 0) * b;
          e += b * b;
        }
        return s / Math.sqrt(e);
      };
      let bd = 0;
      for (let d = -S; d <= S; d += 6) {
        const v = cor(d, 8);
        if (v > mj) {
          mj = v;
          bd = d;
        }
      }
      mj = -Infinity;
      let fd = bd;
      for (let d = bd - 5; d <= bd + 5; d++) {
        const v = cor(d, 4);
        if (v > mj) {
          mj = v;
          fd = d;
        }
      }
      pos = ideal + fd;
    }
    chs.forEach((c, j) => {
      const e = est[j];
      for (let i = 0; i < W; i++) e[o + i] += (c[pos + i] || 0) * win[i];
    });
    prev = pos;
    if (k % 400 === 0) avisa(o / largo);
  }
  return est.map(e => {
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const q = i * r,
        a = q | 0,
        f = q - a;
      y[i] = e[a] * (1 - f) + (e[a + 1] || 0) * f;
    }
    return y;
  });
}
function wav(chs, sr) {
  const n = chs[0].length,
    c = chs.length,
    b = new ArrayBuffer(44 + n * c * 2),
    v = new DataView(b),
    s = (o, t) => [...t].forEach((x, i) => v.setUint8(o + i, x.charCodeAt(0)));
  s(0, 'RIFF');
  v.setUint32(4, 36 + n * c * 2, true);
  s(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, c, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * c * 2, true);
  v.setUint16(32, c * 2, true);
  v.setUint16(34, 16, true);
  s(36, 'data');
  v.setUint32(40, n * c * 2, true);
  const o = new Int16Array(b, 44);
  for (let i = 0; i < n; i++) for (let j = 0; j < c; j++) o[i * c + j] = Math.max(-1, Math.min(1, chs[j][i])) * 32767;
  return b;
}
if (typeof importScripts === 'function')
  onmessage = e => {
    const { id, op, x, chs, sr, semis } = e.data,
      avisa = p => postMessage({ id, p });
    try {
      if (op === 'analizar') postMessage({ id, ok: analizar(x, avisa) });
      else if (op === 'alinear') postMessage({ id, ok: alinear(x, e.data.ls, avisa, e.data.pal) });
      else {
        const b = wav(cambiarTono(chs, sr, semis, avisa), sr);
        postMessage({ id, ok: b }, [b]);
      }
    } catch (err) {
      postMessage({ id, error: String(err.message || err) });
    }
  };
else if (typeof module !== 'undefined') module.exports = { analizar, alinear, cambiarTono, wav, SR };
