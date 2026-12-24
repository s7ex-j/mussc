// Reproductor oficial de YouTube como fuente de tiempo de la canción.
const Video = (() => {
  let yt,
    id,
    caja = document.querySelector('#video'),
    base = 0,
    en = 0,
    vel = 1,
    fin = () => {};
  const api = () =>
    window.YT?.Player
      ? Promise.resolve()
      : new Promise((ok, no) => {
          const s = document.createElement('script');
          s.src = 'https://www.youtube.com/iframe_api';
          s.onerror = no;
          window.onYouTubeIframeAPIReady = ok;
          document.head.append(s);
        });
  const idDe = t =>
    (/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/.exec(t || '') ||
      [])[1] || null;
  const toca = () => yt?.getPlayerState?.() === 1;
  async function abrir(v, alCambiar) {
    fin = alCambiar;
    if (id === v && yt) return yt;
    cerrar();
    id = v;
    await api();
    if (id !== v) return null;
    caja.innerHTML = '<div id="ytc"></div>';
    return new Promise((ok, no) => {
      yt = new YT.Player('ytc', {
        videoId: v,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { playsinline: 1, rel: 0 },
        events: {
          onReady: () => ok(yt),
          onError: e => {
            no(new Error(e.data));
            fin('error', e.data);
          },
          onStateChange: e => {
            base = yt.getCurrentTime();
            en = performance.now();
            fin(e.data === 1 ? 'toca' : e.data === 0 ? 'fin' : e.data === 2 ? 'pausa' : '');
          },
        },
      });
    });
  }
  // getCurrentTime avanza a saltos; entre salto y salto se completa con el reloj
  function pos() {
    if (!yt?.getCurrentTime) return 0;
    const t = yt.getCurrentTime() || 0,
      h = performance.now();
    if (!toca()) {
      base = t;
      en = h;
      return t;
    }
    const est = base + ((h - en) / 1000) * vel;
    if (Math.abs(est - t) > 0.35) {
      base = t;
      en = h;
      return t;
    }
    return est;
  }
  const cerrar = () => {
    try {
      yt?.destroy();
    } catch {}
    yt = id = null;
    caja.innerHTML = '';
  };
  return {
    idDe,
    abrir,
    cerrar,
    pos,
    toca,
    play: () => yt?.playVideo(),
    pausa: () => yt?.pauseVideo(),
    ir: t => {
      yt?.seekTo(t, true);
      base = t;
      en = performance.now();
    },
    vel: v => {
      vel = v;
      yt?.setPlaybackRate(v);
    },
    dur: () => yt?.getDuration?.() || 0,
    titulo: () => yt?.getVideoData?.().title || '',
  };
})();
