// Página de presentación. Usa M (js/musica.js) para acordes y posturas, igual que la app.
const $ = s => document.querySelector(s),
  todos = s => [...document.querySelectorAll(s)];

// ---- el titular es una canción: cambia de tono, muestra la postura y suena
const AC = todos('.ac');
let tono = 0,
  inst = 'guitarra',
  va = 0,
  guitarra = null;
const acorde = i => {
  const d = AC[i % 4].dataset.c,
    r = (parseInt(d) + tono + 120) % 12,
    q = d.replace(/\d/g, '');
  // sostenidos o bemoles según el tono, como en la app: en Fa menor es Db, no C#
  const k = M.mod(parseInt(AC[0].dataset.c) + tono);
  return { r, q, n: M.nom(r, M.usaBem({ r: k, m: true })) + q };
};
// Nombre de una nota dentro de su acorde: la tercera de E es G#, no Ab
function escribe(n, raiz, nombre) {
  const L = 'CDEFGAB',
    V = [0, 2, 4, 5, 7, 9, 11],
    d = (n - raiz + 12) % 12,
    i = (L.indexOf(nombre[0]) + (d === 0 ? 0 : d < 5 ? 2 : 4)) % 7,
    alt = ((n - V[i] + 18) % 12) - 6;
  return L[i] + (alt > 0 ? '#' : 'b').repeat(Math.abs(alt));
}
// la misma postura en dibujo plano, para equipos sin 3D
function dibujo(a) {
  const f = M.postura(a, inst),
    p = f.filter(x => x > 0),
    b = Math.max(0, ...p) > 4 ? Math.min(...p) : 1,
    x = i => 20 + i * 15,
    y = k => 20 + k * 19,
    w = (f.length - 1) * 15;
  let g = b === 1 ? `<rect x="19" y="16" width="${w + 2}" height="5" rx="1.5" fill="currentColor"/>` : `<text x="2" y="35" font-size="14" font-weight="700" fill="currentColor">${b}</text>`;
  for (let k = 0; k < 5; k++) g += `<path d="M20 ${y(k)}h${w}" stroke="currentColor" opacity=".4"/>`;
  f.forEach((v, i) => {
    g += `<path d="M${x(i)} 20v76" stroke="currentColor" opacity=".4"/>`;
    g += v > 0 ? `<circle cx="${x(i)}" cy="${y(v - b) + 9.5}" r="7" fill="currentColor"/>` : v === 0 ? `<circle cx="${x(i)}" cy="9" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/>` : `<path d="M${x(i) - 3.5} 5.5l7 7m0-7l-7 7" stroke="currentColor" stroke-width="1.7"/>`;
  });
  return `<svg viewBox="0 0 ${w + 32} 100">${g}</svg>`;
}
function pinta() {
  AC.forEach((e, i) => {
    e.dataset.v = acorde(i).n;
    e.classList.toggle('ya', i === va);
  });
  const a = acorde(va);
  $('#to').textContent = acorde(0).n;
  $('#dib').innerHTML = dibujo(a);
  guitarra?.poner(
    M.postura(a, inst).map((t, k) => {
      const n = (t + M.INSTR[inst].mi[k]) % 12;
      return { traste: t, nota: escribe(n, a.r, a.n), raiz: n === a.r };
    }),
    inst === 'charango',
  );
}
pinta();
for (const b of todos('[data-t]')) b.onclick = () => ((tono += +b.dataset.t), pinta());
for (const b of todos('[data-g]'))
  b.onclick = () => {
    inst = b.dataset.g;
    todos('[data-g]').forEach(x => x.setAttribute('aria-pressed', x === b));
    pinta();
  };

// Cuerda pulsada (Karplus-Strong), calculada una vez por nota
let cx, sal, mano, t0, reloj, cuadro, prox;
const NEGRA = 0.6,
  cuerdas = {};
function despierta() {
  cx ||= new AudioContext();
  cx.resume();
  if (!mano) (mano = cx.createGain()).connect(cx.destination);
}
function cuerda(m) {
  if (cuerdas[m]) return cuerdas[m];
  const sr = cx.sampleRate,
    n = Math.round(sr / (440 * 2 ** ((m - 69) / 12))),
    b = cx.createBuffer(1, sr * 1.6, sr),
    d = b.getChannelData(0);
  let u = 0;
  for (let i = 0; i < n; i++) d[i] = u = 0.55 * u + 0.45 * (Math.random() * 2 - 1);
  for (let i = n; i < d.length; i++) d[i] = 0.4975 * (d[i - n] + d[Math.max(0, i - n - 1)]);
  for (let i = 0; i < d.length; i++) d[i] *= Math.min(1, (d.length - i) / 4000);
  return (cuerdas[m] = b);
}
function suena(k, destino, t, fu, a = acorde(va)) {
  const v = M.postura(a, inst)[k];
  if (v == null) return;
  const s = cx.createBufferSource(),
    g = cx.createGain();
  s.buffer = cuerda(v + M.INSTR[inst].mi[k]);
  g.gain.setValueAtTime(fu, t);
  s.connect(g).connect(destino);
  s.start(t);
}
function rasga(i, t, sube, fu, destino = sal) {
  let ks = M.INSTR[inst].mi.map((_, k) => k);
  if (sube) ks = ks.reverse().slice(0, 4);
  ks.forEach((k, n) => suena(k, destino, t + n * 0.012, fu, acorde(i)));
  setTimeout(() => ks.forEach(k => guitarra?.pulsar(k, fu * 3)), Math.max(0, (t - cx.currentTime) * 1000));
}
// golpes de cada compás: tiempo en negras, si va hacia arriba, fuerza
const RAS = [[0, 0, 0.34], [1, 0, 0.2], [1.5, 1, 0.16], [2.5, 1, 0.16], [3, 0, 0.22], [3.5, 1, 0.16]];
function para() {
  clearInterval(reloj);
  cancelAnimationFrame(cuadro);
  sal?.gain.setTargetAtTime(0, cx.currentTime, 0.05);
  sal = null;
  AC.forEach(e => e.style.removeProperty('--p'));
  $('#play').textContent = 'Tocar';
  $('#play').setAttribute('aria-pressed', false);
  va = 0;
  pinta();
}
$('#play').onclick = () => {
  if (sal) return para();
  despierta();
  sal = cx.createGain();
  sal.connect(cx.destination);
  t0 = cx.currentTime + 0.12;
  prox = 0;
  $('#play').textContent = 'Parar';
  $('#play').setAttribute('aria-pressed', true);
  const pone = () => {
    while (t0 + prox * 4 * NEGRA < cx.currentTime + 0.4) {
      for (const [b, s, f] of RAS) rasga(prox, t0 + (prox * 4 + b) * NEGRA, s, f);
      prox++;
    }
  };
  pone();
  reloj = setInterval(pone, 100);
  const sigue = () => {
    const p = Math.max(0, (cx.currentTime - t0) / NEGRA),
      i = Math.floor(p / 4) % 4;
    if (i !== va) {
      va = i;
      pinta();
    }
    AC.forEach((e, k) => e.style.setProperty('--p', k < i ? 1 : k > i ? 0 : ((p % 4) / 4).toFixed(3)));
    cuadro = requestAnimationFrame(sigue);
  };
  sigue();
};
document.addEventListener('visibilitychange', () => document.hidden && sal && para());
new IntersectionObserver(([e]) => !e.isIntersecting && sal && para()).observe($('#portada'));

// ---- guitarra 3D: se descarga después de la página y solo si el equipo tiene aceleración gráfica
function conGrafica() {
  if (navigator.connection?.saveData) return false;
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const i = gl.getExtension('WEBGL_debug_renderer_info'),
    placa = String(gl.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(placa);
}
async function traeGuitarra() {
  const { montar } = await import('../vendor/guitarra.js');
  await document.fonts.load('800 70px Gabarito').catch(() => {});
  let apretado = false;
  guitarra = montar($('#guitarra'), {
    hueco: $('#hueco'),
    // en silencio al pasar por encima; suena cuando la persona rasguea con el botón apretado
    alPulsar: (k, f) => apretado && suena(k, mano, cx.currentTime, 0.14 + 0.2 * f),
  });
  const zona = $('#portada'),
    libre = e => !e.target.closest('a, button, p, h1');
  zona.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') zona.style.cursor = guitarra.mover(e, true) && libre(e) ? 'none' : '';
  });
  zona.addEventListener('pointerleave', () => guitarra.soltar());
  zona.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || !libre(e) || !guitarra.mover(e, true)) return;
    e.preventDefault();
    despierta();
    apretado = true;
  });
  addEventListener('pointerup', () => (apretado = false));
  zona.addEventListener('click', e => {
    const toque = matchMedia('(pointer: coarse)').matches;
    if (!toque || !libre(e) || !guitarra.mover(e, false)) return;
    guitarra.soltar();
    despierta();
    rasga(va, cx.currentTime + 0.02, 0, 0.3, mano);
  });
  pinta();
}
const sin3d = () => document.documentElement.classList.add('sin-3d');
if (conGrafica()) {
  const luego = () => (window.requestIdleCallback || (f => setTimeout(f, 200)))(() => traeGuitarra().catch(sin3d), { timeout: 1500 });
  document.readyState === 'complete' ? luego() : addEventListener('load', luego, { once: true });
} else sin3d();

// ---- la tira: onda, compases, grupo
$('#tira').dataset.p = 0;
$('#tira').innerHTML =
  `<div class="barras">${Array.from({ length: 48 }, (_, i) => `<i class="${i % 12 === 0 ? 'co' : i % 3 === 0 ? 'pu' : ''}" style="--i:${i};--h:${(0.16 + 0.8 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.23))).toFixed(2)}"></i>`).join('')}</div>` +
  `<div class="letras">${[['C', 'Dame la mano, vamos'], ['G', 'cantando'], ['D', 'que la mañana nos está'], ['Em', 'esperando']].map(([a, l], i) => `<div style="--i:${i}"><b>${a}</b><span>${l}</span></div>`).join('')}</div>` +
  `<div class="gente">${['Voz', 'Guitarra', 'Quena'].map((n, i) => `<div style="--i:${i}">${n}<i></i></div>`).join('')}</div>`;
const pasos = todos('#pasos li');
let pedidoPaso = 0;
function paso() {
  pedidoPaso = 0;
  const r = $('#como').getBoundingClientRect(),
    p = Math.min(2, Math.max(0, Math.floor((-r.top / (r.height - innerHeight)) * 3)));
  if (+$('#tira').dataset.p === p) return;
  $('#tira').dataset.p = p;
  pasos.forEach((e, i) => e.classList.toggle('ya', i === p));
}
addEventListener('scroll', () => (pedidoPaso ||= requestAnimationFrame(paso)), { passive: true });
paso();

// ---- la banda en semicírculo
const PIE = {
  voz: 'Qué nota va en cada sílaba.',
  guitarra: 'Cuerda y traste de cada nota.',
  charango: 'Cuerda y traste de cada nota.',
  bajo: 'La línea del bajo, en sus cuatro cuerdas.',
  piano: 'La tecla de cada nota.',
  quena: 'Los agujeros que se tapan en cada nota.',
  zampona: 'Qué tubo soplar, en el arca o en la ira.',
};
const banda = todos('#arco li'),
  botones = todos('[data-i]');
let al = -1;
function elige(n) {
  n = Math.min(banda.length - 1, Math.max(0, n));
  if (n === al) return;
  const primera = al < 0;
  al = n;
  banda.forEach((e, i) => {
    const d = i - n;
    e.style.setProperty('--d', d);
    e.style.setProperty('--a', Math.abs(d));
    e.style.opacity = Math.abs(d) > 2 ? 0 : 1;
    e.style.pointerEvents = Math.abs(d) > 2 ? 'none' : '';
    e.setAttribute('aria-hidden', d !== 0);
  });
  botones.forEach((b, i) => b.setAttribute('aria-pressed', i === n));
  $('#pie').textContent = PIE[banda[n].dataset.k];
  const tira = botones[n].parentElement;
  if (!primera) tira.scrollTo({ left: botones[n].offsetLeft - (tira.clientWidth - botones[n].offsetWidth) / 2, behavior: 'smooth' });
}
elige(1);
botones.forEach((b, i) => (b.onclick = () => elige(i)));
let desde = null;
$('#arco').addEventListener('pointerdown', e => (desde = e.clientX));
$('#arco').addEventListener('pointerup', e => {
  if (desde === null) return;
  const d = e.clientX - desde,
    li = e.target.closest('li');
  desde = null;
  if (Math.abs(d) > 40) elige(al - Math.sign(d));
  else if (li) elige(banda.indexOf(li));
});
$('#arco').addEventListener('pointercancel', () => (desde = null));
$('#arco').addEventListener('dragstart', e => e.preventDefault());

// ---- momentos: en pantallas anchas siempre queda uno abierto
for (const s of todos('.lista summary'))
  s.addEventListener('click', e => s.parentElement.open && matchMedia('(min-width: 901px)').matches && e.preventDefault());
// las capturas se piden al acercarse, para que cambien al instante
for (const zona of ['#arco', '#momentos'])
  new IntersectionObserver((e, o) => e.some(x => x.isIntersecting) && (o.disconnect(), todos(`${zona} img`).forEach(i => (i.loading = 'eager'))), { rootMargin: '700px' }).observe($(zona));

// Fuera de Android el botón lleva a las instrucciones y al código QR
if (!/Android/i.test(navigator.userAgent)) $('[data-apk]').href = '#instalar';
if (/iPhone|iPad/.test(navigator.userAgent)) for (const b of todos('.hoja .bt')) ['claro', 'negro'].forEach(c => b.classList.toggle(c));
fetch('https://api.github.com/repos/s7ex-j/mussc/releases/latest')
  .then(r => (r.ok ? r.json() : null))
  .then(r => {
    if (/^v[\d.]+$/.test(r?.tag_name)) $('#ver').textContent = `, versión ${r.tag_name.slice(1)}`;
  })
  .catch(() => {});
