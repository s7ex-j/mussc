// Datos: lo personal se queda en este equipo; lo del grupo vive en Supabase y se abre con un enlace.
const D = (() => {
  const URL_ = 'https://liurzhwbyvixidlnylom.supabase.co',
    KEY = 'sb_publishable_Qow4SavTZjVchmbg8jWJdw_egR1z9Y_'; // clave pública: las tablas solo se tocan con el código del grupo
  const S = { mias: {}, grupo: {}, ensayos: {}, grupos: {}, vivos: {}, rango: null, listo: false, red: true };
  let cambio = () => {},
    quien = () => {},
    sb = null;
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
    canal = {};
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
      ),
    lee = k => idb('datos', 'readonly', s => s.get(k)).catch(() => null);
  const limpia = c => {
    const { id, grupo, g, _t, _ls, _al, ...r } = c;
    return JSON.parse(JSON.stringify(r));
  };
  const rpc = async (f, a) => {
    if (!sb) throw new Error('sin red');
    const { data, error } = await sb.rpc(f, a);
    if (error) throw error;
    return data;
  };
  const lista = () => LS.get('grupos', []),
    clave = g => lista().find(x => x.id === g)?.clave;
  function pon(r, clv) {
    const g = r.id;
    S.grupos[g] = { ...r.datos, id: g, codigo: r.codigo, edita: !!clv };
    for (const m of [S.grupo, S.ensayos]) for (const k in m) if (m[k].g === g) delete m[k];
    for (const i of r.items)
      if (i.tipo === 'cancion') S.grupo[i.id] = { ls: [], ...i.datos, id: i.id, grupo: true, g };
      else S.ensayos[i.id] = { ...i.datos, id: i.id, g };
  }
  async function trae(x) {
    try {
      const r = await rpc('abrir_grupo', { p_codigo: x.clave || x.codigo });
      if (!r) return false;
      pon(r, x.clave);
      guarda('g:' + r.id, r);
      oye(r.id, r.codigo);
      S.red = true;
      return r;
    } catch {
      const r = x.id && (await lee('g:' + x.id));
      if (r) pon(r, x.clave);
      S.red = false;
      return null;
    }
  }
  function oye(g, cod) {
    if (canal[g] || !sb) return;
    let tm;
    canal[g] = sb
      .channel('sala-' + cod, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'vivo' }, ({ payload: p }) => {
        if (!p || typeof p !== 'object') return;
        S.vivos[g] = { ...p, act: Date.now() };
        cambio('vivo');
      })
      .on('broadcast', { event: 'quien' }, () => quien(g))
      .on('broadcast', { event: 'cambio' }, () => {
        clearTimeout(tm);
        tm = setTimeout(async () => {
          await trae(lista().find(x => x.id === g) || { codigo: cod });
          cambio('canciones');
        }, 400);
      });
    canal[g].subscribe(e => {
      if (e === 'SUBSCRIBED') di(g, 'quien', {});
    });
  }
  const di = (g, event, payload) => canal[g]?.send({ type: 'broadcast', event, payload });
  async function iniciar(fn, alQuien) {
    cambio = fn;
    quien = alQuien;
    S.rango = LS.get('rango');
    for (const [k, c] of Object.entries((await lee('canciones')) || {})) S.mias[k] = { ls: [], ...c, id: k };
    if (window.supabase) sb = window.supabase.createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    if (!lista().length) S.listo = true;
    cambio();
    await Promise.all(lista().map(trae));
    S.listo = true;
    cambio();
    navigator.storage?.persist?.().catch(() => {});
  }
  async function unirse(cod) {
    const r = await trae({ codigo: cod, clave: cod }).catch(() => null);
    if (!r) return r;
    const x = { id: r.id, codigo: r.codigo, ...(r.edita && { clave: cod }) },
      ya = lista().find(q => q.id === r.id);
    if (!ya || (x.clave && !ya.clave)) LS.set('grupos', [...lista().filter(q => q.id !== r.id), x]);
    S.grupos[r.id].edita = !!(x.clave || ya?.clave);
    return r.id;
  }
  const cola = {}; // una escritura a la vez por documento; solo queda la última pendiente
  function escribe(k, f, a) {
    const q = (cola[k] ||= {});
    q.sig = a;
    return (q.p ||= (async () => {
      try {
        while (q.sig) {
          const x = q.sig;
          q.sig = null;
          if (!(await rpc(f, x))) return false;
        }
        return true;
      } catch {
        return false;
      } finally {
        q.p = null;
      }
    })());
  }
  const item = async (g, tipo, id, v) => {
    const c = clave(g);
    if (!c) return false;
    const ok = await escribe(g + tipo + id, 'guardar_item', { p_clave: c, p_tipo: tipo, p_id: id, p_datos: v });
    if (ok) di(g, 'cambio', {});
    return ok;
  };
  const local = () => guarda('canciones', Object.fromEntries(Object.entries(S.mias).map(([k, c]) => [k, limpia(c)])));
  async function guardar(c) {
    c.act = Date.now();
    if (c.grupo) {
      S.grupo[c.id] = c;
      return item(c.g, 'cancion', c.id, limpia(c));
    }
    S.mias[c.id] = c;
    return local();
  }
  async function borrar(c) {
    if (c.grupo) {
      if (!(await item(c.g, 'cancion', c.id, null))) return false;
      delete S.grupo[c.id];
      return true;
    }
    delete S.mias[c.id];
    return local();
  }
  async function compartir(c, g) {
    const n = { ...c, grupo: true, g };
    if (!(await item(g, 'cancion', c.id, limpia(c)))) return false;
    S.grupo[c.id] = n;
    delete S.mias[c.id];
    await local();
    return true;
  }
  async function ensayo(id, v) {
    const g = v ? v.g : S.ensayos[id]?.g;
    if (!g) return false;
    const { g: _, id: __, ens, sel, rep, ...r } = v || {};
    const ok = await item(g, 'fecha', id, v ? r : null);
    if (ok) {
      if (v) S.ensayos[id] = { ...r, id, g };
      else delete S.ensayos[id];
    }
    return ok;
  }
  async function grupo(id, v) {
    try {
      if (id) {
        const ok = await rpc('guardar_grupo', { p_clave: clave(id), p_datos: v });
        if (ok) {
          S.grupos[id] = { ...S.grupos[id], ...v };
          di(id, 'cambio', {});
        }
        return ok && id;
      }
      const r = await rpc('crear_grupo', { p_datos: v });
      LS.set('grupos', [...lista(), { id: r.id, codigo: r.codigo, clave: r.clave }]);
      S.grupos[r.id] = { ...v, id: r.id, codigo: r.codigo, edita: true };
      oye(r.id, r.codigo);
      return r.id;
    } catch {
      return false;
    }
  }
  const salir = g => {
    LS.set(
      'grupos',
      lista().filter(x => x.id !== g),
    );
    canal[g]?.unsubscribe();
    delete canal[g];
    delete S.grupos[g];
    for (const m of [S.grupo, S.ensayos]) for (const k in m) if (m[k].g === g) delete m[k];
  };
  const vivo = async (g, v) => {
    S.vivos[g] = v;
    return canal[g] ? (await di(g, 'vivo', v)) === 'ok' : false;
  };
  const rango = r => {
      S.rango = r;
      LS.set('rango', r);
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
    vivo,
    rango,
    audio,
    busca: id => S.mias[id] || S.grupo[id],
    id: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
  };
})();
