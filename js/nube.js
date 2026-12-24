// Motor opcional en la nube: un programa que cada quien instala en su propia cuenta (ver nube/README.md).
// La dirección y la llave se guardan solo en este equipo; nunca viajan al grupo.
const Nube = (() => {
  const da = () => D.LS.get('nube', null),
    espera = ms => new Promise(ok => setTimeout(ok, ms)),
    MAL = {
      401: 'La llave del motor en la nube no es correcta. Revísala en «Motor en la nube».',
      413: 'El archivo pesa demasiado para el motor en la nube.',
      429: 'El motor en la nube está ocupado o llegó a su límite de gasto.',
    };
  async function pide(ruta, o = {}, n = da()) {
    let r;
    for (let vez = 0; ; vez++) {
      r = await fetch(n.url + ruta, {
        ...o,
        headers: { 'X-Llave': n.llave },
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      }).catch(() => null);
      // consultar se puede repetir; enviar la canción no, porque cobraría dos veces
      if ((r && r.status < 500) || o.method === 'POST' || vez > 3) break;
      await espera(1500 * (vez + 1));
    }
    if (!r) throw new Error('nube:No llego al motor en la nube. Revisa tu conexión y la dirección.');
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      throw new Error(
        'nube:' +
          (MAL[r.status] ||
            (d.detail === 'largo'
              ? 'La canción dura más de 12 minutos.'
              : d.detail === 'audio'
                ? 'El motor en la nube no pudo leer ese audio.'
                : 'El motor en la nube falló. Mira sus registros en Modal.')),
      );
    }
    return r;
  }
  // Acepta solo direcciones seguras; devuelve la dirección limpia
  const limpia = u => {
    try {
      const x = new URL(u.trim());
      return x.protocol === 'https:' || x.hostname === 'localhost' ? x.origin : null;
    } catch {
      return null;
    }
  };
  async function guarda(u, llave) {
    const url = limpia(u);
    if (!url || !llave.trim()) throw new Error('nube:Pega la dirección que te dio Modal y tu llave.');
    const n = { url, llave: llave.trim() };
    await pide('/salud', {}, n);
    D.LS.set('nube', n);
  }
  // Devuelve { ps: [{k, b, arch}], pis: notas }
  async function trabaja(blob, avisa) {
    avisa({ t: 'Enviando la canción a tu motor en la nube', p: 0.05 });
    const { id } = await (await pide('/trabajo', { method: 'POST', body: blob })).json(),
      t0 = Date.now();
    let e;
    for (;;) {
      e = await (await pide('/trabajo/' + id)).json();
      if (e.listo) break;
      const s = (Date.now() - t0) / 1000;
      if (s > 960) throw new Error('nube:El motor en la nube tardó demasiado. Mira sus registros en Modal.');
      avisa({ t: 'Trabajando en la nube', p: 0.1 + 0.75 * (1 - Math.exp(-s / 90)) });
      await espera(3000);
    }
    const ps = [];
    for (const k of e.pistas) {
      if (!Pistas.SEIS.includes(k)) continue;
      const arch = await (await pide(`/trabajo/${id}/${k}`)).blob();
      ps.push({ k, arch, b: await A._.decodifica(arch) });
      avisa({ t: 'Recibiendo las pistas', p: 0.85 + (0.15 * ps.length) / e.pistas.length });
    }
    const pis = {};
    for (const [k, v] of Object.entries(e.notas || {}))
      if (Pistas.SEIS.includes(k))
        pis[k] = Arreglo.cierra(
          Arreglo.depura(
            v.map(n => [+n[0], +n[1], n[2] | 0, 1]),
            k,
          ),
        );
    return { ps, pis };
  }
  return { lista: () => !!da(), da, guarda, quita: () => D.LS.set('nube', null), trabaja };
})();
