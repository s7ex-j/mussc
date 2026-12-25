// Guitarra 3D de la portada. Se empaqueta con three.js en vendor/guitarra.js:
//   npm i --no-save esbuild three@0.188.0
//   npx esbuild web/guitarra.js --bundle --minify --format=esm --target=es2022 --outfile=vendor/guitarra.js
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const TINTA = '#16181d', AMARILLO = '#ffe14d', AZUL = '#1b4fd6';
const LARGO = 13.5, ANCHO = 2.06, BOCA = 9.35;
const traste = k => LARGO * (1 - 2 ** (-k / 12));

/** Crea la escena con el mástil centrado en el elemento hueco. alPulsar(i, fuerza) avisa cada cuerda que toca la persona. */
export function montar(lienzo, { hueco, alPulsar } = {}) {
  const raiz = document.documentElement;
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, failIfMajorPerformanceCaveat: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const escena = new THREE.Scene(), camara = new THREE.PerspectiveCamera(26, 1, 0.1, 120), g = new THREE.Group();
  escena.add(g);
  const pm = new THREE.PMREMGenerator(renderer);
  escena.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  escena.environmentIntensity = 0.55;
  pm.dispose();
  const luz = new THREE.DirectionalLight('#fff6df', 2.6);
  luz.position.set(-3, 9, 13);
  luz.target.position.set(6, 0, 0);
  luz.castShadow = true;
  luz.shadow.mapSize.set(1024, 1024);
  luz.shadow.radius = 6;
  luz.shadow.normalBias = 0.04;
  Object.assign(luz.shadow.camera, { left: -12, right: 14, top: 9, bottom: -9, far: 40 });
  g.add(luz, luz.target);

  const mate = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const pon = (geo, mat, x, y, z, sombra = true) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = sombra;
    g.add(o);
    return o;
  };

  // ---- cuerpo, mástil y clavijero
  const medio = [[7.45, 0.9], [7.5, 2.1], [8.25, 3.05], [9.4, 3.2], [10.5, 2.72], [11.4, 2.62], [12.6, 3.3], [14.2, 4.15], [16, 3.9], [17.1, 2.4], [17.45, 0]];
  const arriba = medio.map(([x, y]) => new THREE.Vector2(x, y)), abajo = medio.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, -y)).reverse();
  const contorno = new THREE.Shape().moveTo(7.45, 0).lineTo(7.45, 0.9).splineThru([...arriba.slice(1), ...abajo]).lineTo(7.45, 0);
  contorno.holes.push(new THREE.Path().absarc(BOCA, 0, 1.12, 0, Math.PI * 2, true));
  pon(new THREE.ExtrudeGeometry(contorno, { depth: 0.9, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3, curveSegments: 26 }), mate('#15171b', 0.32), 0, 0, -1.2);
  pon(new THREE.CircleGeometry(1.2, 40), mate('#050506', 1), BOCA, 0, -0.95, false);
  for (const [a, b, c] of [[1.17, 1.25, '#f4f5f6'], [1.31, 1.52, AMARILLO], [1.58, 1.62, '#f4f5f6']]) pon(new THREE.RingGeometry(a, b, 72), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), BOCA, 0, -0.222, false);
  const madera = mate('#101216', 0.8), metal = mate('#e9ecf1', 0.25, 0.75), hueso = mate('#fffdf5', 0.45);
  const finMastil = BOCA - 1.2;
  pon(new THREE.BoxGeometry(finMastil, ANCHO, 0.22), madera, finMastil / 2, 0, -0.11);
  pon(new THREE.BoxGeometry(7.5, ANCHO * 0.86, 0.55), mate('#1d1f23', 0.4), 3.75, 0, -0.45);
  for (let k = 1; k <= 16; k++) if (traste(k) < finMastil) pon(new THREE.CylinderGeometry(0.028, 0.028, ANCHO, 8), metal, traste(k), 0, 0.005, false);
  for (const k of [3, 5, 7, 9]) pon(new THREE.CircleGeometry(0.085, 24), mate('#8b92a0', 0.5), (traste(k) + traste(k - 1)) / 2, 0, 0.004, false);
  pon(new THREE.BoxGeometry(0.12, ANCHO, 0.2), hueso, -0.06, 0, 0.02);
  const cabeza = new THREE.Shape([[-0.12, 1.03], [-0.6, 1.16], [-3.1, 1.28], [-3.3, 0.6], [-3.3, -0.6], [-3.1, -1.28], [-0.6, -1.16], [-0.12, -1.03]].map(([x, y]) => new THREE.Vector2(x, y)));
  pon(new THREE.ExtrudeGeometry(cabeza, { depth: 0.36, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), mate('#0d0e11', 0.6), 0, 0, -0.52);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    pon(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 16), metal, -0.95 - k * 0.78, s * 0.62, -0.02).rotation.x = Math.PI / 2;
    pon(new THREE.CapsuleGeometry(0.12, 0.16, 4, 12), mate('#0d0e11', 0.5), -0.95 - k * 0.78, s * 1.36, -0.35).rotation.z = Math.PI / 2;
  }
  pon(new THREE.BoxGeometry(0.5, 3, 0.22), madera, LARGO + 0.1, 0, -0.1);
  const pared = pon(new THREE.PlaneGeometry(60, 40), new THREE.ShadowMaterial({ color: '#8a6d00', opacity: 0.42 }), 6, 0, -1.9);
  pared.castShadow = false;

  // ---- cuerdas: vibran entre el dedo y el puente
  const VS = `uniform float uA, uX, uT, uF; varying vec3 vN;
    void main() { vec3 p = position; float w = clamp((p.x - uX) / (${LARGO.toFixed(1)} - uX), 0., 1.);
      p.y += uA * (sin(3.1416 * w) * cos(uT * uF) + .35 * sin(6.2832 * w) * cos(uT * uF * 1.9));
      vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
  const FS = `uniform vec3 uC; varying vec3 vN; void main() { gl_FragColor = vec4(uC * (.45 + .6 * max(0., dot(vN, normalize(vec3(-.3, .75, .6))))), 1.);
      #include <colorspace_fragment>
    }`;
  let cuerdas = [], fichas = [];
  const y = i => (i - (cuerdas.length - 1) / 2) * (1.7 / (cuerdas.length - 1)); // la grave abajo, como en una tablatura
  function encordar(n, dobles) {
    for (const o of [...cuerdas.flatMap(c => c.hilos), ...fichas]) { g.remove(o); if (o.geometry !== disco) o.geometry.dispose(); }
    cuerdas = Array.from({ length: n }, () => ({ hilos: [], u: { uA: { value: 0 }, uX: { value: 0 }, uT: { value: 0 }, uF: { value: 1 }, uC: { value: new THREE.Color('#f7f8fa') } } }));
    cuerdas.forEach((c, i) => {
      c.y = y(i);
      c.u.uF.value = 46 + i * 7;
      const r = dobles ? 0.013 : 0.03 - i * 0.0032, m = new THREE.ShaderMaterial({ uniforms: c.u, vertexShader: VS, fragmentShader: FS });
      for (const s of dobles ? [-0.045, 0.045] : [0]) {
        const geo = new THREE.CylinderGeometry(r, r, LARGO, 6, 72, true).rotateZ(-Math.PI / 2).translate(LARGO / 2, 0, 0), h = new THREE.Mesh(geo, m);
        h.position.set(0, c.y + s, 0.1);
        h.frustumCulled = false;
        g.add(h);
        c.hilos.push(h);
      }
    });
    fichas = cuerdas.map((c, i) => {
      const f = new THREE.Mesh(disco, new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
      f.renderOrder = 2;
      f.position.set(-0.4, c.y, 0.16);
      Object.assign(f.userData, { x: -0.4, de: -0.4, a: 1, tam: 0, meta: 0 });
      g.add(f);
      return f;
    });
  }

  // ---- fichas: el nombre de cada nota donde va el dedo; en azul, la que da nombre al acorde
  const disco = new THREE.PlaneGeometry(1, 1), caras = {};
  function cara(nota, tipo) {
    return (caras[nota + tipo] ||= (() => {
      const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), x = c.getContext('2d');
      x.fillStyle = tipo === 'raiz' ? AZUL : tipo === 'aire' ? '#ffffff' : AMARILLO;
      x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill();
      x.lineWidth = 6; x.strokeStyle = TINTA; x.stroke();
      x.fillStyle = tipo === 'raiz' ? '#fff' : TINTA;
      x.font = `800 ${nota.length > 1 ? 56 : 70}px Gabarito, sans-serif`;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(nota, 64, 69);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    })());
  }
  /** cuerdas: [{ traste, nota, raiz }] de grave a aguda; traste null si no suena. */
  function poner(lista, dobles) {
    if (lista.length !== cuerdas.length) encordar(lista.length, dobles);
    lista.forEach((c, i) => {
      const f = fichas[i], d = f.userData, x = c.traste ? (traste(c.traste) + traste(c.traste - 1)) / 2 + 0.05 : -0.42;
      cuerdas[i].muda = c.traste == null;
      cuerdas[i].u.uX.value = c.traste ? traste(c.traste) : 0;
      cuerdas[i].u.uC.value.set(c.traste == null ? '#6d7380' : '#f7f8fa');
      d.de = d.tam < 0.02 ? x : d.x;
      d.hasta = x;
      d.a = quieto.matches ? 1 : 0;
      d.meta = c.traste == null ? 0 : c.traste ? 0.355 : 0.3;
      if (c.traste != null) { f.material.map = cara(c.nota, c.raiz ? 'raiz' : c.traste ? 'dedo' : 'aire'); f.material.needsUpdate = true; }
    });
    pedir();
  }
  function pulsar(i, fuerza = 1) {
    const c = cuerdas[i];
    if (!c || c.muda) return;
    if (!quieto.matches) c.u.uA.value = Math.min(0.1, 0.075 * fuerza);
    pedir();
  }

  // ---- la uña sigue al puntero
  const forma = new THREE.Shape().moveTo(0, -0.42).bezierCurveTo(0.12, -0.42, 0.4, 0.05, 0.4, 0.22).bezierCurveTo(0.4, 0.44, -0.4, 0.44, -0.4, 0.22).bezierCurveTo(-0.4, 0.05, -0.12, -0.42, 0, -0.42);
  const una = pon(new THREE.ExtrudeGeometry(forma, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), mate(AZUL, 0.3), BOCA, 0, 0.32, false);
  una.scale.setScalar(0);
  const rayo = new THREE.Raycaster(), plano = new THREE.Plane(), punto = new THREE.Vector3(), normal = new THREE.Vector3(), meta = new THREE.Vector2(BOCA, 0);
  let dentro = false, previo = null;
  const ubicar = ev => {
    const r = lienzo.getBoundingClientRect();
    rayo.setFromCamera({ x: ((ev.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((ev.clientY - r.top) / r.height) * 2 }, camara);
    plano.setFromNormalAndCoplanarPoint(normal.set(0, 0, 1).transformDirection(g.matrixWorld), g.localToWorld(new THREE.Vector3(0, 0, 0.1)));
    return rayo.ray.intersectPlane(plano, punto) ? g.worldToLocal(punto) : null;
  };
  /** Mueve la uña; al cruzar cuerdas las pulsa. Devuelve si el puntero está sobre ellas. */
  function mover(ev, fino) {
    const p = ubicar(ev);
    if (!p) return false;
    const cerca = p.x > -0.3 && p.x < LARGO && Math.abs(p.y) < 1.35;
    dentro = fino && cerca;
    meta.set(p.x, p.y);
    if (cerca && previo != null) cuerdas.forEach((c, i) => {
      if ((previo - c.y) * (p.y - c.y) < 0) { pulsar(i); alPulsar?.(i, Math.min(1, Math.abs(p.y - previo) * 2)); }
    });
    previo = cerca ? p.y : null;
    pedir();
    return cerca;
  }

  // ---- encuadre y ciclo
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  let densidad = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.25 : 1.5);
  let id = 0, antes = 0, visible = true, ultimo = performance.now(), lentos = 0, rendido = false, pendiente = false, t = 0;
  function cuadro(dt = 0) {
    if (rendido) return;
    t += dt;
    for (const c of cuerdas) {
      c.u.uT.value = t;
      c.u.uA.value = c.u.uA.value < 0.0005 ? 0 : c.u.uA.value * Math.exp(-dt * 2.6);
    }
    for (const f of fichas) {
      const d = f.userData;
      d.a = Math.min(1, d.a + dt / 0.3);
      const s = 1 - (1 - d.a) ** 3;
      d.x = d.de + ((d.hasta ?? d.de) - d.de) * s;
      d.tam = quieto.matches ? d.meta : d.tam + (d.meta - d.tam) * (1 - Math.exp(-dt * 16));
      f.position.x = d.x;
      f.position.z = 0.16 + Math.sin(d.a * Math.PI) * 0.45 * (Math.abs(d.de - d.x) > 0.01 || d.a < 1 ? 1 : 0);
      f.scale.setScalar(Math.max(0.001, d.tam));
    }
    const k = 1 - Math.exp(-dt * 18), vx = meta.x - una.position.x, vy = meta.y - una.position.y;
    una.position.x += vx * k; una.position.y += vy * k;
    una.rotation.set(-0.5 - vy * 0.5, vx * 0.25, 0.12);
    una.scale.setScalar(Math.max(0.001, una.scale.x + ((dentro ? 1 : 0) - una.scale.x) * (quieto.matches ? 1 : k)));
    renderer.render(escena, camara);
  }
  function medir() {
    const { width: w, height: h, top } = lienzo.getBoundingClientRect(), a = w / h, r = hueco.getBoundingClientRect(), centro = (r.top + r.height / 2 - top) / h;
    renderer.setPixelRatio(densidad);
    renderer.setSize(w, h, false);
    camara.aspect = a;
    const angosto = w < 760, ancho = angosto ? 5.9 * Math.max(1, w / 430) : Math.min(16, 12.4 * Math.max(0.82, w / 1440));
    camara.position.set(0, 0, ancho / (2 * Math.tan((camara.fov * Math.PI) / 360) * a));
    g.position.set(-ancho / 2 + (angosto ? 0.8 : 1.35), (0.5 - centro) * (ancho / a) - (angosto ? 0.05 : 0.16), 0);
    g.rotation.set(-0.5, 0, angosto ? 0.035 : 0.045);
    g.updateMatrixWorld(true);
    camara.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    cuadro();
  }
  function rendirse() {
    cancelAnimationFrame(id); id = 0; rendido = true;
    renderer.setClearColor(0, 0); renderer.clear();
    raiz.classList.replace('con-3d', 'sin-3d');
  }
  function ciclo(ahora) {
    if (performance.now() - ultimo > 3500) { id = 0; return; } // nadie toca: se deja de dibujar
    id = requestAnimationFrame(ciclo);
    const real = Math.max(0, (ahora - antes) / 1000);
    antes = ahora;
    lentos = real > 0.025 ? lentos + (real > 0.06 ? 4 : 1) : Math.max(0, lentos - 1);
    if (lentos > 30) {
      lentos = 0;
      if (densidad > 0.75) { densidad = real > 0.06 ? 0.75 : densidad - 0.25; medir(); }
      else if (real > 0.04) return rendirse();
    }
    cuadro(Math.min(real, 0.05));
  }
  function decidir() {
    cancelAnimationFrame(id); id = 0;
    if (rendido || !visible || document.hidden) return;
    if (quieto.matches) return cuadro();
    antes = performance.now();
    id = requestAnimationFrame(ciclo);
  }
  function pedir() {
    ultimo = performance.now();
    if (id || pendiente || rendido) return;
    if (!quieto.matches) return decidir();
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; cuadro(); });
  }
  encordar(6, false);
  const mira = new ResizeObserver(medir);
  mira.observe(lienzo); mira.observe(hueco);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; ultimo = performance.now(); decidir(); }).observe(lienzo);
  document.addEventListener('visibilitychange', decidir);
  lienzo.addEventListener('webglcontextlost', rendirse);
  medir();
  raiz.classList.add('con-3d');
  return (lienzo.guitarra = { poner, pulsar, mover, cuadro, soltar: () => { dentro = false; previo = null; pedir(); }, renderer });
}
