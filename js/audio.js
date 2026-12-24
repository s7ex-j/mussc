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
  // x: el acompañamiento sin voz, si ya se separó. Los acordes se oyen mejor así
  const analizar = async (blob, avisa, x, act) => pide({ op: 'analizar', x: x || (await pista(blob)), act }, [], avisa);
  // Dónde cae cada pulso y cada «uno», según una red pequeña. Se reparte entre varios trabajadores: así aprovecha los
  // núcleos aunque la página no esté aislada. Si no se puede (sin internet la primera vez), queda lo que ya había
  let comp = null;
  function compas(blob, avisa = () => {}) {
    if (comp?.blob !== blob && comp?.blob.size !== blob.size) {
      const yo = { blob, oyen: new Set(), p: 0 };
      comp = yo;
      yo.va = (async () => {
        const x = (await remuestra(await decodifica(blob), 1, 22050)).getChannelData(0).slice(),
          n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1, Math.ceil(x.length / 22050 / 30))),
          av = new Array(n).fill(0),
          rs = [];
        // el primero descarga el modelo; los demás ya lo encuentran guardado
        const corre = i =>
          obrero({ op: 'pulsos', x, parte: [i / n, (i + 1) / n] }, [], d => {
            av[i] = d.fase === 'pulsos' ? d.p : 0;
            yo.p = av.reduce((s, v) => s + v, 0) / n;
            yo.oyen.forEach(f => f(yo.p));
          });
        await obrero({ op: 'baja' }, [], () => {});
        rs.push(...(await Promise.all(av.map((_, i) => corre(i)))));
        const o = rs[n - 1];
        for (let i = n - 2; i >= 0; i--) for (const k of 'bd') rs[i][k].forEach((v, t) => v > -1000 && (o[k][t] = v));
        return o;
      })().catch(e => {
        if (comp === yo) comp = null;
        console.warn('compases', e);
        return null;
      });
    }
    comp.oyen.add(avisa);
    return comp.va;
  }
  // ---- análisis completo: separa la voz y saca la letra. En el APK lo hace código nativo; en el navegador, WebAssembly
  const remuestra = async (b, canales, sr) => {
    const o = new OfflineAudioContext(canales, Math.ceil(b.duration * sr), sr),
      s = o.createBufferSource();
    s.buffer = b;
    s.connect(o.destination);
    s.start();
    return o.startRendering();
  };
  const espera = ms => new Promise(ok => setTimeout(ok, ms));
  async function nativo() {
    if (!window.Equipo?.oidoEstado) return null;
    for (let i = 0; i < 20 && !window.__llave; i++) await espera(150);
    try {
      const e = JSON.parse(Equipo.oidoEstado(window.__llave));
      return e.gb ? e : null;
    } catch {
      return null;
    }
  }
  const B64 = {
    de: u => {
      let s = '';
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      return btoa(s);
    },
    a: t => Uint8Array.from(atob(t), c => c.charCodeAt(0)),
  };
  // tope: si no avanza en ese tiempo, se da por perdido
  const obrero = (msg, tr, avisa, tope) => {
    const wk = new Worker('js/oido.js', { type: 'module' });
    return new Promise((ok, no) => {
      let to;
      const fin = (f, v) => {
          clearTimeout(to);
          wk.terminate();
          f(v);
        },
        reloj = () => {
          clearTimeout(to);
          if (tope) to = setTimeout(() => fin(no, new Error('lento')), tope);
        };
      reloj();
      wk.onmessage = ({ data: d }) => {
        if (d.avance) {
          reloj();
          return avisa(d.avance);
        }
        d.error ? fin(no, new Error(d.error)) : fin(ok, d.ok);
      };
      wk.onerror = e => fin(no, new Error(e.message || 'oido'));
      wk.postMessage(msg, tr);
    });
  };
  // Conversación con el código nativo del APK
  async function manda(pista, n, lee, avisa) {
    const T = 262144;
    for (let i = 0; i < n; i += T) {
      const u = new Int16Array(Math.min(T, n - i));
      for (let j = 0; j < u.length; j++) u[j] = Math.max(-32768, Math.min(32767, Math.round(lee(i + j) * 32767)));
      if (!Equipo.oidoDato(window.__llave, pista, !i, B64.de(new Uint8Array(u.buffer)))) throw new Error('oido');
      avisa({ fase: 'pasar', p: i / n });
      await espera(0);
    }
  }
  const corre = (f, avisa) =>
    new Promise((ok, no) => {
      window.__oido = d => (d.avance ? avisa(d.avance) : d.error ? no(new Error(d.error)) : ok(d.ok));
      if (!f()) no(new Error('oido'));
    }).finally(() => (window.__oido = null));
  async function lee(f) {
    const tr = [];
    for (let i = 0; ;) {
      const t = f(i, 1 << 20);
      if (!t) break;
      const u = B64.a(t);
      tr.push(u);
      i += u.length;
      await espera(0);
    }
    return new Blob(tr);
  }
  // Cuántos MB faltan descargar en el navegador
  async function falta(seis) {
    try {
      const cc = await caches.open('modelos-v1'),
        ks = (await cc.keys()).map(k => k.url);
      return (
        seis
          ? [['seis.onnx', 59]]
          : [
              ['encoder.int8', 653],
              ['decoder.int8', 12],
              ['joiner.int8', 6],
              ['voz.onnx', 20],
              ['acompanamiento', 20],
            ]
      ).reduce((s, [n, mb]) => s + (ks.some(k => k.includes(n)) ? 0 : mb), 0);
    } catch {
      return seis ? 59 : 711;
    }
  }
  // Devuelve { oido, aco, voz }: lo que oyó cada pasada, el acompañamiento a 11,025 kHz y la voz a 44,1 kHz (16 bits)
  async function escucha(blob, avisa) {
    const b = await decodifica(blob);
    if (b.duration > 900) throw new Error('largo');
    const nat = await nativo(),
      est = await remuestra(b, 2, 44100),
      mix = (await remuestra(b, 1, 16000)).getChannelData(0);
    if (nat) {
      const k = window.__llave,
        L = est.getChannelData(0),
        R = est.numberOfChannels > 1 ? est.getChannelData(1) : L;
      await manda('est', L.length * 2, i => (i & 1 ? R : L)[i >> 1], avisa);
      await manda('mix', mix.length, i => mix[i], avisa);
      const oido = await corre(() => Equipo.oidoCorre(k), avisa);
      const s = new Int16Array(await (await lee((i, n) => Equipo.oidoLee(k, i, n))).arrayBuffer()),
        v = Equipo.oidoVoz ? await lee((i, n) => Equipo.oidoVoz(k, i, n)) : null;
      Equipo.oidoLimpia(k);
      return { oido, aco: s.length ? nivela(Float32Array.from(s, v => v / 32768)) : null, voz: v?.size ? v : null };
    }
    const chs = [0, 1].map(c => est.getChannelData(Math.min(c, est.numberOfChannels - 1)).slice()),
      { voz, aco } = await obrero(
        { op: 'separar', chs },
        chs.map(c => c.buffer),
        avisa,
      ),
      baja = async (y, sr) => {
        const o = new OfflineAudioContext(1, y.length, 44100),
          q = o.createBuffer(1, y.length, 44100);
        q.copyToChannel(y, 0);
        return (await remuestra(q, 1, sr)).getChannelData(0).slice();
      },
      a11 = nivela(await baja(aco, 11025)),
      v44 = new Blob([Int16Array.from(voz, v => Math.max(-1, Math.min(1, v)) * 32767)]);
    const v16 = await baja(voz, 16000),
      x = mix.slice();
    return { oido: await obrero({ op: 'letra', x, voz: v16 }, [x.buffer, v16.buffer], avisa), aco: a11, voz: v44 };
  }
  const nivela = x => {
    let m = 0;
    for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
    if (m < 0.002) return null;
    for (let i = 0; i < x.length; i++) x[i] *= 0.8 / m;
    return x;
  };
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
  return {
    cx,
    analizar,
    compas,
    _: { decodifica, remuestra, obrero, pide, nivela, espera, nativo, B64, cx, manda, corre, lee },
    escucha,
    nativo,
    falta,
    alinear,
    letra,
    tono,
    suena,
    calla,
    acorde,
    mic,
    altura,
  };
})();
