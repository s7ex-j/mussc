// Práctica individual: acordes con sus compases, melodía según el instrumento, o la partitura que avanza sola.
const Practica = (() => {
  const el = document.querySelector('#practica');
  const F = { src: 'guia', vel: 1, tab: 'acordes', hoja: null, parte: null, facil: true }; // lo que se recuerda entre canciones
  let U,
    c,
    o, // rejilla de pulsos y compases
    pasos = [],
    N = [], // notas de la melodía, ya en el registro del instrumento
    t = 0,
    k = 0,
    dx = 0, // semitonos que se corre solo la práctica
    anda = false,
    espera = false,
    buc = null,
    ult = 0,
    prog = 0,
    ok = 0,
    raf,
    vis = {},
    suena = new Map(),
    izqM = new Set(),
    mic = null,
    midi = null;
  const une = u => (U = u);
  const $ = s => el.querySelector(s),
    seg = x => `${Math.floor(Math.max(0, x) / 60)}:${String(Math.floor(Math.max(0, x) % 60)).padStart(2, '0')}`,
    busca = (l, x) => {
      let a = 0,
        z = l.length - 1;
      if (z < 0 || x < l[0]) return -1;
      while (a < z) {
        const m = (a + z + 1) >> 1;
        l[m] <= x ? (a = m) : (z = m - 1);
      }
      return a;
    },
    I = () => M.INSTR[U.instr()],
    cancion = () => F.src === 'cancion' && U.audio(c),
    // el metrónomo de la práctica va aparte de lo que se oye. Sin elegir: con la canción manda el ajuste general; sin ella, suena
    clic = () => U.P.clic ?? (cancion() ? U.P.metro : true),
    tono = () => M.moverTono(U.tonoGrupo(c), dx),
    // la letra o partitura puede estar en otro tono que la grabación
    dm = () => (c.par && !c.mel ? c.semis || 0 : U.difAudio(c)) + dx;

  // ---- lo que hay que tocar
  const acordes = () =>
    U.tiempos(c)
      .map(e => ({ t: e.t, a: M.leer(e.x.c) }))
      .filter(e => e.a)
      .map(e => ({ t: e.t, a: M.mover(U.P.simple ? M.simple(e.a) : e.a, (c.semis || 0) + dx) }));
  // Partes que hay para tocar: las pistas de la canción, o la melodía de una partitura subida
  const partes = () => {
    const l = Arreglo.partes(c, U.instr()).map(k => [k, Arreglo.nombre(k)]);
    if (!c.mel?.length && c.par) l.unshift(['subida', 'Melodía de tu partitura']);
    return l;
  };
  function oidas(k) {
    let n = [];
    if (k === 'subida') {
      // de una partitura con acordes, la melodía es la nota de arriba
      for (const x of c.par.notas) {
        if (Partitura.mano(x)) continue;
        const u = n[n.length - 1];
        if (u && x.t - u.t < 0.03) u.m = Math.max(u.m, x.m);
        else n.push({ t: x.t, d: x.d, m: x.m });
      }
    } else n = Arreglo.notas(c, k);
    return n.map(x => ({ ...x, m: x.m + (k === 'subida' ? (c.semis || 0) + dx : U.difAudio(c) + dx) }));
  }
  // la canción en el tono de esta práctica
  let cx,
    cp = 0, // capo
    ev = [], // golpes de la parte elegida, ya acomodados al instrumento
    rejas = null;
  function prepara() {
    cx = dx ? { ...c, semis: (c.semis || 0) + dx } : c;
    o = U.rejilla(c);
    cp = U.capo(c);
    const ps = partes();
    if (!ps.some(x => x[0] === vis.parte)) vis.parte = ps.some(x => x[0] === F.parte) ? F.parte : ps[0]?.[0];
    rejas = Arreglo.rejas(o, U.fin(c), c.bpm);
    ev = vis.parte
      ? Arreglo.para(
          oidas(vis.parte).map(n => ({ ...n, m: n.m - cp })),
          U.instr(),
          rejas,
          F.facil,
          vis.parte,
        )
      : [];
    N = ev.flatMap((e, i) => {
      const t = rejas.hora(e.b / 4),
        d = rejas.hora((e.b + e.d) / 4) - t;
      return e.ms.map((m, q) => ({ t, d, m, cu: e.cu?.[q], i }));
    });
    pasos = [];
    if (F.tab === 'melodia' || (F.tab === 'partitura' && vis.hoja === 'mel'))
      for (const n of N) {
        if (pasos[n.i]) pasos[n.i].ms.push(n.m + cp);
        else pasos[n.i] = { t: n.t, d: n.d, ms: [n.m + cp] };
      }
    else if (F.tab === 'partitura' && vis.hoja === 'par')
      for (const n of c.par.notas) {
        const u = pasos[pasos.length - 1];
        if (u && n.t - u.t < 0.045) u.ms.push(n.m + dm());
        else pasos.push({ t: n.t, d: n.d, ms: [n.m + dm()] });
      }
    else {
      const A = acordes(),
        f = U.fin(c);
      A.forEach((e, i) => {
        const z = A[i + 1]?.t ?? f;
        if (i && M.escribir(A[i - 1].a) === M.escribir(e.a) && pasos.length)
          return (pasos[pasos.length - 1].d = z - pasos[pasos.length - 1].t);
        pasos.push({ t: e.t, d: z - e.t, a: e.a, ms: [Partitura.izq(e.a), ...Partitura.der(e.a)] });
      });
    }
    pasos.forEach(p => (p.pc = [...new Set(p.ms.map(m => m % 12))]));
    k = pasos.findIndex(p => p.t >= t - 0.05);
    if (k < 0) k = pasos.length;
  }

  // ---- armazón
  const TABS = [
    ['acordes', 'Acordes'],
    ['melodia', 'Melodía'],
    ['partitura', 'Partitura'],
    ['armonia', 'Armonía'],
  ];
  const bi = (i, tx, a, on) =>
    `<button type="button" class="red" ${a} aria-label="${tx}" title="${tx}"${on == null ? '' : ` aria-pressed="${on}"`}>${U.ic(i)}</button>`;
  function abrir(x, tab) {
    c = x;
    if (tab) F.tab = tab;
    dx = 0;
    buc = null;
    espera = false;
    anda = false;
    t = Math.max(0, U.donde(c));
    if (t > U.fin(c) - 3) t = 0;
    vis = {};
    F.src = U.audio(c) ? 'cancion' : F.src === 'cancion' ? 'guia' : F.src;
    U.vel(F.vel);
    el.hidden = false;
    document.body.style.overflow = 'hidden';
    pinta();
    ult = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(cuadro);
  }
  function pinta() {
    const mdi = navigator.requestMIDIAccess && (!document.featurePolicy || document.featurePolicy.allowsFeature('midi')),
      cp = U.capo(c),
      src = [
        U.audio(c) && ['cancion', 'La canción'],
        ['guia', F.tab === 'acordes' ? 'Los acordes' : 'Las notas'],
        ['nada', 'Sin guía'],
      ].filter(Boolean);
    if (vis.hoja == null)
      vis.hoja = ['ac', 'guia', 'banda'].includes(F.hoja) ? F.hoja : c.par ? 'par' : partes().length ? 'mel' : 'ac';
    prepara();
    el.innerHTML = `<div class="pArr"><div><h2>${U.esc(c.titulo)}</h2><small>${I().n}${cp && F.tab === 'acordes' ? `, capo en traste ${cp}` : ''}, suena en ${U.nt(tono())}</small></div><span id="pTon"></span><div class="segm" role="group" aria-label="Qué practicar">${TABS.map(([i, n]) => `<button data-p="tab" data-k="${i}" aria-pressed="${F.tab === i}">${n}</button>`).join('')}</div>${U.pantalla()}${bi('x', 'Salir de la práctica', 'data-p="cerrar"')}</div><div id="pv" class="pv ${F.tab}"></div>
    <div class="pAba"><button class="f play" data-p="anda"></button>${bi('rotate-ccw', 'Volver 5 segundos', 'data-p="atras"')}<input type="range" id="pLin" class="linea" min="0" max="${Math.max(1, U.fin(c)).toFixed(1)}" step="0.1" value="${t}" aria-label="Momento de la canción"><span id="pT"></span>
    <label class="mini"><span>Oír</span><select id="pSrc">${src.map(([v, n]) => `<option value="${v}" ${v === F.src ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="mini"><span>Velocidad</span><select id="pVel">${[0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map(v => `<option value="${v}" ${v === F.vel ? 'selected' : ''}>${Math.round(v * 100)} %</option>`).join('')}</select></label>
    ${U.pistas(c) ? '<button class="red" data-a="mezclador" aria-label="Mezclar las pistas" title="Mezclar las pistas">' + U.ic('git-compare') + '</button>' : ''}${bi('metronome', 'Metrónomo', 'data-p="clic"', clic())}${bi('repeat', 'Repetir estos compases', 'data-p="bucle"', !!buc)}${bi('mic', 'Escuchar mi instrumento y esperarme', 'data-p="mic"', !!mic)}${mdi ? bi('keyboard-music', 'Conectar un teclado MIDI', 'data-p="midi"', !!midi) : ''}</div>`;
    VISTA[F.tab]();
    bot();
    prog = -1;
    vis.b = null;
  }
  const falta = (tx, bot) => `<div class="nota gr"><p>${tx}</p>${bot || ''}</div>`;
  // Qué parte se toca y cuán detallada
  const eligeP = () => {
    const l = partes();
    return `${l.length > 1 ? `<label class="mini"><span>Tocar</span><select id="pPar" aria-label="Qué parte tocar">${l.map(([v, n]) => `<option value="${v}" ${v === vis.parte ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}<button data-p="facil" data-v="${F.facil ? '' : 1}" aria-pressed="${F.facil}">Simple</button>`;
  };
  // Simple: hasta corcheas. Detallada: semicorcheas y, en guitarra, bajo y dedos por separado
  const nivel = () =>
    `<span class="segm nv" role="group" aria-label="Detalle">${[
      ['1', 'Simple'],
      ['', 'Detallada'],
    ]
      .map(([v, n]) => `<button data-p="facil" data-v="${v}" aria-pressed="${F.facil === !!v}">${n}</button>`)
      .join('')}</span>`;
  // Cambio de tono sugerido para que la parte salga cómoda en quena o zampoña
  function sugiere() {
    const bt = $('#pTon'),
      cm = M.comodo(
        N.map(n => ({ m: n.m - dx, d: n.d })),
        U.instr(),
      );
    if (cm === dx && !dx) return;
    const d = cm !== dx ? cm : 0;
    bt.innerHTML += `<button data-p="tono" data-d="${d}">${d ? 'Más fácil en' : 'Volver a'} ${U.nt(M.moverTono(U.tonoGrupo(c), d))}</button>`;
  }
  const VISTA = {
    acordes() {
      const T = U.tiempos(c);
      if (!T.length || !o.t.length)
        return ($('#pv').innerHTML = falta(
          'Para practicar con los compases, la canción necesita audio o tiempos. Agrega el audio y vuelve.',
        ));
      $('#pv').innerHTML =
        `<aside><div id="pA"></div><div class="sgte"><small>Sigue <b id="pF"></b></small><div id="pS"></div></div><div class="pulsos">${Array.from({ length: o.comp }, (_, n) => `<i>${n + 1}</i>`).join('')}</div></aside><div class="hojaP" id="pG" tabindex="0">${U.compases(cx, true)}</div>`;
      vis.cel = [...el.querySelectorAll('.cel[data-q]')].reduce((m, e) => ((m[e.dataset.q] = e), m), {});
      marcaB();
    },
    melodia() {
      const v = $('#pv');
      if (!N.length)
        return (v.innerHTML = falta(
          U.puedeSep(c)
            ? 'Todavía no tengo las notas de esta canción. Primero separo cada instrumento y luego escribo lo que toca cada uno.'
            : 'Esta canción no tiene melodía. Sale del audio, o de una partitura que subas.',
          U.puedeSep(c) ? '<button class="f" data-p="sacaMel">Separar los instrumentos</button>' : '',
        ));
      const no = U.instr() === 'zampona' ? N.filter(n => !M.tubo(n.m)).length : 0;
      $('#pTon').innerHTML = eligeP();
      sugiere();
      v.innerHTML = `<div class="tiraM"><span>${
        {
          quena: 'Quena en Sol. El agujero de arriba es el del pulgar; + es la segunda octava, con más soplo.',
          zampona: `Malta en Sol. Arriba arca, abajo ira; los tubos se cuentan desde el más grave.${no ? ` ${no} ${no === 1 ? 'nota no está' : 'notas no están'} en la zampoña.` : ''}`,
        }[U.instr()] || (I().tr ? `Notas escritas para ${I().n.toLowerCase()}.` : '')
      }</span></div><canvas></canvas>`;
      vis.cv = v.querySelector('canvas');
      vis.g = vis.cv.getContext('2d');
      mide();
    },
    partitura,
    armonia() {
      const v = $('#pv'),
        ac = acordes();
      if (!ac.length)
        return (v.innerHTML = falta('Para ver la armonía, la canción necesita acordes con tiempos. Agrega el audio y vuelve.'));
      const ps = {};
      for (const p of ['voz', 'guitarra', 'piano', 'otros', 'bajo']) {
        const n = oidas(p);
        if (n.length > 7) ps[p] = n;
      }
      // sin pistas separadas se dibujan las notas de cada acorde
      if (!Object.keys(ps).some(p => p !== 'voz'))
        ps.acorde = ac.flatMap((e, i) => {
          const d = (ac[i + 1]?.t ?? U.fin(c)) - e.t;
          return [Partitura.izq(e.a), ...Partitura.der(e.a)].map(m => ({ t: e.t, d, m }));
        });
      vis.ar = Lienzo.prepara({ pistas: ps, ac, k: tono(), o, pal: o.pal, partes: U.mapa(c), fin: U.fin(c) });
      vis.oc = new Set(F.oculta || []);
      v.innerHTML = `<canvas id="hL" aria-label="Notas de la canción"></canvas><aside><canvas id="hM" aria-label="Mapa de acordes"></canvas><div id="hT"></div></aside><div class="hP">${Object.keys(
        ps,
      )
        .map(
          p =>
            `<button data-p="oculta" data-k="${p}" aria-pressed="${!vis.oc.has(p)}"><i class="fg ${p}"></i>${p === 'acorde' ? 'Acordes' : Arreglo.nombre(p)}</button>`,
        )
        .join(
          '',
        )}<button data-p="leeH">Cómo leerlo</button>${U.puedeSep(c) ? '<button data-p="sacaMel">Ver también cada instrumento</button>' : ''}</div>`;
    },
  };
  const nomH = a => M.escribir({ b: null, ...a }, M.usaBem(tono()), U.P.lat),
    nn = r => M.nom(r, M.usaBem(tono()), U.P.lat),
    y3 = l => (l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0]);
  // Lienzo del tamaño de su caja, sin emborronarse en pantallas densas
  const talla = cv => {
    const d = Math.min(2, devicePixelRatio || 1),
      w = cv.clientWidth,
      h = cv.clientHeight,
      g = cv.getContext('2d');
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
      cv.width = Math.round(w * d);
      cv.height = Math.round(h * d);
      vis.ht = null;
    }
    g.setTransform(d, 0, 0, d, 0, 0);
    return [g, w, h];
  };
  function muestraH() {
    const cv = $('#hL'),
      d = vis.ar;
    if (!cv || !d) return;
    const [g, w, h] = talla(cv),
      [g2, L] = talla($('#hM'));
    if (vis.ht === t) return;
    vis.ht = t;
    const act = Lienzo.dibuja(g, w, h, t, d, { nom: nomH, ocultas: vis.oc });
    Lienzo.mapa(g2, L, t, d, { nom: nomH });
    const i = d.as.indexOf(act);
    if (vis.hi_ === i) return;
    vis.hi_ = i;
    const e = act || d.as[0],
      s = d.as[d.as.indexOf(e) + 1],
      cm = s ? Armonia.comunes(e.a, s.a) : [];
    $('#hT').innerHTML =
      `<p class="hN"><b>${U.esc(nomH(e.a))}</b><span>${U.esc(e.g)}</span><em>${Armonia.NOM[e.f.f]}</em></p><p class="hC">${e.pc.map(r => `<i style="background:${Lienzo.col(r)}">${nn(r)}</i>`).join('')}</p><p>${U.esc(Armonia.frase(d.k, e.a, s?.a, nomH))}${s ? ` ${cm.length ? `Con ${U.esc(nomH(s.a))} comparte ${y3(cm.map(nn))}.` : `Con ${U.esc(nomH(s.a))} no comparte notas: el cambio se nota más.`}` : ''}</p>`;
  }

  // ---- reloj: la canción manda si está sonando; si no, un pulso propio
  const canta = (m, cuando, d, v) => A.suena(m, cuando, d, v);
  function cuadro(ah) {
    raf = requestAnimationFrame(cuadro);
    const dt = Math.min(0.1, (ah - ult) / 1000);
    ult = ah;
    if (mic) oye();
    if (cancion()) {
      t = U.donde(c);
      if (anda !== U.toca()) {
        anda = U.toca();
        bot();
      }
      if (anda && buc && t >= buc[1]) ir(buc[0]);
      while (pasos[k] && t >= pasos[k].t) k++;
    } else if (anda) {
      let n = t + dt * F.vel;
      const p = pasos[k];
      if (espera && p && n >= p.t) n = p.t;
      if (buc && n >= buc[1]) return ir(buc[0]);
      t = n;
      programa();
      if (!espera) while (pasos[k] && t >= pasos[k].t) k++;
      if (t > U.fin(c) + 0.5 || (espera && k >= pasos.length)) {
        anda = false;
        if (espera) U.aviso('Terminaste la canción.', 5000);
        ir(0);
        bot();
      }
    }
    muestra();
  }
  // Metrónomo y guía se agendan con un poco de adelanto para que no tiemblen
  function programa() {
    const h = t + 0.12 * F.vel;
    if (prog < t - 0.3 || prog > h) prog = t - 0.001;
    if (clic())
      for (let i = Math.max(0, busca(o.t, prog)); i < o.t.length && o.t[i] <= h; i++)
        if (o.t[i] > prog && !(espera && pasos[k] && o.t[i] > pasos[k].t))
          canta(o.unos.includes(i) ? 91 : 84, (o.t[i] - t) / F.vel, 0.07, F.src === 'nada' ? 0.3 : 0.14);
    if (F.src === 'guia' && !mic) {
      const ps = espera
        ? pasos[k] && !pasos[k].av && t >= pasos[k].t - 0.01
          ? [pasos[k]]
          : []
        : pasos.filter(p => p.t > prog && p.t <= h);
      for (const p of ps) {
        p.av = 1;
        const d = Math.min(3, p.d / F.vel);
        p.ms.forEach(m => canta(m, Math.max(0, (p.t - t) / F.vel), Math.max(0.2, d), p.ms.length > 1 ? 0.09 : 0.2));
      }
    }
    prog = h;
  }
  function ir(x) {
    t = Math.max(0, Math.min(U.fin(c), x));
    if (cancion()) U.ir(t);
    k = pasos.findIndex(p => p.t >= t - 0.05);
    if (k < 0) k = pasos.length;
    pasos.slice(k).forEach(p => (p.av = 0));
    izqM.clear();
    prog = -1;
    vis.b = null;
    vis.salta = 1;
  }
  const bot = () => {
    const b = $('[data-p=anda]');
    if (!b) return;
    b.innerHTML = U.ic(anda ? 'pause' : 'play');
    b.setAttribute('aria-label', anda ? 'Pausa' : 'Tocar');
  };
  function muestra() {
    const l = $('#pLin');
    if (l && !vis.arrastra) {
      l.value = t;
      l.style.setProperty('--p', (100 * t) / +l.max + '%');
    }
    const s = seg(t) + ' / ' + seg(U.fin(c)),
      x = $('#pT');
    if (x && x.textContent !== s) x.textContent = s;
    if (F.tab === 'acordes') muestraA();
    else if (F.tab === 'melodia') vis.cv?.isConnected && dibuja();
    else if (F.tab === 'armonia') muestraH();
    else muestraP();
  }

  // ---- acordes y compases
  const suave = () => (vis.salta || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth');
  function muestraA() {
    if (!vis.cel) return;
    const b = Math.max(0, busca(o.t, t + 0.03));
    if (b === vis.b && !vis.salta) return;
    vis.b = b;
    const kc = Math.max(0, busca(o.unos, b)),
      en = b - o.unos[kc];
    el.querySelectorAll('.pulsos i').forEach((e, i) => e.classList.toggle('si', i === en));
    el.querySelector('.cel.ya')?.classList.remove('ya');
    const e = vis.cel[b],
      m = e?.closest('.med');
    e?.classList.add('ya');
    if (m && (m !== vis.m || vis.salta)) {
      vis.m?.classList.remove('ya');
      m.classList.add('ya');
      vis.m = m;
      const g = $('#pG'),
        y = m.offsetTop - g.offsetTop;
      if (y !== vis.y || vis.salta) {
        vis.y = y;
        g.scrollTo({
          top: Math.max(0, y - m.offsetHeight * (g.clientHeight > m.offsetHeight * 3 ? 1 : 0) - 10),
          behavior: suave(),
        });
      }
    }
    vis.salta = 0;
    const T = U.tiempos(c),
      j = busca(
        T.map(x => x.t),
        o.t[b] + 0.12,
      );
    let q = j + 1;
    while (T[q] && j >= 0 && T[q].x.c === T[j].x.c) q++;
    if (vis.j !== j) {
      vis.j = j;
      $('#pA').innerHTML = T[Math.max(0, j)] ? U.tarjeta(cx, T[Math.max(0, j)], 'gr' + (j < 0 ? ' esp' : '')) : '';
      $('#pS').innerHTML = T[q] ? U.tarjeta(cx, T[q], 'ch') : '<p class="sua">Último acorde</p>';
    }
    const f = T[q] ? Math.max(0, busca(o.t, T[q].t + 0.12) - b) : 0;
    $('#pF').textContent = f ? (f === 1 ? 'en 1 pulso' : `en ${f} pulsos`) : '';
  }
  function marcaB() {
    el.querySelectorAll('.cel[data-q]').forEach(e => {
      const x = o.t[e.dataset.q];
      e.closest('.med').classList.toggle('buc', !!buc && x >= buc[0] - 0.05 && x < buc[1] - 0.05);
    });
    const l = $('#pLin');
    if (l) {
      l.style.setProperty('--a', buc ? (100 * buc[0]) / +l.max + '%' : '0%');
      l.style.setProperty('--z', buc ? (100 * buc[1]) / +l.max + '%' : '0%');
    }
  }

  // ---- melodía: las notas pasan de derecha a izquierda y debajo va cómo se toca cada una
  let W = 0,
    H = 0;
  const ro = new ResizeObserver(() => mide());
  function mide() {
    const cv = vis.cv;
    if (!cv?.isConnected) return;
    ro.observe(cv);
    const d = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth;
    H = cv.clientHeight;
    cv.width = W * d;
    cv.height = H * d;
    vis.g.setTransform(d, 0, 0, d, 0, 0);
    const ms = N.map(n => n.m);
    vis.lo = Math.min(...ms) - 1;
    vis.hi = Math.max(...ms) + 1;
    if (vis.hi - vis.lo < 14) vis.hi = vis.lo + 14;
  }
  const nom = m => M.nom(m + (I().tr || 0), M.usaBem(M.moverTono(tono(), I().tr || 0)), U.P.lat);
  const negra = m => [1, 3, 6, 8, 10].includes(m % 12);
  function dibuja() {
    const g = vis.g,
      ins = U.instr(),
      tec = I().te,
      poli = ev.some(e => e.ms.length > 2),
      soloT = I().mi && poli && H < 420, // en pantallas bajas, la tablatura ocupa todo
      baja = soloT
        ? H - 62
        : tec
          ? Math.min(150, H * 0.34)
          : ins === 'quena'
            ? Math.min(200, H * (H < 330 ? 0.54 : 0.42))
            : ins === 'zampona'
              ? Math.min(130, H * 0.34)
              : I().mi
                ? Math.min(30 * I().mi.length, H * 0.42)
                : 0,
      A0 = H - baja,
      alto = A0 - 34,
      V = Math.max(95, Math.min(190, W / 6.5)),
      x0 = Math.min(220, W * 0.2),
      X = q => x0 + (q - t) * V,
      Y = m => 26 + (alto - 40) * (1 - (m - vis.lo) / (vis.hi - vis.lo)),
      hn = Math.max(20, Math.min(34, (alto / (vis.hi - vis.lo)) * 1.9)),
      a = t - x0 / V - 1,
      z = t + (W - x0) / V + 1,
      red = (x, y, w, h, r, f) => {
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fillStyle = f;
        g.fill();
      };
    g.clearRect(0, 0, W, H);
    // compases
    g.textBaseline = 'alphabetic';
    for (let i = Math.max(0, busca(o.t, a)); i < o.t.length && o.t[i] < z; i++) {
      const u = o.unos.indexOf(i),
        x = X(o.t[i]);
      g.fillStyle = u >= 0 ? '#565c68' : '#2d3037';
      g.fillRect(x, 0, u >= 0 ? 2 : 1, u >= 0 ? H : A0);
      if (u >= 0) {
        g.fillStyle = '#8f96a3';
        g.font = '600 13px Figtree,sans-serif';
        g.textAlign = 'left';
        g.fillText(u + 1, x + 7, 15);
      }
    }
    // letra
    g.font = '600 17px Figtree,sans-serif';
    g.textAlign = 'left';
    let xf = -99;
    for (const p of o.pal || []) {
      if (p.t < a || p.t > z) continue;
      const x = Math.max(X(p.t), xf);
      g.fillStyle = p.t <= t ? '#ffe14d' : '#dfe2e6';
      g.fillText(p.x, x, A0 - 11);
      xf = x + g.measureText(p.x).width + 6;
    }
    if (baja) {
      g.fillStyle = '#16181d';
      g.fillRect(0, A0, W, baja);
    }
    if (ins === 'zampona') {
      g.fillStyle = '#2d3037';
      g.fillRect(0, A0 + baja / 2, W, 1);
    }
    if (I().mi)
      I().mi.forEach((_, s) => {
        g.fillStyle = '#565c68';
        g.fillRect(0, A0 + baja * (1 - (s + 0.5) / I().mi.length), W, 1);
      });
    // notas
    const act = new Set(),
      sig = new Set();
    let ns = -1;
    g.textAlign = 'center';
    for (let i = 0; i < N.length; i++) {
      const n = N[i];
      if (n.t > z) break;
      const ya = t >= n.t - 0.02 && t < n.t + n.d - 0.01;
      if (ya) act.add(n.m);
      else if (n.t > t && (ns < 0 || ns === n.i)) {
        ns = n.i;
        sig.add(n.m);
      }
      if (n.t + n.d < a) continue;
      const x = X(n.t),
        w = Math.max(10, n.d * V - 3),
        pas = !ya && n.t < t,
        col = ya ? '#ffe14d' : pas ? '#4a4f5a' : n.i === ns && n.t > t ? '#9dbbff' : '#c9cfd9';
      const s = nom(n.m);
      g.textBaseline = 'middle';
      if (!soloT) {
        red(x, Y(n.m) - hn / 2, w, hn, 7, col);
        g.font = `700 ${hn > 26 ? 18 : 15}px Gabarito,sans-serif`;
        g.textBaseline = 'middle';
        if (g.measureText(s).width + 6 < w) {
          g.fillStyle = pas ? '#b9bec7' : '#16181d';
          g.textAlign = 'left';
          g.fillText(s, x + 6, Y(n.m) + 1);
          g.textAlign = 'center';
        } else {
          g.fillStyle = col;
          g.fillText(s, x + w / 2, Y(n.m) - hn / 2 - 9);
        }
      }
      const cx = x + 9;
      if (ins === 'quena') {
        const q = M.quena(n.m),
          p = (baja - 24) / 7.4,
          r = Math.min(10, p * 0.45);
        q.h.forEach((v, j) => {
          const y = A0 + 10 + r + j * p + (j ? p * 0.35 : 0);
          g.beginPath();
          g.arc(cx, y, r, 0, 7);
          g.strokeStyle = col;
          g.lineWidth = 2;
          g.stroke();
          if (v) {
            g.beginPath();
            v === 1 ? g.arc(cx, y, r, 0, 7) : g.arc(cx, y, r, Math.PI / 2, Math.PI * 1.5);
            g.fillStyle = col;
            g.fill();
          }
        });
        if (q.oct > 0) {
          g.fillStyle = col;
          g.font = '700 16px Figtree,sans-serif';
          g.fillText('+'.repeat(q.oct), cx, H - 8);
        }
      } else if (ins === 'zampona') {
        const q = M.tubo(n.m),
          y = A0 + baja * (q?.f ? 0.75 : 0.25),
          r = Math.min(19, baja * 0.2);
        g.beginPath();
        g.arc(x + r, q ? y : A0 + baja / 2, r, 0, 7);
        g.fillStyle = q ? col : '#c8102e';
        g.fill();
        g.fillStyle = q ? '#16181d' : '#fff';
        g.font = `700 ${Math.round(r * 1.15)}px Gabarito,sans-serif`;
        g.fillText(q ? q.n : '×', x + r, (q ? y : A0 + baja / 2) + 1);
      } else if (n.cu) {
        const y = A0 + baja * (1 - (n.cu.s + 0.5) / I().mi.length),
          r = Math.min(14, (baja / I().mi.length) * 0.48);
        red(x, y - r, Math.max(2 * r, 20), 2 * r, r, col);
        g.fillStyle = '#16181d';
        g.font = `700 ${Math.round(r * 1.35)}px Gabarito,sans-serif`;
        g.fillText(n.cu.f, x + Math.max(r, 10), y + 1);
      }
    }
    if (tec) teclado(A0, baja, act, sig, red);
    else if (ins === 'zampona') {
      g.fillStyle = '#b9bec7';
      g.font = '600 14px Figtree,sans-serif';
      g.textAlign = 'left';
      for (const [s, y] of [
        ['Arca', 0.25],
        ['Ira', 0.75],
      ]) {
        g.fillStyle = '#16181d';
        g.fillRect(0, A0 + baja * y - 12, 48, 24);
        g.fillStyle = '#b9bec7';
        g.fillText(s, 10, A0 + baja * y);
      }
    }
    g.fillStyle = '#ffe14d';
    g.fillRect(x0 - 1, 0, 2, tec ? A0 : H);
    if (mic) {
      g.fillStyle = '#b9e34d';
      g.fillRect(0, 0, Math.min(1, niv * 5) * W, 4);
    }
  }
  function teclado(y0, h, act, sig, red) {
    const lo = Math.floor((vis.lo + 1) / 12) * 12,
      hi = Math.max(lo + 23, Math.ceil((vis.hi + 1) / 12) * 12 - 1),
      bl = [];
    for (let m = lo; m <= hi; m++) if (!negra(m)) bl.push(m);
    const w = W / bl.length,
      g = vis.g;
    vis.tec = [];
    for (const nn of [false, true])
      for (let m = lo; m <= hi; m++) {
        if (negra(m) !== nn) continue;
        const i = bl.filter(x => x < m).length,
          x = nn ? i * w - w * 0.3 : i * w,
          an = nn ? w * 0.6 : w,
          al = nn ? h * 0.6 : h;
        vis.tec.push({ m, x, w: an, h: al, y: y0 });
        const ap = performance.now() - (suena.get(m) || -9999) < 300;
        red(
          x + 0.5,
          y0 + 1,
          an - 1,
          al - 1,
          [0, 0, 5, 5],
          act.has(m) ? '#ffe14d' : ap ? '#b9e34d' : sig.has(m) ? '#9dbbff' : nn ? '#101114' : '#fff',
        );
        if (act.has(m) || sig.has(m) || (!nn && m % 12 === 0)) {
          g.fillStyle = nn && !act.has(m) && !sig.has(m) ? '#fff' : '#16181d';
          g.font = `700 ${Math.min(16, an * 0.6)}px Figtree,sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'alphabetic';
          g.fillText(nom(m), x + an / 2, y0 + al - 8);
        }
      }
  }

  // ---- partitura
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
  async function partitura() {
    const v = $('#pv'),
      tr = vis.hoja === 'banda' ? 0 : (I().tr || 0) - (vis.hoja === 'mel' ? cp : 0),
      kk = M.moverTono(tono(), tr),
      ban = [
        ['voz', 'voz'],
        ['guitarra', 'guitarra'],
        ['piano', 'piano'],
        ['otros', 'flauta'],
        ['bajo', 'bajo'],
      ].filter(([p]) => oidas(p).length > 7),
      hayV = ban.some(x => x[0] === 'voz') && U.tiempos(c).length,
      op = [
        c.par && ['par', 'La que subiste'],
        partes().length && ['mel', 'Notas'],
        hayV && ['guia', 'Guía: voz y rasgueo'],
        ban.length > 1 && ['banda', 'Toda la banda'],
        U.tiempos(c).length && ['ac', 'Acordes y bajo'],
      ].filter(Boolean);
    vis.pas = null;
    if (!op.length)
      return (v.innerHTML = falta(
        'Para sacar la partitura, la canción necesita tiempos. Agrega el audio o sube una partitura.',
        U.puede(c) ? '<button class="f" data-p="sube">Subir una partitura</button>' : '',
      ));
    if (!op.some(x => x[0] === vis.hoja)) {
      vis.hoja = op[0][0];
      prepara();
    }
    // una sola lista con todo lo que se puede leer
    const ops = [
        ...op.filter(x => x[0] === 'par'),
        ...(op.some(x => x[0] === 'mel') ? partes() : []),
        ...op.filter(x => ['guia', 'banda', 'ac'].includes(x[0])),
      ],
      act = vis.hoja === 'mel' ? vis.parte : vis.hoja,
      n = Arreglo.nombre(vis.parte);
    v.innerHTML = `<div class="tiraM">${ops.length > 1 ? `<label class="mini"><span>Leer</span><select id="pHoja">${ops.map(([i, x]) => `<option value="${i}" ${i === act ? 'selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}${/mel|guia|banda/.test(vis.hoja) ? nivel() : ''}${bi('minus', 'Más chica', 'data-p="zoom" data-z="-.12"')}${bi('plus', 'Más grande', 'data-p="zoom" data-z=".12"')}<button data-p="pdf">${U.ic('download')}<span><span class="lg">Descargar </span>PDF</span></button><button data-p="baja" aria-label="Descargar MusicXML"><span><span class="lg">Music</span>XML</span></button>${U.puede(c) ? `<button data-p="sube" title="Subir otra partitura">${U.ic('upload')}<span class="lg">Subir otra</span></button>` : ''}${U.puedeSep(c) ? '<button data-p="sacaMel">Sacar las notas de cada instrumento</button>' : ''}<span>${vis.hoja === 'mel' ? `${n}, para ${I().n.toLowerCase()}. ` : ''}${tr ? `Escrita en ${U.nt(kk)}. ` : ''}Toca un compás para ir ahí.</span></div><div class="pap" id="pap"><p>Dibujando la partitura…</p></div>`;
    if (vis.hoja === 'mel') sugiere();
    let hora;
    if (vis.hoja === 'par') {
      const b = !dm() && !tr && (await D.audio.dame(c.id + ':xml'));
      xmlA = b ? await b.text() : Partitura.deNotas(c, kk, dm() + tr);
      hora = n => (n * 60) / c.par.bpm;
    } else {
      const con = vis.hoja === 'mel',
        r = Partitura.deCancion({
          titulo: c.titulo,
          o,
          k: kk,
          bpm: c.bpm,
          ac: acordes().map(e => ({ t: e.t, a: M.mover(e.a, tr) })),
          ev: con ? ev : null,
          ins: con ? U.instr() : null,
          tr: con ? I().tr || 0 : 0,
          pal: !con || /voz|lead/.test(vis.parte) ? o.pal : [],
          marcas: U.mapa(c),
          fin: U.fin(c),
          lat: U.P.lat,
          parte: con ? vis.parte : null,
          detalle: !F.facil,
          varias:
            vis.hoja === 'guia' || vis.hoja === 'banda'
              ? (R, arm) => {
                  const de = (p, ins, d = 0) =>
                    Arreglo.para(
                      oidas(p).map(n => ({ ...n, m: n.m + d })),
                      ins,
                      R,
                      F.facil,
                      p,
                    );
                  if (vis.hoja === 'banda')
                    return ban.map(([p, ins]) => ({ n: Arreglo.nombre(p), ev: de(p, ins), ins, letra: p === 'voz' }));
                  return [
                    { n: 'Voz', ev: de('voz', 'voz', tr), ins: 'voz', letra: 1 },
                    {
                      n: 'Ritmo',
                      ritmo: Partitura.rasgueo(oidas('guitarra').length > 20 ? de('guitarra', 'guitarra') : null, R, arm),
                    },
                  ];
                }
              : null,
          fila: innerWidth > 1000 ? 4 : innerWidth > 600 ? 3 : 2,
        });
      xmlA = r.xml;
      hora = r.hora;
    }
    const pa = $('#pap'),
      yo = (vis.yo = {});
    try {
      await libre('vendor/osmd.js');
      await new Promise(f => setTimeout(f, 30));
      if (!pa?.isConnected || vis.yo !== yo) return;
      pa.innerHTML = '<div></div>';
      const m = new opensheetmusicdisplay.OpenSheetMusicDisplay(pa.firstChild, {
        autoResize: false,
        drawPartNames: vis.hoja === 'banda' || vis.hoja === 'guia',
        drawPartAbbreviations: false,
        drawMetronomeMarks: true,
        drawingParameters: 'compacttight',
        drawTitle: false,
        backend: 'svg',
        autoBeam: true,
        followCursor: false,
        newSystemFromXML: true,
      });
      await m.load(xmlA.replace(/<direction placement="above"><direction-type><rehearsal>.*?<\/direction>/g, ''));
      Object.assign(m.EngravingRules, { MinSkyBottomDistBetweenSystems: 5 });
      m.zoom = F.zoom || (innerWidth < 600 ? 0.7 : 0.95);
      vis.osmd = m;
      vis.hora = hora;
      grafica();
    } catch (e) {
      console.warn(e);
      if (pa?.isConnected)
        pa.innerHTML = '<p>No se pudo dibujar la partitura aquí. Descarga el MusicXML y ábrelo en MuseScore.</p>';
    }
  }
  // Dibuja y apunta en qué lugar de la hoja cae cada momento, para seguirla sin recalcular
  function grafica() {
    const m = vis.osmd,
      pa = $('#pap');
    pa.querySelectorAll('.marcaP').forEach(e => e.remove());
    m.render();
    const cu = m.cursor,
      l = [];
    cu.show();
    cu.reset();
    let u = -1;
    while (!cu.iterator.EndReached && l.length < 6000) {
      const n = cu.iterator.currentTimeStamp.RealValue * 4;
      if (n > u + 1e-6) {
        const e = cu.cursorElement;
        l.push({
          t: vis.hora(n),
          x: parseFloat(e.style.left) + (parseFloat(e.getAttribute('width')) || e.width || 0) / 2,
          y: parseFloat(e.style.top),
          h: +e.getAttribute('height') || e.height,
        });
        u = n;
      }
      cu.next();
    }
    cu.hide();
    vis.pas = l;
    vis.ts = l.map(p => p.t);
    // nombre de cada parte, encima del compás donde empieza
    for (const x of U.mapa(c)) {
      const p = l.reduce((a, q) => (Math.abs(q.t - x.t) < Math.abs(a.t - x.t) ? q : a), l[0]);
      if (!p) continue;
      const e = document.createElement('b');
      e.className = 'marcaP';
      e.textContent = x.n;
      e.style.cssText = `left:${Math.max(0, p.x - 14)}px;top:${p.y - 50}px`;
      pa.firstChild.append(e);
    }
    vis.ba = document.createElement('i');
    vis.ba.className = 'cursorP';
    pa.firstChild.style.position = 'relative';
    pa.firstChild.append(vis.ba);
    vis.y = null;
  }
  function muestraP() {
    const l = vis.pas;
    if (!l?.length || !vis.ba?.isConnected) return;
    const i = Math.max(0, busca(vis.ts, t)),
      a = l[i],
      b = l[i + 1],
      f = b && b.y === a.y ? Math.max(0, Math.min(1, (t - a.t) / Math.max(0.01, b.t - a.t))) : 0,
      x = a.x + (b && b.y === a.y ? (b.x - a.x) * f : 0);
    vis.ba.style.cssText = `transform:translate(${x.toFixed(1)}px,${a.y}px);height:${a.h}px`;
    if (a.y !== vis.y) {
      vis.y = a.y;
      const pa = $('#pap');
      pa.scrollTo({ top: Math.max(0, a.y - Math.max(20, (pa.clientHeight - a.h) * 0.25)), behavior: suave() });
      vis.salta = 0;
    }
  }

  // ---- escuchar a quien toca
  let niv = 0,
    bajo = 1,
    oida = 0,
    ultA = 0;
  function acierto() {
    const p = pasos[k];
    if (!p || !anda || !espera || t < p.t - 0.3) return;
    ok++;
    oida = 0;
    ultA = performance.now();
    izqM.clear();
    t = Math.max(t, p.t);
    k++;
    const v = $('#pv');
    v.classList.remove('bien');
    void v.offsetWidth;
    v.classList.add('bien');
  }
  function nota(m) {
    suena.set(m, performance.now());
    const p = pasos[k];
    if (!p) return;
    if (p.pc.includes(m % 12)) {
      izqM.add(m % 12);
      if (p.pc.every(x => izqM.has(x))) acierto();
    }
  }
  const TRI = [];
  for (let r = 0; r < 12; r++)
    for (const q of [
      [0, 4, 7],
      [0, 3, 7],
    ])
      TRI.push(q.map(x => (x + r) % 12));
  const parecido = (cr, pcs) => pcs.reduce((s, x) => s + cr[x], 0) / Math.sqrt(pcs.length);
  // Una nota: se mide la altura. Un acorde: se compara la energía de las 12 notas con las que pide el paso
  function oye() {
    const { an, f, x, sr } = mic,
      p = pasos[k],
      h = performance.now();
    if (p && p.pc.length === 1) {
      an.getFloatTimeDomainData(x);
      const y = x.subarray(x.length - 4096),
        m = A.altura(y, sr);
      niv = Math.sqrt(y.reduce((s, v) => s + v * v, 0) / y.length);
      const rep = pasos[k - 1]?.pc[0] === p.pc[0];
      if (niv < bajo) bajo = niv;
      else bajo *= 1.01;
      if (m == null || h - ultA < 90) return (oida = 0);
      const e = M.mod2(m - p.pc[0] + 6, 12) - 6;
      oida = Math.abs(e) < 0.45 && (!rep || niv > bajo * 1.5) ? oida + 1 : 0;
      if (oida >= 3) {
        bajo = niv;
        acierto();
      }
      return;
    }
    const hz = sr / an.fftSize;
    an.getFloatFrequencyData(f);
    const i0 = Math.ceil(75 / hz),
      i1 = Math.floor(1100 / hz);
    let mx = -200;
    for (let i = i0; i < i1; i++) mx = Math.max(mx, f[i]);
    const cr = new Float32Array(12);
    for (let i = i0; i < i1; i++)
      if (f[i] > mx - 36 && f[i] > f[i - 1] && f[i] >= f[i + 1]) {
        const q = i + (0.5 * (f[i - 1] - f[i + 1])) / (f[i - 1] - 2 * f[i] + f[i + 1] || 1),
          m = 69 + 12 * Math.log2((q * hz) / 440);
        if (Math.abs(m - Math.round(m)) < 0.4) cr[M.mod(Math.round(m))] += 10 ** (f[i] / 40);
      }
    const e = 10 ** (mx / 20);
    niv = e;
    if (e < bajo) bajo = e;
    else bajo *= 1.004;
    if (!p || !anda || mx < -62 || h - ultA < 220) return (oida = 0);
    let s2 = 0;
    for (const v of cr) s2 += v * v;
    s2 = Math.sqrt(s2) || 1;
    const v = parecido(cr, p.pc) / s2,
      mj = Math.max(...TRI.map(q => parecido(cr, q))) / s2,
      bien = v > 0.6 && v >= mj * 0.97,
      igual = pasos[k - 1]?.pc.join() === p.pc.join();
    oida = bien && (!igual || e > bajo * 1.6) ? oida + 1 : 0;
    if (oida >= 4) {
      bajo = e;
      acierto();
    }
  }
  function cede() {
    // esperar a quien toca no va con la grabación: pasa a la guía
    espera = true;
    if (F.src === 'cancion') {
      U.parar();
      F.src = 'nada';
      anda = false;
    }
  }
  async function ponMic() {
    if (mic) {
      mic.st.getTracks().forEach(x => x.stop());
      mic = null;
      espera = !!midi;
      return pinta();
    }
    try {
      const st = await A.mic(),
        x = A.cx(),
        an = x.createAnalyser();
      an.fftSize = 16384;
      an.smoothingTimeConstant = 0;
      x.createMediaStreamSource(st).connect(an);
      if (el.hidden) return st.getTracks().forEach(q => q.stop());
      mic = { st, an, f: new Float32Array(an.frequencyBinCount), x: new Float32Array(an.fftSize), sr: x.sampleRate };
      cede();
      pinta();
      U.aviso(`Te escucho. La canción te espera hasta que suene ${F.tab === 'acordes' ? 'cada acorde' : 'cada nota'}.`, 5000);
    } catch {
      U.aviso('El micrófono no está disponible. Revisa el permiso del navegador o de la app.', 7000);
    }
  }
  async function ponMidi() {
    if (midi) {
      for (const i of midi.inputs.values()) i.onmidimessage = null;
      midi = null;
      espera = !!mic;
      return pinta();
    }
    try {
      midi = await navigator.requestMIDIAccess();
      const con = () => {
        let n = 0;
        for (const i of midi?.inputs.values() || []) {
          n++;
          i.onmidimessage = e => {
            const [s, m, v] = e.data;
            if ((s & 0xf0) === 0x90 && v) nota(m);
          };
        }
        return n;
      };
      midi.onstatechange = con;
      const n = con();
      cede();
      pinta();
      U.aviso(
        n ? 'Teclado conectado. La canción te espera.' : 'No veo ningún teclado. Conéctalo por USB y lo detecto solo.',
        5000,
      );
    } catch {
      midi = null;
      U.aviso('El navegador no dejó usar MIDI aquí. Usa el micrófono.', 6000);
    }
  }
  function cerrar() {
    anda = false;
    cancelAnimationFrame(raf);
    U.parar();
    if (dx) U.gira(c, 0);
    mic?.st.getTracks().forEach(x => x.stop());
    mic = null;
    if (midi) for (const i of midi.inputs.values()) i.onmidimessage = null;
    midi = null;
    suena.clear();
    A.calla();
    ro.disconnect();
    vis = {};
    el.hidden = true;
    el.innerHTML = '';
    document.body.style.overflow = '';
    U.vuelve();
  }
  const Z = {
    cerrar,
    anda: () => {
      A.cx();
      if (cancion()) return U.toca() ? U.parar() : U.tocar();
      anda = !anda;
      ult = performance.now();
      if (!anda) A.calla();
      prog = -1;
      bot();
    },
    atras: () => ir(t - 5),
    tab: b => {
      F.tab = b.dataset.k;
      vis = {};
      pinta();
    },
    aqui: b => ir(+b.dataset.t),
    oculta: b => {
      const p = b.dataset.k;
      vis.oc.has(p) ? vis.oc.delete(p) : vis.oc.add(p);
      F.oculta = [...vis.oc];
      b.setAttribute('aria-pressed', !vis.oc.has(p));
      vis.ht = null;
    },
    leeH: () => U.lee(),
    clic: b => {
      U.P.clic = !clic();
      U.guardaP();
      b.setAttribute('aria-pressed', U.P.clic);
      U.aviso(U.P.clic ? 'Metrónomo encendido' : 'Metrónomo apagado', 1600);
      // sin esto sonarían los golpes ya agendados
      if (!U.P.clic && !cancion() && anda) {
        A.calla();
        prog = -1;
      }
    },
    bucle: () => {
      if (buc) buc = null;
      else {
        // la fila de cuatro compases donde estás
        const q = Math.max(0, busca(o.unos, Math.max(0, busca(o.t, t + 0.03)))),
          a = q - (q % 4),
          h = i => (o.unos[i] == null ? U.fin(c) : (o.t[Math.max(0, o.unos[i])] ?? U.fin(c)));
        buc = [h(a), h(a + 4)];
        U.aviso(`Repito los compases ${a + 1} a ${Math.min(o.unos.length, a + 4)}.`, 3000);
      }
      $('[data-p=bucle]').setAttribute('aria-pressed', !!buc);
      marcaB();
    },
    mic: ponMic,
    midi: ponMidi,
    tono: b => {
      dx = +b.dataset.d;
      if (U.audio(c)) U.gira(c, dx);
      pinta();
    },
    facil: b => {
      if (F.facil === !!b.dataset.v) return;
      F.facil = !!b.dataset.v;
      vis = { hoja: vis.hoja, parte: vis.parte };
      pinta();
    },
    pdf: async b => {
      if (!vis.osmd || b.disabled) return;
      b.disabled = true;
      U.aviso('Preparando el PDF…');
      await new Promise(f => setTimeout(f, 60));
      try {
        const mel = vis.hoja === 'mel',
          tr = vis.hoja === 'banda' ? 0 : (I().tr || 0) - (mel ? cp : 0),
          que = mel
            ? `${Arreglo.nombre(vis.parte)}, para ${I().n.toLowerCase()}`
            : { ac: 'Acordes y bajo', guia: 'Voz y rasgueo', banda: 'Toda la banda' }[vis.hoja] || '',
          pdf = await Pdf.deXml({
            xml: xmlA,
            titulo: c.titulo,
            sub: [
              c.artista,
              que,
              `Tono ${U.nt(M.moverTono(tono(), tr))}`,
              `${Math.round(c.par && vis.hoja === 'par' ? c.par.bpm : c.bpm)} pulsos por minuto`,
            ]
              .filter(Boolean)
              .join('.  '),
            marcas: U.mapa(c),
            hora: vis.hora,
            propia: vis.hoja !== 'par',
          });
        U.descarga(pdf, `${c.titulo}${mel ? ' - ' + Arreglo.nombre(vis.parte) : que ? ' - ' + que : ''}.pdf`);
      } catch (e) {
        console.error(e);
        U.aviso('No se pudo crear el PDF. Prueba con MusicXML.', 6000);
      }
      b.disabled = false;
    },
    sacaMel: () => {
      const x = c;
      cerrar();
      U.separar(x);
    },
    baja: () => {
      U.descarga(new Blob([xmlA], { type: 'application/vnd.recordare.musicxml+xml' }), c.titulo + '.musicxml');
    },
    zoom: b => {
      const m = vis.osmd;
      if (!m) return;
      F.zoom = m.zoom = Math.max(0.35, Math.min(2, m.zoom + +b.dataset.z));
      grafica();
    },
    sube: () => {
      const id = c.id;
      cerrar();
      U.sube(id);
    },
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-p]');
    if (b) return Z[b.dataset.p]?.(b);
    const pa = e.target.closest('#pap');
    if (pa && vis.pas) {
      const r = pa.firstChild.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top;
      let mj = null;
      for (const p of vis.pas) {
        const dy = y < p.y ? p.y - y : y > p.y + p.h ? y - p.y - p.h : 0,
          v = dy * 4 + Math.abs(p.x - x);
        if (!mj || v < mj.v) mj = { v, t: p.t };
      }
      if (mj) ir(mj.t);
    }
  });
  el.addEventListener('input', e => {
    if (e.target.id === 'pLin') {
      vis.arrastra = 1;
      e.target.style.setProperty('--p', (100 * e.target.value) / +e.target.max + '%');
    }
  });
  el.addEventListener('change', e => {
    const i = e.target.id,
      v = e.target.value;
    if (i === 'pLin') {
      vis.arrastra = 0;
      ir(+v);
    }
    if (i === 'pVel') {
      F.vel = +v;
      U.vel(F.vel);
    }
    if (i === 'pSrc') {
      const s = anda;
      if (cancion()) U.parar();
      F.src = v;
      $('[data-p=clic]').setAttribute('aria-pressed', clic());
      anda = false;
      if (v === 'cancion') {
        espera = false;
        if (mic) ponMic();
        ir(t);
        if (s) U.tocar();
      } else {
        A.calla();
        anda = s;
        prog = -1;
      }
      bot();
    }
    if (i === 'pHoja') {
      if (['par', 'ac', 'guia', 'banda'].includes(v)) vis.hoja = F.hoja = v;
      else {
        vis.hoja = F.hoja = 'mel';
        vis.parte = F.parte = v;
      }
      prepara();
      partitura();
    }
    if (i === 'pPar') {
      vis.parte = F.parte = v;
      const q = vis.parte;
      vis = { hoja: vis.hoja, parte: q };
      pinta();
    }
  });
  // en la armonía: tocar un acorde del mapa lo hace sonar; arrastrar las notas recorre la canción
  let arr = null;
  el.addEventListener('pointerdown', e => {
    if (e.target.id === 'hM') {
      const r = e.target.getBoundingClientRect(),
        a = Lienzo.toque(r.width, e.clientX - r.left, e.clientY - r.top);
      if (a) A.acorde(a);
    }
    if (e.target.id === 'hL') {
      arr = { x: e.clientX, t, m: 0, w: e.target.clientWidth };
      e.target.setPointerCapture(e.pointerId);
    }
  });
  el.addEventListener('pointermove', e => {
    if (!arr) return;
    const d = e.clientX - arr.x;
    arr.m = Math.max(arr.m, Math.abs(d));
    if (arr.m > 8) ir(Math.max(0, Math.min(U.fin(c) - 0.1, arr.t - (d / arr.w) * Lienzo.seg(arr.w))));
  });
  el.addEventListener('pointerup', () => {
    if (arr && arr.m <= 8) Z.anda();
    arr = null;
  });
  el.addEventListener('pointercancel', () => (arr = null));
  el.addEventListener('pointerdown', e => {
    if (!vis.cv || e.target !== vis.cv) return;
    const r = vis.cv.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      q = vis.tec?.findLast(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    if (q) {
      A.suena(q.m, 0, 0.9, 0.2);
      nota(q.m);
    } else Z.anda();
  });
  let rt;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => !el.hidden && vis.pas && F.tab === 'partitura' && grafica(), 300);
  });
  addEventListener('keydown', e => {
    if (el.hidden) return;
    if (e.code === 'Escape' && !document.fullscreenElement) cerrar();
    if (e.code === 'Space' && !/BUTTON|SELECT/.test(e.target.tagName)) {
      e.preventDefault();
      Z.anda();
    }
    if (/^Arrow(Left|Right)$/.test(e.code) && !/INPUT|SELECT/.test(e.target.tagName)) ir(t + (e.code === 'ArrowLeft' ? -5 : 5));
  });
  return { une, abrir, cerrar, clic, _e: () => ({ k, ok, t, anda, espera, pasos, N, pas: vis.pas, F, dx }) };
})();
