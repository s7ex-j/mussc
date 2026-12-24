// Audio: análisis, cambio de tono, reproducción, tonos de guía y micrófono.
const A = (() => {
  let ctx,
    w,
    n = 0;
  const esp = {};
  const cx = () => {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  function pide(msg, tr, avisa) {
    if (!w) {
      w = new Worker('js/motor.js');
      w.onmessage = e => {
        const d = e.data,
          h = esp[d.id];
        if (!h) return;
        if (d.p != null) return h.avisa(d.p);
        delete esp[d.id];
        d.error ? h.no(new Error(d.error)) : h.ok(d.ok);
      };
      w.onerror = () => {
        for (const k in esp) {
          esp[k].no(new Error('motor'));
          delete esp[k];
        }
        w = null;
      };
    }
    return new Promise((ok, no) => {
      const id = ++n;
      esp[id] = { ok, no, avisa: avisa || (() => {}) };
      w.postMessage({ ...msg, id }, tr);
    });
  }
  const decodifica = async blob => {
    const b = await blob.arrayBuffer();
    return new Promise((ok, no) => {
      const p = cx().decodeAudioData(b, ok, no);
      if (p) p.catch(no);
    });
  };
  async function mono(blob) {
    const b = await decodifica(blob);
    if (b.duration > 900) throw new Error('largo');
    if (b.duration < 5) throw new Error('corto');
    let x;
    const largo = Math.floor(b.duration * 11025);
    try {
      const o = new OfflineAudioContext(1, largo, 11025),
        s = o.createBufferSource();
      s.buffer = b;
      s.connect(o.destination);
      s.start();
      x = (await o.startRendering()).getChannelData(0);
    } catch {
      const r = b.sampleRate / 11025,
        k = Math.ceil(r);
      x = new Float32Array(largo);
      for (let c = 0; c < b.numberOfChannels; c++) {
        const y = b.getChannelData(c);
        for (let i = 0; i < largo; i++) {
          let s = 0,
            a = Math.floor(i * r);
          for (let j = 0; j < k; j++) s += y[a + j] || 0;
          x[i] += s / k;
        }
      }
    }
    x = x.slice();
    let mx = 0;
    for (let i = 0; i < x.length; i++) mx = Math.max(mx, Math.abs(x[i]));
    if (mx < 0.002) throw new Error('silencio');
    for (let i = 0; i < x.length; i++) x[i] *= 0.8 / mx;
    return x;
  }
  let ult = null; // la última pista ya convertida, para no decodificarla dos veces
  const pista = async blob => {
    if (!ult || ult.blob !== blob) ult = { blob, x: await mono(blob) };
    return ult.x.slice();
  };
  const analizar = async (blob, avisa) => pide({ op: 'analizar', x: await pista(blob) }, [], avisa);
  const alinear = async (blob, ls, avisa, pal) => pide({ op: 'alinear', x: await pista(blob), ls, pal }, [], avisa);
  // Letra: Whisper corre en este equipo. La primera vez descarga el modelo y luego queda guardado.
  async function letra(blob, modelo, avisa) {
    const b = await decodifica(blob),
      o = new OfflineAudioContext(1, Math.ceil(b.duration * 16000), 16000),
      s = o.createBufferSource(),
      hp = o.createBiquadFilter(),
      lp = o.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 130;
    lp.type = 'lowpass';
    lp.frequency.value = 7000;
    s.buffer = b;
    s.connect(hp).connect(lp).connect(o.destination);
    s.start();
    const x = (await o.startRendering()).getChannelData(0).slice(),
      wk = new Worker('js/letra.js', { type: 'module' });
    return new Promise((ok, no) => {
      wk.onmessage = ({ data: d }) => {
        if (d.avance) return avisa(d.avance);
        wk.terminate();
        d.error ? no(new Error(d.error)) : ok(d.ok);
      };
      wk.onerror = e => {
        wk.terminate();
        no(new Error(e.message || 'modelo'));
      };
      wk.postMessage({ x, modelo }, [x.buffer]);
    });
  }
  async function tono(blob, semis, avisa) {
    const b = await decodifica(blob),
      chs = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i).slice());
    return new Blob(
      [
        await pide(
          { op: 'tono', chs, sr: b.sampleRate, semis },
          chs.map(c => c.buffer),
          avisa,
        ),
      ],
      { type: 'audio/wav' },
    );
  }
  const vivos = new Set();
  function suena(midi, cuando = 0, dur = 0.8, vol = 0.16) {
    const c = cx(),
      t = c.currentTime + cuando,
      g = c.createGain();
    g.connect(c.destination);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(vol * 0.35, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    [
      [1, 'triangle', 1],
      [2, 'sine', 0.3],
    ].forEach(([k, tipo, v]) => {
      const o = c.createOscillator(),
        h = c.createGain();
      h.gain.value = v;
      o.type = tipo;
      o.frequency.value = 440 * 2 ** ((midi - 69) / 12) * k;
      o.connect(h).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
      vivos.add(o);
      o.onended = () => vivos.delete(o);
    });
  }
  const calla = () => {
    for (const o of vivos)
      try {
        o.stop();
      } catch {}
    vivos.clear();
  };
  const acorde = (a, dur = 1.4) => {
    const t = M.TIPOS[a.q] || [0, 4, 7];
    suena(36 + a.r + (a.r < 4 ? 12 : 0), 0, dur, 0.13);
    t.forEach((x, i) => suena(52 + M.mod(a.r + x - 4), i * 0.025, dur, 0.08));
  };
  const mic = () =>
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  // Nota cantada (YIN). Devuelve midi con decimales o null
  function altura(buf, sr) {
    let e = 0;
    for (const v of buf) e += v * v;
    if (Math.sqrt(e / buf.length) < 0.008) return null;
    const W = buf.length >> 1,
      d = new Float32Array(W);
    let ac = 0;
    d[0] = 1;
    const min = Math.floor(sr / 1100),
      max = Math.min(W - 1, Math.floor(sr / 65));
    for (let t = 1; t <= max; t++) {
      let s = 0;
      for (let i = 0; i < W; i += 2) {
        const q = buf[i] - buf[i + t];
        s += q * q;
      }
      ac += s;
      d[t] = (s * t) / (ac || 1);
    }
    for (let t = min; t < max; t++)
      if (d[t] < 0.13) {
        while (t + 1 < max && d[t + 1] < d[t]) t++;
        const a = d[t - 1],
          b = d[t],
          c = d[t + 1],
          q = t + (a - c) / (2 * (a - 2 * b + c) || 1);
        return 69 + 12 * Math.log2(sr / q / 440);
      }
    return null;
  }
  return { cx, analizar, alinear, letra, tono, suena, calla, acorde, mic, altura };
})();
