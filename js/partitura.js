// Partituras: lee MIDI y MusicXML, y escribe MusicXML a partir de acordes o de notas.
const Partitura = (() => {
  function deMidi(buf) {
    const v = new DataView(buf);
    if (v.getUint32(0) !== 0x4d546864) throw 0;
    const div = v.getUint16(12),
      nt = v.getUint16(10);
    let o = 8 + v.getUint32(4);
    const ev = [],
      tem = [{ k: 0, us: 5e5 }];
    let compas = 4,
      titulo = '';
    if (div & 0x8000) throw 0;
    for (let p = 0; p < nt && o < buf.byteLength; p++) {
      const fin = o + 8 + v.getUint32(o + 4);
      o += 8;
      let k = 0,
        st = 0;
      const act = {};
      const vl = () => {
        let n = 0,
          b;
        do {
          b = v.getUint8(o++);
          n = (n << 7) | (b & 127);
        } while (b & 128);
        return n;
      };
      while (o < fin) {
        k += vl();
        let b = v.getUint8(o);
        if (b & 128) {
          o++;
          if (b < 0xf0) st = b;
        } else b = st;
        if (b === 0xff) {
          const t = v.getUint8(o++),
            n = vl();
          if (t === 0x51) tem.push({ k, us: (v.getUint8(o) << 16) | v.getUint16(o + 1) });
          if (t === 0x58) compas = v.getUint8(o);
          if (t === 3 && p === 0) titulo = new TextDecoder().decode(new Uint8Array(buf, o, n));
          o += n;
        } else if (b >= 0xf0) o += vl();
        else {
          const c = b & 15,
            h = b & 0xf0,
            a = v.getUint8(o++),
            w = h === 0xc0 || h === 0xd0 ? 0 : v.getUint8(o++);
          if (c !== 9 && (h === 0x90 || h === 0x80)) {
            const id = c * 128 + a;
            if (act[id]) {
              ev.push({ k0: act[id].k, k1: k, m: a, p });
              delete act[id];
            }
            if (h === 0x90 && w) act[id] = { k };
          }
        }
      }
      o = fin;
    }
    tem.sort((a, b) => a.k - b.k);
    const seg = k => {
      let s = 0;
      for (let i = 0; i < tem.length; i++) {
        const z = tem[i + 1]?.k ?? Infinity;
        if (k <= tem[i].k) break;
        s += (((Math.min(k, z) - tem[i].k) / div) * tem[i].us) / 1e6;
      }
      return s;
    };
    return fin({
      notas: ev.map(e => ({ t: seg(e.k0), d: seg(e.k1) - seg(e.k0), m: e.m })),
      bpm: Math.round(6e7 / tem[tem.length > 1 ? 1 : 0].us),
      compas,
      titulo: titulo.trim(),
    });
  }
  const fin = p => {
    p.notas = p.notas
      .filter(n => n.d > 0.02)
      .sort((a, b) => a.t - b.t || a.m - b.m)
      .slice(0, 12000)
      .map(n => ({ t: +n.t.toFixed(3), d: +n.d.toFixed(3), m: n.m, ...(n.h && { h: n.h }) }));
    p.fin = +p.notas.reduce((f, n) => Math.max(f, n.t + n.d), 0).toFixed(2);
    return p;
  };
  function deXml(x) {
    const d = new DOMParser().parseFromString(x, 'text/xml');
    if (d.querySelector('parsererror') || !d.querySelector('score-partwise')) throw 0;
    const n = (e, s) => {
        const q = e.querySelector(s);
        return q ? +q.textContent : null;
      },
      notas = [],
      arm = [];
    let bpm = 0,
      compas = 4;
    const son = d.querySelector('sound[tempo]');
    bpm = son ? Math.round(+son.getAttribute('tempo')) : n(d, 'metronome per-minute') || 90;
    const s = 60 / bpm;
    [...d.querySelectorAll('score-partwise > part')].forEach((pt, ip) => {
      let div = 1,
        t = 0,
        tr = 0;
      const lig = {};
      for (const me of pt.querySelectorAll(':scope > measure')) {
        let c = t,
          mx = t,
          ini = t;
        for (const e of me.children) {
          if (e.tagName === 'attributes') {
            div = n(e, 'divisions') || div;
            const b = n(e, 'time beats'),
              bt = n(e, 'time beat-type');
            if (b) compas = Math.max(1, Math.round((b * 4) / (bt || 4)));
            const q = n(e, 'transpose chromatic');
            if (q != null) tr = q;
          } else if (e.tagName === 'backup') c -= n(e, 'duration') / div;
          else if (e.tagName === 'forward') {
            c += n(e, 'duration') / div;
            mx = Math.max(mx, c);
          } else if (e.tagName === 'harmony' && ip === 0) {
            const st = e.querySelector('root-step')?.textContent,
              al = n(e, 'root-alter') || 0,
              k = e.querySelector('kind')?.textContent || 'major';
            if (st)
              arm.push({
                t: c * s,
                c:
                  st +
                  (al > 0 ? '#' : al < 0 ? 'b' : '') +
                  ({
                    major: '',
                    minor: 'm',
                    dominant: '7',
                    'minor-seventh': 'm7',
                    'major-seventh': 'maj7',
                    diminished: 'dim',
                    'suspended-fourth': 'sus4',
                    'suspended-second': 'sus2',
                    augmented: 'aug',
                  }[k] ?? ''),
              });
          } else if (e.tagName === 'note') {
            if (e.querySelector('grace')) continue;
            const du = (n(e, 'duration') || 0) / div,
              ac = e.querySelector('chord');
            if (ac) c -= lig.u || 0;
            const p = e.querySelector('pitch');
            if (p) {
              const m =
                  { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[p.querySelector('step').textContent] +
                  (n(p, 'alter') || 0) +
                  12 * (n(p, 'octave') + 1) +
                  tr,
                tie = [...e.querySelectorAll('tie')].map(q => q.getAttribute('type')),
                h = n(e, 'staff') === 2 || ip ? 2 : 0;
              if (tie.includes('stop') && lig[m]) {
                lig[m].d += du * s;
                if (!tie.includes('start')) delete lig[m];
              } else {
                const o = { t: c * s, d: du * s, m, h };
                notas.push(o);
                if (tie.includes('start')) lig[m] = o;
              }
            }
            lig.u = du;
            c += du;
            mx = Math.max(mx, c);
          }
        }
        t = mx > ini ? mx : ini + compas;
      }
    });
    return fin({
      notas,
      arm,
      bpm,
      compas,
      titulo: (d.querySelector('work-title') || d.querySelector('movement-title'))?.textContent.trim() || '',
    });
  }
  // Acordes aproximados de una partitura, para que también tenga hoja
  function hoja(p) {
    const s = 60 / p.bpm,
      med = p.compas === 4 ? 2 : p.compas,
      cs = [];
    if (p.arm?.length) p.arm.forEach(a => cs.push(a));
    else
      for (let b = 0; b * s < p.fin; b += med) {
        const w = new Float32Array(12);
        let baj = 200;
        for (const n of p.notas) {
          const i = Math.min(n.t + n.d, (b + med) * s) - Math.max(n.t, b * s);
          if (i > 0.03) {
            w[n.m % 12] += i;
            if (n.m < baj) baj = n.m;
          }
        }
        let mj = null;
        for (let r = 0; r < 12; r++)
          for (const q of ['', 'm', '7', 'dim']) {
            const T = M.TIPOS[q];
            let v = 0;
            for (let k = 0; k < 12; k++) v += T.some(x => (x + r) % 12 === k) ? w[k] : -w[k] * 0.6;
            if (baj % 12 === r) v *= 1.2;
            if (q === '7' || q === 'dim') v *= 0.92;
            if (!mj || v > mj.v) mj = { v, r, q };
          }
        if (mj.v > 0) cs.push({ t: b * s, a: mj });
      }
    // tono: la escala que más notas contiene; mayor o menor según dónde descansa el bajo al final
    let k = null;
    if (p.notas.length) {
      const w = new Float32Array(12);
      p.notas.forEach(n => (w[n.m % 12] += n.d));
      let mj = -1,
        r = 0;
      for (let x = 0; x < 12; x++) {
        const v = [0, 2, 4, 5, 7, 9, 11].reduce((q, y) => q + w[(x + y) % 12], 0) + 0.1 * (w[x] + w[(x + 7) % 12]);
        if (v > mj) {
          mj = v;
          r = x;
        }
      }
      const u = p.notas.filter(n => n.t + n.d > p.fin - 0.1).sort((x, y) => x.m - y.m)[0],
        me = u && u.m % 12 === (r + 9) % 12;
      k = me ? { r: (r + 9) % 12, m: true } : { r, m: false };
    }
    k = k || { r: 0, m: false };
    const bem = M.usaBem(k),
      lim = [];
    for (const c of cs) {
      const n = c.c || M.escribir({ r: c.a.r, q: c.a.q, b: null }, bem);
      if (!lim.length || lim[lim.length - 1].c !== n) lim.push({ t: +c.t.toFixed(2), c: n });
    }
    const pul = [];
    for (let t = 0; t <= p.fin + s; t += s) pul.push(t);
    return { tono: M.nombreTono(k), ls: M.boceto({ compas: p.compas, fase: 0, pulsos: pul, dur: p.fin, acordes: lim }) };
  }
  // ---- escribir MusicXML. ev: por pentagrama, [{b, d, ms}] en semicorcheas, sin solaparse
  const DUR = [
    [16, 'whole'],
    [12, 'half', 1],
    [8, 'half'],
    [6, 'quarter', 1],
    [4, 'quarter'],
    [3, 'eighth', 1],
    [2, 'eighth'],
    [1, '16th'],
  ];
  const QUI = { mayor: [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5] };
  // meds: largo de cada compás en pulsos, si no todos miden lo mismo
  function xml({ titulo, manos, compas, k, bpm, arm, meds }) {
    const tot =
        meds?.length || Math.max(1, ...manos.map(m => Math.ceil(m.reduce((f, e) => Math.max(f, e.b + e.d), 0) / (compas * 4)))),
      bem = M.usaBem(k),
      fif = QUI.mayor[k.m ? M.mod(k.r + 3) : k.r],
      X = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const tono = m => {
      const n = M.nom(m, bem);
      return `<pitch><step>${n[0]}</step>${n[1] ? `<alter>${n[1] === '#' ? 1 : -1}</alter>` : ''}<octave>${Math.floor(m / 12) - 1}</octave></pitch>`;
    };
    const nota = (ms, d, st, a, z, l) => {
      const [, ty, dot] = DUR.find(x => x[0] === d);
      return (ms.length ? ms : [null])
        .map(
          (m, i) =>
            `<note>${i ? '<chord/>' : ''}${m == null ? '<rest/>' : tono(m)}<duration>${d}</duration>${m != null && a ? '<tie type="stop"/>' : ''}${m != null && z ? '<tie type="start"/>' : ''}<voice>${st}</voice><type>${ty}</type>${dot ? '<dot/>' : ''}<staff>${st}</staff>${m != null && (a || z) ? `<notations>${a ? '<tied type="stop"/>' : ''}${z ? '<tied type="start"/>' : ''}</notations>` : ''}${l && !i ? `<lyric number="1"><syllabic>single</syllabic><text>${X(l)}</text></lyric>` : ''}</note>`,
        )
        .join('');
    };
    const KIND = {
      '': 'major',
      m: 'minor',
      7: 'dominant',
      m7: 'minor-seventh',
      maj7: 'major-seventh',
      dim: 'diminished',
      sus4: 'suspended-fourth',
      sus2: 'suspended-second',
      aug: 'augmented',
    };
    let o = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${X(titulo)}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">`;
    for (let c = 0, c0 = 0, T = 0, an = compas; c < tot; c++) {
      c0 += T;
      T = (meds ? meds[c] : compas) * 4;
      o += `<measure number="${c + 1}">`;
      if (c && T / 4 !== an) o += `<attributes><time><beats>${T / 4}</beats><beat-type>4</beat-type></time></attributes>`;
      an = T / 4;
      if (!c)
        o += `<attributes><divisions>4</divisions><key><fifths>${fif}</fifths></key><time><beats>${an}</beats><beat-type>4</beat-type></time><staves>${manos.length}</staves><clef number="1"><sign>G</sign><line>2</line></clef>${manos[1] ? '<clef number="2"><sign>F</sign><line>4</line></clef>' : ''}</attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;
      manos.forEach((ev, st) => {
        if (st) o += `<backup><duration>${T}</duration></backup>`;
        let b = c0;
        const hs = st ? [] : (arm || []).filter(h => h.b >= c0 && h.b < c0 + T);
        const pon = (ms, d, a, z, l) => {
          let r = d,
            pri = true;
          while (r > 0) {
            while (hs.length && hs[0].b <= b) {
              const h = hs.shift(),
                n = M.nom(h.a.r, bem);
              o += `<harmony><root><root-step>${n[0]}</root-step>${n[1] ? `<root-alter>${n[1] === '#' ? 1 : -1}</root-alter>` : ''}</root><kind text="${X(h.a.q)}">${KIND[h.a.q] || 'major'}</kind></harmony>`;
            }
            const x = DUR.find(y => y[0] <= r)[0];
            o += nota(ms, x, st + 1, a || !pri, z || r > x, pri && l);
            r -= x;
            b += x;
            pri = false;
          }
        };
        for (const e of ev) {
          if (e.b + e.d <= c0 || e.b >= c0 + T) continue;
          const i = Math.max(e.b, c0),
            f = Math.min(e.b + e.d, c0 + T);
          if (i > b) pon([], i - b);
          if (f > b) pon(e.ms, f - b, e.b < c0, e.b + e.d > c0 + T, e.b >= c0 && e.l);
        }
        if (b < c0 + T) pon([], c0 + T - b);
      });
      o += '</measure>';
    }
    return o + '</part></score-partwise>';
  }
  // Agrupa notas sueltas en una voz por mano
  function voz(ns, s16) {
    const m = new Map();
    for (const n of ns) {
      const b = Math.round(n.t / s16),
        e = m.get(b) || { b, d: 1, ms: [] };
      if (!e.ms.includes(n.m)) e.ms.push(n.m);
      e.d = Math.max(e.d, Math.round(n.d / s16) || 1);
      m.set(b, e);
    }
    const l = [...m.values()].sort((a, b) => a.b - b.b);
    l.forEach((e, i) => {
      e.ms.sort((a, b) => a - b);
      if (l[i + 1]) e.d = Math.min(e.d, l[i + 1].b - e.b);
    });
    return l;
  }
  const mano = n => (n.h ? n.h === 2 : n.m < 60);
  const deNotas = (c, k, semis) => {
    const p = c.par,
      s = 15 / p.bpm,
      ns = p.notas.map(n => ({ ...n, m: n.m + semis })),
      a = ns.filter((n, i) => !mano(p.notas[i])),
      b = ns.filter((n, i) => mano(p.notas[i]));
    return xml({ titulo: c.titulo, manos: b.length ? [voz(a, s), voz(b, s)] : [voz(a, s)], compas: p.compas, k, bpm: p.bpm });
  };
  const der = a => {
      const t = M.TIPOS[a.q] || [0, 4, 7];
      return t
        .map(x => {
          let m = 60 + ((a.r + x) % 12);
          if (m > 69) m -= 12;
          return m;
        })
        .sort((x, y) => x - y);
    },
    izq = a => 36 + a.r + (a.r < 4 ? 12 : 0);
  // Partitura sobre los compases reales de la canción, aunque alguno venga cortado.
  // o: rejilla { t: pulsos, unos, comp }; mel: [{t, d, m}] y ac: [{t, a}], ya en el tono final; pal: palabras [{t, x}]
  // Devuelve { xml, hora }: hora(n) dice en qué segundo suena el pulso n de la partitura
  function deCancion({ titulo, o, k, bpm, mel, ac = [], pal = [], fin }) {
    const { t, comp } = o,
      paso = t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) : 60 / (bpm || 90),
      ult = Math.max(...ac.map(e => e.t), ...(mel || []).map(e => e.t + e.d), 0),
      hora = i => {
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
      ini = o.unos[0],
      meds = [];
    for (let i = 0; i < o.unos.length; i++) {
      const z = o.unos[i + 1] ?? o.unos[i] + comp;
      if (i && hora(o.unos[i]) > Math.max(ult, fin ? Math.min(fin, ult + 1) : 0) - 0.1) break;
      meds.push(Math.max(1, z - o.unos[i]));
    }
    const tot = meds.reduce((a, b) => a + b, 0) * 4,
      q = (x, g = 1) => Math.max(0, Math.round(((pulso(x) - ini) * 4) / g) * g),
      arm = [];
    for (const e of ac) {
      const b = q(e.t, 4);
      if (b >= tot) break;
      if (arm.length && b <= arm[arm.length - 1].b) arm.pop();
      const u = arm[arm.length - 1];
      if (!u || M.escribir(u.a) !== M.escribir(e.a)) arm.push({ b, a: e.a });
    }
    let manos;
    if (mel) {
      // se escribe en corcheas, y en semicorcheas solo donde de verdad hay dos notas seguidas
      const v = [],
        c8 = {};
      mel.forEach(n => (c8[q(n.t, 2)] = (c8[q(n.t, 2)] || 0) + 1));
      for (const n of mel) {
        const g = q(n.t, 2),
          b = c8[g] > 1 ? q(n.t) : g;
        if (b >= tot) break;
        if (v.length && b <= v[v.length - 1].b) {
          // dos notas en el mismo lugar: queda la más larga
          if (n.d > v[v.length - 1].n.d) v[v.length - 1] = { b: v[v.length - 1].b, n, ms: [n.m] };
        } else v.push({ b, n, ms: [n.m] });
      }
      v.forEach((e, i) => {
        const z = v[i + 1]?.b ?? tot;
        e.d = Math.max(1, Math.min(z, q(e.n.t + e.n.d, 2)) - e.b);
        // huecos cortos son respiración, no silencio escrito
        if (z - e.b - e.d <= 2) e.d = z - e.b;
        else if (e.d % 2 && !(e.b % 2)) e.d = Math.min(z - e.b, e.d + 1);
      });
      for (const p of pal) {
        const c = v.reduce((m, e) => (Math.abs(e.n.t - p.t) < Math.abs(m.n.t - p.t) ? e : m), v[0]);
        if (c && Math.abs(c.n.t - p.t) < 0.35) c.l = c.l ? c.l + ' ' + p.x : p.x;
      }
      manos = [v];
    } else {
      const a = [],
        b = [];
      arm.forEach((e, i) => {
        const d = (arm[i + 1]?.b ?? tot) - e.b;
        a.push({ b: e.b, d, ms: der(e.a) });
        b.push({ b: e.b, d, ms: [izq(e.a)] });
      });
      manos = [a, b];
    }
    return {
      xml: xml({ titulo, manos, compas: comp, k, bpm: bpm || Math.round(60 / paso), arm, meds }),
      hora: n => hora(ini + n),
    };
  }
  return { deMidi, deXml, hoja, deNotas, deCancion, der, izq, mano };
})();
