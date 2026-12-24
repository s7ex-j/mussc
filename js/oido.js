// Escucha la canción en este equipo: separa la voz del acompañamiento y saca la letra con el tiempo de cada palabra.
// Modelos: Spleeter 2 pistas (Deezer, MIT) y Parakeet TDT 0.6B v3 (NVIDIA, CC BY 4.0), ambos en ONNX.

function fft(n) {
  const cos = new Float32Array(n / 2),
    sen = new Float32Array(n / 2),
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
  // transforma en el sitio; dos señales reales caben en una compleja
  return (re, im) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i];
        re[i] = re[j];
        re[j] = t;
        t = im[i];
        im[i] = im[j];
        im[j] = t;
      }
    }
    for (let t = 2; t <= n; t *= 2) {
      const h = t / 2,
        p = n / t;
      for (let i = 0; i < n; i += t)
        for (let j = 0, k = 0; j < h; j++, k += p) {
          const a = i + j,
            b = a + h,
            c = cos[k],
            s = sen[k],
            tr = re[b] * c + im[b] * s,
            ti = im[b] * c - re[b] * s;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
    }
  };
}
const argmax = (v, a, b) => {
  let m = a;
  for (let i = a + 1; i < b; i++) if (v[i] > v[m]) m = i;
  return m;
};

// ---- separación de voz. Entra estéreo a 44,1 kHz; salen dos pistas mono a 44,1 kHz
export async function separar(ort, ses, [L, R], avisa = () => {}) {
  const N = 4096,
    H = 1024,
    F = 1024,
    TR = 512,
    f = fft(N),
    win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)),
    n = L.length,
    nf = Math.ceil((n + N) / H),
    voz = new Float32Array(n),
    aco = new Float32Array(n),
    re = new Float32Array(N),
    im = new Float32Array(N),
    pone = (y, z, ini) => {
      // inversa por conjugado, con suma de solapes (la ventana al cuadrado suma 1,5)
      for (let i = 0; i < N; i++) im[i] = -im[i];
      f(re, im);
      for (let i = 0; i < N; i++) {
        const j = ini + i;
        if (j < 0 || j >= n) continue;
        const g = win[i] / (N * 1.5);
        y[j] += re[i] * g;
        z[j] -= im[i] * g;
      }
    };
  for (let b = 0; b < nf; b += TR) {
    const esp = [],
      x = new Float32Array(2 * TR * F);
    for (let k = 0; k < TR; k++) {
      const ini = (b + k) * H - N + H;
      if (b + k >= nf) {
        esp.push(null);
        continue;
      }
      for (let i = 0; i < N; i++) {
        re[i] = (L[ini + i] || 0) * win[i];
        im[i] = (R[ini + i] || 0) * win[i];
      }
      f(re, im);
      const mr = new Float32Array(F),
        mi = new Float32Array(F);
      for (let i = 0; i < F; i++) {
        const j = (N - i) & (N - 1),
          lr = (re[i] + re[j]) / 2,
          li = (im[i] - im[j]) / 2,
          rr = (im[i] + im[j]) / 2,
          ri = (re[j] - re[i]) / 2;
        x[k * F + i] = Math.hypot(lr, li);
        x[(TR + k) * F + i] = Math.hypot(rr, ri);
        mr[i] = (lr + rr) / 2;
        mi[i] = (li + ri) / 2;
      }
      esp.push([mr, mi]);
    }
    const t = new ort.Tensor('float32', x, [2, 1, TR, F]),
      v = (await ses.voz.run({ x: t })).y.data,
      a = (await ses.aco.run({ x: t })).y.data;
    for (let k = 0; k < TR; k++) {
      if (!esp[k]) continue;
      const [mr, mi] = esp[k];
      re.fill(0);
      im.fill(0);
      // voz en la parte real y acompañamiento en la imaginaria: una sola inversa para las dos
      for (let i = 0; i < F; i++) {
        const p = k * F + i,
          q = (TR + k) * F + i,
          ev = v[p] ** 2 + v[q] ** 2 + 1e-10,
          ea = a[p] ** 2 + a[q] ** 2 + 1e-10,
          m = ev / (ev + ea),
          vr = mr[i] * m,
          vi = mi[i] * m,
          ar = mr[i] - vr,
          ai = mi[i] - vi;
        re[i] = vr - ai;
        im[i] = vi + ar;
        if (i) {
          re[N - i] = vr + ai;
          im[N - i] = -vi + ar;
        }
      }
      pone(voz, aco, (b + k) * H - N + H);
    }
    avisa(Math.min(1, (b + TR) / nf));
  }
  return { voz, aco };
}

// ---- separación por instrumento (HTDemucs de 6 pistas, Meta, MIT). Entra estéreo a 44,1 kHz; salen pistas mono de 16 bits.
// La transformada va aquí y no dentro del modelo: así pesa 59 MB en vez de 143
export const PISTAS = ['bateria', 'bajo', 'otros', 'voz', 'guitarra', 'piano'];
export async function seis(ort, ses, [L, R], avisa = () => {}) {
  const N = 4096,
    H = 1024,
    F = 2048,
    TR = 336,
    SEG = 343980,
    PASO = Math.round(SEG * 0.9),
    n = L.length,
    f = fft(N),
    win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)),
    re = new Float32Array(N),
    im = new Float32Array(N),
    // relleno en espejo a los dos lados, como en el modelo original
    LP = 1536 + TR * H,
    esp = i => {
      let j = i - 2048;
      j = j < 0 ? -j : j >= LP + 1536 ? 2 * (LP + 1535) - j : j;
      j -= 1536;
      return j < 0 ? -j : j >= SEG ? 2 * (SEG - 1) - j : j;
    },
    sale = PISTAS.map(() => new Int16Array(n)),
    ene = new Float64Array(6);
  let m = 0,
    v = 0;
  for (let i = 0; i < n; i++) m += (L[i] + R[i]) / 2;
  m /= n;
  for (let i = 0; i < n; i++) v += ((L[i] + R[i]) / 2 - m) ** 2;
  const sd = Math.sqrt(v / n) || 1,
    nv = Math.max(1, Math.ceil((n - (SEG - PASO)) / PASO));
  let cola = PISTAS.map(() => new Float32Array(SEG - PASO));
  for (let q = 0; q < nv; q++) {
    const a = q * PASO,
      mix = new Float32Array(2 * SEG),
      cac = new Float32Array(4 * F * TR);
    for (let i = 0; i < SEG && a + i < n; i++) {
      mix[i] = (L[a + i] - m) / sd;
      mix[SEG + i] = (R[a + i] - m) / sd;
    }
    for (let t = 0; t < TR; t++) {
      for (let i = 0; i < N; i++) {
        const j = esp((t + 2) * H + i);
        re[i] = mix[j] * win[i];
        im[i] = mix[SEG + j] * win[i];
      }
      f(re, im);
      for (let k = 0; k < F; k++) {
        const j = (N - k) & (N - 1);
        cac[k * TR + t] = (re[k] + re[j]) / 128;
        cac[(F + k) * TR + t] = (im[k] - im[j]) / 128;
        cac[(2 * F + k) * TR + t] = (im[k] + im[j]) / 128;
        cac[(3 * F + k) * TR + t] = (re[j] - re[k]) / 128;
      }
    }
    const o = await ses.run({
        mix: new ort.Tensor('float32', mix, [1, 2, SEG]),
        cac: new ort.Tensor('float32', cac, [1, 4, F, TR]),
      }),
      S = o.spec.data,
      O = o.wave.data,
      seg = PISTAS.map((_, p) => {
        const y = new Float32Array(SEG);
        for (let i = 0; i < SEG; i++) y[i] = (O[p * 2 * SEG + i] + O[(p * 2 + 1) * SEG + i]) / 2;
        return y;
      });
    // inversa: dos pistas mono por transformada
    for (let p = 0; p < 6; p += 2) {
      const b0 = p * 4 * F * TR,
        b1 = (p + 1) * 4 * F * TR;
      for (let t = 0; t < TR; t++) {
        re[F] = im[F] = 0;
        for (let k = 0; k < F; k++) {
          const c = (b, d) => (S[b + (d * F + k) * TR + t] + S[b + ((d + 2) * F + k) * TR + t]) / 2,
            ar = c(b0, 0),
            ai = k ? c(b0, 1) : 0,
            br = c(b1, 0),
            bi = k ? c(b1, 1) : 0;
          // conjugado para usar la transformada directa como inversa
          re[k] = ar - bi;
          im[k] = -(ai + br);
          if (k) {
            re[N - k] = ar + bi;
            im[N - k] = -(-ai + br);
          }
        }
        f(re, im);
        const d = (t + 2) * H - 3584;
        for (let i = 0; i < N; i++) {
          const j = d + i;
          if (j < 0 || j >= SEG) continue;
          const g = win[i] / (64 * 1.5);
          seg[p][j] += re[i] * g;
          seg[p + 1][j] -= im[i] * g;
        }
      }
    }
    if (q === 0) {
      // si el resultado no se parece a la mezcla, este equipo no calcula bien el modelo
      let d = 0,
        e = 0;
      for (let i = 0; i < SEG; i += 7) {
        const x = (mix[i] + mix[SEG + i]) / 2;
        d += (seg.reduce((s, y) => s + y[i], 0) - x) ** 2;
        e += x * x;
      }
      if (!(d < 0.25 * e) && e > 1) throw new Error('calculo');
    }
    const ult = q === nv - 1,
      T = SEG - PASO;
    for (let p = 0; p < 6; p++) {
      const y = seg[p],
        z = sale[p];
      for (let i = 0; i < (ult ? SEG : PASO) && a + i < n; i++) {
        let x = y[i];
        if (i < T && q) x = (x * (i + 1) + cola[p][i] * (T - i)) / (T + 1);
        x *= sd;
        ene[p] += x * x;
        z[a + i] = Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
      }
      if (!ult) cola[p] = y.slice(PASO);
    }
    avisa((q + 1) / nv);
  }
  // cuánto suena cada una respecto de la mezcla, en decibeles
  return { pistas: sale, db: [...ene].map(e => 10 * Math.log10(e / (sd * sd * n) + 1e-12)) };
}

// ---- pulsos y comienzo de cada compás (Beat This!, CPJKU, MIT). Entra mono a 22,05 kHz; sale qué tan probable es
// un pulso (b) y un «uno» (d) cada 20 ms
// [de, a]: qué parte de la canción hace este trabajador, para repartirla entre varios
export async function pulsos(ort, ses, x, avisa = () => {}, [de, a_] = [0, 1]) {
  const N = 1024,
    H = 441,
    NM = 128,
    n = x.length,
    T = 1 + Math.floor(n / H),
    f = fft(N),
    win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)),
    aMel = h => (h < 1000 ? (h * 3) / 200 : 15 + (Math.log(h / 1000) * 27) / Math.log(6.4)),
    aHz = m => (m < 15 ? (m * 200) / 3 : 1000 * Math.exp((Math.log(6.4) * (m - 15)) / 27)),
    pt = Array.from({ length: NM + 2 }, (_, i) => aHz(aMel(30) + ((aMel(11000) - aMel(30)) * i) / (NM + 1))),
    fil = Array.from({ length: NM }, (_, m) => {
      const o = [];
      for (let k = 0; k <= N / 2; k++) {
        const h = (k * 22050) / N,
          v = Math.min((h - pt[m]) / (pt[m + 1] - pt[m]), (pt[m + 2] - h) / (pt[m + 2] - pt[m + 1]));
        if (v > 0) o.push([k, v / 32]);
      }
      return o;
    }),
    esp = new Float32Array(T * NM),
    re = new Float32Array(N),
    im = new Float32Array(N),
    lee = i => x[i < 0 ? -i : i >= n ? 2 * (n - 1) - i : i] || 0,
    pon = (t, k0, k1) => {
      // dos cuadros por transformada: uno en la parte real y otro en la imaginaria
      for (let m = 0; m < NM; m++) {
        let a = 0,
          b = 0;
        for (const [k, w] of fil[m]) {
          const j = (N - k) & (N - 1);
          a += w * Math.hypot(re[k] + re[j], im[k] - im[j]);
          b += w * Math.hypot(im[k] + im[j], re[j] - re[k]);
        }
        esp[k0 * NM + m] = Math.log1p(500 * a);
        if (k1 < T) esp[k1 * NM + m] = Math.log1p(500 * b);
      }
    };
  const C = 1500,
    B = 6,
    ini = [],
    b = new Float32Array(T).fill(-1000),
    d = new Float32Array(T).fill(-1000);
  for (let a = -B; a < T - B; a += C - 2 * B) ini.push(a);
  if (T > C - 2 * B) ini[ini.length - 1] = T - (C - B);
  const q0 = Math.round(de * ini.length),
    q1 = Math.round(a_ * ini.length);
  if (q1 <= q0) return { b, d };
  for (let t = Math.max(0, ini[q0]) & ~1; t < Math.min(T, ini[q1 - 1] + C); t += 2) {
    for (let i = 0; i < N; i++) {
      re[i] = lee(t * H - 512 + i) * win[i];
      im[i] = lee((t + 1) * H - 512 + i) * win[i];
    }
    f(re, im);
    pon(t, t, t + 1);
  }
  for (let q = q1 - 1; q >= q0; q--) {
    const a = ini[q],
      z = Math.min(T + B, a + C),
      m = new Float32Array((z - a) * NM);
    m.set(esp.subarray(Math.max(0, a) * NM, Math.min(T, z) * NM), Math.max(0, -a) * NM);
    const o = await ses.run({ mel: new ort.Tensor('float32', m, [1, z - a, NM]) });
    for (const [y, v] of [
      [b, o.beat.data],
      [d, o.downbeat.data],
    ])
      for (let i = B; i < z - a - B; i++) if (a + i < T) y[a + i] = v[i];
    avisa((q1 - q) / (q1 - q0));
  }
  return { b, d };
}

// ---- notas de una pista (Basic Pitch, Spotify, Apache-2.0). Entra mono a 22,05 kHz; salen [inicio, duración, midi, fuerza]
export async function notas(ort, ses, x, { min = 21, max = 108, avisa = () => {} } = {}) {
  const N = 43844,
    HOP = 36164,
    FR = 256 / 22050,
    F = 142, // cuadros útiles por ventana
    nv = Math.ceil((x.length + 3840) / HOP),
    T = nv * F,
    fr = new Float32Array(T * 88),
    on = new Float32Array(T * 88),
    hora = q => (Math.floor(q / F) * HOP) / 22050 + (q % F) * FR,
    LOTE = 8;
  let pico = 0;
  for (const v of x) pico = Math.max(pico, Math.abs(v));
  if (pico < 1e-3) return [];
  const g = 0.9 / pico;
  for (let v = 0; v < nv; v += LOTE) {
    const n = Math.min(LOTE, nv - v),
      e = new Float32Array(n * N);
    for (let j = 0; j < n; j++) for (let i = 0, a = (v + j) * HOP - 3840; i < N; i++) e[j * N + i] = (x[a + i] || 0) * g;
    const r = await ses.run({ 'serving_default_input_2:0': new ort.Tensor('float32', e, [n, N, 1]) }),
      A = r['StatefulPartitionedCall:1'].data,
      B = r['StatefulPartitionedCall:2'].data;
    for (let j = 0; j < n; j++) {
      fr.set(A.subarray((j * 172 + 15) * 88, (j * 172 + 15 + F) * 88), (v + j) * F * 88);
      on.set(B.subarray((j * 172 + 15) * 88, (j * 172 + 15 + F) * 88), (v + j) * F * 88);
    }
    avisa(Math.min(1, (v + n) / nv));
  }
  const p0 = min - 21,
    p1 = max - 21;
  for (let t = 0; t < T; t++)
    for (let p = 0; p < 88; p++)
      if (p < p0 || p > p1) {
        fr[t * 88 + p] = 0;
        on[t * 88 + p] = 0;
      }
  // también empieza una nota donde la energía sube de golpe
  let mo = 0,
    md = 0;
  const df = new Float32Array(T * 88);
  for (let t = 2; t < T; t++)
    for (let p = p0; p <= p1; p++) {
      const i = t * 88 + p,
        d = Math.min(fr[i] - fr[i - 88], fr[i] - fr[i - 176]);
      if (d > 0) df[i] = d;
      if (d > md) md = d;
      if (on[i] > mo) mo = on[i];
    }
  for (let i = 0; i < on.length; i++) on[i] = Math.max(on[i], (mo * df[i]) / (md || 1));
  const UI = 0.5,
    UF = 0.3,
    TOL = 11,
    MIN = 9,
    e = fr.slice(),
    o = [],
    pon = (a, b, p) => {
      let s = 0;
      for (let t = a; t < b; t++) s += fr[t * 88 + p];
      const h = hora(a);
      o.push([h, hora(b) - h, p + 21, s / (b - a)]);
    },
    limpia = (t, p) => {
      e[t * 88 + p] = 0;
      if (p < 87) e[t * 88 + p + 1] = 0;
      if (p) e[t * 88 + p - 1] = 0;
    };
  for (let t = T - 2; t > 0; t--)
    for (let p = p1; p >= p0; p--) {
      const i = t * 88 + p;
      if (on[i] < UI || on[i] <= on[i - 88] || on[i] <= on[i + 88]) continue;
      let z = t + 1,
        k = 0;
      for (; z < T - 1 && k < TOL; z++) e[z * 88 + p] < UF ? k++ : (k = 0);
      z -= k;
      if (z - t <= MIN) continue;
      for (let q = t; q < z; q++) limpia(q, p);
      pon(t, z, p);
    }
  // lo que quedó sonando sin comienzo claro
  const cola = [];
  for (let i = 0; i < e.length; i++) if (e[i] > UF) cola.push(i);
  cola.sort((a, b) => fr[b] - fr[a]);
  for (const i of cola) {
    if (e[i] <= UF) continue;
    const m = Math.floor(i / 88),
      p = i % 88;
    let a = m - 1,
      z = m + 1,
      k = 0;
    for (; z < T - 1 && k < TOL; z++) {
      e[z * 88 + p] < UF ? k++ : (k = 0);
      limpia(z, p);
    }
    z -= k + 1;
    for (k = 0; a > 0 && k < TOL; a--) {
      e[a * 88 + p] < UF ? k++ : (k = 0);
      limpia(a, p);
    }
    a += k + 1;
    limpia(m, p);
    if (z - a > MIN) pon(a, z, p);
  }
  return o.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

// ---- letra
const SR = 16000;
function mel() {
  const N = 512,
    W = 400,
    H = 160,
    NM = 128,
    f = fft(N),
    win = Float32Array.from({ length: W }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (W - 1))),
    aMel = h => (h < 1000 ? (h * 3) / 200 : 15 + (Math.log(h / 1000) * 27) / Math.log(6.4)),
    aHz = m => (m < 15 ? (m * 200) / 3 : 1000 * Math.exp((Math.log(6.4) * (m - 15)) / 27)),
    pt = Array.from({ length: NM + 2 }, (_, i) => aHz((aMel(SR / 2) * i) / (NM + 1))),
    fil = Array.from({ length: NM }, (_, m) => {
      const [a, b, c] = [pt[m], pt[m + 1], pt[m + 2]],
        o = [];
      for (let k = 0; k <= N / 2; k++) {
        const h = (k * SR) / N,
          v = Math.max(0, Math.min((h - a) / (b - a), (c - h) / (c - b)));
        if (v > 0) o.push([k, (v * 2) / (c - a)]);
      }
      return o;
    });
  return x => {
    const T = Math.floor(x.length / H) + 1,
      o = new Float32Array(NM * T),
      y = new Float32Array(x.length),
      re = new Float32Array(N),
      im = new Float32Array(N);
    y[0] = x[0];
    for (let i = 1; i < x.length; i++) y[i] = x[i] - 0.97 * x[i - 1];
    for (let t = 0; t < T; t++) {
      re.fill(0);
      im.fill(0);
      const ini = t * H - W / 2,
        d = (N - W) / 2;
      for (let i = 0; i < W; i++) re[i + d] = (y[ini + i] || 0) * win[i];
      f(re, im);
      for (let m = 0; m < NM; m++) {
        let s = 0;
        for (const [k, w] of fil[m]) s += w * (re[k] ** 2 + im[k] ** 2);
        o[m * T + t] = Math.log(s + 2 ** -24);
      }
    }
    for (let m = 0; m < NM; m++) {
      let s = 0,
        q = 0;
      for (let t = 0; t < T; t++) s += o[m * T + t];
      s /= T;
      for (let t = 0; t < T; t++) q += (o[m * T + t] - s) ** 2;
      q = Math.sqrt(q / Math.max(1, T - 1)) + 1e-5;
      for (let t = 0; t < T; t++) o[m * T + t] = (o[m * T + t] - s) / q;
    }
    return { o, T };
  };
}

// Un oyente: recibe un tramo de audio y devuelve sus palabras [texto, inicio, fin, seguridad]
export function oyente(ort, ses, lista) {
  const esp = mel(),
    VOC = lista.length,
    NADA = VOC - 1;
  const i32 = v => new ort.Tensor('int32', Int32Array.from([v]), [1]);
  const deco = async (tok, a, b) =>
    ses.dec.run({
      targets: new ort.Tensor('int32', Int32Array.from([tok]), [1, 1]),
      target_length: i32(1),
      'states.1': a,
      'onnx::Slice_3': b,
    });
  return async (x, desde = 0) => {
    const { o, T } = esp(x),
      e = await ses.enc.run({
        audio_signal: new ort.Tensor('float32', o, [1, 128, T]),
        length: new ort.Tensor('int64', BigInt64Array.from([BigInt(T)]), [1]),
      }),
      E = e.outputs.data,
      D = e.outputs.dims[1],
      n = Math.min(e.outputs.dims[2], Number(e.encoded_lengths.data[0])),
      paso = e.outputs.dims[2],
      cero = () => new ort.Tensor('float32', new Float32Array(2 * 640), [2, 1, 640]);
    let d = await deco(NADA, cero(), cero()),
      t = 0,
      seg = 0;
    const pal = [];
    while (t < n) {
      const c = new Float32Array(D);
      for (let i = 0; i < D; i++) c[i] = E[i * paso + t];
      const l = (await ses.uni.run({ encoder_outputs: new ort.Tensor('float32', c, [1, D, 1]), decoder_outputs: d.outputs }))
          .outputs.data,
        k = argmax(l, 0, VOC);
      let sal = argmax(l, VOC, l.length) - VOC;
      if (k !== NADA) {
        let s = 0;
        for (let i = 0; i < VOC; i++) s += Math.exp(l[i] - l[k]);
        const txt = lista[k],
          a = desde + t * 0.08,
          z = a + Math.max(1, sal) * 0.08;
        if (!/^<.*>$/.test(txt)) {
          if (/^[▁ ]/.test(txt) || !pal.length) pal.push([txt.replace(/^[▁ ]+/, ''), a, z, 1 / s]);
          else {
            const u = pal[pal.length - 1];
            u[0] += txt;
            if (/[\p{L}\d]/u.test(txt)) u[2] = z;
            u[3] = Math.min(u[3], 1 / s);
          }
        }
        d = await deco(k, d.states, d['162']);
        if (!sal && ++seg > 8) sal = 1;
      } else if (!sal) sal = 1;
      if (sal) seg = 0;
      t += sal;
    }
    return pal.filter(p => /[\p{L}\d]/u.test(p[0]));
  };
}

// Tres pasadas: la primera encuentra dónde se canta; la segunda oye cada frase entera; la tercera, solo la voz separada.
// Devuelve lo que oyó cada una: [[palabra, inicio, fin, seguridad], …] por tramo. Quien arma la letra las hace votar.
export async function transcribir(oye, x, voz, avisa = () => {}) {
  const dur = x.length / SR,
    trozo = (a, b, y = x) => {
      a = Math.max(0, a);
      return oye(y.subarray(Math.round(a * SR), Math.min(x.length, Math.round(b * SR))), a);
    },
    uno = [];
  for (let t = 0; t < dur; t += 20) {
    if (dur - t < 1.5 && t) break;
    const w = await trozo(t - 2, t + 22);
    uno.push(w.filter(p => p[1] >= (t ? t - 1 : 0) && p[1] < t + 21));
    avisa(Math.min(0.5, (0.5 * (t + 20)) / dur));
  }
  const pal = uno.flatMap((w, i) => w.filter(p => p[1] >= i * 20 && p[1] < i * 20 + 20)),
    fr = [];
  for (const p of pal) {
    const u = fr[fr.length - 1];
    if (u && p[1] - u[1] < 0.55) u[1] = p[2];
    else fr.push([p[1], p[2]]);
  }
  const tr = [];
  for (const [a, b] of fr) {
    const u = tr[tr.length - 1];
    if (u && b - u[0] < 17 && a - u[1] < 3.5) u[1] = b;
    else tr.push([a, b]);
  }
  const dos = [],
    tres = [],
    ps = voz ? [x, voz] : [x];
  for (const [i, [a, b]] of tr.entries()) {
    const A = Math.max(tr[i - 1] ? (tr[i - 1][1] + a) / 2 : 0, a - 1),
      B = Math.min(tr[i + 1] ? (tr[i + 1][0] + b) / 2 + 0.2 : dur, b + 1.2);
    // un tramo muy largo se parte con solape
    for (const y of ps)
      for (let t = A; t < B - 2 || t === A; t += 20) (y === x ? dos : tres).push(await trozo(t, Math.min(B, t + 23), y));
    avisa(0.5 + (0.5 * (i + 1)) / tr.length);
  }
  return [uno, dos, tres].filter(l => l.length);
}

// ---- trabajador
const MODELO =
  'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/47ae16ffe8296c615b38407145d645adf5f9e8c0/';
const CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
// Tamaños conocidos: el que anuncia el servidor puede ser el del archivo comprimido
const PESO = {
  'pulsos.onnx': 10498981,
  'notas.onnx': 230444,
  'seis.onnx': 59075944,
  'voz.onnx': 19681017,
  'acompanamiento.onnx': 19681024,
  'joiner.int8.onnx': 6355277,
  'decoder.int8.onnx': 11845274,
  'encoder.int8.onnx': 653312901,
};
async function baja(u, avisa) {
  const cc = await caches.open('modelos-v1'),
    ya = await cc.match(u);
  if (ya) {
    const b = await ya.arrayBuffer(),
      p = PESO[u.split('/').pop()];
    if (!p || b.byteLength === p) return b;
    await cc.delete(u);
  }
  const r = await fetch(u);
  if (!r.ok) throw new Error('modelo');
  const tot = PESO[u.split('/').pop()],
    [a, b] = tot ? r.body.tee() : [null, null];
  if (!a) {
    await cc.put(u, r.clone()).catch(() => {});
    return r.arrayBuffer();
  }
  const guarda = cc.put(u, new Response(a)).catch(() => {}),
    o = new Uint8Array(tot),
    l = b.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await l.read();
    if (done) break;
    if (n + value.length > tot) throw new Error('modelo');
    o.set(value, n);
    n += value.length;
    avisa?.(n, tot);
  }
  if (n !== tot) {
    await guarda;
    await cc.delete(u);
    throw new Error('modelo');
  }
  await guarda;
  return o.buffer;
}
async function motor(hilos, gpu) {
  const ort = await import(CDN + (gpu ? 'ort.webgpu.min.mjs' : 'ort.wasm.min.mjs'));
  ort.env.wasm.wasmPaths = CDN;
  ort.env.wasm.numThreads = hilos
    ? hilos
    : self.crossOriginIsolated
      ? Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1))
      : 1;
  return ort;
}
async function atiende({ op, chs, x, voz, parte, rango, gpu }) {
  if (op === 'baja') return postMessage({ ok: !!(await baja(new URL('../modelos/pulsos.onnx', import.meta.url).href)) });
  const di = (fase, p, mb) => postMessage({ avance: { fase, p, mb } }),
    ort = await motor(op === 'pulsos' || op === 'notas' ? 1 : 0, gpu),
    abre = b => ort.InferenceSession.create(b, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  if (op === 'pulsos') {
    const s = await abre(await baja(new URL('../modelos/pulsos.onnx', import.meta.url).href, (n, t) => di('bajaP', n / t))),
      r = await pulsos(ort, s, x, p => di('pulsos', p), parte);
    return postMessage({ ok: r }, [r.b.buffer, r.d.buffer]);
  }
  if (op === 'notas') {
    const s = await abre(await baja(new URL('../modelos/notas.onnx', import.meta.url).href));
    return postMessage({ ok: await notas(ort, s, x, { ...rango, avisa: p => di('notas', p) }) });
  }
  if (op === 'seis') {
    const b = await baja(new URL('../modelos/seis.onnx', import.meta.url).href, (n, t) =>
        di('modelo', n / t, Math.round(t / 1e6)),
      ),
      s = gpu ? await ort.InferenceSession.create(b, { executionProviders: ['webgpu'] }) : await abre(b),
      r = await seis(ort, s, chs, p => di('seis', p));
    return postMessage(
      { ok: r },
      r.pistas.map(y => y.buffer),
    );
  }
  if (op === 'separar') {
    const ses = {};
    ses.voz = await abre(await baja(new URL('../modelos/voz.onnx', import.meta.url).href));
    ses.aco = await abre(await baja(new URL('../modelos/acompanamiento.onnx', import.meta.url).href));
    const r = await separar(ort, ses, chs, p => di('separar', p));
    return postMessage({ ok: r }, [r.voz.buffer, r.aco.buffer]);
  }
  const lista = new TextDecoder()
    .decode(await baja(MODELO + 'tokens.txt'))
    .split('\n')
    .filter(Boolean)
    .map(l => l.slice(0, l.lastIndexOf(' ')));
  const ses = {};
  ses.uni = await abre(await baja(MODELO + 'joiner.int8.onnx'));
  ses.dec = await abre(await baja(MODELO + 'decoder.int8.onnx'));
  ses.enc = await abre(await baja(MODELO + 'encoder.int8.onnx', (n, t) => di('modelo', n / t, Math.round(t / 1e6))));
  di('letra', 0);
  postMessage({ ok: await transcribir(oyente(ort, ses, lista), x, voz, p => di('letra', p)) });
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope)
  onmessage = ({ data }) => atiende(data).catch(e => postMessage({ error: String(e?.message || e) }));
