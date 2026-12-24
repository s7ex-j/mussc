// Convierte las notas oídas en cada pista en una parte que se puede leer y tocar en un instrumento.
const Arreglo = (() => {
  // En la canción se guardan en fila y en centésimas: [inicio, duración, nota, inicio, …]
  const cierra = ns => ns.flatMap(n => [Math.round(n.t * 100), Math.max(1, Math.round(n.d * 100)), n.m]);
  const abre = a => {
    const o = [];
    for (let i = 0; i + 2 < (a?.length || 0); i += 3) o.push({ t: a[i] / 100, d: a[i + 1] / 100, m: a[i + 2] });
    return o;
  };
  const NOMBRE = {
    voz: 'Voz',
    guitarra: 'Guitarra',
    bajo: 'Bajo',
    piano: 'Piano',
    otros: 'Otros',
    bateria: 'Batería',
    resto: 'Instrumentos',
  };
  // Qué se busca en cada pista
  const RANGO = {
    bajo: { min: 28, max: 60 },
    guitarra: { min: 40, max: 84 },
    piano: { min: 28, max: 100 },
    otros: { min: 43, max: 96 },
  };

  // Limpieza de lo que oyó la red. ns: [[t, d, m, fuerza]]
  function depura(ns, pista) {
    const enc = (a, b) => Math.min(a[0] + a[1], b[0] + b[1]) - Math.max(a[0], b[0]);
    let v = ns.filter(n => n[1] >= 0.09 && n[3] >= 0.33);
    // una octava más arriba casi siempre es un armónico de la nota grave
    v = v.filter(
      n =>
        !v.some(
          g =>
            g !== n &&
            (g[2] === n[2] - 12 || g[2] === n[2] - 19 || g[2] === n[2] - 24) &&
            enc(g, n) > 0.6 * n[1] &&
            n[3] < 0.95 * g[3],
        ),
    );
    if (pista === 'bajo') {
      v.sort((a, b) => a[0] - b[0]);
      const o = [];
      for (const n of v) {
        const u = o[o.length - 1];
        if (u && enc(u, n) > 0.05) {
          if (n[0] - u[0] < 0.07) {
            if (n[3] > u[3] || (n[2] < u[2] && n[3] > 0.7 * u[3])) o[o.length - 1] = n;
            continue;
          }
          u[1] = n[0] - u[0];
        }
        o.push([...n]);
      }
      // el bajo no salta de octava en notas sueltas
      o.forEach((n, i) => {
        const a = o[i - 1],
          b = o[i + 1];
        if (a && b && Math.abs(n[2] - a[2]) >= 11 && Math.abs(n[2] - b[2]) >= 11) {
          const k = n[2] > a[2] ? -12 : 12;
          if (Math.abs(n[2] + k - a[2]) < 8) n[2] += k;
        }
      });
      v = o;
    }
    return v.map(([t, d, m]) => ({ t, d, m }));
  }

  // Compases y pulsos de la canción. b: pulsos desde el primer compás de la partitura
  function rejas({ t, unos, comp }, fin, bpm) {
    const paso = t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) : 60 / (bpm || 90),
      ini = unos[0] || 0,
      hi = i => {
        if (i <= 0 || t.length < 2) return (t[0] || 0) + i * paso;
        const a = Math.min(t.length - 2, Math.floor(i));
        return t[a] + (i - a) * (a === t.length - 2 && i > a + 1 ? paso : t[a + 1] - t[a]);
      },
      pulso = x => {
        if (t.length < 2 || x <= t[0]) return (x - (t[0] || 0)) / paso;
        let a = 0,
          z = t.length - 1;
        while (a < z) {
          const m = (a + z + 1) >> 1;
          t[m] <= x ? (a = m) : (z = m - 1);
        }
        return a + (x - t[a]) / ((t[a + 1] ?? t[a] + paso) - t[a]);
      },
      meds = [];
    for (let i = 0; i < unos.length; i++) {
      if (i && hi(unos[i]) > fin - 0.1) break;
      meds.push(Math.max(1, (unos[i + 1] ?? unos[i] + comp) - unos[i]));
    }
    if (!meds.length) meds.push(comp);
    return { paso, meds, tot: meds.reduce((a, b) => a + b, 0) * 4, hora: n => hi(ini + n), donde: x => (pulso(x) - ini) * 4 };
  }

  const MONO = { bajo: 1, quena: 1, zampona: 1, flauta: 1, voz: 1, saxoalto: 1, saxotenor: 1, trompeta: 1 };
  // Acomoda las notas de un golpe en las cuerdas: una por cuerda, mano abierta como mucho cuatro trastes
  function digita(ms, mi, mano) {
    let mj = null;
    const rec = (i, usa, fr, falt) => {
      if (mj && falt * 10 >= mj.p) return;
      if (i === ms.length) {
        const p = fr.filter(x => x && x.f).map(x => x.f),
          lo = Math.min(...p),
          hi = Math.max(...p);
        if (p.length && hi - lo > 4) return;
        const c =
          falt * 10 +
          (p.length ? Math.abs(lo - mano) * 0.5 + (hi - lo) * 0.6 + lo * 0.12 : 0) +
          (p.length > 4 && !p.every(x => x === lo) ? 2 : 0);
        if (!mj || c < mj.p) mj = { p: c, fr: [...fr], mano: p.length ? lo : mano };
        return;
      }
      for (let s = 0; s < mi.length; s++) {
        const f = ms[i] - mi[s];
        if (usa & (1 << s) || f < 0 || f > 14) continue;
        fr.push({ s, f });
        rec(i + 1, usa | (1 << s), fr, falt);
        fr.pop();
      }
      fr.push(null);
      rec(i + 1, usa, fr, falt + 1);
      fr.pop();
    };
    rec(0, 0, [], 0);
    return mj;
  }

  // ns: [{t, d, m}] ya en el tono final. Devuelve los golpes [{b, d, ms, cu, n}] en semicorcheas; n: notas de origen
  function para(ns, ins, R, facil, parte) {
    const I = M.INSTR[ins] || {},
      // al piano, una melodía cantada va sola en la mano derecha
      mono = !!MONO[ins] || (I.te && /voz|lead|subida/.test(parte || '')),
      ra = I.ra,
      col = new Map(),
      v = ns.map(n => ({ ...n, x: R.donde(n.t) })).filter(n => n.x > -0.6 && n.x < R.tot - 0.4);
    if (!v.length) return [];
    // en cada pulso: corcheas, salvo que de verdad haya semicorcheas
    const imp = {};
    for (const n of v) {
      const b = Math.floor((n.x + 0.25) / 4),
        r = ((Math.round(n.x) % 4) + 4) % 4;
      if (r & 1 && Math.abs(n.x - Math.round(n.x)) < 0.36) (imp[b] ||= new Set()).add(r);
      else (imp['p' + b] ||= new Set()).add(r);
    }
    for (const n of v) {
      const b = Math.floor((n.x + 0.25) / 4),
        fino = !facil && imp[b] && (imp[b].size > 1 || (imp['p' + b]?.size || 0) > 1),
        q = Math.max(0, fino ? Math.round(n.x) : Math.round(n.x / 2) * 2);
      if (q >= R.tot) continue;
      (col.get(q) || col.set(q, []).get(q)).push(n);
    }
    let ev = [...col].sort((a, b) => a[0] - b[0]).map(([b, l]) => ({ b, l }));
    // registro del instrumento
    const todas = mono ? null : v.map(n => n.m);
    if (mono) {
      let ant = null;
      for (const e of ev) {
        // de varias notas a la vez, la melodía es la de arriba (el bajo, la de abajo), sin saltos raros
        const l = e.l.sort((a, b) => (ins === 'bajo' ? a.m - b.m : b.m - a.m)),
          c = l.find(n => ant == null || Math.abs(n.m - ant) <= 14) || l[0];
        e.l = [c];
        ant = c.m;
      }
      const ml = ev.map(e => e.l[0].m),
        md = [...ml].sort((a, b) => a - b)[ml.length >> 1],
        ms = I.te ? ml.map(m => Math.max(60, m + 12 * Math.ceil((66 - md) / 12))) : M.registro(ml, ins);
      ev.forEach((e, i) => (e.ms = [ms[i]]));
    } else {
      let k = 0;
      if (ra) {
        let mj = -1;
        for (const q of [0, -12, 12, -24, 24]) {
          const c = todas.filter(m => m + q >= ra[0] && m + q <= ra[1]).length;
          if (c > mj * 1.05) [mj, k] = [c, q];
        }
      }
      for (const e of ev) {
        let s = [
          ...new Set(
            e.l.map(n => {
              let m = n.m + k;
              if (ra) {
                while (m < ra[0]) m += 12;
                while (m > ra[1]) m -= 12;
              }
              return m;
            }),
          ),
        ].sort((a, b) => a - b);
        // dos notas a un semitono de distancia: una es error
        s = s.filter((m, i) => !i || m - s[i - 1] > 1);
        if (I.te && s.length > 7) s = [...s.slice(0, 2), ...s.slice(-5)];
        e.ms = s;
      }
    }
    // duración: hasta el golpe siguiente; si la nota se apagó mucho antes, silencio
    ev.forEach((e, i) => {
      const z = ev[i + 1]?.b ?? R.tot,
        f = Math.max(...e.l.map(n => R.donde(n.t + n.d)));
      e.d = Math.max(1, z - e.b);
      const real = Math.max(2, Math.round((f - e.b) / 2) * 2);
      if (e.d - real >= 4) e.d = real + ((e.b + real) % 2);
      e.t = e.l[0].t;
    });
    // un rebote con menos notas del mismo acorde, a media corchea, no se escribe
    if (!mono)
      ev = ev.filter((e, i) => {
        const a = ev[i - 1];
        if (!a || e.b - a.b > 1 || !e.ms.every(m => a.ms.includes(m))) return true;
        a.d += e.d;
        return false;
      });
    if (I.mi) {
      let mano = 2;
      for (const e of ev) {
        const x = digita(e.ms, I.mi, mano);
        mano += ((x.mano || mano) - mano) * 0.6;
        const y = e.ms.map((m, i) => ({ m, cu: x.fr[i] })).filter(q => q.cu);
        if (!y.length) continue;
        e.ms = y.map(q => q.m);
        e.cu = y.map(q => q.cu);
      }
      ev = ev.filter(e => e.cu);
    }
    return ev.map(({ b, d, ms, cu, t }) => ({ b, d, ms, cu, t }));
  }
  // Voz y, donde nadie canta, lo que lleva la melodía entre los instrumentos
  function voces(voz, otros) {
    const o = [...voz],
      v = [...voz].sort((a, b) => a.t - b.t),
      hue = [];
    let f = 0;
    for (const n of v) {
      if (n.t - f > 3) hue.push([f + 0.3, n.t - 0.3]);
      f = Math.max(f, n.t + n.d);
    }
    hue.push([f + 0.5, 1e9]);
    for (const n of otros) if (n.m >= 60 && hue.some(([a, z]) => n.t >= a && n.t + n.d * 0.5 <= z)) o.push(n);
    return o.sort((a, b) => a.t - b.t);
  }
  // Partes que se pueden tocar en una canción, la más natural para el instrumento primero
  function partes(c, ins) {
    const p = c.pis || {},
      k = [],
      hay = x => p[x]?.length > 21;
    if (c.mel?.length || hay('voz')) k.push('voz');
    if (hay('otros') && k.length) k.push('lead');
    for (const x of ['guitarra', 'bajo', 'piano', 'otros']) if (hay(x)) k.push(x);
    const pre =
      { guitarra: ['guitarra'], charango: ['guitarra'], bajo: ['bajo'], piano: ['piano', 'voz'] }[ins] ||
      (ins === 'voz' ? ['voz'] : ['lead', 'voz']);
    return k.sort((a, b) => (pre.indexOf(a) + 1 || 9) - (pre.indexOf(b) + 1 || 9));
  }
  const vozDe = c => (c.mel?.length ? c.mel.map(([t, d, m]) => ({ t, d, m })) : abre(c.pis?.voz));
  const notas = (c, k) => (k === 'voz' ? vozDe(c) : k === 'lead' ? voces(vozDe(c), abre(c.pis?.otros)) : abre(c.pis?.[k]));
  const nombre = k => (k === 'lead' ? 'Voz y solos' : NOMBRE[k] || k);
  return { cierra, abre, depura, rejas, para, partes, notas, nombre, digita, NOMBRE, RANGO };
})();
if (typeof module !== 'undefined') module.exports = Arreglo;
