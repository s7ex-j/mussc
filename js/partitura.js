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
    6: 'major-sixth',
    m6: 'minor-sixth',
    9: 'dominant-ninth',
    m9: 'minor-ninth',
    maj9: 'major-ninth',
    m7b5: 'half-diminished',
    dim7: 'diminished-seventh',
    mmaj7: 'major-minor',
    5: 'power',
    add9: ['major', 9],
    '7sus4': ['suspended-fourth', 7],
  };
  const X = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  // Una o varias partes a la vez. partes: [{ n: nombre, manos, pent }]
  // manos: golpes de cada pentagrama [{b, d, ms, l, cu, sl}]; l: letra [[línea, texto, sílaba]]; sl: ligadura que abre o cierra.
  //   Una mano con .v2 lleva una segunda voz. pent: cómo es cada pentagrama {clave, oct, cuerdas, raya}
  // meds: largo de cada compás en pulsos, si no todos miden lo mismo; marcas: nombre de cada parte de la canción
  function xml({ titulo, partes, manos, pent, compas, k, bpm, arm, meds, marcas = [], instr = 'Piano', fila = 0 }) {
    partes ||= [{ n: instr, manos, pent }];
    const todas = partes.flatMap(p => p.manos),
      tot =
        meds?.length || Math.max(1, ...todas.map(m => Math.ceil(m.reduce((f, e) => Math.max(f, e.b + e.d), 0) / (compas * 4)))),
      bem = M.usaBem(k),
      fif = QUI.mayor[k.m ? M.mod(k.r + 3) : k.r];
    const alt = n => (n[1] ? (n[1] === '#' ? 1 : -1) : 0),
      acorde = b => {
        let a = null;
        for (const h of arm || []) {
          if (h.b > b) break;
          a = h.a;
        }
        return a;
      };
    // el nombre de cada nota depende del acorde que suena: C# en un A7, aunque el tono lleve bemoles
    const tono = (m, b) => {
      const n = typeof Armonia === 'undefined' ? M.nom(m, bem) : Armonia.deletrea(m, acorde(b), bem),
        o = Math.floor((m - alt(n)) / 12) - 1;
      return `<pitch><step>${n[0]}</step>${alt(n) ? `<alter>${alt(n)}</alter>` : ''}<octave>${o}</octave></pitch>`;
    };
    const nota = (P, st, vz, e, d, b, a, z, ini, fin) => {
      const [, ty, dot] = DUR.find(x => x[0] === d),
        { ms = [], cu } = e;
      return (ms.length ? ms : [null])
        .map((m, i) => {
          const nt = [
            m != null && a ? '<tied type="stop"/>' : '',
            m != null && z ? '<tied type="start"/>' : '',
            !i && ini && e.sl === 'start' ? '<slur type="start" number="1"/>' : '',
            !i && fin && e.sl === 'stop' ? '<slur type="stop" number="1"/>' : '',
            P.cuerdas && cu?.[i]
              ? `<technical><string>${P.cuerdas.length - cu[i].s}</string><fret>${cu[i].f}</fret></technical>`
              : '',
          ].join('');
          return `<note${e.no ? ' print-object="no"' : ''}>${i ? '<chord/>' : ''}${m == null ? '<rest/>' : P.raya ? '<pitch><step>B</step><octave>4</octave></pitch>' : tono(m, b)}<duration>${d}</duration>${m != null && a ? '<tie type="stop"/>' : ''}${m != null && z ? '<tie type="start"/>' : ''}<voice>${(st - 1) * 4 + vz}</voice><type>${ty}</type>${dot ? '<dot/>' : ''}${e.pl && m != null && d < 16 ? `<stem>${e.pl}</stem>` : ''}${P.raya && m != null ? '<notehead>slash</notehead>' : ''}<staff>${st}</staff>${nt ? `<notations>${nt}</notations>` : ''}${
            e.l && !i && ini
              ? (Array.isArray(e.l) ? e.l : [[1, e.l]])
                  .map(([n, x, s]) => `<lyric number="${n}"><syllabic>${s || 'single'}</syllabic><text>${X(x)}</text></lyric>`)
                  .join('')
              : ''
          }</note>`;
        })
        .join('');
    };
    let o = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${X(titulo)}</work-title></work><part-list>${partes.map((p, i) => `<score-part id="P${i + 1}"><part-name>${X(p.n)}</part-name></score-part>`).join('')}</part-list>`;
    partes.forEach((pa, ip) => {
      const ma = pa.manos,
        pe = pa.pent || ma.map((_, i) => ({ clave: i ? 'F' : 'G' }));
      const claves = pe
          .map(
            (p, i) =>
              `<clef number="${i + 1}"><sign>${p.cuerdas ? 'TAB' : p.clave || 'G'}</sign><line>${p.cuerdas ? 5 : p.clave === 'F' ? 4 : 2}</line>${p.oct ? `<clef-octave-change>${p.oct}</clef-octave-change>` : ''}</clef>`,
          )
          .join(''),
        cuerdas = pe
          .map((p, i) =>
            p.cuerdas
              ? `<staff-details number="${i + 1}"><staff-lines>${p.cuerdas.length}</staff-lines>${p.cuerdas
                  .map(
                    (m, q) =>
                      `<staff-tuning line="${q + 1}"><tuning-step>${M.nom(m)[0]}</tuning-step>${M.nom(m)[1] ? '<tuning-alter>1</tuning-alter>' : ''}<tuning-octave>${Math.floor(m / 12) - 1}</tuning-octave></staff-tuning>`,
                  )
                  .join('')}</staff-details>`
              : '',
          )
          .join('');
      o += `<part id="P${ip + 1}">`;
      for (let c = 0, c0 = 0, T = 0, an = compas; c < tot; c++) {
        c0 += T;
        T = (meds ? meds[c] : compas) * 4;
        o += `<measure number="${c + 1}">`;
        if (fila && c && c % fila === 0 && !ip) o += '<print new-system="yes"/>';
        if (c && T / 4 !== an) o += `<attributes><time><beats>${T / 4}</beats><beat-type>4</beat-type></time></attributes>`;
        an = T / 4;
        if (!c) {
          o += `<attributes><divisions>4</divisions><key><fifths>${fif}</fifths></key><time><beats>${an}</beats><beat-type>4</beat-type></time><staves>${ma.length}</staves>${claves}${cuerdas}</attributes>`;
          if (!ip)
            o += `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;
        }
        const nm = x => marcas.find(y => y.b >= x - 2 && y.b < x + 2),
          mc = !ip && marcas.find(x => x.b >= c0 - 2 && x.b < c0 + T - 2);
        if (mc)
          o += `<direction placement="above"><direction-type><rehearsal>${X(mc.n)}</rehearsal></direction-type></direction>`;
        let vez = 0;
        ma.forEach((mn, st) => {
          for (const [q, ev] of [mn, mn.v2].entries()) {
            if (!ev) continue;
            if (vez++) o += `<backup><duration>${T}</duration></backup>`;
            let b = c0;
            const hs = ip || st || q ? [] : (arm || []).filter(h => h.b >= c0 && h.b < c0 + T);
            const pon = (e, d, a, z) => {
              let r = d,
                pri = true;
              while (r > 0) {
                while (hs.length && hs[0].b <= b) {
                  const h = hs.shift(),
                    n = M.nom(h.a.r, bem),
                    [kd, gr] = [KIND[h.a.q] || 'major'].flat(),
                    bj = h.a.b != null && h.a.b !== h.a.r && M.nom(h.a.b, bem);
                  o += `<harmony><root><root-step>${n[0]}</root-step>${alt(n) ? `<root-alter>${alt(n)}</root-alter>` : ''}</root><kind text="${X(h.a.q)}">${kd}</kind>${bj ? `<bass><bass-step>${bj[0]}</bass-step>${alt(bj) ? `<bass-alter>${alt(bj)}</bass-alter>` : ''}</bass>` : ''}${gr ? `<degree><degree-value>${gr}</degree-value><degree-alter>0</degree-alter><degree-type>add</degree-type></degree>` : ''}</harmony>`;
                }
                // un acorde que cambia a mitad de una nota larga parte la nota para caer en su sitio
                const tope = hs.length && hs[0].b > b ? Math.min(r, hs[0].b - b) : r;
                const x = DUR.find(y => y[0] <= tope)[0];
                o += nota(pe[st], st + 1, q + 1, e, x, b, a || !pri, z || r > x, pri && !a, r === x && !z);
                r -= x;
                b += x;
                pri = false;
              }
            };
            // en la segunda voz los silencios no se escriben: ensucian y no dicen nada
            const cal = q ? { no: 1 } : {};
            for (const e of ev) {
              if (e.b + e.d <= c0 || e.b >= c0 + T) continue;
              const i = Math.max(e.b, c0),
                f = Math.min(e.b + e.d, c0 + T);
              if (i > b) pon(cal, i - b);
              if (f > b) pon(e, f - b, e.b < c0, e.b + e.d > c0 + T);
            }
            if (b < c0 + T) pon(cal, c0 + T - b);
          }
        });
        // doble barra donde cambia la parte y barra final al terminar
        const bar = c === tot - 1 ? 'light-heavy' : nm(c0 + T) ? 'light-light' : '';
        if (bar) o += `<barline location="right"><bar-style>${bar}</bar-style></barline>`;
        o += '</measure>';
      }
      o += '</part>';
    });
    return o + '</score-partwise>';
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
  // Reparte la letra en sílabas bajo las notas. Si a una palabra le sobran notas, van ligadas a su última sílaba
  function canta(ev, pal, pon) {
    const sl = new Map(),
      en = [];
    for (const p of pal) {
      let i = 0;
      ev.forEach((e, k) => Math.abs(e.t - p.t) < Math.abs(ev[i].t - p.t) && (i = k));
      if (ev[i] && Math.abs(ev[i].t - p.t) < 0.35) en.push([i, p.x]);
    }
    en.forEach(([i, x], q) => {
      const z = en[q + 1]?.[0] ?? ev.length;
      if (z <= i) return pon(ev[i], x);
      let f = i + 1;
      // una pausa de más de un pulso termina la palabra
      while (f < z && ev[f].b - (ev[f - 1].b + ev[f - 1].d) < 4) f++;
      const S = typeof Armonia === 'undefined' ? [x] : Armonia.silabas(x),
        n = Math.min(S.length, f - i);
      for (let k = 0; k < n; k++)
        pon(
          ev[i + k],
          k === n - 1 ? S.slice(k).join('') : S[k],
          n === 1 ? 'single' : !k ? 'begin' : k === n - 1 ? 'end' : 'middle',
        );
      if (f - i > n && f - i - n < 7) {
        sl.set(ev[i + n - 1], 'start');
        sl.set(ev[f - 1], 'stop');
      }
    });
    return sl;
  }
  // Guitarra a dos voces: el pulgar, con el palo hacia abajo y dejando sonar, y los demás dedos encima
  function dosVoces(w, R) {
    const gr = e => {
      const n = e.ms.filter((m, i) => (e.cu ? e.cu[i].s < 3 : m < 55));
      return n.length && (e.ms.length > n.length || e.b % 4 === 0) ? n.slice(0, 1) : [];
    };
    const a = [],
      b = [];
    for (const e of w) {
      const g = gr(e),
        r = e.ms.filter(m => !g.includes(m));
      if (g.length) b.push({ b: e.b, d: 16, ms: g, pl: 'down' });
      a.push({ ...e, ms: r, pl: 'up' });
    }
    if (b.length < 4) return w;
    // el bajo suena hasta el siguiente bajo o hasta la barra
    let c0 = 0,
      i = 0;
    for (const m of R.meds) {
      const z = c0 + m * 4;
      for (; i < b.length && b[i].b < z; i++) b[i].d = Math.min(z, b[i + 1]?.b ?? z) - b[i].b;
      c0 = z;
    }
    a.v2 = b;
    return a;
  }
  // Una parte de la partitura de banda. p: { n, ev, ins, letra, ritmo }
  function una(p, R, pal) {
    if (p.ritmo) return { n: p.n, manos: [p.ritmo], pent: [{ raya: 1 }] };
    const I = M.INSTR[p.ins] || {},
      L = new Map(),
      sl = p.letra ? canta(p.ev, pal, (e, x, s) => (L.has(e) ? (L.get(e)[0][1] += ' ' + x) : L.set(e, [[1, x, s]]))) : new Map(),
      w = p.ev.map(e => ({ ...e, l: L.get(e), sl: sl.get(e), cu: null }));
    if (I.te) {
      const f = g => w.map(e => ({ ...e, ms: e.ms.filter(g), l: null })).filter(e => e.ms.length);
      const la = [f(m => m >= 60), f(m => m < 60)];
      la.forEach(l => l.forEach((e, i) => (e.d = Math.max(1, Math.min(e.d, (l[i + 1]?.b ?? R.tot) - e.b)))));
      return { n: p.n, manos: la };
    }
    const md = w.map(e => e.ms[0]).sort((a, b) => a - b)[w.length >> 1] || 72;
    return {
      n: p.n,
      manos: [w],
      pent: [
        { clave: I.bajo ? 'F' : 'G', oct: I.bajo || (I.mi && p.ins !== 'charango') || (p.ins === 'voz' && md < 60) ? -1 : 0 },
      ],
    };
  }
  // Ritmo de la guitarra sin decir qué cuerdas: rayas donde ataca. Sin su pista, una por pulso
  function rasgueo(ev, R, arm) {
    const at = new Set((ev || []).map(e => e.b)),
      ca = new Set(arm.map(e => e.b)),
      o = [];
    let c0 = 0;
    for (const m of R.meds) {
      const z = c0 + m * 4,
        // menos de dos ataques: el compás se escribe por pulsos
        l = [...at].filter(b => b >= c0 && b < z),
        q = new Set(l.length > 1 ? l : Array.from({ length: m }, (_, i) => c0 + i * 4));
      q.add(c0);
      for (const b of ca) if (b >= c0 && b < z) q.add(b);
      const g = [...q].sort((a, b) => a - b);
      g.forEach((b, i) => {
        // nunca más larga que un pulso y medio, para que se vea dónde va la mano
        o.push({ b, d: Math.min((g[i + 1] ?? z) - b, 8), ms: [71] });
      });
      c0 = z;
    }
    return o;
  }
  // Partitura para un instrumento, sobre los compases reales de la canción aunque alguno venga cortado.
  // o: rejilla { t: pulsos, unos, comp }; ev: golpes de Arreglo.para, o nada para escribir acordes y bajo;
  // ac: [{t, a}]; tr: cuánto más arriba se escribe; pal: palabras [{t, x}]; marcas: [{t, n}]
  // Devuelve { xml, hora }: hora(n) dice en qué segundo suena el pulso n de la partitura
  function deCancion({
    titulo,
    o,
    k,
    bpm,
    ev,
    ins,
    tr = 0,
    ac = [],
    pal = [],
    marcas = [],
    fin,
    lat,
    fila,
    parte,
    detalle,
    varias,
  }) {
    const R = Arreglo.rejas(o, fin, bpm),
      I = M.INSTR[ins] || {},
      en = (x, g = 1) => Math.max(0, Math.round(R.donde(x) / g) * g),
      arm = [];
    for (const e of ac) {
      const b = en(e.t, 4);
      if (b >= R.tot) break;
      if (arm.length && b <= arm[arm.length - 1].b) arm.pop();
      const u = arm[arm.length - 1];
      if (!u || M.escribir(u.a) !== M.escribir(e.a)) arm.push({ b, a: e.a });
    }
    let manos, pent, partes;
    if (varias) partes = varias(R, arm).map(p => una(p, R, pal));
    else if (!ev) {
      const a = [],
        b = [];
      arm.forEach((e, i) => {
        const d = (arm[i + 1]?.b ?? R.tot) - e.b;
        a.push({ b: e.b, d, ms: der(e.a) });
        b.push({ b: e.b, d, ms: [izq(e.a)] });
      });
      manos = [a, b];
    } else {
      const L = new Map(),
        pon = (e, n, x, s) => {
          const l = L.get(e) || [],
            y = l.find(q => q[0] === n);
          y ? (y[1] += ' ' + x) : l.push([n, x, s]);
          L.set(e, l);
        };
      let nv = 1;
      if (ins === 'zampona') {
        ev.forEach(e => {
          const q = M.tubo(e.ms[0]);
          pon(e, 1, q && !q.f ? q.n : q ? '·' : '×');
          pon(e, 2, q && q.f ? q.n : '·');
        });
        nv = 3;
      } else if (ins === 'quena' || ins === 'flauta') {
        ev.forEach(e => pon(e, 1, M.nom(e.ms[0] + tr, M.usaBem(k), lat)));
        nv = 2;
      }
      const SL = canta(ev, pal, (e, x, s) => pon(e, nv, x, s));
      const w = ev.map(e => ({ ...e, ms: e.ms.map(m => m + tr), l: L.get(e)?.sort((a, b) => a[0] - b[0]), sl: SL.get(e) }));
      if (I.te && /voz|lead|subida/.test(parte || '')) {
        // melodía en la derecha y el acorde sostenido en la izquierda
        manos = [
          w,
          arm.map((e, i) => {
            const t = M.TIPOS[e.a.q] || [0, 4, 7],
              b = 40 + M.mod(e.a.r - 4);
            return {
              b: e.b,
              d: (arm[i + 1]?.b ?? R.tot) - e.b,
              ms: [b, b + t[2], ...(b + t[1] + 12 < 62 ? [b + t[1] + 12] : [])],
            };
          }),
        ];
      } else if (I.te) {
        const parte = (f, r) => {
          const l = w.map(e => ({ ...e, ms: e.ms.filter(f), l: r ? e.l : null })).filter(e => e.ms.length);
          l.forEach(
            (e, i) => (e.d = Math.min(R.tot - e.b, Math.max(1, Math.min(e.d + (r ? 0 : 4), (l[i + 1]?.b ?? R.tot) - e.b)))),
          );
          return l;
        };
        manos = [parte(m => m >= 60, 1), parte(m => m < 60)];
      } else if (I.mi) {
        // la guitarra y el bajo se escriben una octava arriba de como suenan: lo dice el 8 bajo la clave
        manos = [detalle && ins === 'guitarra' ? dosVoces(w, R) : w, w];
        pent = [{ clave: I.bajo ? 'F' : 'G', oct: ins === 'charango' ? 0 : -1 }, { cuerdas: I.mi }];
      } else {
        const md = w.map(e => e.ms[0]).sort((a, b) => a - b)[w.length >> 1] || 72,
          oc = ins === 'voz' ? 12 * Math.max(0, Math.ceil((67 - md) / 12)) : 0;
        if (oc === 12) {
          // la voz grave se escribe en clave de Sol con un 8 debajo: suena una octava más abajo
          manos = [w];
          pent = [{ clave: 'G', oct: -1 }];
        } else manos = [w.map(e => ({ ...e, ms: e.ms.map(m => m + oc) }))];
      }
    }
    return {
      xml: xml({
        titulo,
        partes,
        manos,
        pent,
        compas: o.comp,
        k,
        bpm: bpm || Math.round(60 / R.paso),
        arm,
        meds: R.meds,
        marcas: marcas.map(x => ({ b: en(x.t, 4), n: x.n })),
        instr: I.n,
        fila,
      }),
      hora: R.hora,
    };
  }
  return { deMidi, deXml, hoja, deNotas, deCancion, der, izq, mano, rasgueo };
})();
if (typeof module !== 'undefined') module.exports = Partitura;
