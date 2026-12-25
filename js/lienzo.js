// La canción dibujada: cada nota en su altura, con el color que le toca en el círculo de quintas.
// Los acordes emparentados quedan de colores vecinos, y una nota de fuera salta a la vista.
const Lienzo = (() => {
  // oklch a rgb, para que los doce colores pesen lo mismo a la vista
  const rgb = (L, C, h) => {
    const a = C * Math.cos((h * Math.PI) / 180),
      b = C * Math.sin((h * Math.PI) / 180),
      l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
      .map(x => Math.max(0, Math.min(1, x)))
      .map(x => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)))
      .join();
  };
  const q5 = r => (r * 7) % 12; // lugar en el círculo de quintas, desde Do
  const COL = Array.from({ length: 12 }, (_, r) => rgb(0.8, 0.135, q5(r) * 30 + 95));
  const col = (r, a = 1) => `rgba(${COL[((r % 12) + 12) % 12]},${a})`;
  const NIV = { r: 0, m: 1, c: 1, t: 2 };

  // Casilla de un acorde en el mapa: afuera los mayores, adentro los menores con su relativo.
  // Un disminuido hace el papel del acorde de dominante que lo contiene
  const casa = a => (Armonia.dism(a) ? { r: M.mod(a.r - 4), m: false } : { r: a.r, m: Armonia.menor(a) });
  const lug = n => q5(n.m ? M.mod(n.r + 3) : n.r);
  const id = n => n.r + (n.m ? 'm' : '');

  // pistas: {voz: [{t,d,m}], …}; ac: [{t,a}] en orden; k: tono; o: rejilla; pal: palabras; partes: [{t,n}]
  function prepara({ pistas, ac, k, o, pal = [], partes = [], fin }) {
    const as = [];
    for (const e of ac) {
      const u = as[as.length - 1];
      if (u && M.escribir(u.a) === M.escribir(e.a)) continue;
      if (u) u.z = e.t;
      as.push({
        t: e.t,
        z: fin,
        a: e.a,
        n: casa(e.a),
        f: Armonia.funcion(k, e.a),
        g: Armonia.romano(k, e.a),
        pc: Armonia.notas(e.a),
      });
    }
    const en = x => {
      let a = 0,
        z = as.length - 1,
        r = -1;
      while (a <= z) {
        const m = (a + z) >> 1;
        as[m].t <= x + 0.06 ? ((r = m), (a = m + 1)) : (z = m - 1);
      }
      return r;
    };
    let lo = 200,
      hi = 0;
    const l = [];
    for (const [p, ns] of Object.entries(pistas)) {
      const v = ns
        .slice()
        .sort((a, b) => a.t - b.t)
        .map(n => {
          lo = Math.min(lo, n.m);
          hi = Math.max(hi, n.m);
          const c = as[en(n.t)];
          return { ...n, de: !c || c.pc.includes(M.mod(n.m)) };
        });
      l.push({ p, v, mx: v.reduce((a, n) => Math.max(a, n.d), 0) });
    }
    if (hi < lo) [lo, hi] = [40, 76];
    // caminos entre acordes y cuánto tiempo pasa en cada uno
    const cam = new Map(),
      est = new Map();
    as.forEach((e, i) => {
      est.set(id(e.n), (est.get(id(e.n)) || 0) + e.z - e.t);
      const s = as[i + 1];
      if (s && id(s.n) !== id(e.n)) {
        const q = id(e.n) + '>' + id(s.n),
          w = cam.get(q) || { a: e.n, b: s.n, n: 0 };
        w.n++;
        cam.set(q, w);
      }
    });
    return { as, en, l, lo: lo - 2, hi: hi + 2, k, o, pal, partes, fin, cam: [...cam.values()], est };
  }
  const red = (g, x, y, w, h, r) => {
    g.beginPath();
    g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  };
  const desde = (v, t) => {
    let a = 0,
      z = v.length;
    while (a < z) {
      const m = (a + z) >> 1;
      v[m].t < t ? (a = m + 1) : (z = m);
    }
    return a;
  };
  const AN = 0.3; // dónde queda el ahora
  const seg = W => Math.max(4.5, Math.min(11, W / 105)); // segundos a la vista
  const aT = (x, W, t) => t + (x / W - AN) * seg(W);

  function dibuja(g, W, H, t, d, { nom, ocultas = new Set() }) {
    const S = seg(W),
      X = q => (AN + (q - t) / S) * W,
      ta = t - AN * S,
      tz = t + (1 - AN) * S,
      cor = H < 330,
      hA = cor ? 58 : 92, // franja de los acordes
      hL = d.pal.length ? (cor ? 26 : 36) : 8,
      y0 = hA + 10,
      y1 = H - hL - 8,
      Y = m => y1 - ((m - d.lo) / (d.hi - d.lo)) * (y1 - y0),
      al = Math.max(4, Math.min(20, ((y1 - y0) / (d.hi - d.lo)) * 1.5)),
      ia = d.en(t),
      act = d.as[ia];
    g.clearRect(0, 0, W, H);
    g.textBaseline = 'middle';
    g.lineJoin = g.lineCap = 'round';
    // rieles: dónde están las notas de cada acorde
    for (let i = Math.max(0, d.en(ta)); i < d.as.length && d.as[i].t < tz; i++) {
      const e = d.as[i],
        x = X(e.t),
        w = X(e.z) - x;
      for (let m = Math.ceil(d.lo); m <= d.hi; m++) {
        if (!e.pc.includes(M.mod(m))) continue;
        const es = M.mod(m) === e.a.r;
        g.fillStyle = col(m, (es ? 0.17 : 0.085) * (i === ia ? 1.7 : 1));
        g.fillRect(x + 1, Y(m) - al * 0.62, w - 2, al * 1.24);
      }
    }
    // compases
    const o = d.o;
    g.textAlign = 'left';
    for (const [k, u] of o.unos.entries()) {
      const q = o.t[u];
      if (q == null || q < ta || q > tz) continue;
      g.fillStyle = '#ffffff24';
      g.fillRect(X(q), y0, 1, y1 - y0);
      g.fillStyle = '#b9bec7';
      g.font = '600 12px Figtree';
      g.fillText(k + 1, X(q) + 4, y0 + 7);
    }
    // instrumentos, del fondo al frente
    const ORD = ['guitarra', 'piano', 'acorde', 'resto', 'otros', 'bajo', 'voz'];
    for (const { p, v, mx } of [...d.l].sort((a, b) => ORD.indexOf(a.p) - ORD.indexOf(b.p))) {
      if (ocultas.has(p)) continue;
      const i0 = desde(v, ta - Math.min(mx, 6));
      let ant = null;
      for (let i = i0; i < v.length && v[i].t < tz + 0.5; i++) {
        const n = v[i],
          x = X(n.t),
          w = Math.max(3, X(n.t + n.d) - x - 1.5),
          y = Y(n.m),
          son = t >= n.t && t < n.t + n.d,
          ya = t >= n.t + n.d,
          pul = son ? Math.exp(-(t - n.t) * 5) : 0,
          c = col(n.m, ya ? 0.42 : son ? 1 : 0.82);
        if (p === 'voz') {
          // la voz es una cinta continua: une las notas de una misma frase
          const e = al * 1.15;
          if (ant && n.t - (ant.t + ant.d) < 0.25) {
            const xa = X(ant.t + ant.d) - 2;
            g.strokeStyle = ya || son ? '#ffffff70' : '#ffffffb0';
            g.lineWidth = Math.max(2, e * 0.28);
            g.beginPath();
            g.moveTo(xa, Y(ant.m));
            g.bezierCurveTo((xa + x) / 2 + 3, Y(ant.m), (xa + x) / 2 - 3, y, x + 2, y);
            g.stroke();
          }
          if (son) halo(g, x + (t - n.t) * (W / S), y, e * (1.7 + pul), n.m);
          red(g, x, y - e / 2, w, e, e / 2);
          pinta(g, c, n.de, 2.5);
          g.strokeStyle = ya ? '#ffffff55' : '#fff';
          g.lineWidth = 1.6;
          g.stroke();
          ant = n;
        } else if (p === 'bajo') {
          const e = al * 1.5 + pul * 6;
          red(g, x, y - e / 2, w, e, 3);
          pinta(g, c, n.de, 3);
        } else if (p === 'otros') {
          const r = al * 0.62 + pul * 5;
          g.strokeStyle = c;
          g.lineWidth = Math.max(2, al * 0.22);
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + w, y);
          g.stroke();
          g.beginPath();
          g.moveTo(x, y - r);
          g.lineTo(x + r, y);
          g.lineTo(x, y + r);
          g.lineTo(x - r, y);
          g.closePath();
          pinta(g, c, n.de, 2);
        } else {
          // cuerda pulsada: ataca fuerte y se va adelgazando
          const e = al * 0.95 + pul * 7;
          g.beginPath();
          g.moveTo(x, y - e / 2);
          g.lineTo(x + w, y - e * 0.12);
          g.lineTo(x + w, y + e * 0.12);
          g.lineTo(x, y + e / 2);
          g.closePath();
          pinta(g, c, n.de, 1.8);
        }
      }
    }
    // acordes: la altura es la tensión
    const hB = cor ? 26 : 36,
      Yb = f => 3 + ((2 - NIV[f]) / 2) * (hA - hB - 6);
    g.strokeStyle = '#ffffff55';
    g.lineWidth = 2;
    for (let i = Math.max(0, d.en(ta)); i < d.as.length && d.as[i].t < tz; i++) {
      const e = d.as[i],
        x = X(e.t),
        w = X(e.z) - x,
        y = Yb(e.f.f),
        s = d.as[i + 1];
      if (s) {
        g.beginPath();
        g.moveTo(X(e.z) - 2, y + hB / 2);
        g.lineTo(X(e.z) + 2, Yb(s.f.f) + hB / 2);
        g.stroke();
      }
      red(g, x + 1.5, y, w - 3, hB, 8);
      g.fillStyle = i === ia ? col(e.a.r) : col(e.a.r, 0.24);
      g.fill();
      const tx = Math.max(x, 0) + 9,
        q = X(e.z) - tx - 6,
        nm = nom(e.a);
      g.fillStyle = i === ia ? '#16181d' : '#f4f5f6';
      g.textAlign = 'left';
      let fz = cor ? 17 : 22;
      g.font = `700 ${fz}px Gabarito`;
      let an = g.measureText(nm).width;
      if (an > q && q > 12) {
        fz = Math.max(11, (fz * q) / an);
        g.font = `700 ${fz}px Gabarito`;
        an = g.measureText(nm).width;
      }
      if (an <= q + 2) g.fillText(nm, tx, y + hB / 2 + 1);
      g.font = '600 13px Figtree';
      const rw = g.measureText(e.g).width;
      if (an + rw + 14 < q) {
        g.fillStyle = i === ia ? '#16181dcc' : '#b9bec7';
        g.fillText(e.g, tx + an + 9, y + hB / 2 + 2);
      }
    }
    // letra
    g.font = `600 ${cor ? 16 : 21}px Figtree`;
    let ux = -99;
    for (const w of d.pal) {
      if (w.t < ta - 1 || w.t > tz) continue;
      const x = Math.max(X(w.t), ux);
      g.fillStyle = w.t <= t + 0.05 ? '#f4f5f6' : '#8f96a3';
      g.fillText(w.x, x, H - hL / 2 - 3);
      ux = x + g.measureText(w.x).width + 7;
    }
    // ahora
    g.fillStyle = '#f4f5f6';
    g.fillRect(W * AN - 1, y0 - 4, 2, y1 - y0 + 8);
    return act;
  }
  const pinta = (g, c, de, w) => {
    if (de) {
      g.fillStyle = c;
      g.fill();
    } else {
      // nota de paso: hueca
      g.fillStyle = '#1d1f23';
      g.fill();
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
    }
  };
  const halo = (g, x, y, r, m) => {
    const q = g.createRadialGradient(x, y, 0, x, y, r * 1.8);
    q.addColorStop(0, col(m, 0.75));
    q.addColorStop(1, col(m, 0));
    g.fillStyle = q;
    g.beginPath();
    g.arc(x, y, r * 1.8, 0, 7);
    g.fill();
  };

  // Toda la canción de un vistazo: el color es el acorde y la altura, la tensión
  function entera(g, W, H, t, d) {
    const X = q => (q / (d.fin || 1)) * W,
      hT = 18,
      al = [0.42, 0.7, 1],
      ia = d.en(t);
    g.clearRect(0, 0, W, H);
    d.as.forEach((e, i) => {
      const x = X(e.t),
        w = X(e.z) - x,
        h = (H - hT) * al[NIV[e.f.f]];
      g.fillStyle = col(e.a.r, i === ia ? 1 : e.z <= t ? 0.32 : 0.62);
      g.fillRect(x, H - h, Math.max(1, w - 1), h);
    });
    g.font = '600 13px Figtree';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    d.partes.forEach((p, i) => {
      const x = X(p.t),
        q = X(d.partes[i + 1]?.t ?? d.fin) - x - 8,
        ya = t >= p.t && t < (d.partes[i + 1]?.t ?? d.fin);
      g.fillStyle = '#ffffff40';
      if (x > 2) g.fillRect(x - 1, 2, 1, H - 2);
      g.fillStyle = ya ? '#f4f5f6' : '#b9bec7';
      if (g.measureText(p.n).width <= q) g.fillText(p.n, x + 4, hT / 2);
    });
    g.fillStyle = '#fff';
    g.fillRect(X(t) - 1, 0, 2.5, H);
  }

  // ---- mapa de los acordes en el círculo de quintas
  const geo = L => {
    const c = L / 2,
      R = L * 0.415,
      r = L * 0.255;
    return n => {
      const a = (lug(n) * Math.PI) / 6 - Math.PI / 2,
        q = n.m ? r : R;
      return [c + q * Math.cos(a), c + q * Math.sin(a)];
    };
  };
  function mapa(g, L, t, d, { nom }) {
    const P = geo(L),
      c = L / 2,
      ia = d.en(t),
      act = d.as[ia],
      sig = d.as[ia + 1],
      mx = Math.max(1, ...d.est.values()),
      mc = Math.max(1, ...d.cam.map(x => x.n));
    g.clearRect(0, 0, L, L);
    // los acordes propios del tono ocupan un gajo
    const k0 = q5(d.k.m ? M.mod(d.k.r + 3) : d.k.r);
    g.fillStyle = '#ffffff12';
    g.beginPath();
    g.moveTo(c, c);
    g.arc(c, c, L * 0.495, ((k0 - 1.5) * Math.PI) / 6 - Math.PI / 2, ((k0 + 1.5) * Math.PI) / 6 - Math.PI / 2);
    g.fill();
    g.lineCap = 'round';
    for (const w of d.cam) {
      const [xa, ya] = P(w.a),
        [xb, yb] = P(w.b),
        // ida y vuelta van por curvas distintas
        cx = (xa + xb) / 2 + (yb - ya) * 0.16,
        cy = (ya + yb) / 2 - (xb - xa) * 0.16;
      g.strokeStyle = `rgba(244,245,246,${0.12 + (0.34 * w.n) / mc})`;
      g.lineWidth = 1 + (5 * w.n) / mc;
      g.beginPath();
      g.moveTo(xa, ya);
      g.quadraticCurveTo(cx, cy, xb, yb);
      g.stroke();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const m of [false, true])
      for (let r = 0; r < 12; r++) {
        const n = { r, m },
          [x, y] = P(n),
          e = d.est.get(id(n)),
          on = act && id(act.n) === id(n),
          R = L * (e ? 0.036 + 0.026 * Math.sqrt(e / mx) : L < 260 ? 0.012 : 0.03);
        g.beginPath();
        g.arc(x, y, R, 0, 7);
        g.fillStyle = e ? col(r) : '#2a2d33';
        g.fill();
        if (on) {
          g.lineWidth = 3;
          g.strokeStyle = '#fff';
          g.beginPath();
          g.arc(x, y, R + 5, 0, 7);
          g.stroke();
        }
        // en un mapa chico, los acordes que la canción no usa quedan como puntos
        if (!e && L < 260) continue;
        g.fillStyle = e ? '#16181d' : '#b9bec7';
        g.font = `700 ${Math.max(10, L * (e ? 0.04 : 0.032))}px Gabarito`;
        const tx = nom({ r, q: m ? 'm' : '' }),
          an = g.measureText(tx).width;
        if (an > R * 1.9) g.font = `700 ${(L * 0.04 * R * 1.8) / an}px Gabarito`;
        g.fillText(tx, x, y + 1);
      }
    if (act) {
      const [xa, ya] = P(act.n);
      let x = xa,
        y = ya;
      if (sig && id(sig.n) !== id(act.n)) {
        const [xb, yb] = P(sig.n),
          cx = (xa + xb) / 2 + (yb - ya) * 0.16,
          cy = (ya + yb) / 2 - (xb - xa) * 0.16,
          u = Math.max(0, Math.min(1, 1 - (sig.t - t) / Math.min(1.6, sig.t - act.t))),
          s = u * u * (3 - 2 * u);
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.setLineDash([2, 7]);
        g.beginPath();
        g.moveTo(xa, ya);
        g.quadraticCurveTo(cx, cy, xb, yb);
        g.stroke();
        g.setLineDash([]);
        x = (1 - s) ** 2 * xa + 2 * (1 - s) * s * cx + s * s * xb;
        y = (1 - s) ** 2 * ya + 2 * (1 - s) * s * cy + s * s * yb;
        if (s < 0.96 && Math.hypot(x - xa, y - ya) > L * 0.07) {
          g.fillStyle = '#fff';
          g.beginPath();
          g.arc(x, y, 7, 0, 7);
          g.fill();
        }
      }
    }
  }
  // Acorde del mapa bajo el dedo
  function toque(L, x, y) {
    const P = geo(L);
    for (const m of [true, false])
      for (let r = 0; r < 12; r++) {
        const [a, b] = P({ r, m });
        if (Math.hypot(a - x, b - y) < L * 0.06) return { r, q: m ? 'm' : '', b: null };
      }
    return null;
  }
  return { prepara, dibuja, entera, mapa, toque, casa, lug, aT, col, seg };
})();
if (typeof module !== 'undefined') module.exports = Lienzo;
