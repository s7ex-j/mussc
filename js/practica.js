// Práctica individual: notas o acordes que caen, y escucha por micrófono, MIDI o toque en pantalla.
const Practica = (() => {
  const el = document.querySelector('#practica');
  let U,
    c,
    N,
    pasos,
    t,
    vel = 1,
    anda = false,
    espera = true,
    guia = true,
    ult = 0,
    k = 0,
    ok = 0,
    mal = 0,
    raf,
    cv,
    g,
    W,
    H,
    teclas = [],
    suena = new Map(),
    mic = null,
    midi = null,
    oida = 0,
    izqM = new Set(),
    cue = null,
    pul = new Map();
  const INK = '#16181d',
    C = ['#8f96a3', '#ffe14d', '#6f9bff', '#6f9bff', '#6f9bff', '#6f9bff', '#6f9bff', '#6f9bff'],
    negra = m => [1, 3, 6, 8, 10].includes(m % 12);
  const une = u => (U = u);
  function prepara() {
    const s = c.semis || 0,
      T = U.tiempos(c),
      k0 = M.leerTono(c.tono) || { r: 0, m: false },
      F = U.fin(c),
      I = M.INSTR[U.instr()];
    cue = null;
    if (c.par) {
      N = c.par.notas.map(n => ({ t: n.t, d: n.d, m: n.m + s, g: Partitura.mano(n) ? 4 : 1 }));
    } else {
      N = [];
      const cp = U.capo(c);
      if (I.cu) cue = I;
      T.forEach((e, i) => {
        const a0 = M.leer(e.x.c);
        if (!a0) return;
        const a = M.mover(a0, s),
          d = (T[i + 1]?.t ?? F) - e.t,
          gr = M.grado(a0, k0),
          b = { t: e.t, d: Math.max(0.15, d - 0.06), g: gr };
        if (cue) {
          const v = M.mover(U.P.simple ? M.simple(a) : a, -cp),
            f = M.postura(v, U.instr()) || [];
          f.forEach((x, q) => {
            if (x != null)
              N.push({
                ...b,
                m: I.cu[q] + x + cp + (I.bajo ? 36 : 48),
                cu: q,
                f: x,
                n: M.escribir(v, M.usaBem(M.moverTono(k0, s - cp)), U.P.lat),
              });
          });
        } else {
          Partitura.der(a).forEach(m => N.push({ ...b, m }));
          N.push({ ...b, m: Partitura.izq(a), g: gr });
        }
      });
    }
    pasos = [];
    for (const n of N) {
      const u = pasos[pasos.length - 1];
      if (u && n.t - u.t < 0.045) u.ns.push(n);
      else pasos.push({ t: n.t, ns: [n] });
    }
    pasos.forEach(p => {
      p.pc = [...new Set(p.ns.map(n => n.m % 12))];
    });
  }
  function abrir(x) {
    c = x;
    prepara();
    if (!pasos.length) return U.aviso('Para practicar, la canción necesita tiempos. Agrega el audio o sube una partitura.');
    t = pasos[0].t - 2;
    k = ok = mal = 0;
    anda = false;
    izqM.clear();
    el.hidden = false;
    document.body.style.overflow = 'hidden';
    const mdi = navigator.requestMIDIAccess && (!document.featurePolicy || document.featurePolicy.allowsFeature('midi'));
    el.innerHTML = `<div class="arr"><div><h2>${U.esc(c.titulo)}</h2><small>${cue ? cue.n + (U.capo(c) ? ', capo en traste ' + U.capo(c) : '') : 'Piano'}, suena en ${U.nt(U.tonoGrupo(c))}</small></div><span id="pMar" aria-label="Aciertos">0</span><button data-p="cerrar">Salir</button></div><canvas></canvas>
    <div class="aba"><button class="f" data-p="anda">Empezar</button><button data-p="modo" aria-pressed="true">Esperar a que toque bien</button><button data-p="guia" aria-pressed="true">Oír la guía</button><select id="pVel" aria-label="Velocidad">${[0.4, 0.5, 0.6, 0.75, 0.9, 1].map(v => `<option value="${v}" ${v === vel ? 'selected' : ''}>${Math.round(v * 100)} %</option>`).join('')}</select><button data-p="atras">Volver 5 s</button><span class="g"></span><button data-p="mic">Escuchar mi instrumento</button>${mdi ? '<button data-p="midi">Conectar teclado MIDI</button>' : ''}</div>`;
    cv = el.querySelector('canvas');
    g = cv.getContext('2d');
    mide();
    ult = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(cuadro);
  }
  const ro = new ResizeObserver(() => mide());
  function mide() {
    if (!cv?.isConnected) return;
    ro.observe(cv);
    const d = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth;
    H = cv.clientHeight;
    cv.width = W * d;
    cv.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    if (cue) return;
    let a = Math.min(...N.map(n => n.m)),
      b = Math.max(...N.map(n => n.m));
    a = Math.floor(a / 12) * 12;
    b = Math.max(a + 23, Math.ceil((b + 1) / 12) * 12 - 1);
    const bl = [];
    for (let m = a; m <= b; m++) if (!negra(m)) bl.push(m);
    const w = W / bl.length;
    teclas = [];
    for (let m = a; m <= b; m++) {
      const i = bl.filter(x => x < m).length;
      teclas[m] = negra(m) ? { x: i * w - w * 0.3, w: w * 0.6, n: 1 } : { x: i * w, w };
    }
  }
  const base = () => (cue ? H - 74 : H - Math.min(130, H * 0.26));
  function cuadro(ah) {
    raf = requestAnimationFrame(cuadro);
    const dt = Math.min(0.1, (ah - ult) / 1000);
    ult = ah;
    if (mic) oye();
    if (anda) {
      const p = pasos[k];
      let n = t + dt * vel;
      if (p && n >= p.t) {
        if (espera) {
          n = p.t;
          if (!p.av) {
            p.av = 1;
            oida = 0;
            if (guia) toca(p, 0.1);
          }
        } else {
          if (guia) toca(p);
          while (pasos[k] && n >= pasos[k].t) {
            if (!pasos[k].ok) mal++;
            k++;
          }
          marca();
        }
      }
      t = n;
      if (t > U.fin(c) + 1 || (!pasos[k] && t > pasos[pasos.length - 1].t + 3)) {
        anda = false;
        bot();
        const tot = ok + mal;
        U.aviso(
          espera || (!mic && !midi) ? `Terminaste la canción: ${ok} de ${pasos.length} pasos.` : `Acertaste ${ok} de ${tot}.`,
          7000,
        );
        t = pasos[0].t - 2;
        k = ok = mal = 0;
        pasos.forEach(p => {
          p.ok = p.av = 0;
        });
      }
    }
    dibuja();
  }
  const toca = (p, v = 0.14) =>
    p.ns.forEach(n => A.suena(n.m, 0, Math.min(2.5, n.d / vel + 0.1), (v / Math.sqrt(p.ns.length)) * 1.5));
  const marca = () => {
      const m = el.querySelector('#pMar');
      if (m) m.textContent = ok;
    },
    bot = () => {
      const b = el.querySelector('[data-p=anda]');
      if (b) b.textContent = anda ? 'Pausa' : 'Seguir';
    };
  function acierto() {
    const p = pasos[k];
    if (!p || !anda) return;
    if (espera ? t < p.t - 0.35 : Math.abs(t - p.t) > 0.35) return;
    p.ok = 1;
    ok++;
    izqM.clear();
    oida = 0;
    ultA = performance.now();
    if (espera) {
      if (t < p.t) t = p.t;
      k++;
    }
    marca();
    for (const n of p.ns) pul.set(n.m, performance.now());
  }
  let ultA = 0;
  function nota(m) {
    suena.set(m, 1);
    const p = pasos[k];
    if (!p) return;
    if (p.ns.some(n => n.m % 12 === m % 12)) {
      izqM.add(m % 12);
      if (p.pc.every(x => izqM.has(x))) acierto();
    } else pul.set(-m, performance.now());
  }
  // Micrófono: compara la energía de las 12 notas con las que pide el paso
  let niv = 0,
    bajo = 1;
  const TRI = [];
  for (let r = 0; r < 12; r++)
    for (const q of [
      [0, 4, 7],
      [0, 3, 7],
    ])
      TRI.push(q.map(x => (x + r) % 12));
  const parecido = (cr, pcs) => pcs.reduce((s, x) => s + cr[x], 0) / Math.sqrt(pcs.length);
  function oye() {
    const { an, f, sr } = mic,
      p = pasos[k],
      hz = sr / an.fftSize;
    an.getFloatFrequencyData(f);
    const i0 = Math.ceil(75 / hz),
      i1 = Math.floor(1100 / hz);
    let mx = -200;
    for (let i = i0; i < i1; i++) mx = Math.max(mx, f[i]);
    const cr = new Float32Array(12);
    let e = 0;
    for (let i = i0; i < i1; i++)
      if (f[i] > mx - 36 && f[i] > f[i - 1] && f[i] >= f[i + 1]) {
        const q = i + (0.5 * (f[i - 1] - f[i + 1])) / (f[i - 1] - 2 * f[i] + f[i + 1] || 1),
          m = 69 + 12 * Math.log2((q * hz) / 440),
          a = 10 ** (f[i] / 40);
        if (Math.abs(m - Math.round(m)) < 0.4) cr[((Math.round(m) % 12) + 12) % 12] += a;
      }
    e = 10 ** (mx / 20);
    niv = e;
    const h = performance.now();
    if (e < bajo) bajo = e;
    else bajo *= 1.004;
    if (!p || !anda || mx < -62 || h - ultA < 220) {
      oida = 0;
      return;
    }
    let s2 = 0;
    for (const x of cr) s2 += x * x;
    s2 = Math.sqrt(s2) || 1;
    const v = parecido(cr, p.pc) / s2;
    let bien;
    if (p.pc.length > 2) {
      const mj = Math.max(...TRI.map(x => parecido(cr, x))) / s2;
      const base = p.pc.length > 3 ? parecido(cr, p.pc) / s2 : v;
      bien = base > 0.6 && base >= mj * 0.97;
    } else {
      const top = Math.max(...cr);
      bien = p.pc.every(x => cr[x] > top * 0.45) && v > 0.5;
    }
    const igual = pasos[k - 1]?.ok && pasos[k - 1].pc.join() === p.pc.join(),
      nuevo = !igual || e > bajo * 1.6; // un acorde repetido necesita otro ataque
    oida = bien && nuevo ? oida + 1 : 0;
    if (oida >= 4) {
      bajo = e;
      acierto();
    }
  }
  async function ponMic(b) {
    if (mic) {
      mic.st.getTracks().forEach(x => x.stop());
      mic = null;
      b.textContent = 'Escuchar mi instrumento';
      return;
    }
    try {
      const st = await A.mic(),
        x = A.cx(),
        an = x.createAnalyser();
      an.fftSize = 16384;
      an.smoothingTimeConstant = 0;
      x.createMediaStreamSource(st).connect(an);
      mic = { st, an, f: new Float32Array(an.frequencyBinCount), sr: x.sampleRate };
      guia = false;
      el.querySelector('[data-p=guia]').setAttribute('aria-pressed', false);
      b.textContent = 'Dejar de escuchar';
      U.aviso('Te escucho. Apagué la guía para no confundirla con tu instrumento.', 5000);
    } catch {
      U.aviso('El micrófono no está disponible aquí. Abre la página en el navegador, o toca las teclas en pantalla.', 7000);
    }
  }
  async function ponMidi() {
    try {
      midi = await navigator.requestMIDIAccess();
      const con = () => {
        let n = 0;
        for (const i of midi.inputs.values()) {
          n++;
          i.onmidimessage = e => {
            const [s, m, v] = e.data,
              h = s & 0xf0;
            if (h === 0x90 && v) nota(m);
            else if (h === 0x80 || h === 0x90) suena.delete(m);
          };
        }
        return n;
      };
      midi.onstatechange = con;
      const n = con();
      U.aviso(n ? 'Teclado conectado.' : 'No veo ningún teclado. Conéctalo por USB y lo detecto solo.', 5000);
    } catch {
      midi = null;
      U.aviso('El navegador no dejó usar MIDI aquí. Usa el micrófono.', 6000);
    }
  }
  function dibuja() {
    const B = base(),
      V = Math.max(90, B / 3.6);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1d1f23';
    g.fillRect(0, 0, W, H);
    const p = pasos[k],
      ya = performance.now();
    const red = (x, y, w, h, r) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
    };
    if (cue) {
      const n = cue.cu.length,
        an = Math.min(110, (W - 110) / (n - 1)),
        x0 = Math.min(W / 2 - (an * (n - 1)) / 2, W - 82 - an * (n - 1));
      g.strokeStyle = '#565c68';
      g.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        g.beginPath();
        g.moveTo(x0 + i * an, 0);
        g.lineTo(x0 + i * an, B);
        g.stroke();
      }
      g.fillStyle = '#f4f5f6';
      g.fillRect(x0 - 34, B - 2, an * (n - 1) + 68, 3);
      for (const q of pasos) {
        const y = B - (q.t - t) * V;
        if (y < -40 || (y > B + 6 && q !== p)) continue;
        const xs = q.ns.map(m => m.cu),
          a = x0 + Math.min(...xs) * an,
          z = x0 + Math.max(...xs) * an,
          yy = Math.min(y, B);
        g.fillStyle = C[q.ns[0].g] + '55';
        red(a - 26, yy - 26, z - a + 52, 52, 26);
        g.fill();
        for (const m of q.ns) {
          g.fillStyle = C[m.g];
          g.beginPath();
          g.arc(x0 + m.cu * an, yy, 21, 0, 7);
          g.fill();
          g.fillStyle = INK;
          g.font = '400 22px Gabarito,sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(m.f, x0 + m.cu * an, yy + 1);
        }
        const w = q.ns[0].n;
        if (w) {
          g.fillStyle = '#f4f5f6';
          g.font = '600 18px Figtree,sans-serif';
          g.textAlign = 'left';
          const xt = z + 34;
          g.fillText(w, Math.min(W - 48, xt), yy);
        }
      }
      g.fillStyle = '#b4b9c2';
      g.font = '600 16px Figtree,sans-serif';
      g.textAlign = 'center';
      cue.cu.forEach((m, i) => g.fillText(M.nom(m, false, U.P.lat), x0 + i * an, H - 32));
      g.fillStyle = '#b4b9c2';
    } else {
      for (let m = 0; m < teclas.length; m++)
        if (teclas[m] && m % 12 === 0) {
          g.fillStyle = '#2a2d33';
          g.fillRect(teclas[m].x, 0, 1, B);
        }
      for (const n of N) {
        const y = B - (n.t - t) * V,
          h = Math.max(8, n.d * V - 3),
          q = teclas[n.m];
        if (!q || y < 0 || y - h > B) continue;
        g.fillStyle = C[n.g];
        red(q.x + 1, Math.max(-9, y - h), q.w - 2, Math.min(B, y) - Math.max(-9, y - h), 5);
        g.fill();
      }
      const act = new Set(p && t >= p.t - 0.02 ? p.ns.map(n => n.m) : []);
      for (const nn of [0, 1])
        for (let m = 0; m < teclas.length; m++) {
          const q = teclas[m];
          if (!q || !!q.n !== !!nn) continue;
          const er = ya - (pul.get(-m) || -9999) < 350,
            bi = ya - (pul.get(m) || -9999) < 350;
          g.fillStyle = er
            ? '#ff5a5a'
            : bi
              ? '#b9e34d'
              : act.has(m)
                ? '#ffe14d'
                : suena.has(m)
                  ? '#6f9bff'
                  : q.n
                    ? '#101114'
                    : '#fff';
          red(q.x + 0.5, B, q.w - 1, (H - B) * (q.n ? 0.62 : 1), [0, 0, 5, 5]);
          g.fill();
          if (!q.n && m % 12 === 0 && q.w > 16) {
            g.fillStyle = INK;
            g.font = '600 13px Figtree,sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'alphabetic';
            g.fillText(M.midi(m), q.x + q.w / 2, H - 8);
          }
        }
      g.fillStyle = '#f4f5f6';
      g.fillRect(0, B - 3, W, 3);
    }
    if (mic) {
      g.fillStyle = '#b9e34d';
      g.fillRect(0, 0, Math.min(1, niv * 5) * W, 4);
    }
  }
  function cerrar() {
    anda = false;
    cancelAnimationFrame(raf);
    mic?.st.getTracks().forEach(x => x.stop());
    mic = null;
    if (midi) for (const i of midi.inputs.values()) i.onmidimessage = null;
    midi = null;
    suena.clear();
    A.calla();
    ro.disconnect();
    el.hidden = true;
    el.innerHTML = '';
    document.body.style.overflow = '';
  }
  const libre = src =>
    new Promise((si, no) => {
      if (window.opensheetmusicdisplay) return si();
      const s = document.createElement('script');
      s.src = src;
      s.onload = si;
      s.onerror = no;
      document.head.append(s);
    });
  let xmlA = '';
  async function partitura(x) {
    c = x;
    const T = U.tiempos(c),
      s = c.semis || 0,
      k0 = U.tonoGrupo(c),
      I = M.INSTR[U.instr()],
      tr = I.tr || 0,
      kk = M.moverTono(k0, tr);
    let orig = null;
    if (c.par && !s && !tr) {
      const b = await D.audio.dame(c.id + ':xml');
      if (b) orig = await b.text();
    }
    if (!orig && !c.par && !T.length)
      return U.aviso('Para sacar la partitura, la canción necesita tiempos. Agrega el audio o sube una partitura.');
    xmlA =
      orig ||
      (c.par
        ? Partitura.deNotas(c, kk, s + tr)
        : Partitura.deAcordes(
            c,
            T.map(e => ({ t: e.t, a: M.leer(e.x.c) }))
              .filter(e => e.a)
              .map(e => ({ t: e.t, a: { ...M.mover(U.P.simple ? M.simple(e.a) : e.a, s + tr), b: null } })),
            kk,
            U.fin(c),
          ));
    const des = true;
    el.hidden = false;
    document.body.style.overflow = 'hidden';
    el.innerHTML = `<div class="arr"><div><h2>${U.esc(c.titulo)}</h2><small>${c.par ? 'Partitura' : 'Acordes y bajo escritos desde la canción. No incluye la melodía de la voz'}, en ${U.nt(kk)}${tr ? ' para ' + I.n.toLowerCase() : ''}</small></div><button data-p="cerrar">Salir</button></div><div class="pap" id="pap">Dibujando la partitura…</div><div class="aba">${des ? '<button class="f" data-p="baja">Descargar MusicXML</button>' : '<button class="f" data-p="copia">Copiar MusicXML</button>'}<button data-p="zoom" data-z="-.15">Más chica</button><button data-p="zoom" data-z=".15">Más grande</button><button data-p="aPrac">Practicar</button>${U.puede(c) ? '<button data-p="sube">Subir otra partitura</button>' : ''}</div>`;
    el._des = des;
    try {
      await libre('vendor/osmd.js');
      const o = document.getElementById('pap');
      if (!o) return;
      o.textContent = '';
      const m = new opensheetmusicdisplay.OpenSheetMusicDisplay(o, { autoResize: true, drawPartNames: false, backend: 'svg' });
      await m.load(xmlA);
      m.zoom = innerWidth < 600 ? 0.6 : 0.85;
      m.render();
      el._osmd = m;
    } catch (e) {
      const o = document.getElementById('pap');
      if (o) o.textContent = 'No se pudo dibujar la partitura aquí. Puedes llevarte el archivo MusicXML y abrirlo en MuseScore.';
    }
  }
  const Z = {
    cerrar,
    anda: () => {
      A.cx();
      anda = !anda;
      ult = performance.now();
      bot();
    },
    modo: b => {
      espera = !espera;
      b.setAttribute('aria-pressed', espera);
    },
    guia: b => {
      guia = !guia;
      b.setAttribute('aria-pressed', guia);
    },
    atras: () => {
      t = Math.max(pasos[0].t - 2, t - 5);
      k = pasos.findIndex(p => p.t >= t);
      if (k < 0) k = 0;
      pasos.slice(k).forEach(p => {
        p.ok = p.av = 0;
      });
      izqM.clear();
    },
    mic: ponMic,
    midi: ponMidi,
    baja: async () => {
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([xmlA], { type: 'application/vnd.recordare.musicxml+xml' }));
        a.download = c.titulo.replace(/[^\p{L}\p{N} ._-]/gu, '') + '.musicxml';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } catch {
        U.aviso('No se guardó el archivo.');
      }
    },
    copia: async () => {
      try {
        await navigator.clipboard.writeText(xmlA);
        U.aviso('Copiado. Pégalo en un archivo .musicxml.');
      } catch {
        U.aviso('El navegador no dejó copiar.');
      }
    },
    zoom: b => {
      const m = el._osmd;
      if (m) {
        m.zoom = Math.max(0.35, Math.min(1.8, m.zoom + +b.dataset.z));
        m.render();
      }
    },
    aPrac: () => {
      const x = c;
      cerrar();
      abrir(x);
    },
    sube: () => {
      const id = c.id;
      cerrar();
      U.sube(id);
    },
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-p]');
    if (b) Z[b.dataset.p]?.(b);
  });
  el.addEventListener('change', e => {
    if (e.target.id === 'pVel') vel = +e.target.value;
  });
  el.addEventListener('pointerdown', e => {
    if (e.target !== cv) return;
    const r = cv.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    if (y < base()) return;
    if (cue) {
      const p = pasos[k];
      if (p && anda) {
        toca(p);
        acierto();
      }
      return;
    }
    let m = -1;
    teclas.forEach((q, i) => {
      if (q && x >= q.x && x < q.x + q.w && (!q.n || y < base() + (H - base()) * 0.62) && (q.n || m < 0 || !teclas[m].n)) m = i;
    });
    if (m >= 0) {
      A.suena(m, 0, 0.9, 0.2);
      nota(m);
      setTimeout(() => suena.delete(m), 250);
    }
  });
  addEventListener('keydown', e => {
    if (el.hidden) return;
    if (e.code === 'Escape') cerrar();
    if (e.code === 'Space' && el.querySelector('[data-p=anda]') && !/BUTTON|SELECT/.test(e.target.tagName)) {
      e.preventDefault();
      Z.anda();
    }
  });
  return { une, abrir, partitura, _e: () => ({ k, ok, t, pasos }) };
})();
