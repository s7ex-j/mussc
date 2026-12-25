// Guía para cantar una canción: por dónde va la melodía, cuánto sube o baja cada nota, dónde respirar
// y, con el micrófono, dónde está la voz de quien canta.
const Canto = (() => {
  // Distancia dicha como la dice un músico: 3 es «tono y medio»
  const dist = n => {
    const a = Math.abs(n),
      e = a >> 1;
    if (!a) return 'igual';
    if (a === 1) return 'medio tono';
    if (a === 12) return 'una octava';
    return (e === 1 ? (a % 2 ? 'tono' : 'un tono') : `${e} tonos`) + (a % 2 ? ' y medio' : '');
  };

  // Reparte las sílabas de cada palabra entre sus notas. w: [{t,x}] en orden
  function silabea(ns, w) {
    const o = ns.map(() => '');
    w.forEach((p, k) => {
      const z = w[k + 1]?.t ?? Infinity,
        l = [];
      ns.forEach((n, i) => n.t >= p.t - 0.12 && n.t < z - 0.12 && l.push(i));
      // una nota que la palabra anterior dejó sonando sigue siendo suya
      const s = Armonia.silabas(p.x);
      if (!l.length) return;
      s.forEach((x, q) => {
        const i = l[Math.min(q, l.length - 1)];
        o[i] += x;
        if (q < s.length - 1 && q < l.length - 1) o[i] += '-';
      });
    });
    return o;
  }

  // ns: notas {t,d,m} de la voz, ya en el tono que suena. vs: versos {t,w:[{t,x}]}
  function prepara(ns, vs = []) {
    const n = ns
        .filter(x => x.d >= 0.06)
        .sort((a, b) => a.t - b.t)
        .map(x => ({ ...x })),
      fr = [];
    let v = -1,
      va = -2;
    n.forEach((x, i) => {
      while (vs[v + 1] && vs[v + 1].t - 0.25 <= x.t) v++;
      const a = n[i - 1],
        h = a ? x.t - a.t - a.d : 9;
      if (h > 0.9 || (i && v !== va)) fr.push({ a: i, z: i, t0: x.t });
      va = v;
      const f = fr[fr.length - 1];
      f.z = i;
      f.t1 = x.t + x.d;
      x.f = fr.length - 1;
    });
    const w = vs.flatMap(x => x.w || []).sort((a, b) => a.t - b.t);
    silabea(n, w).forEach((s, i) => (n[i].s = s));
    fr.forEach((f, k) => {
      const l = n.slice(f.a, f.z + 1);
      f.hi = Math.max(...l.map(x => x.m));
      f.lo = Math.min(...l.map(x => x.m));
      f.x = w
        .filter(p => p.t >= f.t0 - 0.2 && p.t < f.t1)
        .map(p => p.x)
        .join(' ');
      f.salto = l.reduce((s, x, i) => (i && Math.abs(x.m - l[i - 1].m) > Math.abs(s) ? x.m - l[i - 1].m : s), 0);
      const h = f.t0 - (fr[k - 1]?.t1 ?? f.t0 - 1);
      // dónde tomar aire: el hueco antes de la frase
      if (h >= 0.25) f.aire = [f.t0 - Math.min(h, 0.9), f.t0];
    });
    const ms = n.map(x => x.m);
    return { n, fr, lo: Math.min(...ms), hi: Math.max(...ms) };
  }
  const desde = (l, t) => {
    let a = 0,
      z = l.length;
    while (a < z) {
      const m = (a + z) >> 1;
      l[m].t + l[m].d <= t ? (a = m + 1) : (z = m);
    }
    return a;
  };
  // Lo que toca cantar en t: la nota que suena o la que viene, y la siguiente distinta de la misma frase
  function ahora(d, t) {
    const i = desde(d.n, t),
      n = d.n[i];
    if (!n) return null;
    let j = i + 1;
    while (d.n[j] && d.n[j].f === n.f && d.n[j].m === n.m) j++;
    const s = d.n[j]?.f === n.f ? d.n[j] : null;
    return { i, n, suena: t >= n.t - 0.02, s, d: s ? s.m - n.m : 0, fin: !s };
  }
  // Quien canta una octava más abajo o más arriba también está afinado. ms: [{t,m}]
  function octava(d, ms) {
    const l = [];
    for (const x of ms.slice(-160)) {
      if (x.m == null) continue;
      const n = d.n[desde(d.n, x.t)];
      if (n && x.t >= n.t + 0.08) l.push(n.m - x.m);
    }
    if (l.length < 6) return null;
    l.sort((a, b) => a - b);
    return Math.round(l[l.length >> 1] / 12) * 12;
  }
  const juicio = c =>
    Math.abs(c) <= 0.5
      ? 'Afinado'
      : Math.abs(c) > 2.5
        ? c < 0
          ? 'Más arriba'
          : 'Más abajo'
        : c < 0
          ? 'Sube un poco'
          : 'Baja un poco';
  // Cuánto mover el tono para que la melodía entre en el registro [a, b]. 0 si ya entra, null si no cabe
  function acomoda(d, r) {
    if (!r) return null;
    if (d.lo >= r[0] && d.hi <= r[1]) return 0;
    if (d.hi - d.lo > r[1] - r[0]) return null;
    return d.hi > r[1] ? r[1] - d.hi : r[0] - d.lo;
  }

  const AN = 0.3,
    seg = W => Math.max(3.2, Math.min(8, W / 125));
  // Curva suave por las notas de una frase: el camino que sigue la voz
  function camino(g, d, f, X, Y) {
    g.beginPath();
    let a = null;
    for (let i = f.a; i <= f.z; i++) {
      const n = d.n[i],
        x = X(n.t),
        y = Y(n.m);
      if (!a) g.moveTo(x, y);
      else {
        const h = Math.max(14, Math.min(34, x - a[0] + 20)) / 2,
          m = (a[0] + x) / 2;
        g.lineTo(m - h, a[1]);
        g.bezierCurveTo(m, a[1], m, y, m + h, y);
      }
      const z = X(n.t + n.d);
      g.lineTo(z, y);
      a = [z, y];
    }
  }
  // o: { nom, ms: voz ya puesta en la octava de la melodía, rango, mic, cam: {} que recuerda el encuadre }
  function dibuja(g, W, H, t, d, { nom, ms = [], rango, mic, cam = {}, letra = true }) {
    const S = seg(W),
      X = q => (AN + (q - t) / S) * W,
      ta = t - AN * S,
      tz = t + (1 - AN) * S,
      cor = H < 330,
      y0 = 14,
      y1 = H - (cor ? 30 : 46),
      alc = Math.max(13, Math.min(cor ? 15 : 20, d.hi - d.lo + 5)),
      i0 = Math.max(0, desde(d.n, ta) - 1),
      vis = [];
    for (let i = i0; i < d.n.length && d.n[i].t < tz; i++) vis.push(d.n[i].m);
    // si la melodía es más ancha que la pantalla, el encuadre la sigue despacio
    const ce = vis.length ? (Math.min(...vis) + Math.max(...vis)) / 2 : (cam.c ?? (d.lo + d.hi) / 2);
    cam.c =
      cam.c == null || d.hi - d.lo + 5 <= alc ? (d.hi - d.lo + 5 <= alc ? (d.lo + d.hi) / 2 : ce) : cam.c + (ce - cam.c) * 0.05;
    const lo = cam.c - alc / 2,
      Y = m => y1 - ((m - lo) / alc) * (y1 - y0),
      al = Math.max(12, Math.min(30, ((y1 - y0) / alc) * 1.05)),
      a = ahora(d, t);
    g.clearRect(0, 0, W, H);
    g.textBaseline = 'middle';
    g.lineJoin = g.lineCap = 'round';
    // lo que queda fuera del registro de quien canta
    if (rango) {
      const [r0, r1] = rango;
      g.fillStyle = '#ff9f5a1c';
      if (Y(r1 + 0.5) > y0) g.fillRect(0, 0, W, Y(r1 + 0.5));
      if (Y(r0 - 0.5) < y1) g.fillRect(0, Y(r0 - 0.5), W, H - Y(r0 - 0.5));
    }
    // renglones: solo las notas que usa la canción
    const us = new Set(d.n.map(x => x.m));
    g.textAlign = 'left';
    for (let m = Math.ceil(lo); m <= lo + alc; m++) {
      if (!us.has(m)) continue;
      g.fillStyle = a?.n.m === m ? '#ffe14d3a' : '#ffffff14';
      g.fillRect(0, Y(m) - 0.5, W, a?.n.m === m ? 2 : 1);
    }
    // huecos para respirar
    for (const f of d.fr) {
      if (!f.aire || f.aire[1] < ta || f.aire[0] > tz) continue;
      const x = X(f.aire[0]),
        w = X(f.aire[1]) - x,
        ya = t >= f.aire[0] && t < f.aire[1];
      g.fillStyle = ya ? '#6cc5ff40' : '#6cc5ff1c';
      g.fillRect(x, y0, w, y1 - y0);
      g.fillStyle = ya ? '#cfeaff' : '#8fc9ee';
      g.font = `600 ${cor ? 13 : 15}px Figtree,sans-serif`;
      const tx = 'Aire';
      if (g.measureText(tx).width + 6 < w) g.fillText(tx, x + (w - g.measureText(tx).width) / 2, y0 + 10);
    }
    // el camino de cada frase
    for (const f of d.fr) {
      if (f.t1 < ta - 1 || f.t0 > tz) continue;
      camino(g, d, f, X, Y);
      g.strokeStyle = '#545b68';
      g.lineWidth = al;
      g.stroke();
      if (t > f.t0) {
        // lo ya cantado
        g.save();
        g.beginPath();
        g.rect(0, 0, W * AN, H);
        g.clip();
        camino(g, d, f, X, Y);
        g.strokeStyle = mic ? '#6f7686' : '#c9b341';
        g.stroke();
        g.restore();
      }
    }
    // la nota de ahora, encendida
    if (a?.suena) {
      g.strokeStyle = '#ffe14d';
      g.lineWidth = al;
      g.beginPath();
      g.moveTo(X(a.n.t), Y(a.n.m));
      g.lineTo(X(a.n.t + a.n.d), Y(a.n.m));
      g.stroke();
    }
    // nombres, sílabas y saltos
    let ux = -99;
    for (let i = i0; i < d.n.length && d.n[i].t < tz; i++) {
      const n = d.n[i],
        p = d.n[i - 1],
        x = X(n.t),
        w = X(n.t + n.d) - x,
        y = Y(n.m),
        son = a?.i === i && a.suena,
        ya = n.t + n.d <= t;
      if (n.s && letra) {
        g.font = `600 ${cor ? 17 : 22}px Figtree,sans-serif`;
        g.fillStyle = son ? '#ffe14d' : ya ? '#9aa1ad' : '#f4f5f6';
        const q = Math.max(x - al / 2, ux);
        g.fillText(n.s, q, H - (cor ? 13 : 20));
        ux = q + g.measureText(n.s).width + (n.s.endsWith('-') ? 2 : 8);
      }
      if (!p || p.f !== n.f || p.m !== n.m) {
        const nm = nom(n.m);
        g.font = `700 ${Math.min(17, al * 0.72)}px Gabarito,sans-serif`;
        if (g.measureText(nm).width < w + al * 0.6) {
          g.fillStyle = son ? '#16181d' : ya ? '#b9bec7' : '#fff';
          g.fillText(nm, x - al * 0.18, y + 1);
        }
      }
      // un salto grande se avisa donde ocurre
      if (p && p.f === n.f && Math.abs(n.m - p.m) >= 5 && !ya) {
        const s = n.m > p.m ? -1 : 1,
          cx = x - al * 0.2,
          cy = y + s * (al * 0.5 + 12);
        g.fillStyle = '#ffb27a';
        g.beginPath();
        g.moveTo(cx - 6, cy - s * 4);
        g.lineTo(cx + 6, cy - s * 4);
        g.lineTo(cx, cy + s * 5);
        g.fill();
        g.font = '700 13px Figtree,sans-serif';
        g.fillText(dist(n.m - p.m), cx + 10, cy);
      }
    }
    // la voz de quien canta
    if (mic && ms.length) {
      g.lineWidth = 4;
      let u = null;
      for (let i = ms.length - 1; i >= 0 && ms[i].t > ta; i--) {
        const x = ms[i];
        if (x.m == null) {
          u = null;
          continue;
        }
        const q = [X(x.t), Math.max(6, Math.min(H - 6, Y(x.m)))],
          n = d.n[desde(d.n, x.t)],
          e = n && x.t >= n.t ? Math.abs(x.m - n.m) : 9;
        if (u && Math.abs(u.m - x.m) < 5 && u.t - x.t < 0.2) {
          g.strokeStyle = e <= 0.5 ? '#b9e34d' : e < 9 ? '#ff9f5a' : '#dfe2e6';
          g.beginPath();
          g.moveTo(...u.q);
          g.lineTo(...q);
          g.stroke();
        }
        u = { ...x, q };
      }
    }
    // ahora
    const xa = W * AN;
    g.fillStyle = '#f4f5f6';
    g.fillRect(xa - 1, 4, 2, y1 - 2);
    let v = null;
    if (mic) {
      for (let i = ms.length - 1; i >= 0 && t - ms[i].t < 0.3; i--)
        if (ms[i].m != null) {
          v = ms[i].m;
          break;
        }
    }
    const yb = v != null ? Math.max(12, Math.min(H - 12, Y(v))) : a && (a.suena || a.n.t - t < 0.6) ? Y(a.n.m) : null;
    let j = '';
    if (yb != null) {
      const c = v != null && a?.suena ? v - a.n.m : 0;
      j = v != null && a?.suena ? juicio(c) : '';
      g.fillStyle = v == null ? '#ffe14d' : j === 'Afinado' ? '#b9e34d' : '#ff9f5a';
      g.beginPath();
      g.arc(xa, yb, Math.max(8, al * 0.42), 0, 7);
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#1d1f23';
      g.stroke();
      // flecha hacia donde debe ir la voz
      if (j && j !== 'Afinado') {
        const yo = Y(a.n.m),
          s = yo < yb ? -1 : 1;
        g.strokeStyle = '#ff9f5a';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(xa, yb + s * al * 0.5);
        g.lineTo(xa, yo - s * 4);
        g.moveTo(xa - 6, yo - s * 11);
        g.lineTo(xa, yo - s * 3);
        g.lineTo(xa + 6, yo - s * 11);
        g.stroke();
      }
      if (j) {
        g.font = `700 ${cor ? 16 : 20}px Gabarito,sans-serif`;
        const w = g.measureText(j).width,
          x = xa - w - 24,
          y = Math.max(16, Math.min(y1 - 16, yb));
        g.fillStyle = '#16181dd9';
        g.beginPath();
        g.roundRect(x - 9, y - 15, w + 18, 30, 8);
        g.fill();
        g.fillStyle = j === 'Afinado' ? '#b9e34d' : '#ffb27a';
        g.fillText(j, x, y + 1);
      }
    }
    return { a, v, j };
  }
  return { prepara, ahora, octava, juicio, acomoda, dist, dibuja, seg, silabea };
})();
if (typeof module !== 'undefined') module.exports = Canto;
