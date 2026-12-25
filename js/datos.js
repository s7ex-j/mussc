// Datos sin servidor. Todo vive en los equipos: lo personal en el tuyo y lo del grupo en el de cada integrante.
// Los equipos se conectan directo entre ellos (WebRTC) y se pasan lo que a cada uno le falta.
const D = (() => {
  const S = { mias: {}, grupo: {}, ensayos: {}, grupos: {}, vivos: {}, con: {}, rango: null, listo: false };
  let cambio = () => {},
    quien = () => {};
  const LS = {
    get(k, d) {
      try {
        return JSON.parse(localStorage.getItem('sala.' + k)) ?? d;
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('sala.' + k, JSON.stringify(v));
        return true;
      } catch {
        return false;
      }
    },
  };
  const dev = Math.random().toString(36).slice(2, 10),
    sala = {},
    regs = {};

  // ---- almacén del equipo
  const idb = (st, modo, fn) =>
    new Promise((ok, no) => {
      let a;
      try {
        a = indexedDB.open('sala', 1);
      } catch (e) {
        return no(e);
      }
      a.onupgradeneeded = () => ['audio', 'datos'].forEach(s => a.result.createObjectStore(s));
      a.onerror = () => no(a.error);
      a.onsuccess = () => {
        const t = a.result.transaction(st, modo),
          r = fn(t.objectStore(st));
        t.oncomplete = () => {
          ok(r.result);
          a.result.close();
        };
        t.onerror = t.onabort = () => no(t.error);
      };
    });
  const guarda = (k, v) =>
    idb('datos', 'readwrite', s => s.put(v, k)).then(
      () => true,
      () => false,
    );
  const lee = k => idb('datos', 'readonly', s => s.get(k)).catch(() => null);
  const limpia = c => {
    const { id, grupo, g, _t, _ls, _al, ...r } = c;
    return JSON.parse(JSON.stringify(r));
  };

  // ---- firmas: el enlace de músico trae la huella de la llave del grupo; el de administrador, la llave completa
  const EC = { name: 'ECDSA', namedCurve: 'P-256' },
    SHA = { name: 'ECDSA', hash: 'SHA-256' },
    txt = new TextEncoder();
  const b64 = b =>
    btoa(String.fromCharCode(...new Uint8Array(b)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  const de64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const huella = async (x, y) => b64((await crypto.subtle.digest('SHA-256', txt.encode(x + '.' + y))).slice(0, 15));
  const llave = {}; // por grupo: { pub, priv }
  const jwk = (x, y, d) => ({ kty: 'EC', crv: 'P-256', x, y, ...(d && { d }), ext: true });
  async function abreLlave(g) {
    const e = lista().find(x => x.id === g);
    if (!e || llave[g]?.pub) return llave[g];
    if (!e.x) return null;
    const l = { pub: await crypto.subtle.importKey('jwk', jwk(e.x, e.y), EC, true, ['verify']) };
    if (e.d) l.priv = await crypto.subtle.importKey('jwk', jwk(e.x, e.y, e.d), EC, false, ['sign']);
    return (llave[g] = l);
  }
  const firma = async (g, v) => b64(await crypto.subtle.sign(SHA, (await abreLlave(g)).priv, txt.encode(g + JSON.stringify(v))));
  const vale = async (g, v, f) => {
    try {
      const l = await abreLlave(g);
      return !!l && (await crypto.subtle.verify(SHA, l.pub, de64(f), txt.encode(g + JSON.stringify(v))));
    } catch {
      return false;
    }
  };

  // ---- grupos: lista de registros firmados { k, act, datos, f }; gana el más nuevo y datos null es borrado
  const lista = () => LS.get('grupos', []),
    entrada = g => lista().find(x => x.id === g);
  const clave = g => {
    const e = entrada(g);
    return e?.d ? [e.id, e.x, e.y, e.d].join('.') : null;
  };
  const codigo = g => {
    const e = entrada(g);
    return e ? e.id + '.' + e.h : '';
  };
  function arma(g) {
    const r = regs[g] || {},
      e = entrada(g);
    if (!e) return;
    S.grupos[g] = { nombre: 'Grupo nuevo', gente: [], espera: !r.g, ...(r.g?.datos || {}), id: g, edita: !!e.d };
    for (const m of [S.grupo, S.ensayos]) for (const k in m) if (m[k].g === g) delete m[k];
    for (const k in r) {
      const i = k.indexOf(':'),
        id = k.slice(i + 1),
        d = r[k].datos;
      if (i < 0 || !d) continue;
      if (k.startsWith('cancion:')) S.grupo[id] = { ls: [], ...d, id, grupo: true, g };
      else S.ensayos[id] = { ...d, id, g };
    }
  }
  const CLAVE = /^(g|(cancion|fecha):[\w-]{1,40})$/;
  async function recibe(g, xs) {
    if (!Array.isArray(xs)) return;
    let n = 0;
    for (const x of xs.slice(0, 3000)) {
      if (!x || !CLAVE.test(x.k) || !Number.isFinite(x.act) || x.act > Date.now() + 864e5 || (regs[g][x.k]?.act || 0) >= x.act)
        continue;
      if (!(await vale(g, [x.k, x.act, x.datos], x.f))) continue;
      regs[g][x.k] = { k: x.k, act: x.act, datos: x.datos, f: x.f };
      n++;
    }
    if (n) {
      await guarda('g:' + g, regs[g]);
      arma(g);
      cambio('canciones');
    }
  }
  async function item(g, k, datos) {
    if (!entrada(g)?.d) return false;
    const act = Math.max(Date.now(), (regs[g][k]?.act || 0) + 1),
      v = datos && JSON.parse(JSON.stringify(datos));
    regs[g][k] = { k, act, datos: v, f: await firma(g, [k, act, v]) };
    const ok = await guarda('g:' + g, regs[g]);
    sala[g]?.regs.send([regs[g][k]]).catch(() => {});
    return ok;
  }

  // ---- conexión directa. Los repetidores públicos solo presentan a los equipos, con el saludo cifrado
  function conecta(g) {
    const e = entrada(g);
    if (sala[g] || !e || !window.Conexion) return;
    const r = Conexion.joinRoom({ appId: 's7ex-j/mussc', password: e.id + e.h, identity: 'none' }, e.id);
    const s = (sala[g] = { r, regs: r.makeAction('regs'), indice: r.makeAction('indice'), vivo: r.makeAction('vivo') });
    const cuenta = () => {
      S.con[g] = Object.keys(r.getPeers()).length;
      cambio('con');
    };
    const indice = () => ({
      x: entrada(g)?.x,
      y: entrada(g)?.y,
      n: Object.fromEntries(Object.values(regs[g]).map(q => [q.k, q.act])),
    });
    r.onPeerJoin(({ peerId }) => {
      cuenta();
      s.indice.send(indice(), { target: peerId }).catch(() => {});
      quien(g);
    });
    r.onPeerLeave(() => setTimeout(cuenta));
    s.indice.onMessage(async (d, { peerId }) => {
      if (!d || typeof d.n !== 'object') return;
      // La llave pública llega de otro equipo y se acepta solo si coincide con la huella del enlace
      if (!entrada(g).x && typeof d.x === 'string' && typeof d.y === 'string' && (await huella(d.x, d.y)) === e.h) {
        LS.set(
          'grupos',
          lista().map(q => (q.id === g ? { ...q, x: d.x, y: d.y } : q)),
        );
        s.indice.send(indice(), { target: peerId }).catch(() => {});
        return;
      }
      const falta = Object.values(regs[g])
        .filter(q => q.act > (d.n[q.k] || 0))
        .sort((a, b) => (a.k === 'g' ? -1 : b.k === 'g' ? 1 : 0));
      if (d.x)
        for (let i = 0; i < falta.length; i += 15) await s.regs.send(falta.slice(i, i + 15), { target: peerId }).catch(() => {});
      else s.indice.send(indice(), { target: peerId }).catch(() => {});
    });
    let fila = Promise.resolve(); // de uno en uno, para no pisar lo que se va guardando
    s.regs.onMessage(d => {
      fila = fila.then(() => recibe(g, d)).catch(() => {});
    });
    s.vivo.onMessage(async d => {
      if (!d?.v || !(d.v.act > (S.vivos[g]?.env || 0)) || !(await vale(g, d.v, d.f))) return;
      S.vivos[g] = { ...d.v, env: d.v.act, act: Date.now() };
      cambio('vivo');
    });
  }

  async function iniciar(fn, alQuien) {
    cambio = fn;
    quien = alQuien;
    S.rango = LS.get('rango');
    S.voz = LS.get('voz') || [];
    for (const [k, c] of Object.entries((await lee('canciones')) || {})) S.mias[k] = { ls: [], ...c, id: k };
    for (const e of lista()) {
      regs[e.id] = (await lee('g:' + e.id)) || {};
      arma(e.id);
    }
    S.listo = true;
    cambio();
    lista().forEach(e => conecta(e.id));
    navigator.storage?.persist?.().catch(() => {});
  }
  async function unirse(cod) {
    const p = String(cod).trim().split('.');
    let e;
    if (!/^[\w-]{8,40}$/.test(p[0]) || ![2, 4].includes(p.length)) return false;
    if (p.length === 4) {
      try {
        await crypto.subtle.importKey('jwk', jwk(p[1], p[2], p[3]), EC, false, ['sign']);
      } catch {
        return false;
      }
      e = { id: p[0], h: await huella(p[1], p[2]), x: p[1], y: p[2], d: p[3] };
    } else e = { id: p[0], h: p[1] };
    const ya = entrada(e.id);
    if (ya && ya.h !== e.h) return false;
    LS.set('grupos', [...lista().filter(q => q.id !== e.id), { ...ya, ...e }]);
    delete llave[e.id];
    regs[e.id] ||= (await lee('g:' + e.id)) || {};
    arma(e.id);
    conecta(e.id);
    return e.id;
  }
  async function grupo(id, v) {
    if (!id) {
      const k = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey(EC, true, ['sign', 'verify'])).privateKey);
      id = b64(crypto.getRandomValues(new Uint8Array(12)));
      if (!LS.set('grupos', [...lista(), { id, h: await huella(k.x, k.y), x: k.x, y: k.y, d: k.d }])) return false;
      regs[id] = {};
    }
    if (!(await item(id, 'g', v))) return false;
    arma(id);
    conecta(id);
    return id;
  }
  const local = () => guarda('canciones', Object.fromEntries(Object.entries(S.mias).map(([k, c]) => [k, limpia(c)])));
  async function guardar(c) {
    c.act = Date.now();
    if (c.grupo) {
      S.grupo[c.id] = c;
      return item(c.g, 'cancion:' + c.id, limpia(c));
    }
    S.mias[c.id] = c;
    return local();
  }
  async function borrar(c) {
    if (c.grupo) {
      if (!(await item(c.g, 'cancion:' + c.id, null))) return false;
      delete S.grupo[c.id];
      return true;
    }
    delete S.mias[c.id];
    return local();
  }
  async function compartir(c, g) {
    if (!(await item(g, 'cancion:' + c.id, limpia(c)))) return false;
    S.grupo[c.id] = { ...c, grupo: true, g };
    delete S.mias[c.id];
    await local();
    return true;
  }
  async function ensayo(id, v) {
    const g = v ? v.g : S.ensayos[id]?.g;
    if (!g) return false;
    const { g: _, id: __, ens, sel, rep, ...r } = v || {};
    const ok = await item(g, 'fecha:' + id, v ? r : null);
    if (ok) {
      if (v) S.ensayos[id] = { ...r, id, g };
      else delete S.ensayos[id];
    }
    return ok;
  }
  function salir(g) {
    LS.set(
      'grupos',
      lista().filter(x => x.id !== g),
    );
    sala[g]?.r.leave().catch(() => {});
    idb('datos', 'readwrite', s => s.delete('g:' + g)).catch(() => {});
    for (const m of [sala, regs, llave, S.grupos, S.vivos, S.con]) delete m[g];
    for (const m of [S.grupo, S.ensayos]) for (const k in m) if (m[k].g === g) delete m[k];
  }
  async function vivo(g, v) {
    S.vivos[g] = v;
    if (!sala[g] || !entrada(g)?.d) return false;
    const x = JSON.parse(JSON.stringify(v));
    try {
      await sala[g].vivo.send({ v: x, f: await firma(g, x) });
      return true;
    } catch {
      return !S.con[g];
    }
  }
  const rango = r => {
      S.rango = r;
      LS.set('rango', r);
    },
    // días en que se entrenó la voz: solo en este equipo
    vozDia = x => {
      S.voz = [...(S.voz || []), x].slice(-200);
      LS.set('voz', S.voz);
    },
    mem = {};
  const audio = {
    async pon(id, b) {
      mem[id] = b;
      try {
        await idb('audio', 'readwrite', s => s.put(b, id));
        return true;
      } catch {
        return false;
      }
    },
    async dame(id) {
      if (mem[id]) return mem[id];
      try {
        return (await idb('audio', 'readonly', s => s.get(id))) || null;
      } catch {
        return null;
      }
    },
    async quita(id) {
      delete mem[id];
      try {
        await idb('audio', 'readwrite', s => s.delete(id));
      } catch {}
    },
  };
  return {
    S,
    LS,
    dev,
    iniciar,
    unirse,
    guardar,
    borrar,
    compartir,
    ensayo,
    grupo,
    salir,
    clave,
    codigo,
    vivo,
    rango,
    vozDia,
    audio,
    busca: id => S.mias[id] || S.grupo[id],
    id: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
  };
})();
