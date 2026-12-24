// Pistas separadas de una canción: separarlas, guardarlas comprimidas, mezclarlas y sacar las notas de cada una.
const Pistas = (() => {
  const { decodifica, remuestra, obrero, pide, nivela, espera, nativo, B64, cx } = A._;
  const SEIS = ['bateria', 'bajo', 'otros', 'voz', 'guitarra', 'piano'],
    SM = 32000; // a esta frecuencia suenan en el mezclador
  const bufer = (y, sr) => {
    const n = Math.max(1, y.length),
      b = new OfflineAudioContext(1, n, sr).createBuffer(1, n, sr),
      x = b.getChannelData(0);
    if (y instanceof Int16Array) for (let i = 0; i < y.length; i++) x[i] = y[i] / 32768;
    else x.set(y);
    return b;
  };
  const mono = async (b, sr) => (await remuestra(b, 1, sr)).getChannelData(0);

  // ---- guardar: Ogg Opus si el navegador sabe hacerlo; si no, WAV de 16 bits
  const CRC = Uint32Array.from({ length: 256 }, (_, i) => {
    let r = i << 24;
    for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    return r >>> 0;
  });
  const letras = s => Uint8Array.from(s, c => c.charCodeAt(0));
  function ogg(paq, total) {
    const out = [],
      pag = (ps, gran, tipo, n) => {
        const seg = ps.flatMap(p => [...new Array(Math.floor(p.length / 255)).fill(255), p.length % 255]),
          u = new Uint8Array(27 + seg.length + ps.reduce((s, p) => s + p.length, 0)),
          v = new DataView(u.buffer);
        u.set(letras('OggS'));
        u[5] = tipo;
        v.setUint32(6, gran >>> 0, true);
        v.setUint32(10, Math.floor(gran / 2 ** 32), true);
        v.setUint32(14, 0x53616c61, true);
        v.setUint32(18, n, true);
        u[26] = seg.length;
        u.set(seg, 27);
        let o = 27 + seg.length;
        for (const p of ps) {
          u.set(p, o);
          o += p.length;
        }
        let c = 0;
        for (const b of u) c = ((c << 8) ^ CRC[((c >>> 24) ^ b) & 255]) >>> 0;
        v.setUint32(22, c, true);
        out.push(u);
      },
      cab = new Uint8Array(19),
      v = new DataView(cab.buffer),
      tag = new Uint8Array(20);
    cab.set(letras('OpusHead'));
    cab[8] = cab[9] = 1;
    v.setUint16(10, 312, true);
    v.setUint32(12, 48000, true);
    tag.set(letras('OpusTags'));
    tag[8] = 4;
    tag.set(letras('sala'), 12);
    pag([cab], 0, 2, 0);
    pag([tag], 0, 0, 1);
    // un segundo por página
    for (let i = 0, n = 2; i < paq.length; i += 50, n++) {
      const ult = i + 50 >= paq.length;
      pag(paq.slice(i, i + 50), ult ? Math.min(total + 312, paq.length * 960) : (i + 50) * 960, ult ? 4 : 0, n);
    }
    return new Blob(out, { type: 'audio/ogg' });
  }
  function wav(chs, sr) {
    const c = chs.length,
      n = chs[0].length,
      o = new Int16Array(n * c),
      h = new DataView(new ArrayBuffer(44)),
      t = (p, s) => letras(s).forEach((x, i) => h.setUint8(p + i, x));
    for (let j = 0; j < c; j++) for (let i = 0; i < n; i++) o[i * c + j] = Math.max(-1, Math.min(1, chs[j][i])) * 32767;
    t(0, 'RIFF');
    h.setUint32(4, 36 + o.byteLength, true);
    t(8, 'WAVEfmt ');
    h.setUint32(16, 16, true);
    h.setUint16(20, 1, true);
    h.setUint16(22, c, true);
    h.setUint32(24, sr, true);
    h.setUint32(28, sr * c * 2, true);
    h.setUint16(32, c * 2, true);
    h.setUint16(34, 16, true);
    t(36, 'data');
    h.setUint32(40, o.byteLength, true);
    return new Blob([h, o], { type: 'audio/wav' });
  }
  async function comprime(b) {
    try {
      const cfg = { codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 72000 };
      if (!window.AudioEncoder || !(await AudioEncoder.isConfigSupported(cfg)).supported) throw 0;
      const x = await mono(b, 48000),
        paq = [],
        n = Math.ceil((x.length + 312) / 960) * 960; // el códec retrasa 312 muestras; quien lo lee las descarta
      let mal = null;
      const e = new AudioEncoder({
        output: c => {
          const u = new Uint8Array(c.byteLength);
          c.copyTo(u);
          paq.push(u);
        },
        error: q => (mal = q),
      });
      e.configure(cfg);
      for (let i = 0; i < n && !mal; i += 48000) {
        const k = Math.min(48000, n - i),
          y = new Float32Array(k);
        y.set(x.subarray(Math.min(i, x.length), Math.min(i + k, x.length)));
        const d = new AudioData({
          format: 'f32',
          sampleRate: 48000,
          numberOfFrames: k,
          numberOfChannels: 1,
          timestamp: (i * 1e6) / 48000,
          data: y,
        });
        e.encode(d);
        d.close();
        while (e.encodeQueueSize > 8) await espera(4);
      }
      await e.flush();
      e.close();
      if (mal || !paq.length) throw mal || 0;
      const o = ogg(paq, x.length),
        r = await decodifica(o); // solo vale si se puede volver a leer
      if (Math.abs(r.duration - x.length / 48000) > 0.1) throw 0;
      return o;
    } catch {
      return wav([await mono(b, SM)], SM);
    }
  }

  // ---- mezclador. Todas las pistas van en un solo audio de seis canales: nunca se desfasan y cada volumen responde al instante
  // ps: [{k, b: archivo, cruda}]; «resto» es la canción menos las demás
  async function junta(blob, ps, semis, avisa = () => {}) {
    const ori = await decodifica(blob),
      n = Math.ceil(ori.duration * SM),
      resto = ps.some(p => p.k === 'resto') ? (await mono(ori, SM)).slice() : null,
      chs = [];
    for (const [i, p] of ps.entries()) {
      const y = new Float32Array(n);
      if (p.k !== 'resto') {
        const b = p.cruda ? bufer(new Int16Array(await p.b.arrayBuffer()), 44100) : await decodifica(p.b),
          x = await mono(b, SM);
        y.set(x.subarray(0, n));
        if (resto) for (let q = 0; q < Math.min(n, resto.length); q++) resto[q] -= y[q];
      }
      chs.push(y);
      avisa((0.7 * (i + 1)) / ps.length);
    }
    ps.forEach((p, i) => p.k === 'resto' && (chs[i] = resto));
    const nada = new Float32Array(n);
    while (chs.length < 6) chs.push(nada);
    if (!semis) return wav(chs, SM);
    return new Blob([await pide({ op: 'tono', chs, sr: SM, semis }, [], p => avisa(0.7 + 0.3 * p))], { type: 'audio/wav' });
  }
  let nodo = null,
    mesa = [];
  // n: cuántas pistas trae el audio que va a sonar; 0 si es la canción tal cual
  function conecta(au, n, vols = []) {
    if (!n && !nodo) return;
    const c = cx();
    nodo ||= c.createMediaElementSource(au);
    nodo.disconnect();
    mesa.forEach(g => g.disconnect());
    mesa = [];
    if (!n) return void nodo.connect(c.destination);
    const s = c.createChannelSplitter(6);
    s.channelInterpretation = 'discrete';
    nodo.connect(s);
    for (let i = 0; i < n; i++) {
      const g = c.createGain();
      g.gain.value = vols[i] ?? 1;
      s.connect(g, i);
      g.connect(c.destination);
      mesa.push(g);
    }
  }
  const volumen = (i, v) => mesa[i]?.gain.setTargetAtTime(v, cx().currentTime, 0.02);

  // ---- separar. Devuelve [{k, b: AudioBuffer mono}], sin las pistas donde no suena nada
  async function separa(blob, avisa) {
    const b = await decodifica(blob);
    if (b.duration > 900) throw new Error('largo');
    const nat = await nativo(),
      est = await remuestra(b, 2, 44100),
      L = est.getChannelData(0),
      R = est.getChannelData(1);
    if (nat) {
      if (!Equipo.oidoSeis) throw new Error('version');
      const k = window.__llave,
        o = [];
      await A._.manda('est', L.length * 2, i => (i & 1 ? R : L)[i >> 1], avisa);
      const { db } = await A._.corre(() => Equipo.oidoSeis(k), avisa);
      for (const [i, n] of SEIS.entries())
        if (db[i] > -32) {
          const s = await (await A._.lee((a, z) => Equipo.oidoPista(k, i, a, z))).arrayBuffer();
          o.push({ k: n, b: bufer(new Int16Array(s), SM) });
        }
      Equipo.oidoLimpia(k);
      return o;
    }
    const corre = gpu => {
      const chs = [L.slice(), R.slice()];
      return obrero(
        { op: 'seis', chs, gpu },
        chs.map(c => c.buffer),
        avisa,
        gpu ? 120000 : 0, // una tarjeta gráfica que no avanza en dos minutos no sirve para esto
      );
    };
    let r = null;
    const ad = await navigator.gpu?.requestAdapter?.().catch(() => null);
    if (ad && !ad.isFallbackAdapter && !ad.info?.isFallbackAdapter)
      r = await corre(true).catch(e => {
        console.warn('tarjeta gráfica', e);
        return null;
      });
    r ||= await corre(false);
    return SEIS.map((k, i) => (r.db[i] > -32 ? { k, b: bufer(r.pistas[i], 44100) } : null)).filter(Boolean);
  }
  // El acompañamiento sin voz, sin batería y sin bajo: donde mejor se oyen los acordes
  async function armonia(ps) {
    const l = ps.filter(p => /guitarra|piano|otros/.test(p.k)),
      xs = [];
    for (const p of l.length ? l : ps.filter(p => p.k === 'bajo')) xs.push(await mono(p.b, 11025));
    if (!xs.length) return null;
    const y = new Float32Array(Math.max(...xs.map(x => x.length)));
    for (const x of xs) for (let i = 0; i < x.length; i++) y[i] += x[i];
    return nivela(y);
  }
  // Notas de cada pista: la voz con el detector de melodía; lo demás, con la red que oye varias a la vez
  async function notas(ps, det, avisa = () => {}) {
    const pis = {},
      l = ps.filter(p => p.k !== 'bateria' && p.k !== 'resto'),
      va = l.map(() => 0),
      di = (i, p) => {
        va[i] = p;
        avisa(va.reduce((a, b) => a + b, 0) / l.length);
      };
    // de a dos a la vez: cada una ocupa un núcleo
    const cola = l.map((p, i) => async () => {
      if (p.k === 'voz') {
        const x = nivela((await mono(p.b, 11025)).slice());
        if (!x) return;
        const o = { pulsos: det.pulsos, cents: det.cents, tono: M.leerTono(det.tono), cortes: det.cortes || [] };
        pis.voz = Arreglo.cierra(await pide({ op: 'melodia', x, o }, [x.buffer], q => di(i, q)));
      } else {
        const x = (await mono(p.b, 22050)).slice(),
          r = await obrero({ op: 'notas', x, rango: Arreglo.RANGO[p.k] }, [x.buffer], d => d.fase === 'notas' && di(i, d.p));
        pis[p.k] = Arreglo.cierra(Arreglo.depura(r, p.k));
      }
      di(i, 1);
    });
    const hilo = async () => {
      while (cola.length) await cola.shift()();
    };
    await Promise.all([hilo(), ...((navigator.hardwareConcurrency || 2) > 3 ? [hilo()] : [])]);
    return pis;
  }
  return { SEIS, bufer, comprime, junta, conecta, volumen, separa, armonia, notas };
})();
