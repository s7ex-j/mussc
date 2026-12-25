// Entrenamiento de voz: calentamiento guiado que sube con el registro de cada quien y afinación en vivo con el micrófono.
const Voz = (() => {
  // pat: [semitono, pulsos]; sil: lo que se canta en cada nota; z: hasta qué parte del registro sube
  const EJ = {
    cuerpo: {
      n: 'Suelta el cuerpo',
      g: 'Cuerpo y aire',
      d: 'Sin cantar todavía',
      f: [
        ['Gira los hombros hacia atrás', 10],
        ['Inclina el cuello a un lado y al otro', 12],
        ['Masajea la mandíbula y déjala caer', 10],
        ['Bosteza con la boca cerrada', 8],
      ],
    },
    aire: {
      n: 'Aire parejo',
      g: 'Cuerpo y aire',
      d: 'Suelta el aire con una «sss» que no tiemble',
      f: [
        ['Toma aire', 4, 0, 1],
        ['Sostén', 2, 1, 1],
        ['Suelta con «sss»', 8, 1, 0],
      ],
      ciclo: 1,
    },
    pulso: {
      n: 'Impulsos',
      g: 'Cuerpo y aire',
      d: '«S, s, s» cortas, que salgan del abdomen y no del cuello',
      f: [
        ['Toma aire', 2, 0, 1],
        ['«s»', 0.5, 1, 0.75],
        ['«s»', 0.5, 0.75, 0.5],
        ['«s»', 0.5, 0.5, 0.25],
        ['«sss»', 2, 0.25, 0],
      ],
      ciclo: 1,
    },
    mmm: {
      n: 'Boca cerrada',
      g: 'Despertar',
      d: 'Con «mmm», suave. Debe cosquillear en los labios',
      pat: '7 5 4 2 0:2',
      sil: 'mmm',
      bpm: 104,
      z: 0.65,
    },
    trino: {
      n: 'Trino de labios',
      g: 'Despertar',
      d: 'Labios flojos, «brrr», con el aire parejo',
      pat: '0 2 4 5 7 5 4 2 0:2',
      sil: 'brr',
      bpm: 138,
      z: 0.8,
    },
    sirena: {
      n: 'Sirena',
      g: 'Despertar',
      d: 'Con «uuu», resbala de una nota a otra sin escalones',
      pat: '0 12:3 0:3',
      sil: 'uuu',
      bpm: 88,
      z: 0.9,
      liga: 1,
    },
    cinco: {
      n: 'Cinco notas',
      g: 'Registro',
      d: 'Con «no», mandíbula suelta',
      pat: '0 2 4 5 7 5 4 2 0:2',
      sil: 'no',
      bpm: 126,
      z: 1,
    },
    arpegio: {
      n: 'Arpegio',
      g: 'Registro',
      d: 'Con «ma». Abre la boca en la nota alta',
      pat: '0 4 7 12:2 7 4 0:2',
      sil: 'ma',
      bpm: 112,
      z: 1,
    },
    octava: {
      n: 'Salto de octava',
      g: 'Registro',
      d: 'Con «io». Piensa la nota alta antes de saltar',
      pat: '0 12:2 7 4 0:2',
      sil: 'io',
      bpm: 92,
      z: 1,
    },
    vocales: {
      n: 'Vocales iguales',
      g: 'Color y dicción',
      d: 'Cambia de vocal sin que cambie el volumen',
      pat: '0:1.5 0:1.5 0:1.5 0:1.5 0:2',
      sil: 'mi me ma mo mu',
      bpm: 96,
      z: 0.75,
    },
    diccion: {
      n: 'Dicción',
      g: 'Color y dicción',
      d: 'Exagera las consonantes: labios y punta de la lengua',
      pat: '0:.5 0:.5 2:.5 2:.5 4:.5 4:.5 5:.5 5:.5 7 4 0:2',
      sil: 'bra bre bri bro bra bre bri bro tra la la',
      bpm: 84,
      z: 0.75,
    },
    corto: {
      n: 'Notas cortas',
      g: 'Agilidad',
      d: 'Con «ja», cada nota es un golpe de abdomen',
      pat: '0 4 7 12 7 4 0:2',
      sil: 'ja',
      bpm: 120,
      z: 0.95,
      corta: 1,
    },
    veloz: {
      n: 'Escala veloz',
      g: 'Agilidad',
      d: 'Con «a». Ligera: si se traba, baja la velocidad',
      pat: '0:.5 2:.5 4:.5 5:.5 7:.5 9:.5 11:.5 12:.5 14 12:.5 11:.5 9:.5 7:.5 5:.5 4:.5 2:.5 0',
      sil: 'a',
      bpm: 92,
      z: 1,
    },
    sostiene: {
      n: 'Nota sostenida',
      g: 'Afinación',
      d: 'Con «a», recta de principio a fin',
      pat: '0:8',
      sil: 'a',
      bpm: 96,
      z: 0.85,
    },
    salta: {
      n: 'Intervalos',
      g: 'Afinación',
      d: 'Vuelve siempre a la misma nota de abajo',
      pat: '0 2 0 4 0 5 0 7 0:2',
      sil: 'do re do mi do fa do sol do',
      bpm: 92,
      z: 0.85,
    },
    caza: {
      n: 'Encuentra la nota',
      g: 'Afinación',
      d: 'Suena una sola vez. Búscala y sostenla',
      pat: '0:5',
      sil: 'a',
      bpm: 96,
      z: 0.9,
      azar: 1,
    },
    segunda: {
      n: 'Segunda voz',
      g: 'Afinación',
      d: 'Sostén la tercera mientras suena la otra nota. Mejor con audífonos',
      pat: '4:6',
      sil: 'a',
      bpm: 96,
      z: 0.8,
      dron: 1,
    },
    baja: {
      n: 'Suspiro',
      g: 'Enfriar',
      d: 'Con «aaah», cae como un suspiro',
      pat: '7 0:3',
      sil: 'aah',
      bpm: 76,
      z: 0.6,
      liga: 1,
      cae: 1,
    },
    cierra: {
      n: 'Boca cerrada, bajando',
      g: 'Enfriar',
      d: 'Con «mmm», cada vez más suave',
      pat: '4 2 0:2',
      sil: 'mmm',
      bpm: 84,
      z: 0.5,
      cae: 1,
    },
  };
  const pat = s =>
    s
      .split(' ')
      .map(x => x.split(':').map(Number))
      .map(([m, d = 1]) => [m, d]);
  const PLAN = {
    5: { cuerpo: 0.7, aire: 0.5, mmm: 0.9, trino: 1, sirena: 0.9, cinco: 1 },
    10: { cuerpo: 0.7, aire: 0.9, mmm: 1.1, trino: 1.2, sirena: 1.1, vocales: 1.1, cinco: 1.3, arpegio: 1.3, sostiene: 1 },
    20: {
      cuerpo: 0.7,
      aire: 1.2,
      pulso: 0.8,
      mmm: 1.5,
      trino: 1.6,
      sirena: 1.4,
      vocales: 1.4,
      diccion: 1.2,
      cinco: 1.8,
      arpegio: 1.8,
      corto: 1.3,
      veloz: 1.4,
      salta: 1.4,
      sostiene: 1.2,
      octava: 1.3,
    },
    enfriar: { baja: 1, cierra: 1, aire: 0.8 },
  };
  // Lista de ejercicios de una sesión. frase: ejercicio sacado de una canción, va al final con la voz ya caliente
  const plan = (k, frase) => {
    const l = Object.entries(PLAN[k]).map(([id, m]) => ({ id, m }));
    if (frase && k !== 'enfriar') l.push({ id: 'frase', m: 1.6 });
    return l;
  };
  const dura = e => (e.f ? e.f.reduce((s, x) => s + x[1], 0) : e.pat.reduce((s, x) => s + x[1], 0) * (60 / e.bpm));
  const PREP = 1.3; // el acorde, antes de cada vuelta

  // Notas de partida de cada vuelta: sube por semitonos hasta su techo y, si queda tiempo, vuelve a bajar
  function vueltas(e, [lo, hi], tope, min) {
    if (e.raices) return e.raices;
    const alt = Math.max(...e.pat.map(x => x[0])),
      ba = Math.min(...e.pat.map(x => x[0])),
      a = lo + 2 - ba,
      z = Math.max(a, Math.min(Math.round(lo + (hi - lo) * e.z), tope) - alt),
      n = Math.max(3, Math.round((min * 60) / (dura(e) + PREP + 0.4))),
      sube = Array.from({ length: z - a + 1 }, (_, i) => a + i);
    if (e.azar) return Array.from({ length: n }, () => a + Math.floor(Math.random() * (z - a + 1)));
    if (e.cae)
      return Array.from({ length: Math.min(n, sube.length) }, (_, i, q = Math.min(n, sube.length)) =>
        Math.round(z - (i * (z - a)) / Math.max(1, q - 1)),
      );
    const todo = [...sube, ...sube.slice(0, -1).reverse()];
    if (n >= todo.length) return todo;
    if (n >= sube.length) return todo.slice(0, n);
    // no alcanza: pasos más largos, pero siempre se llega al techo
    return Array.from({ length: n }, (_, i) => Math.round(a + (i * (z - a)) / (n - 1)));
  }

  // La frase más aguda de una canción, como ejercicio. ns: notas {t,d,m}; ls: líneas {t,z,x,w}; dm: semitonos del tono actual
  function frase(ns, ls, dm = 0) {
    let mj = null;
    for (const l of ls) {
      const q = ns.filter(n => n.t >= l.t - 0.25 && n.t < l.z - 0.1 && n.d >= 0.09);
      if (q.length < 4) continue;
      const t0 = q[0].t,
        du = Math.min(l.z, q[q.length - 1].t + q[q.length - 1].d) - t0;
      if (du > 11) continue;
      // cuenta el tiempo arriba, no una nota suelta
      const al = q.map(n => [n.m, n.d]).sort((a, b) => b[0] - a[0]);
      let s = 0,
        pk = al[0][0];
      for (const [m, d] of al) {
        s += d;
        pk = m;
        if (s > 0.25) break;
      }
      const v = pk + q.reduce((a, n) => a + n.m * n.d, 0) / q.reduce((a, n) => a + n.d, 0) / 100;
      if (!mj || v > mj.v + 1e-6) mj = { v, q, l, t0, du };
    }
    if (!mj) return null;
    const base = mj.q[0].m,
      pt = [],
      sil = [];
    let t = mj.t0;
    for (const n of mj.q) {
      if (n.t - t > 0.12) {
        pt.push([null, n.t - t]);
        sil.push('');
      }
      pt.push([n.m - base, n.d]);
      const w = (mj.l.w || []).filter(x => x.t <= n.t + 0.12 && !x.u).pop();
      sil.push(w ? ((w.u = 1), w.x) : '');
      t = n.t + n.d;
    }
    const r = base + dm;
    return {
      n: 'La frase más alta',
      g: 'Canción',
      d: mj.l.x,
      pat: pt,
      sil,
      bpm: 52, // algo más lento que en la canción
      raices: [r - 5, r - 4, r - 3, r - 2, r - 1, r, r],
      alto: Math.max(...mj.q.map(n => n.m)) + dm,
    };
  }

  // Qué tan afinado: ms [{t,m}] contra las notas [{t,d,m}]. Los ataques no cuentan
  function puntua(ns, ms) {
    let den = 0,
      si = 0;
    const cs = [],
      por = ns.map(n => {
        const q = ms.filter(x => x.m != null && x.t > n.t + Math.min(0.12, n.d * 0.3) && x.t < n.t + n.d);
        let b = 0;
        for (const x of q) {
          const c = (x.m - n.m) * 100;
          if (Math.abs(c) <= 50) b++;
          if (Math.abs(c) <= 150) cs.push(c);
        }
        den += q.length;
        si += b;
        return q.length ? b / q.length : null;
      });
    cs.sort((a, b) => a - b);
    return { n: den, si, p: den ? si / den : null, c: cs.length ? cs[cs.length >> 1] : 0, por };
  }
  // A qué voz se parece un registro
  const TIPO = [
    ['un bajo', 40, 64],
    ['un barítono', 43, 67],
    ['un tenor', 48, 72],
    ['una contralto', 53, 77],
    ['una mezzosoprano', 57, 81],
    ['una soprano', 60, 84],
  ];
  const tipo = ([a, b]) => TIPO.map(x => [Math.abs(x[1] - a) + Math.abs(x[2] - b), x[0]]).sort((x, y) => x[0] - y[0])[0][1];
  for (const e of Object.values(EJ))
    if (e.pat) {
      e.pat = pat(e.pat);
      const s = e.sil.split(' ');
      e.sil = e.pat.map((_, i) => (s.length > 1 ? s[i] : s[0]));
    }

  // ---- sesión en pantalla
  let U,
    el,
    s = null;
  const une = u => {
      U = u;
      el = document.querySelector('#sesion');
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-v]');
        b && Z[b.dataset.v]?.(+b.dataset.d || 0);
      });
      addEventListener('keydown', e => {
        if (el.hidden || e.target.closest('input,select')) return;
        if (e.key === 'Escape') cierra();
        else if (e.key === ' ' && !e.target.closest('button')) {
          e.preventDefault();
          Z.pausa();
        }
      });
      document.addEventListener('visibilitychange', () => document.hidden && s && !s.pausa && !s.fin && Z.pausa());
    },
    $ = q => el.querySelector(q),
    ej = i => (s.l[i].id === 'frase' ? s.frase : EJ[s.l[i].id]),
    ya = () => A.cx().currentTime - s.t0;

  async function abre(l, op) {
    A.calla();
    s = { l, ...op, i: 0, r: 0, dt: 0, vel: 1, res: [], ms: [], hist: [], seg: 0, bleed: 0, eco: false };
    el.hidden = false;
    document.body.style.overflow = 'hidden';
    A.cx();
    pinta();
    empieza(0);
    try {
      const st = await A.mic();
      if (!s) return st.getTracks().forEach(t => t.stop());
      const c = A.cx(),
        an = c.createAnalyser();
      an.fftSize = 4096;
      c.createMediaStreamSource(st).connect(an);
      Object.assign(s, { st, an, buf: new Float32Array(an.fftSize) });
      s.iv = setInterval(oye, 45);
    } catch {
      s && (s.sin = true);
    }
    estado();
  }
  function cierra() {
    if (!s) return;
    const min = Math.round(s.seg / 60);
    A.calla();
    cancelAnimationFrame(s.raf);
    clearInterval(s.iv);
    s.st?.getTracks().forEach(t => t.stop());
    if (!s.fin && min) U.anota(min, null);
    s = null;
    el.hidden = true;
    document.body.style.overflow = '';
    U.vuelve();
  }
  function pinta() {
    el.innerHTML = `<header><div class="cr"><h2 id="sN"></h2><small id="sD"></small></div>${U.bi('x', 'Terminar', 'data-v="cierra"')}</header>
<ol class="sP">${s.l.map((_, i) => `<li title="${U.esc(ej(i).n)}"><i></i></li>`).join('')}</ol>
<div class="sC"><canvas aria-hidden="true"></canvas><p id="sM" aria-live="polite"></p></div>
<footer><button data-v="ant" aria-label="Ejercicio anterior" title="Ejercicio anterior">${U.ic('skip-back')}</button><button class="play" data-v="pausa" aria-label="Pausar">${U.ic('pause')}</button><button data-v="sig" aria-label="Ejercicio siguiente" title="Ejercicio siguiente">${U.ic('skip-forward')}</button><button data-v="otra">${U.ic('rotate-ccw')}Repetir</button>
<div class="step"><button data-v="tono" data-d="-1" aria-label="Más grave">${U.ic('minus')}</button><output id="sT">Tono</output><button data-v="tono" data-d="1" aria-label="Más agudo">${U.ic('plus')}</button></div>
<div class="step"><button data-v="vel" data-d="-1" aria-label="Más lento">${U.ic('minus')}</button><output id="sV">1×</output><button data-v="vel" data-d="1" aria-label="Más rápido">${U.ic('plus')}</button></div></footer>`;
  }
  function estado() {
    if (!s || s.fin) return;
    const e = ej(s.i),
      m = $('#sM');
    $('#sN').textContent = e.n;
    $('#sD').textContent = e.d;
    [...el.querySelectorAll('.sP li')].forEach((x, i) => {
      x.className = i < s.i ? 'ok' : i === s.i ? 'ya' : '';
      x.firstChild.style.width = i < s.i ? '100%' : i > s.i ? 0 : (100 * s.r) / s.rs.length + '%';
    });
    $('#sT').textContent = s.dt ? (s.dt > 0 ? '+' : '−') + Math.abs(s.dt) : 'Tono';
    $('#sV').textContent = s.vel + '×';
    const p = $('.play');
    p.innerHTML = U.ic(s.pausa ? 'play' : 'pause');
    p.ariaLabel = s.pausa ? 'Seguir' : 'Pausar';
    m.textContent = s.pausa
      ? 'En pausa'
      : e.f
        ? ''
        : s.escucha
          ? 'Escucha'
          : s.sin
            ? 'Canta. Sin micrófono no puedo decirte cómo vas de afinación'
            : s.eco
              ? 'Canta. Con audífonos, la guía te acompaña toda la vuelta'
              : 'Canta';
  }
  function empieza(i) {
    s.i = i;
    s.r = 0;
    const e = ej(i);
    s.escucha = !e.f && !e.azar;
    s.rs = e.f
      ? Array(e.ciclo ? Math.max(1, Math.round((s.l[i].m * 60) / dura(e))) : 1).fill(0)
      : vueltas(e, s.rango, s.tope, s.l[i].m);
    s.hist = [];
    ronda();
  }
  function ronda() {
    A.calla();
    cancelAnimationFrame(s.raf);
    const e = ej(s.i),
      c = A.cx();
    s.pausa = false;
    s.t0 = c.currentTime + 0.15;
    s.ms = [];
    if (e.f) {
      s.du = dura(e);
      s.ns = [];
    } else {
      const b = s.rs[s.r] + s.dt,
        q = 60 / e.bpm / s.vel;
      let t = PREP;
      s.ns = [];
      e.pat.forEach(([m, d], k) => {
        if (m != null) s.ns.push({ t, d: d * q, m: b + m, x: e.sil[k] });
        t += d * q;
      });
      s.du = t + 0.45;
      const n0 = s.ns[0].m;
      if (e.azar) A.suena(n0, 0.15, 1, 0.16);
      else {
        // el acorde ubica el tono; la frase de una canción empieza en cualquier grado, así que basta su nota
        if (!e.raices) [0, 4, 7].forEach(x => A.suena(b + x, 0.15, 0.95, 0.06));
        A.suena(n0, 0.15, 0.95, 0.12);
      }
      if (e.dron) A.suena(b, 0.15 + PREP, s.du - PREP, 0.12);
      // con parlante, la guía entraría por el micrófono y se calificaría a sí misma
      const sola = !s.escucha && (s.eco || e.azar || e.dron);
      if (!sola) for (const n of s.ns) A.suena(n.m, 0.15 + n.t, e.corta ? n.d * 0.5 : n.d * 1.08, s.escucha ? 0.17 : 0.08);
    }
    estado();
    s.raf = requestAnimationFrame(cuadro);
  }
  function oye() {
    if (!s || s.pausa || s.fin || !s.ns?.length) return;
    const t = ya() - 0.07,
      c = A.cx();
    s.an.getFloatTimeDomainData(s.buf);
    const m = A.altura(s.buf, c.sampleRate);
    s.ms.push({ t, m: m != null && m > 30 && m < 96 ? m : null });
  }
  function sigue() {
    const e = ej(s.i);
    s.seg += s.du;
    if (s.escucha) {
      // en la vuelta de muestra nadie canta: si se oye la melodía, sale del parlante
      const p = puntua(s.ns, s.ms);
      if (p.n > 6 && p.p > 0.6) s.eco = true;
      s.escucha = false;
      return ronda();
    }
    if (s.ns.length && !e.liga) {
      const p = puntua(s.ns, s.ms);
      if (p.n > 4) s.hist.push(p);
    }
    if (++s.r < s.rs.length) return ronda();
    cierraE();
    s.i + 1 < s.l.length ? empieza(s.i + 1) : termina();
  }
  function cierraE() {
    const n = s.hist.reduce((a, x) => a + x.n, 0);
    if (n)
      s.res[s.i] = {
        p: s.hist.reduce((a, x) => a + x.si, 0) / n,
        c: s.hist.reduce((a, x) => a + x.c * x.n, 0) / n,
      };
  }
  const juicio = c => (Math.abs(c) < 12 ? 'centrada' : c < 0 ? 'un poco baja' : 'un poco alta');
  function termina() {
    s.fin = true;
    A.calla();
    clearInterval(s.iv);
    s.st?.getTracks().forEach(t => t.stop());
    const rs = s.res.filter(Boolean),
      p = rs.length ? rs.reduce((a, x) => a + x.p, 0) / rs.length : null,
      c = rs.length ? rs.reduce((a, x) => a + x.c, 0) / rs.length : 0,
      min = Math.max(1, Math.round(s.seg / 60)),
      fl = s.res
        .map((x, i) => x && [x.p, i])
        .filter(Boolean)
        .sort((a, b) => a[0] - b[0])[0];
    U.anota(min, p);
    el.innerHTML = `<header><div class="cr"><h2>${s.l.length > 1 ? 'Voz lista' : U.esc(ej(0).n)}</h2><small>${min} ${min === 1 ? 'minuto' : 'minutos'}</small></div>${U.bi('x', 'Cerrar', 'data-v="cierra"')}</header>
<div class="sF"><p>${p == null ? (s.sin ? 'Sin micrófono no pude medir tu afinación.' : 'No te oí cantar, así que no hay afinación que mostrar.') : `Estuviste afinado el <b>${Math.round(100 * p)} %</b> del tiempo, con la voz ${juicio(c)}${Math.abs(c) < 12 ? '' : `: unos ${Math.round(Math.abs(c))} centésimos de semitono`}.${fl && fl[0] < 0.7 && rs.length > 1 ? ` Lo que más te costó fue «${U.esc(ej(fl[1]).n)}».` : ''}`}</p>
<ul>${s.res.map((x, i) => (x ? `<li><span>${U.esc(ej(i).n)}</span><i><b style="width:${Math.round(100 * x.p)}%"></b></i><em>${Math.round(100 * x.p)} %</em></li>` : '')).join('')}</ul>
<div class="fila"><button class="f" data-v="cierra">Listo</button><button data-v="deNuevo">${U.ic('rotate-ccw')}Otra vez</button></div></div>`;
  }
  const Z = {
    cierra,
    pausa() {
      if (s.fin) return;
      if (s.pausa) return ronda();
      s.pausa = true;
      A.calla();
      cancelAnimationFrame(s.raf);
      estado();
    },
    sig() {
      cierraE();
      s.i + 1 < s.l.length ? empieza(s.i + 1) : termina();
    },
    ant: () => empieza(Math.max(0, s.r || s.escucha ? s.i - (s.r ? 0 : 1) : s.i - 1)),
    otra() {
      // repite lo que acaba de sonar si la vuelta recién empieza
      if (ya() < 1 && s.r) s.r--;
      ronda();
    },
    tono(d) {
      s.dt = Math.max(-7, Math.min(7, s.dt + d));
      ronda();
    },
    vel(d) {
      s.vel = Math.max(0.5, Math.min(1.5, s.vel + d * 0.25));
      ronda();
    },
    deNuevo() {
      const { l, rango, tope, frase } = s;
      s = null;
      abre(l, { rango, tope, frase });
    },
  };

  // ---- dibujo
  function cuadro() {
    if (!s || s.pausa || s.fin) return;
    const t = ya();
    if (t >= s.du) return sigue();
    dibuja(t);
    s.raf = requestAnimationFrame(cuadro);
  }
  function dibuja(t) {
    const cv = $('canvas'),
      k = Math.min(2, devicePixelRatio || 1),
      W = cv.clientWidth,
      H = cv.clientHeight;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) {
      cv.width = Math.round(W * k);
      cv.height = Math.round(H * k);
    }
    const g = cv.getContext('2d'),
      cs = getComputedStyle(document.documentElement),
      col = n => cs.getPropertyValue(n).trim(),
      e = ej(s.i);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (e.f) {
      let x = Math.max(0, t),
        i = 0;
      while (i < e.f.length - 1 && x >= e.f[i][1]) x -= e.f[i++][1];
      const [tx, d, a, z] = e.f[i],
        u = Math.min(1, x / d),
        cy = H * 0.44,
        R = Math.min(H * 0.34, W * 0.3);
      g.fillStyle = col('--s1');
      g.beginPath();
      g.arc(W / 2, cy, R, 0, 7);
      g.fill();
      g.fillStyle = col('--mk');
      g.beginPath();
      if (a == null) {
        g.moveTo(W / 2, cy);
        g.arc(W / 2, cy, R, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (1 - u));
      } else g.arc(W / 2, cy, R * (0.42 + 0.58 * (a + (z - a) * u)), 0, 7);
      g.fill();
      if (a == null) {
        g.fillStyle = col('--bg');
        g.beginPath();
        g.arc(W / 2, cy, R * 0.72, 0, 7);
        g.fill();
      }
      g.fillStyle = col(a == null ? '--ink' : '--osc');
      g.font = `800 ${Math.max(28, R * 0.42)}px Gabarito`;
      if (d >= 1) g.fillText(Math.max(1, Math.ceil(d - x)), W / 2, cy + 2);
      g.fillStyle = col('--ink');
      const f = Math.min(34, W / 15);
      g.font = `700 ${f}px Gabarito`;
      g.fillText(tx, W / 2, Math.min(H - f, cy + R + f * 1.3));
      return;
    }
    const lo = Math.min(...s.ns.map(n => n.m)) - 3,
      hi = Math.max(...s.ns.map(n => n.m)) + 3,
      izq = 46,
      X = q => izq + ((q - PREP + 0.25) / (s.du - PREP + 0.1)) * (W - izq - 14),
      Y = m => H - 34 - ((m - lo) / (hi - lo)) * (H - 58),
      al = Math.min(40, Math.max(14, ((H - 58) / (hi - lo)) * 1.7));
    // solo las notas del ejercicio llevan renglón y nombre
    g.font = '600 15px Figtree';
    for (const m of new Set(s.ns.map(n => n.m))) {
      g.strokeStyle = col('--s2');
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(izq, Y(m));
      g.lineTo(W, Y(m));
      g.stroke();
      g.fillStyle = col('--sua');
      g.textAlign = 'left';
      g.fillText(M.midi(m), 8, Y(m) + 1);
    }
    g.textAlign = 'center';
    const P = puntua(s.ns, s.ms);
    if (e.liga) {
      const cu = (c, w, hasta) => {
        g.save();
        g.beginPath();
        g.rect(0, 0, hasta, H);
        g.clip();
        g.strokeStyle = c;
        g.lineWidth = w;
        g.lineCap = g.lineJoin = 'round';
        g.beginPath();
        // cada nota es el punto al que se llega al final de su tiempo
        let a = [X(s.ns[0].t), Y(s.ns[0].m)];
        g.moveTo(...a);
        s.ns.forEach((n, i) => {
          const b = [X(n.t + n.d), Y(n.m)];
          i ? g.bezierCurveTo((a[0] + b[0]) / 2, a[1], (a[0] + b[0]) / 2, b[1], ...b) : g.lineTo(...b);
          a = b;
        });
        g.stroke();
        g.restore();
      };
      cu(col('--s3'), al, W);
      if (t > PREP) cu(col('--mk'), al, X(t));
    } else
      s.ns.forEach((n, i) => {
        const x = X(n.t),
          w = Math.max(8, X(n.t + n.d * (e.corta ? 0.6 : 1)) - x - 4),
          y = Y(n.m) - al / 2,
          va = Math.max(0, Math.min(1, (t - n.t) / n.d));
        g.fillStyle = col('--s3');
        g.beginPath();
        g.roundRect(x, y, w, al, 8);
        g.fill();
        // se llena de amarillo lo afinado; sin micrófono, lo que ya pasó
        const u = s.escucha || s.sin || !s.an ? va : va * (P.por[i] ?? 0);
        if (u > 0) {
          g.save();
          g.clip();
          g.fillStyle = col('--mk');
          g.fillRect(x, y, w * u, al);
          g.restore();
        }
        if (n.x) {
          // la sílaba va debajo: encima la taparía la línea de la voz
          g.font = '700 16px Gabarito';
          g.textAlign = 'left';
          g.fillStyle = col('--ink');
          g.fillText(n.x, x + 2, y + al + 12);
          g.textAlign = 'center';
        }
      });
    if (t > PREP - 0.4) {
      g.fillStyle = col('--ink');
      g.fillRect(X(t) - 1, 8, 2, H - 34);
    }
    // la voz
    if (!s.escucha) {
      g.strokeStyle = col('--ink');
      g.lineWidth = 4;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      let a = null;
      for (const x of s.ms) {
        if (x.t < PREP - 0.2 || x.m == null) {
          a = null;
          continue;
        }
        const q = [X(x.t), Math.max(6, Math.min(H - 30, Y(x.m)))];
        a && Math.abs(a - x.m) < 5 ? g.lineTo(...q) : g.moveTo(...q);
        a = x.m;
      }
      g.stroke();
      const u = s.ms.filter(x => x.m != null).slice(-1)[0],
        n = s.ns.find(n => t >= n.t && t < n.t + n.d);
      let d = '';
      if (u && n && t - u.t < 0.35 && !e.liga) {
        const c = u.m - n.m;
        d =
          Math.abs(c) <= 0.5
            ? 'Afinado'
            : Math.abs(Math.abs(c) - 12) < 0.8
              ? c < 0
                ? 'Vas una octava abajo'
                : 'Vas una octava arriba'
              : c < 0
                ? 'Sube un poco'
                : 'Baja un poco';
        if (Math.abs(c) > 2.5 && !d.startsWith('Vas')) d = c < 0 ? 'Más arriba' : 'Más abajo';
      }
      g.font = '700 18px Gabarito';
      g.fillStyle = col(d === 'Afinado' ? '--mk' : '--ink');
      if (d) g.fillText(d, W / 2, H - 12);
    }
  }
  return { EJ, plan, vueltas, frase, puntua, tipo, dura, une, abre, cierra, abierta: () => !!s, _: { ver: () => s } };
})();
if (typeof module !== 'undefined') module.exports = Voz;
