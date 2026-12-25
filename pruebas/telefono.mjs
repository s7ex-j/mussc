// Ensayo real de punta a punta: dos navegadores y un Android con el APK, contra la web publicada.
import { chromium, _android } from 'playwright';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const WEB = 'https://s7ex-j.github.io/mussc/',
  PKG = 'pe.s7ex.mussc',
  t0 = Date.now(),
  fallas = [];
mkdirSync('capturas', { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'buffer', maxBuffer: 5e7 });
const foto = n => writeFileSync(`capturas/${n}.png`, adb('exec-out', 'screencap', '-p'));
const di = (ok, que) => {
  console.log(`${ok ? 'BIEN ' : 'FALLA'} ${((Date.now() - t0) / 1000).toFixed(1)} s  ${que}`);
  if (!ok) fallas.push(que);
};
const intenta = async (que, f) => {
  try {
    const x = await f();
    di(x !== false, que + (typeof x === 'string' ? ': ' + x : ''));
  } catch (e) {
    di(false, `${que}: ${String(e.message || e).split('\n')[0]}`);
  }
};

const registro = () => {
  try {
    writeFileSync('capturas/registro.txt', adb('logcat', '-d'));
    console.log(String(adb('logcat', '-d', '-b', 'crash')).slice(-3000));
    console.log(String(adb('shell', `logcat -d | grep -E 'pe.s7ex.mussc|lowmemorykiller|WebViewUpdate' | tail -25`)));
  } catch {}
};
process.on('uncaughtException', e => {
  console.log('FALLA', e.message);
  registro();
  process.exit(1);
});

// Canción inventada: Em C G D a 100 pulsos por minuto, bajo, percusión y una voz sintética que recita versos
const VERSOS = [
  'La luna baja despacio al río',
  'y mi guitarra despierta contigo',
  'La luna baja despacio al río',
  'y mi guitarra despierta contigo',
  'Dame la mano vamos cantando',
  'que la mañana nos está esperando',
  'Dame la mano vamos cantando',
  'que la mañana nos está esperando',
];
const limpio = s =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
// proporción de palabras de la letra que la app sacó, en orden
const acierto = ls => {
  const a = VERSOS.flatMap(limpio),
    b = ls.flatMap(limpio),
    D = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      D[i][j] = Math.max(D[i - 1][j], D[i][j - 1], D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 1 : 0));
  return D[a.length][b.length] / Math.max(a.length, b.length);
};
const versos = p =>
  p.evaluate(() => {
    const c = Object.values(D.S.mias).find(c => c.completa);
    return c ? { ls: c.ls.filter(l => l.x && !M.soloAcordes(l)).map(l => l.x), ac: M.acordes(c.ls).length, tono: c.tono } : null;
  });
function voz(x) {
  execFileSync('espeak-ng', ['-v', 'es-419', '-s', '125', '-p', '45', '-w', 'verso.wav', x]);
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', 'verso.wav', '-ac', '1', '-ar', '22050', '-f', 's16le', '-']);
  return Float32Array.from({ length: b.length >> 1 }, (_, i) => b.readInt16LE(i * 2) / 32768);
}
function wav() {
  const sr = 22050,
    pul = 0.6,
    np = 88,
    n = Math.round(sr * pul * np),
    x = new Float32Array(n);
  const ac = [
    [52, 55, 59],
    [48, 52, 55],
    [55, 59, 62],
    [50, 54, 57],
  ];
  for (let b = 0; b < np; b++) {
    const i0 = Math.round(b * pul * sr),
      a = ac[(b >> 2) % 4];
    for (let i = 0; i < pul * sr && i0 + i < n; i++) {
      const t = i / sr;
      for (const m of [a[0] - 12, ...a, a[0] + 12])
        for (let h = 1; h < 4; h++)
          x[i0 + i] += (0.035 / h) * Math.sin(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * h * t) * Math.exp(-1.6 * t);
      x[i0 + i] += (b % 4 ? 0.05 : 0.12) * (Math.random() * 2 - 1) * Math.exp(-60 * t);
    }
  }
  VERSOS.forEach((v, k) => {
    const y = voz(v),
      i0 = Math.round((16 + k * 8) * pul * sr);
    for (let i = 0; i < y.length && i0 + i < n; i++) x[i0 + i] += 0.75 * y[i];
  });
  const o = Buffer.alloc(44 + n * 2);
  o.write('RIFF', 0);
  o.writeUInt32LE(36 + n * 2, 4);
  o.write('WAVEfmt ', 8);
  o.writeUInt32LE(16, 16);
  o.writeUInt16LE(1, 20);
  o.writeUInt16LE(1, 22);
  o.writeUInt32LE(sr, 24);
  o.writeUInt32LE(sr * 2, 28);
  o.writeUInt16LE(2, 32);
  o.writeUInt16LE(16, 34);
  o.write('data', 36);
  o.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) o.writeInt16LE(Math.max(-1, Math.min(1, x[i])) * 32000, 44 + i * 2);
  return o;
}
writeFileSync('cancion-prueba.wav', wav());

const args = ['--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'];
const abre = async () => {
  const b = await chromium.launch({ args }),
    p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  p.on(
    'console',
    m => m.type() === 'error' && !/WebSocket/.test(m.text()) && console.log('       consola:', m.text().slice(0, 300)),
  );
  p.on(
    'requestfailed',
    r => /onnx|ort|tokens|oido/.test(r.url()) && console.log('       no bajó:', r.url().slice(0, 140), r.failure()?.errorText),
  );
  p.on('pageerror', e => di(false, 'error de página: ' + e.message));
  return p;
};
const A = await abre();
await A.goto(WEB + 'app.html');
await A.click('.intro [data-a=nuevoG]');
await A.fill('#gN', 'Grupo de prueba');
await A.click('#fGr button.f');
const enlace = await A.inputValue('#en1');
await A.click('dialog [data-a=cierra]');
await A.click('#lado [data-a=anadir]');
const [fc] = await Promise.all([A.waitForEvent('filechooser'), A.click('dialog [data-a=audio]')]);
await fc.setFiles('cancion-prueba.wav');
await A.waitForSelector('#esc', { timeout: 90000 });
di(true, 'A analiza el audio: ' + (await A.innerText('.tit dl')).replace(/\s+/g, ' '));
// En el navegador, con los modelos descargados de verdad
await intenta('el navegador saca la letra solo con el audio', async () => {
  const t = Date.now();
  await A.click('dialog button[value=si]');
  let u = '';
  for (;;) {
    await A.waitForTimeout(2000);
    const x = await A.evaluate(() => document.querySelector('#foT')?.textContent || '');
    if (x.replace(/\d+/g, '') !== u.replace(/\d+/g, '')) console.log(`       ${Math.round((Date.now() - t) / 1000)} s ${x}`);
    u = x;
    if (!x || Date.now() - t > 900000) break;
  }
  if (!(await versos(A))) throw new Error(await A.innerText('#aviso'));
  const v = await versos(A),
    q = acierto(v.ls);
  console.log('      ', JSON.stringify(v), 'aislada:', await A.evaluate(() => crossOriginIsolated));
  if (q < 0.8) throw new Error(`solo ${Math.round(q * 100)} % de las palabras`);
  return `${Math.round(q * 100)} % de las palabras en ${Math.round((Date.now() - t) / 1000)} s`;
});
await A.waitForTimeout(1500);
await A.screenshot({ path: 'capturas/0-navegador-letra.png' });
await A.click('[data-a=menuC]');
await A.click('.menu [data-a=compartir]');
await A.waitForTimeout(800);
await A.goto(WEB + '#inicio');

// Con la app ya guardada, la página queda aislada para usar varios núcleos: YouTube tiene que seguir funcionando
await intenta('segunda visita aislada y con YouTube', async () => {
  const cx = await A.context().browser().newContext(),
    p = await cx.newPage();
  await p.goto(WEB + '#inicio');
  await p.waitForTimeout(3000);
  await p.reload();
  await p.waitForTimeout(1500);
  const ais = await p.evaluate(() => crossOriginIsolated);
  await p.goto(WEB + '?r=1#compartido=' + encodeURIComponent('https://youtu.be/M7lc1UVf-VE'));
  await p.waitForFunction(() => Video.dur() > 0, null, { timeout: 30000 });
  const d = await p.evaluate(() => Video.dur());
  await p.screenshot({ path: 'capturas/0b-youtube.png' });
  await p.close();
  return `aislada ${ais}, video de ${d} s`;
});
if (process.argv[2] === 'web') process.exit(fallas.length ? 1 : 0);
// ---- teléfono con el APK
// recién encendido, Android todavía reconfigura cosas y reinicia pantallas
await new Promise(r => setTimeout(r, 45000));
adb('install', '-r', '-g', process.argv[2]);
adb('shell', `am start -W -n ${PKG}/.Principal -a android.intent.action.VIEW -d '${enlace}'`);
const [tel] = await _android.devices();
tel.setDefaultTimeout(90000);
let T;
const vuelve = async () => (T = await (await tel.webView({ pkg: PKG })).page());
await vuelve();
console.log('     ', await T.evaluate(() => navigator.userAgent));
await intenta('el APK abre el enlace y recibe el grupo desde A', async () => {
  // recién encendido, el emulador puede tardar en tener red: la app debe reintentar sola
  for (let i = 0; i < 12; i++) {
    const x = await T.evaluate(() => document.body.innerText.slice(0, 90).replace(/\s+/g, ' ')).catch(
      e => String(e.message).split('\n')[0],
    );
    console.log('      veo:', x);
    if (/Grupo de prueba/.test(x)) break;
    await new Promise(r => setTimeout(r, 4000));
    if (/closed/.test(x)) await vuelve();
  }
  await T.waitForFunction(
    () =>
      /Grupo de prueba/.test(document.querySelector('.gcab h1')?.textContent) &&
      /prueba/i.test(document.querySelector('.tab td a')?.textContent || ''),
    null,
    { timeout: 90000 },
  );
  return await T.innerText('.conx');
});
await T.waitForTimeout(1500);
foto('1-telefono-grupo');

// ---- otro navegador, en un proceso aparte
const B = await abre();
await B.goto(enlace);
await intenta('un segundo navegador recibe el grupo', () =>
  B.waitForFunction(() => /prueba/i.test(document.querySelector('.tab td a')?.textContent || ''), null, { timeout: 90000 }).then(
    () => true,
  ),
);

// ---- en vivo
await A.click('.tab td a');
await A.waitForSelector('#esc');
await A.click('[data-a=guiar]');
await A.waitForSelector('#atril .aba');
await intenta('el teléfono ve el ensayo en vivo y se une', async () => {
  await T.waitForSelector('#vivo button', { timeout: 30000 });
  await T.click('#vivo button');
  await T.waitForSelector('#atril .aba');
});
await intenta('B se une', async () => {
  await B.waitForSelector('#vivo button', { timeout: 30000 });
  await B.click('#vivo button');
  await B.waitForSelector('#atril .aba');
});
await A.click('.aba [data-a=tocar]');
await A.waitForTimeout(9000);
const donde = p =>
  p.evaluate(() =>
    [document.querySelector('#nComA')?.textContent, document.querySelector('#ahora .tj.ch b')?.textContent].join(' '),
  );
await intenta('los tres van por el mismo compás y acorde', async () => {
  let ig = 0,
    x;
  for (let i = 0; i < 12; i++) {
    x = await Promise.all([donde(A), donde(T), donde(B)]);
    if (x[0] === x[1] && x[1] === x[2]) ig++;
    await A.waitForTimeout(330);
  }
  console.log('      último:', x.join(' | '), `iguales ${ig} de 12`);
  return ig >= 7 && !/^–/.test(x[1]);
});
adb('shell', 'settings put system accelerometer_rotation 0');
adb('shell', 'settings put system user_rotation 1');
await T.waitForTimeout(3500);
foto('2-telefono-horizontal-en-vivo');
await A.screenshot({ path: 'capturas/3-guia.png' });
await intenta('A sube medio tono y llega al teléfono', async () => {
  const a = await T.innerText('.dat');
  const t = Date.now();
  await A.mouse.move(300, 300);
  await A.mouse.click(300, 300);
  await A.click('.aba [data-a=semi] >> nth=1');
  await T.waitForFunction(x => document.querySelector('.dat')?.innerText.split(',')[0] !== x, a.split(',')[0], {
    timeout: 15000,
    polling: 20,
  });
  return `${Date.now() - t} ms`;
});

// ---- compartir desde otras apps
adb(
  'shell',
  `am start -W -n ${PKG}/.Principal -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'https://youtu.be/M7lc1UVf-VE'`,
);
await intenta('compartir un enlace de YouTube con el APK', async () => {
  await T.waitForTimeout(6000);
  await vuelve();
  await T.waitForFunction(() => /M7lc1UVf-VE/.test(document.body.innerHTML + JSON.stringify(Object.values(D.S.mias))), null, {
    timeout: 30000,
  });
});
foto('4-telefono-youtube');
await intenta('compartir un audio con el APK', async () => {
  adb('push', 'cancion-prueba.wav', '/sdcard/Music/cancion-prueba.wav');
  adb('shell', 'content call --uri content://media --method scan_file --arg /sdcard/Music/cancion-prueba.wav');
  const q = String(adb('shell', 'content query --uri content://media/external/audio/media --projection _id:_display_name'));
  const id = /_id=(\d+), _display_name=cancion-prueba/.exec(q)?.[1];
  if (!id) throw new Error('el emulador no registró el audio: ' + q.slice(0, 120));
  // la consola no puede prestar permisos como sí hace otra app: se le asigna el archivo a la app
  console.log(
    String(
      adb(
        'shell',
        `content update --uri content://media/external/audio/media/${id} --bind owner_package_name:s:${PKG} 2>&1; content query --uri content://media/external/audio/media/${id} --projection owner_package_name`,
      ),
    ),
  );
  adb(
    'shell',
    `am start -W -n ${PKG}/.Principal -a android.intent.action.SEND -t audio/wav --eu android.intent.extra.STREAM content://media/external/audio/media/${id} --grant-read-uri-permission`,
  );
  await T.waitForTimeout(5000);
  await vuelve();
  await T.waitForSelector('#esc', { timeout: 60000 }).catch(async e => {
    console.log('      pantalla:', await T.evaluate(() => location.href + ' | ' + document.querySelector('#aviso').textContent));
    console.log(String(adb('logcat', '-d', '-s', 'Ensayo:*')).slice(-2500));
    throw e;
  });
  return (await T.innerText('.tit dl')).replace(/\s+/g, ' ');
});
foto('5-telefono-audio');
await intenta('el teléfono descarga los modelos y saca la letra él solo', async () => {
  console.log('      ', await T.evaluate(() => Equipo.oidoEstado(window.__llave)));
  const t = Date.now();
  await T.click('dialog button[value=si]');
  let u = '';
  for (;;) {
    await T.waitForTimeout(5000);
    const x = await T.evaluate(() => document.querySelector('#foT')?.textContent || '');
    if (x.replace(/\d+/g, '') !== u.replace(/\d+/g, '')) console.log(`       ${Math.round((Date.now() - t) / 1000)} s ${x}`);
    u = x;
    if (!x || Date.now() - t > 900000) break;
  }
  const v = await versos(T);
  if (!v) throw new Error(await T.innerText('#aviso'));
  const q = acierto(v.ls);
  console.log('      ', JSON.stringify(v));
  if (q < 0.8) throw new Error(`solo ${Math.round(q * 100)} % de las palabras`);
  return `${Math.round(q * 100)} % de las palabras en ${Math.round((Date.now() - t) / 1000)} s`;
});
console.log(String(adb('shell', `dumpsys meminfo ${PKG} | grep -E 'TOTAL PSS|TOTAL RSS'`)));
foto('5b-telefono-letra');
await intenta('suena en horizontal desde el teléfono', async () => {
  await T.click('.enc [data-a=atril]');
  await T.click('.aba [data-a=tocar]');
  await T.waitForTimeout(6000);
  return await donde(T);
});
foto('6-telefono-atril');

// ---- melodía, partitura y voz por separado
const ensaya = async (p, foto) => {
  const C = await p.evaluate(() => {
    const c = Object.values(D.S.mias).find(c => c.completa);
    return { mel: (c.pis?.voz?.length || 0) / 3, comp: c.det.compas, unos: c.det.unos.length };
  });
  await p.evaluate(() => {
    document.querySelector('#atril').hidden || document.querySelector('[data-a=salir]').click();
  });
  await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('.enc [data-a=practicar]').click());
  await p.waitForSelector('.med .cel.ya');
  await p.evaluate(() => document.querySelector('[data-p=anda]').click());
  await p.waitForTimeout(3000);
  const t = await p.evaluate(() => Practica._e().t);
  await foto('acordes');
  await p.evaluate(() => document.querySelector('[data-p=tab][data-k=melodia]').click());
  await p.waitForTimeout(1200);
  await foto('melodia');
  await p.evaluate(() => document.querySelector('[data-p=tab][data-k=partitura]').click());
  const dibujada = async () => {
    const t = Date.now();
    await p.waitForFunction(() => document.querySelectorAll('#pv svg path').length > 200, null, { timeout: 90000 });
    return ((Date.now() - t) / 1000).toFixed(1) + ' s';
  };
  const d1 = await dibujada();
  await p.waitForTimeout(800);
  await foto('partitura');
  await p.evaluate(() => document.querySelector('[data-p=tab][data-k=armonia]').click());
  await p.waitForFunction(() => document.querySelector('#hT .hN') && document.querySelector('#hL').width > 100, null, { timeout: 20000 });
  await p.evaluate(() => document.querySelector('[data-p=cerrar]').click());
  await p.evaluate(() => {
    document.querySelector('#atril').hidden || document.querySelector('[data-a=salir]').click();
  });
  // seis pistas y las notas de cada instrumento
  const t0 = Date.now();
  await p.evaluate(() => document.querySelector('[data-a=separar]').click());
  await p.waitForSelector('dialog button[value=si]', { timeout: 20000 });
  await p.evaluate(() => document.querySelector('dialog button[value=si]').click());
  const mira = setInterval(async () => {
    const t = await p
      .evaluate(() => document.querySelector('#foT')?.textContent || document.querySelector('#aviso').textContent)
      .catch(() => '');
    console.log('       ', Math.round((Date.now() - t0) / 1000) + ' s', t);
  }, 15000);
  try {
    await p.waitForFunction(
      () => /mueve cada pista|no se pud|memoria|Se cort/i.test(document.querySelector('#aviso').textContent),
      null,
      { timeout: 600000 },
    );
  } finally {
    clearInterval(mira);
  }
  const S = await p.evaluate(() => {
    const c = Object.values(D.S.mias).find(c => c.completa);
    return {
      av: document.querySelector('#aviso').textContent,
      pis: Object.keys(c.pis || {}),
      hay: document.querySelectorAll('.mzc input').length,
    };
  });
  const seg = Math.round((Date.now() - t0) / 1000);
  await foto('pistas');
  if (!S.hay || S.pis.length < 2) throw new Error(JSON.stringify(S));
  await p.evaluate(() => document.querySelector('[data-a=premez][data-k=sinvoz]').click());
  await p.evaluate(() => {
    const i = document.querySelector('#instr');
    i.value = 'bajo';
    i.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('[data-a=partitura]').click());
  const d2 = await dibujada();
  await p.waitForTimeout(500);
  await foto('partitura-bajo');
  // el PDF: Android pregunta dónde guardarlo y se acepta la carpeta que propone
  await p.evaluate(() => document.querySelector('[data-p=pdf]').click());
  let hecho = '';
  for (let i = 0; i < 25 && !hecho; i++) {
    await new Promise(r => setTimeout(r, 1500));
    try {
      adb('shell', 'uiautomator dump /sdcard/v.xml');
      const x = String(adb('shell', 'cat /sdcard/v.xml')),
        b = /text="(?:SAVE|Save|GUARDAR|Guardar)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(x);
      // el emulador, sin memoria, a veces tapa la pantalla con un aviso de otra app
      const w = /text="(?:Wait|Esperar)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(x);
      if (w) adb('shell', `input tap ${(+w[1] + +w[3]) / 2} ${(+w[2] + +w[4]) / 2}`);
      else if (b) {
        writeFileSync('capturas/8-telefono-guardar.png', adb('exec-out', 'screencap', '-p'));
        adb('shell', `input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`);
        await new Promise(r => setTimeout(r, 2500));
      }
      hecho = String(adb('shell', 'find /sdcard/Download /sdcard/Documents -name "*.pdf" -size +8k 2>/dev/null; true')).trim();
    } catch {}
  }
  if (!hecho) {
    writeFileSync('capturas/9-sin-pdf.png', adb('exec-out', 'screencap', '-p'));
    const a = await p.evaluate(() => [document.querySelector('#aviso')?.textContent, document.querySelector('[data-p=pdf]')?.disabled]);
    throw new Error('no se guardó el PDF ' + JSON.stringify(a));
  }
  const cab = String(adb('shell', `head -c 5 "${hecho.split('\n')[0]}"`));
  if (cab !== '%PDF-') throw new Error('PDF raro: ' + cab);
  await p.waitForTimeout(500);
  if (t < 1 || C.comp !== 4 || C.mel < 8) throw new Error(JSON.stringify({ t, ...C }));
  return `${C.mel} notas de voz, ${C.unos} compases de ${C.comp}; ${S.hay} pistas en ${seg} s, notas de ${S.pis.join(', ')}; partituras en ${d1} y ${d2}; PDF guardado en ${hecho.split('\n')[0]}`;
};
await intenta('práctica, melodía, partitura e instrumentos separados en el teléfono', () =>
  ensaya(T, async n => foto('8-telefono-' + n)),
);

// ---- sin conexión
await intenta('abre sin internet lo ya guardado', async () => {
  adb('shell', 'svc wifi disable');
  adb('shell', 'svc data disable');
  adb('shell', `am force-stop ${PKG}`);
  adb('shell', `am start -W -n ${PKG}/.Principal`);
  await new Promise(r => setTimeout(r, 6000));
  await vuelve();
  await T.waitForSelector('.gcab h1', { timeout: 30000 });
  return await T.innerText('.gcab h1');
});
foto('7-telefono-sin-internet');

console.log(fallas.length ? `\n${fallas.length} fallas` : '\nTodo bien');
if (fallas.length) registro();
process.exit(fallas.length ? 1 : 0);
