/* Fuentes de alimentación reguladas
   Una escena 3D fija detrás de la página. La señal es un tubo azul que primero es la onda
   de la red, luego recorre los componentes del diseño (transformador 120/15 V, puente
   1N4001, capacitor 3300 µF, LM317T con disipador y la carga) y cambia de forma en cada
   etapa, y al final alimenta un parlante, un chip y un medidor junto a una señal sin regular.
   La onda corre sola en el tiempo; el scroll mueve la cámara y transforma la geometría. */
import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NS = 'http://www.w3.org/2000/svg';
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NOLENIS = /[?&]reducido/.test(location.search);
const G = window.gsap, ST = window.ScrollTrigger;
const HAS_GSAP = !!(G && ST);
if (HAS_GSAP) { G.registerPlugin(ST); G.ticker.lagSmoothing(0); }

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const frac = (x) => ((x % 1) + 1) % 1;
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
const mobile = () => innerWidth < 900;

// ============================================================ Señal (unidades de escena)
const XC = [0, 10, 20, 30, 40];
const LAMBDA = 2.6, SPEED = 1.5;
const A_PRI = 1.5, A_SEC = 0.95, DROP = 0.06, PEAK = A_SEC - DROP, RIP = 0.14, FLAT = 0.46;
const BW = 1.25;
const sstep = (x, b) => smooth(clamp((x - b + BW) / (2 * BW)));
function wave(x, t) {
  const tt = (t * SPEED - x) / LAMBDA;
  const s = Math.sin(2 * Math.PI * tt);
  if (x < XC[0] - BW) return A_PRI * s;
  const rect = Math.max(0, A_SEC * Math.abs(s) - DROP);
  const filt = Math.max(rect, PEAK - RIP * frac(2 * tt - 0.5));
  let y = A_PRI * s;
  y = lerp(y, A_SEC * s, sstep(x, XC[0]));
  if (x > XC[1] - BW) y = lerp(y, rect, sstep(x, XC[1]));
  if (x > XC[2] - BW) y = lerp(y, filt, sstep(x, XC[2]));
  if (x > XC[3] - BW) y = lerp(y, FLAT, sstep(x, XC[3]));
  return y;
}
const sinAt = (x, t) => Math.sin(2 * Math.PI * (t * SPEED - x) / LAMBDA);
function charging(x, t) {
  const tt = (t * SPEED - x) / LAMBDA, s = Math.sin(2 * Math.PI * tt);
  return Math.max(0, A_SEC * Math.abs(s) - DROP) >= PEAK - RIP * frac(2 * tt - 0.5) - 1e-6;
}

// ============================================================ Materiales y modelos
function materials() {
  return {
    blue: new THREE.MeshPhysicalMaterial({ color: 0x1430ff, roughness: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.18, envMapIntensity: 0.55 }),
    blueSoft: new THREE.MeshPhysicalMaterial({ color: 0x1a34ff, roughness: 0.42, clearcoat: 0.5, envMapIntensity: 0.6 }),
    white: new THREE.MeshPhysicalMaterial({ color: 0xf3f4fa, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.18 }),
    white2: new THREE.MeshPhysicalMaterial({ color: 0xf3f4fa, roughness: 0.4, clearcoat: 0.6, side: THREE.DoubleSide }),
    black: new THREE.MeshPhysicalMaterial({ color: 0x0e0f14, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 }),
    core: new THREE.MeshStandardMaterial({ color: 0x25272f, metalness: 0.75, roughness: 0.34 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xcfd2dc, metalness: 1, roughness: 0.28 }),
    alu: new THREE.MeshStandardMaterial({ color: 0xb9bdc9, metalness: 0.9, roughness: 0.42 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.6 }),
  };
}
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r, h, m, seg = 40) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
const sph = (r, m) => new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m);
function shadowAll(g) { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; }

function makeTransformer(M) {
  const g = new THREE.Group();
  const d = 0.8;
  [[0, 1.0], [0, -1.0]].forEach(([x, y]) => { const b = box(2.9, 0.42, d, M.core); b.position.set(x, y, 0); g.add(b); });
  [-1.25, 1.25].forEach((x) => { const b = box(0.42, 1.6, d, M.core); b.position.set(x, 0, 0); g.add(b); });
  g.add(box(0.7, 1.6, d, M.core));
  const tor = (r, tube, m) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 16, 64), m); t.rotation.x = Math.PI / 2; return t; };
  for (let i = 0; i < 6; i++) { const t = tor(0.66, 0.062, M.white); t.position.y = 0.13 + i * 0.112; g.add(t); }
  for (let i = 0; i < 3; i++) { const t = tor(0.68, 0.1, M.blue); t.position.y = -0.14 - i * 0.21; g.add(t); }
  return shadowAll(g);
}
function makeDiode(M, bandMat) {
  const g = new THREE.Group();
  const body = cyl(0.17, 0.62, M.black); body.rotation.z = Math.PI / 2; g.add(body);
  const band = cyl(0.176, 0.11, bandMat); band.rotation.z = Math.PI / 2; band.position.x = 0.21; g.add(band);
  [-1, 1].forEach((s) => { const l = cyl(0.026, 0.5, M.metal, 10); l.rotation.z = Math.PI / 2; l.position.x = s * 0.56; g.add(l); });
  return g;
}
// Puente: + arriba, − abajo, la alterna entra por los lados. Ánodo → cátodo en el sentido de la corriente.
function makeBridge(M) {
  const g = new THREE.Group();
  const R = 1.15, T = [0, R], Rn = [R, 0], B = [0, -R], L = [-R, 0];
  const bands = [];
  const place = (a, b) => {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xe9ebf4, roughness: 0.3, clearcoat: 1, emissive: 0x2a46ff, emissiveIntensity: 0 });
    bands.push(m);
    const d = makeDiode(M, m);
    d.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
    d.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.add(d);
  };
  place(L, T); place(B, Rn);   // semiciclo positivo (lado izquierdo positivo): D1 y D4
  place(Rn, T); place(B, L);   // semiciclo negativo: D2 y D3
  [T, Rn, B, L].forEach((p) => { const s = sph(0.08, M.metal); s.position.set(p[0], p[1], 0); g.add(s); });
  // bornes: alterna a los lados, continua arriba y abajo
  const lead = (x1, y1, x2, y2) => { const len = Math.hypot(x2 - x1, y2 - y1); const c = cyl(0.03, len, M.metal, 10); c.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0); c.rotation.z = Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2; g.add(c); };
  lead(-R, 0, -R - 0.6, 0); lead(R, 0, R + 0.6, 0); lead(0, R, 0, R + 0.5); lead(0, -R, 0, -R - 0.5);
  shadowAll(g);
  // partículas de corriente
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x3b55ff });
  const dots = [];
  for (let i = 0; i < 6; i++) { const d = sph(0.055, dotMat); d.position.z = 0.24; d.visible = false; g.add(d); dots.push(d); }
  return { g, a: [bands[0], bands[1]], b: [bands[2], bands[3]], pA: [[L, T], [B, Rn]], pB: [[Rn, T], [B, L]], dots };
}
function makeCapacitor(M, sleeve) {
  const g = new THREE.Group();
  g.add(cyl(0.68, 1.9, sleeve || M.blueSoft, 56));
  const top = cyl(0.64, 0.05, M.metal, 56); top.position.y = 0.975; g.add(top);
  [0, Math.PI / 2].forEach((r) => { const k = box(0.9, 0.02, 0.05, M.dark); k.position.y = 1.0; k.rotation.y = r; g.add(k); });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.685, 0.685, 1.7, 56, 1, true, -0.35, 0.7), M.white));
  const base = cyl(0.62, 0.08, M.dark, 56); base.position.y = -0.98; g.add(base);
  [-0.25, 0.25].forEach((x) => { const l = cyl(0.03, 0.7, M.metal, 10); l.position.set(x, -1.35, 0); g.add(l); });
  shadowAll(g);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x3d5bff, transparent: true, opacity: 0 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.035, 12, 64), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 1.02; g.add(ring);
  return { g, ringMat };
}
function makeRegulator(M) {
  const g = new THREE.Group();
  const base = box(1.9, 2.1, 0.14, M.alu); base.position.z = -0.45; g.add(base);
  for (let i = 0; i < 8; i++) { const f = box(0.07, 2.1, 0.95, M.alu); f.position.set(-0.86 + i * 0.245, 0, -0.98); g.add(f); }
  const tab = box(1.0, 0.78, 0.07, M.metal); tab.position.set(0, 0.55, -0.34); g.add(tab);
  const hole = cyl(0.17, 0.09, M.dark, 24); hole.rotation.x = Math.PI / 2; hole.position.set(0, 0.62, -0.33); g.add(hole);
  const heatMat = new THREE.MeshPhysicalMaterial({ color: 0x0e0f14, roughness: 0.3, clearcoat: 1, emissive: 0xff5a1f, emissiveIntensity: 0 });
  const body = box(1.0, 0.92, 0.32, heatMat); body.position.set(0, -0.26, -0.16); g.add(body);
  [-0.33, 0, 0.33].forEach((x) => { const l = box(0.09, 0.95, 0.045, M.metal); l.position.set(x, -1.18, -0.16); g.add(l); });
  shadowAll(g);
  return { g, heatMat };
}
function glowTexture(rgb = '60,85,255') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.35, `rgba(${rgb},.42)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeLoad(M) {
  const g = new THREE.Group();
  const lampMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, emissive: 0x8fa0ff, emissiveIntensity: 1.4, clearcoat: 1 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), lampMat); dome.position.y = 0.35; g.add(dome);
  g.add(cyl(0.5, 0.7, lampMat, 40));
  const rim = cyl(0.58, 0.12, M.white, 40); rim.position.y = -0.38; g.add(rim);
  [-0.18, 0.18].forEach((x) => { const l = cyl(0.03, 1.0, M.metal, 10); l.position.set(x, -0.95, 0); g.add(l); });
  shadowAll(g);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
  halo.scale.set(3.6, 3.6, 1); halo.position.y = 0.2; g.add(halo);
  return { g, halo };
}
// Importancia: un parlante, un chip y un medidor
function makeSpeaker(M) {
  const g = new THREE.Group();
  g.add(box(1.5, 1.7, 0.7, M.black));
  const cone = new THREE.Group();
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.17, 0.26, 48, 1, true), M.white2); c.rotation.x = Math.PI / 2; cone.add(c);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.white); cap.rotation.x = Math.PI / 2; cap.position.z = -0.12; cone.add(cap);
  cone.position.set(0, -0.12, 0.48); g.add(cone);
  const sur = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.05, 12, 48), M.dark); sur.position.set(0, -0.12, 0.36); g.add(sur);
  const tw = cyl(0.14, 0.06, M.metal, 24); tw.rotation.x = Math.PI / 2; tw.position.set(0, 0.6, 0.36); g.add(tw);
  shadowAll(g);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0, depthWrite: false });
  const rings = [0, 1, 2].map(() => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 64), ringMat.clone()); r.position.set(0, -0.12, 0.62); g.add(r); return r; });
  return { g, cone, rings };
}
function makeChip(M) {
  const g = new THREE.Group();
  g.add(box(1.3, 1.3, 0.28, M.black));
  for (let i = 0; i < 5; i++) [-1, 1].forEach((s) => { const p = box(0.24, 0.08, 0.06, M.metal); p.position.set(s * 0.77, -0.5 + i * 0.25, -0.06); g.add(p); });
  const mark = cyl(0.08, 0.02, M.dark, 20); mark.rotation.x = Math.PI / 2; mark.position.set(-0.42, 0.42, 0.15); g.add(mark);
  shadowAll(g);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x3b55ff });
  const led = sph(0.13, ledMat); led.position.set(0.36, 0.36, 0.16); g.add(led);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  halo.scale.set(1.2, 1.2, 1); halo.position.copy(led.position); g.add(halo);
  return { g, led, ledMat, halo };
}
function makeMeter(M) {
  const g = new THREE.Group();
  g.add(box(1.3, 1.75, 0.36, M.white));
  const face = box(1.04, 0.72, 0.04, M.dark); face.position.set(0, 0.36, 0.19); g.add(face);
  const scaleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.014, 8, 48, Math.PI * 0.62), scaleMat);
  arc.rotation.z = Math.PI * 0.19; arc.position.set(0, 0.12, 0.215); g.add(arc);
  const pivot = new THREE.Group(); pivot.position.set(0, 0.12, 0.225); g.add(pivot);
  const needle = box(0.024, 0.42, 0.02, new THREE.MeshBasicMaterial({ color: 0x3b55ff })); needle.position.y = 0.21; pivot.add(needle);
  const knob = cyl(0.2, 0.12, M.dark, 32); knob.rotation.x = Math.PI / 2; knob.position.set(0, -0.45, 0.2); g.add(knob);
  shadowAll(g);
  return { g, pivot, needle };
}

// ============================================================ Resistencia de carga (100 Ω: marrón, negro, marrón, dorado)
function makeResistor(M) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xe6dcc6, roughness: 0.45, clearcoat: 0.6 });
  const prof = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, x = -1 + 2 * u;
    const bulge = 0.34 + 0.07 * Math.max(0, Math.abs(x) - 0.55) / 0.45;
    const r = Math.abs(x) > 0.96 ? bulge * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 0.96) / 0.04) ** 2)) : bulge;
    prof.push(new THREE.Vector2(Math.max(0.001, r), x * 0.95));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), bodyMat); body.rotation.z = Math.PI / 2; g.add(body);
  const band = (x, color, metal) => {
    const m = metal ? new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.3 }) : new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.5 });
    const b = cyl(0.348, 0.12, m, 48); b.rotation.z = Math.PI / 2; b.position.x = x; g.add(b);
  };
  band(-0.5, 0x6b3a1e); band(-0.27, 0x111111); band(-0.04, 0x6b3a1e); band(0.52, 0xc9a227, true);
  [-1, 1].forEach((s) => {
    const l = cyl(0.035, 0.75, M.metal, 12); l.rotation.z = Math.PI / 2; l.position.x = s * 1.3; g.add(l);
    const d = cyl(0.035, 1.1, M.metal, 12); d.position.set(s * 1.66, -0.55, 0); g.add(d);
    const k = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.035, 8, 12, Math.PI / 2), M.metal);
    k.position.set(s * 1.6, -0.06, 0); k.rotation.z = s > 0 ? 0 : Math.PI / 2; g.add(k);
  });
  shadowAll(g);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x3b55ff });
  const dots = [0, 1, 2, 3].map(() => { const d = sph(0.05, dotMat); g.add(d); return d; });
  return { g, dots };
}

// ============================================================ Escena principal: catálogo de componentes
function mainScene() {
  const canvas = $('#gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { document.documentElement.classList.add('no-gl'); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 400);

  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 10;
  key.shadow.bias = -0.0004;
  const sc = key.shadow.camera; sc.near = 1; sc.far = 40;
  key.position.set(3, 10, 6);
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dcf0, 0.55));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.13 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  const M = materials();
  const tr = makeTransformer(M);
  const br = makeBridge(M);
  const cp = makeCapacitor(M);
  const rg = makeRegulator(M);
  const rs = makeResistor(M);
  const prods = [
    { o: tr, base: -0.45, y: 0.15, s: 1.2 },
    { o: br.g, base: 0, y: 0.2, s: 1.25 },
    { o: cp.g, base: 0.35, y: 0.25, s: 1.15 },
    { o: rg.g, base: -0.55, y: 0.2, s: 1.15 },
    { o: rs.g, base: -0.25, y: 0.15, s: 1.3 },
  ];
  prods.forEach((p) => { p.piv = new THREE.Group(); p.piv.add(p.o); scene.add(p.piv); });
  const LX = mobile() ? [-5.2, -2.6, 0, 2.6, 5.2] : [-8.4, -4.2, 0, 4.2, 8.4];

  // Importancia: los mismos aparatos con señal regulada (arriba) y sin regular (abajo)
  const DXI = mobile() ? [-3.1, 0, 3.1] : [-5.2, 0, 5.2], ROWS = [1.05, -1.75];
  const devs = ROWS.map((y, row) => {
    const sp = makeSpeaker(M), ch = makeChip(M), mt = makeMeter(M);
    [sp.g, ch.g, mt.g].forEach((o, i) => { o.position.set(DXI[i], y, 0); scene.add(o); });
    return { sp, ch, mt, row };
  });
  const devParts = devs.flatMap((d) => [d.sp.g, d.ch.g, d.mt.g]);
  const CYC = 13;
  const EV = [{ a: 2.5, b: 6, s: 'La red baja' }, { a: 8, b: 11.8, s: 'La carga pide más corriente' }];
  const edge = (c, a, b) => smooth(clamp((c - a) / 0.6)) * (1 - smooth(clamp((c - b) / 0.6)));
  function evState(t) { const c = frac(t / CYC) * CYC; return [edge(c, EV[0].a, EV[0].b), edge(c, EV[1].a, EV[1].b), c]; }
  function eventAt(t) { const c = evState(t)[2]; const e = EV.find((v) => c > v.a + 0.3 && c < v.b + 0.3); return e ? e.s : ''; }

  // Cámara
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function fitDist(halfW, halfH) {
    const vf = cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
    return Math.max(halfW / Math.tan(hf), halfH / Math.tan(vf));
  }
  const camSingle = () => { const d = mobile() ? fitDist(3.2, 5.2) : fitDist(7.2, 4.2); return { p: v3(0, 1.4, d), l: v3(0, mobile() ? -1.0 : -0.05, 0) }; };
  const camLine = () => { const d = mobile() ? fitDist(6.6, 5) : fitDist(11.5, 3.6); return { p: v3(0, 2.6, d), l: v3(0, mobile() ? 1.2 : -0.7, 0) }; };
  const camImp = () => { const d = mobile() ? fitDist(4.9, 5.2) : fitDist(9.4, 3.9); return { p: v3(0, 1.4, d), l: v3(0, mobile() ? -1.2 : -0.75, 0) }; };

  // Datos anclados a cada producto (coordenadas locales del modelo)
  const CO = [
    { s: 0, o: tr, l: [0, 0.5, 0.75], off: [-230, -60], k: 'Primario', v: '120 V rms, 60 Hz' },
    { s: 0, o: tr, l: [0, -0.35, 0.8], off: [-230, 60], k: 'Secundario', v: '15 V rms' },
    { s: 0, o: tr, l: [1.45, 1.2, 0.4], off: [180, -50], k: 'Relación', v: '8 : 1' },
    { s: 0, o: tr, l: [1.45, -1.0, 0.4], off: [180, 50], k: 'Pico del secundario', v: '21.21 V' },
    { s: 1, o: br.g, l: [0, 1.15, 0], off: [180, -50], k: 'Salida +, pico', v: '19.81 V' },
    { s: 1, o: br.g, l: [-0.58, 0.58, 0], off: [-230, -50], k: 'Puente', v: '4 × 1N4001' },
    { s: 1, o: br.g, l: [-0.58, -0.58, 0], off: [-230, 50], k: 'Caída', v: '2 × 0.7 V' },
    { s: 1, o: br.g, l: [1.15, 0, 0], off: [180, 50], k: 'Frecuencia de salida', v: '120 Hz' },
    { s: 2, o: cp.g, l: [0, 1.0, 0], off: [-230, -50], k: 'C1', v: '3300 µF' },
    { s: 2, o: cp.g, l: [0.68, 0.6, 0], off: [180, -50], k: 'Rizo', v: '252.53 mVpp' },
    { s: 2, o: cp.g, l: [0.68, -0.3, 0], off: [180, 50], k: 'Promedio', v: '19.65 V' },
    { s: 2, o: cp.g, l: [-0.68, -0.4, 0], off: [-230, 50], k: 'Valle', v: '19.48 V' },
    { s: 3, o: rg.g, l: [0, 0.6, -0.3], off: [-230, -50], k: 'Referencia', v: '1.25 V' },
    { s: 3, o: rg.g, l: [0, -0.3, 0], off: [-230, 50], k: 'R1 y R2', v: '240 Ω, 5 kΩ' },
    { s: 3, o: rg.g, l: [0.86, 1.0, -0.98], off: [180, -50], k: 'Rizo de salida', v: '33 µV' },
    { s: 3, o: rg.g, l: [-0.86, -0.6, -1.0], off: [180, 50], k: 'Calor, peor caso', v: '1.84 W' },
    { s: 4, o: rs.g, l: [-0.27, 0.34, 0], off: [-230, -50], k: 'Carga RL', v: '100 Ω' },
    { s: 4, o: rs.g, l: [0.0, 0.34, 0], off: [180, -50], k: 'Bandas', v: 'marrón, negro, marrón' },
    { s: 4, o: rs.g, l: [1.66, -1.0, 0], off: [180, 50], k: 'Corriente', v: '100 mA' },
    { s: 4, o: rs.g, l: [-1.66, -1.0, 0], off: [-230, 50], k: 'Voltaje', v: '10 V' },
    { s: 'i', w: [DXI[0] - 0.95, ROWS[0], 0], off: [-36, 0], k: 'Regulada', v: '10 V fijos' },
    { s: 'i', w: [DXI[0] - 0.95, ROWS[1], 0], off: [-36, 0], k: 'Sin regular', v: 'Sube y baja', ev: true },
    { s: 'c', w: [DXI[0], ROWS[1] - 1.15, 0], off: [0, 20], k: 'El rizo se oye como zumbido', v: 'Amplificador' },
    { s: 'c', w: [DXI[1], ROWS[1] - 1.15, 0], off: [0, 20], k: 'Las variaciones causan fallas', v: 'Circuitos digitales' },
    { s: 'c', w: [DXI[2], ROWS[1] - 1.15, 0], off: [0, 20], k: 'Las lecturas salen erróneas', v: 'Medición' },
  ];

  const st = { m: 0, S: 0, imp: 0 };
  const P = new THREE.Vector3(), L = new THREE.Vector3(), V = new THREE.Vector3();
  function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
  resize();
  addEventListener('resize', resize);

  function render(t) {
    const { m, S, imp } = st;
    const gP = ease(clamp((m - 0.84) / 0.16));
    const lt = ease(clamp(S - 4));
    const lift = ease(clamp(imp * 1.25)) * 10, out = ease(clamp((imp - 0.6) / 0.4));
    const slide = mobile() ? 4.2 : 7;
    // --- productos: uno a la vez en el centro, luego todos en fila
    prods.forEach((p, i) => {
      const single = ease(clamp(1 - Math.abs(S - i) * 1.05));
      const s = lerp(p.s * single, p.s * 0.6, lt) * gP * (1 - out);
      p.piv.visible = s > 0.004;
      if (!p.piv.visible) return;
      p.piv.scale.setScalar(s);
      p.piv.position.set(lerp((i - S) * slide, LX[i], lt), lerp(p.y, 0.1, lt) + lift, lerp(-Math.abs(i - S) * 2.5, 0, lt));
      p.piv.rotation.y = p.base + (i - S) * 1.3 * (1 - lt) + 0.28 * Math.sin(t * 0.45 + i * 1.7);
    });

    // --- puente: diodos que conducen y partículas de corriente
    const pos = Math.sin(2 * Math.PI * t * 0.45) >= 0;
    br.a.forEach((mt) => (mt.emissiveIntensity = pos ? 2.6 : 0));
    br.b.forEach((mt) => (mt.emissiveIntensity = pos ? 0 : 2.6));
    const paths = pos ? br.pA : br.pB, bOn = prods[1].piv.visible;
    br.dots.forEach((d, i) => {
      d.visible = bOn; if (!bOn) return;
      const [a, b] = paths[i % 2], u = frac(t * 1.3 + Math.floor(i / 2) / 3);
      d.position.set(lerp(a[0], b[0], u), lerp(a[1], b[1], u), 0.24);
    });
    // --- capacitor: anillo que se enciende en cada carga (dos por ciclo)
    const cph = frac(t * 0.9);
    cp.ringMat.opacity = cph < 0.12 ? 1 : Math.max(0, cp.ringMat.opacity - 0.05);
    // --- regulador: calor
    rg.heatMat.emissiveIntensity = clamp(1 - Math.abs(S - 3) * 1.2) * (0.06 + 0.04 * Math.sin(t * 2.4));
    // --- resistencia: corriente constante por los terminales
    rs.dots.forEach((d, i) => {
      const u = frac(t * 0.5 + i / 4), x = lerp(-1.66, 1.66, u);
      d.position.set(x, Math.abs(x) > 1.0 ? 0 : 0.36, 0.06);
    });

    // --- importancia
    const gD = ease(clamp((imp - 0.4) / 0.6)), drop = (1 - gD) * 9;
    devs.forEach((d) => [d.sp.g, d.ch.g, d.mt.g].forEach((o) => { o.position.y = ROWS[d.row] - drop; o.scale.setScalar(1.05); o.visible = gD > 0.002; }));
    if (gD > 0.002) {
      const [e1, e2] = evState(t);
      devs.forEach((d) => {
        const bad = d.row === 1;
        d.sp.cone.position.z = 0.48 + (bad ? 0.03 * Math.sin(t * 52) * (1 + 1.6 * e2) + 0.03 * Math.sin(t * 3) : 0.035 * Math.sin(t * 3.1) * Math.sin(t * 0.7));
        d.sp.rings.forEach((r, i) => {
          if (!bad) { r.material.opacity = 0; return; }
          const u = frac(t * 0.9 + i / 3);
          r.scale.setScalar(1 + u * 1.6); r.position.z = 0.62 + u * 0.6; r.material.opacity = (1 - u) * 0.8;
        });
        const glitch = bad && (Math.sin(t * 17.3) * Math.sin(t * 5.1) > 0.35 - 0.6 * (e1 + e2));
        d.ch.ledMat.color.setHex(glitch ? 0xff5a1f : 0x3b55ff);
        d.ch.halo.material.opacity = glitch ? 0.25 : 0.8;
        d.ch.g.position.x = DXI[1] + (glitch ? 0.03 * Math.sin(t * 90) : 0);
        d.mt.pivot.rotation.z = bad ? 0.22 * Math.sin(t * 2.3) + 0.09 * Math.sin(t * 7.7) + 0.5 * e1 + 0.35 * e2 : 0;
        d.mt.needle.material.color.setHex(bad ? 0xff5a1f : 0x3b55ff);
        [d.sp.g, d.ch.g, d.mt.g].forEach((o, i) => (o.rotation.y = 0.18 * Math.sin(t * 0.4 + i)));
      });
    }
    ground.position.y = lerp(lerp(-1.75, -0.55, lt), -2.75, ease(clamp((imp - 0.5) / 0.5)));

    // --- cámara: producto → vitrina → importancia
    const A = camSingle(), B = camLine(), C = camImp();
    P.lerpVectors(A.p, B.p, lt); L.lerpVectors(A.l, B.l, lt);
    const ie = ease(imp); P.lerp(C.p, ie); L.lerp(C.l, ie);
    P.x += Math.sin(t * 0.35) * 0.12; P.y += Math.sin(t * 0.27) * 0.08;
    cam.position.copy(P); cam.lookAt(L);
    key.target.position.copy(L); key.position.set(L.x + 3, 10, 6);
    const ext = lerp(6, 15, clamp(lt + ie));
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix();
    scene.updateMatrixWorld();
    renderer.render(scene, cam);
  }

  return {
    st, render, CO, eventAt,
    project(c) {
      if (c.o) c.o.localToWorld(V.set(c.l[0], c.l[1], c.l[2])); else V.fromArray(c.w);
      V.project(cam);
      return [(V.x + 1) / 2 * innerWidth, (1 - V.y) / 2 * innerHeight, V.z];
    },
  };
}

// ============================================================ Portada: racimo de componentes
function heroScene() {
  const canvas = $('#hero-gl'), frame = $('#hero-frame');
  if (!canvas || document.documentElement.classList.contains('no-gl')) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0d12);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  cam.position.set(0, 0, 17);
  const kl = new THREE.DirectionalLight(0xffffff, 2.2); kl.position.set(5, 8, 6); scene.add(kl);
  const rim = new THREE.DirectionalLight(0x5a6cff, 2.5); rim.position.set(-6, -3, -4); scene.add(rim);

  const M = materials();
  const blackSleeve = new THREE.MeshPhysicalMaterial({ color: 0x111218, roughness: 0.3, clearcoat: 1 });
  const makers = [
    () => makeCapacitor(M, M.blue).g, () => makeCapacitor(M, blackSleeve).g, () => makeCapacitor(M, M.white).g,
    () => makeRegulator(M).g, () => makeTransformer(M), () => makeBridge(M).g,
    () => { const g = new THREE.Group(); const d = makeDiode(M, M.white); d.scale.setScalar(2.2); g.add(d); return g; },
    () => makeLoad(M).g,
  ];
  const cluster = new THREE.Group(); scene.add(cluster);
  const items = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const SPOTS = [
    [-6.2, 1.8, -1], [-3.4, -1.6, 1.2], [-0.6, 2.4, -2], [2.6, -0.4, 0.8], [5.6, 2.0, -1.4], [7.4, -2.2, -0.4],
    [-7.6, -2.6, -2.6], [0.8, -3.2, -1.8], [4.0, 3.6, -3.2], [-3.8, 3.8, -3.4], [9.2, 1.2, -2.8], [-9.6, 0.6, -3.6],
    [1.2, 0.6, 3.2], [-1.6, -0.2, -4.2],
  ];
  SPOTS.forEach((p, i) => {
    const o = makers[i % makers.length]();
    o.position.set(...p);
    o.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
    o.scale.multiplyScalar(0.9 + rnd() * 0.5);
    cluster.add(o);
    items.push({ o, base: o.position.clone(), ph: rnd() * 6.28, rx: (rnd() - 0.5) * 0.4, ry: (rnd() - 0.5) * 0.4 });
  });
  let mx = 0, my = 0, tx = 0, ty = 0;
  addEventListener('pointermove', (e) => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; }, { passive: true });
  function resize() {
    const r = frame.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    cam.aspect = r.width / Math.max(1, r.height);
    cam.position.z = cam.aspect < 1 ? 26 : 17;
    cam.updateProjectionMatrix();
  }
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(frame); else addEventListener('resize', resize);
  return {
    render(t, dt, out) {
      mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
      cluster.rotation.y = mx * 0.5 + t * 0.04;
      cluster.rotation.x = my * 0.3;
      items.forEach((it) => {
        it.o.rotation.x += it.rx * dt; it.o.rotation.y += it.ry * dt;
        it.o.position.y = it.base.y + Math.sin(t * 0.6 + it.ph) * 0.25;
      });
      cam.position.y = -out * 2.5;
      cam.lookAt(0, -out * 2.5, 0);
      renderer.render(scene, cam);
    },
  };
}

// ============================================================ Letras: separar y animar
function splitChars(el) {
  const walk = (node) => {
    [...node.childNodes].forEach((c) => {
      if (c.nodeType === 3) {
        const frag = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w';
          [...part].forEach((ch) => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; w.appendChild(s); });
          frag.appendChild(w);
        });
        c.replaceWith(frag);
      } else if (c.nodeType === 1 && !c.classList.contains('w')) walk(c);
    });
  };
  el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  walk(el);
  [...el.children].forEach((c) => c.setAttribute('aria-hidden', 'true'));
  return $$('.ch', el);
}
function splitWords(el) {
  const words = el.innerHTML.split(/(\s+|&nbsp;)/);
  el.innerHTML = words.map((w) => (!w || /^\s+$/.test(w) ? w : w === '&nbsp;' ? '&nbsp;' : `<span class="w">${w}</span>`)).join('');
  return $$('.w', el);
}
function typeFx() {
  const title = $('#title');
  const tch = title ? splitChars(title) : [];
  $$('[data-split]').forEach((h) => {
    const chs = splitChars(h);
    if (!HAS_GSAP || REDUCE) return;
    G.set(chs, { yPercent: 105, rotateX: -85, opacity: 0, transformPerspective: 700 });
    ST.create({ trigger: h, start: 'top 88%', once: true, onEnter: () => G.to(chs, { yPercent: 0, rotateX: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.022 }) });
  });
  // el título de la portada se ensancha cerca del puntero
  if (tch.length && !REDUCE && matchMedia('(hover: hover)').matches) {
    let raf = 0, px = -1e4, py = -1e4;
    const apply = () => {
      raf = 0;
      tch.forEach((c) => {
        const r = c.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py);
        const f = smooth(clamp(1 - d / 260));
        c.style.fontVariationSettings = `"wdth" ${(100 + 25 * f).toFixed(1)}, "wght" ${(650 + 250 * f).toFixed(0)}`;
      });
    };
    $('#inicio').addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(apply); });
    $('#inicio').addEventListener('pointerleave', () => { px = py = -1e4; if (!raf) raf = requestAnimationFrame(apply); });
  }
  // frases que se llenan palabra por palabra con el scroll
  [['#statement', '#intro', 'top 65%', 'top -55%'], ['#imp-end', '.imp-a', 'top -20%', 'bottom bottom']].forEach(([sel, trig, start, end]) => {
    const el = $(sel); if (!el) return;
    const ws = splitWords(el);
    if (!HAS_GSAP || REDUCE) { ws.forEach((w) => (w.style.opacity = 1)); return; }
    G.to(ws, { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: trig, start, end, scrub: 0.6 } });
  });
  return tch;
}

// ============================================================ Declaración: alterna → continua
function scramble(el, to, dur = 0.7) {
  if (REDUCE) { el.textContent = to; return; }
  clearInterval(el._t);
  const from = el.textContent, pool = '0123456789.,V~', n = Math.max(from.length, to.length), t0 = performance.now();
  el._t = setInterval(() => {
    const k = clamp((performance.now() - t0) / (dur * 1000));
    let out = '';
    for (let i = 0; i < n; i++) {
      const ch = to[i] || '';
      if (i / n < k) out += ch;
      else out += ch === ' ' ? ' ' : pool[Math.floor(Math.random() * pool.length)];
    }
    el.textContent = out.trimEnd();
    if (k >= 1) { clearInterval(el._t); el.textContent = to; }
  }, 32);
}
function glyph(loops) {
  const sec = $('#intro'), wave = $('#g-wave'), ring = $('#g-ring'), dash = $('#g-dash'), lab = $('#g-lab');
  const rk = $('#rd-k'), rv = $('#rd-v'), rs = $('#rd-s');
  if (!sec || !wave) return;
  let side = 0;
  loops.push({ el: sec, fn: (t) => {
    const r = sec.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
    const q = ease(clamp((p - 0.28) / 0.55));
    const x0 = lerp(92, 70, q), x1 = lerp(308, 330, q), cy = lerp(200, 170, q), A = 72 * (1 - q);
    let d = '';
    for (let i = 0; i <= 140; i++) {
      const u = i / 140;
      d += (i ? 'L' : 'M') + lerp(x0, x1, u).toFixed(1) + ' ' + (cy - A * Math.sin(2 * Math.PI * (u * 1.5 - t * 0.45))).toFixed(1);
    }
    wave.setAttribute('d', d);
    ring.style.strokeDashoffset = (1068.1 * q).toFixed(1);
    ring.style.opacity = (1 - 0.4 * q).toFixed(3);
    dash.style.opacity = clamp((q - 0.35) / 0.4).toFixed(3);
    dash.style.transform = `translateY(${lerp(40, 0, q).toFixed(1)}px)`;
    lab.textContent = q > 0.5 ? 'Corriente continua' : 'Corriente alterna';
    const s = p > 0.58 ? 1 : 0;
    if (s !== side) {
      side = s;
      rk.textContent = s ? 'Sale' : 'Entra';
      rs.textContent = s ? 'continua y fija' : 'alterna, 60 Hz';
      scramble(rv, s ? '1.25 a 15 V' : '120 V');
    }
  } });
}

// ============================================================ Partes 2D
const R2 = (v) => (v - 1.25) / (1.25 / 240 + 50e-6); // Ω, incluye I_ADJ · R2
function parts2d(loops) {
  const mark = $('#mark');
  if (mark) loops.push({ el: null, fn: (t) => {
    let d = '';
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, x = 3 + u * 54, flat = smooth(clamp((u - 0.45) / 0.3));
      const y = 12 - (1 - flat) * 8 * Math.sin(2 * Math.PI * (u * 2.2 - t * 0.6));
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    mark.setAttribute('d', d);
  } });
  const endWave = $('#end-wave');
  if (endWave) loops.push({ el: endWave.closest('svg'), fn: (t) => {
    let d = '';
    for (let i = 0; i <= 300; i++) {
      const u = i / 300, x = u * 1200, ph = 2 * Math.PI * (u * 9 - t * 0.5), s = Math.sin(ph);
      const y1 = 70 * s, y2 = Math.max(0, 70 * Math.abs(s)), y3 = Math.max(y2, 64 - 18 * frac(u * 18 - t)), y4 = 34;
      const k1 = smooth(clamp((u - 0.22) / 0.06)), k2 = smooth(clamp((u - 0.44) / 0.06)), k3 = smooth(clamp((u - 0.66) / 0.06));
      const y = lerp(lerp(lerp(y1, y2, k1), y3, k2), y4, k3);
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (95 - y).toFixed(1);
    }
    endWave.setAttribute('d', d);
  } });
  const svg = $('#dial');
  if (svg) {
    const cx = 160, cy = 112, r = 80, A0 = -135, A1 = 135;
    const pt = (a, rr) => [cx + rr * Math.sin(a * Math.PI / 180), cy - rr * Math.cos(a * Math.PI / 180)];
    const arc = (a, b, rr) => { const p = pt(a, rr), q = pt(b, rr); return `M${p[0]} ${p[1]}A${rr} ${rr} 0 ${b - a > 180 ? 1 : 0} 1 ${q[0]} ${q[1]}`; };
    svgEl('path', { class: 'trk', d: arc(A0, A1, r) }, svg);
    const act = svgEl('path', { class: 'act' }, svg);
    for (let i = 0; i <= 11; i++) {
      const a = lerp(A0, A1, i / 11), p = pt(a, r + 14), q = pt(a, r + (i % 11 === 0 ? 26 : 20));
      svgEl('line', { class: 'tk' + (i % 11 === 0 ? ' mj' : ''), x1: p[0], y1: p[1], x2: q[0], y2: q[1] }, svg);
    }
    const e0 = pt(A0, r + 36), e1 = pt(A1, r + 36);
    svgEl('text', { class: 'end', x: e0[0], y: e0[1] + 4 }, svg).textContent = '1.25 V';
    svgEl('text', { class: 'end', x: e1[0], y: e1[1] + 4 }, svg).textContent = '15 V';
    svgEl('circle', { class: 'kn', cx, cy, r: 34 }, svg);
    const nd = svgEl('line', { class: 'nd', x1: cx, y1: cy - 14, x2: cx, y2: cy - 28 }, svg);
    const rv = svgEl('text', { class: 'rv', x: cx, y: cy + 76 }, svg);
    const rr = svgEl('text', { class: 'rr', x: cx, y: cy + 97 }, svg);
    loops.push({ el: svg, fn: (t) => {
      const u = REDUCE ? 0.633 : 0.5 - 0.5 * Math.cos(2 * Math.PI * t / 10);
      const v = 1.25 + 13.75 * u, a = lerp(A0, A1, u);
      act.setAttribute('d', u > 0.004 ? arc(A0, a, r) : '');
      nd.setAttribute('transform', `rotate(${a.toFixed(2)} ${cx} ${cy})`);
      rv.textContent = v.toFixed(2) + ' V';
      rr.textContent = 'R2 = ' + (R2(v) / 1000).toFixed(2) + ' kΩ';
    } });
  }
  const vEl = $('#bench-v'), knob = $('#bench-knob');
  if (vEl && knob) {
    const VALS = [3.3, 5, 9, 12, 15];
    let cur = 5, from = 5, to = 5, t0 = 0, idx = 1;
    loops.push({ el: vEl.closest('svg'), fn: (t) => {
      if (REDUCE) return;
      if (t - t0 > 2.6) { from = cur; idx = (idx + 1) % VALS.length; to = VALS[idx]; t0 = t; }
      cur = lerp(from, to, smooth(clamp((t - t0) / 1.1)));
      vEl.textContent = cur.toFixed(2);
      knob.setAttribute('transform', `translate(300 82) rotate(${(-135 + 270 * (cur - 1.25) / 13.75).toFixed(1)})`);
    } });
  }
}

// ============================================================ Orquestación
const loops = [];
parts2d(loops);
glyph(loops);
loops.forEach((l) => {
  l.vis = !l.el;
  if (l.el && 'IntersectionObserver' in window) new IntersectionObserver((e) => { l.vis = e[0].isIntersecting; }, { rootMargin: '60px' }).observe(l.el);
  else l.vis = true;
});

const gl = mainScene();
const hero = gl ? heroScene() : null;

const theory = $('#teoria'), scene = $('#scene'), impA = $('.imp-a'), heroEl = $('#inicio'), intro = $('#intro');
const sts = $$('#stages .st'), chips = $$('#chain li'), bars = $('#bars'), hint = $('#hint');
const NSTEP = 6;

// capa de datos anclados
const coLayer = $('#co'), coSvg = $('#co-svg');
let cos = [];
if (gl) {
  const seen = {};
  cos = gl.CO.map((c) => {
    seen[c.s] = (seen[c.s] || 0) + 1;
    c.rank = seen[c.s];
    const el = document.createElement('div');
    el.className = 'co' + (c.s === 'c' ? ' c' : '');
    el.innerHTML = `<small>${c.k}</small><b>${c.v}${c.ev ? '<span class="ev"></span>' : ''}</b>`;
    coLayer.appendChild(el);
    const line = c.s === 'c' ? null : svgEl('line', {}, coSvg);
    const ring = c.s === 'c' ? null : svgEl('circle', { class: 'r', r: 7 }, coSvg);
    const dot = c.s === 'c' ? null : svgEl('circle', { class: 'd', r: 3.2 }, coSvg);
    return { ...c, el, line, ring, dot, evEl: c.ev ? el.querySelector('.ev') : null, w0: -1 };
  });
}
function placeCallouts(S, m, imp, t) {
  const vw = innerWidth, vh = innerHeight, sc = mobile() ? 0.42 : 1;
  const inTheory = clamp((m - 0.85) / 0.15) * (1 - clamp(imp * 3));
  const hb = $('.t-head').getBoundingClientRect().bottom, sb = mobile() ? Math.min($('#stages').getBoundingClientRect().top, sigEl ? sigEl.getBoundingClientRect().top : vh) : vh * 0.66;
  const band = [hb + 34, Math.max(hb + 60, sb - 30)];
  cos.forEach((c) => {
    let w;
    if (c.s === 'i' || c.s === 'c') w = clamp((imp - 0.82) / 0.18);
    else w = mobile() && c.rank > 2 ? 0 : clamp(1 - Math.abs(S - c.s) * 2.6) * inTheory;
    if (w < 0.01) {
      if (c.w0 !== 0) { c.el.style.opacity = 0; if (c.line) { c.line.style.opacity = 0; c.ring.style.opacity = 0; c.dot.style.opacity = 0; } c.w0 = 0; }
      return;
    }
    c.w0 = w;
    const [sx, sy] = gl.project(c);
    let ox = c.off[0] * sc, oy = c.off[1] * (mobile() ? 0.6 : 1);
    const width = c.el.offsetWidth;
    let lx = sx + ox, ly = sy + oy, tx;
    if (mobile() && c.s === 'i') { lx = 14; ly = sy - 74; tx = '0'; }
    else if (mobile() && typeof c.s === 'number') {
      // en celular cada dato va a una esquina fija de la zona libre
      if (c.rank === 1) { lx = vw - 16; ly = band[0] + 6; tx = '-100%'; } else { lx = 16; ly = band[1] - 4; tx = '0'; }
    } else if (c.s === 'c') tx = '-50%';
    else if (c.left) { tx = '0'; lx = sx; }
    else if (c.s === 'i') { tx = '-100%'; lx = Math.max(lx, width + 12); }
    else {
      if (ox > 0 && lx + width > vw - 10) { ox = -Math.abs(ox); lx = sx + ox; }
      if (ox < 0 && lx - width < 10) { ox = Math.abs(ox); lx = sx + ox; }
      tx = ox < 0 ? '-100%' : '0';
    }
    if (c.s === 'c' || c.s === 'i') ly = clamp(ly, 70, vh - 30);
    else if (!mobile()) ly = clamp(ly, band[0], band[1]);
    c.el.style.opacity = w.toFixed(3);
    c.el.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) translate(${tx}, -50%)`;
    if (c.line) {
      const ex = c.left ? sx : lx, ey = c.left ? ly + 18 : ly;
      c.line.setAttribute('x1', sx.toFixed(1)); c.line.setAttribute('y1', sy.toFixed(1));
      c.line.setAttribute('x2', ex.toFixed(1)); c.line.setAttribute('y2', ey.toFixed(1));
      c.dot.setAttribute('cx', sx.toFixed(1)); c.dot.setAttribute('cy', sy.toFixed(1));
      c.ring.setAttribute('cx', sx.toFixed(1)); c.ring.setAttribute('cy', sy.toFixed(1));
      c.ring.setAttribute('r', (6 + 3 * Math.sin(t * 3)).toFixed(2));
      c.line.style.opacity = (w * 0.7).toFixed(3); c.dot.style.opacity = w.toFixed(3); c.ring.style.opacity = (w * 0.6).toFixed(3);
    }
    if (c.evEl) c.evEl.textContent = gl.eventAt(t);
  });
}

function theoryS() {
  const r = theory.getBoundingClientRect();
  const total = theory.offsetHeight - scene.offsetHeight;
  const p = clamp(-r.top / Math.max(1, total));
  const seg = p * (NSTEP - 1), k = Math.min(NSTEP - 2, Math.floor(seg)), f = seg - k;
  return k + smooth(clamp((f - 0.28) / 0.5));
}

let S = 0, m = 0, imp = 0, lastK = -1;

// gráfico de entrada y salida de la etapa activa
const sigEl = $('#sig'), sigIn = $('#sig-in'), sigOut = $('#sig-out');
const F2 = (() => {
  const s = (tt) => Math.sin(2 * Math.PI * tt);
  const rect = (tt) => Math.max(0, A_SEC * Math.abs(s(tt)) - DROP);
  const filt = (tt) => Math.max(rect(tt), PEAK - RIP * frac(2 * tt - 0.5));
  return [(tt) => A_PRI * s(tt), (tt) => A_SEC * s(tt), rect, filt, () => FLAT, () => FLAT];
})();
function sigDraw(Sv, mv, t) {
  if (!sigEl) return;
  const a = clamp((mv - 0.9) / 0.1) * (1 - clamp((Sv - 4.3) / 0.4));
  sigEl.style.opacity = a.toFixed(3);
  sigEl.style.visibility = a > 0.01 ? 'visible' : 'hidden';
  if (a < 0.01) return;
  const k = Math.min(3, Math.floor(Sv)), e = smooth(clamp(Sv - k));
  const path = (off) => {
    let d = '';
    for (let i = 0; i <= 160; i++) {
      const u = i / 160, tt = t * 0.45 - u * 3;
      const v = lerp(F2[k + off](tt), F2[k + 1 + off](tt), e);
      d += (i ? 'L' : 'M') + (u * 400).toFixed(1) + ' ' + (60 - v * 32).toFixed(1);
    }
    return d;
  };
  sigIn.setAttribute('d', path(0));
  sigOut.setAttribute('d', path(1));
}
function updateDom(Sv) {
  for (let i = 0; i < NSTEP; i++) {
    const a = clamp(1 - Math.abs(Sv - i) * 2.2), y = (i - Sv) * 30;
    sts[i].style.opacity = a.toFixed(3);
    sts[i].style.transform = `translateY(${y.toFixed(1)}px)`;
    sts[i].style.visibility = a > 0.01 ? 'visible' : 'hidden';
  }
  const b = clamp((Sv - 4.4) / 0.5);
  bars.style.opacity = b.toFixed(3);
  bars.style.visibility = b > 0.01 ? 'visible' : 'hidden';
  bars.querySelectorAll('.bar span').forEach((s) => (s.style.transform = `scaleY(${ease(b).toFixed(3)})`));
  const k = Math.round(Sv);
  if (k !== lastK) {
    lastK = k;
    chips.forEach((c, i) => { c.classList.toggle('on', i === k || k === 5); c.classList.toggle('done', i < k && k !== 5); });
  }
  hint.style.opacity = Sv < 0.15 ? 1 : 0;
}

let T = REDUCE ? 2.2 : 0, last = performance.now();
function frame(now) {
  const rdt = Math.min(0.25, (now - last) / 1000), dt = Math.min(0.05, rdt);
  last = now;
  if (!REDUCE) T += dt;
  const vh = innerHeight;
  const tr = theory.getBoundingClientRect(), ir = impA.getBoundingClientRect();
  const mT = clamp(1 - tr.top / vh);
  const sT = theoryS();
  const iT = clamp(1 - ir.top / vh);
  const k = REDUCE || NOLENIS ? 1 : 1 - Math.exp(-rdt * 7);
  m += (mT - m) * k; S += (sT - S) * k; imp += (iT - imp) * k;
  if (Math.abs(mT - m) < 1e-4) m = mT;
  if (Math.abs(sT - S) < 1e-4) S = sT;
  if (Math.abs(iT - imp) < 1e-4) imp = iT;

  updateDom(S);
  const showMain = ir.bottom > 0;
  if (gl) {
    $('#gl').style.visibility = showMain ? 'visible' : 'hidden';
    coLayer.style.visibility = showMain ? 'visible' : 'hidden';
    if (showMain) {
      Object.assign(gl.st, { m, S, imp });
      sigDraw(S, m, T);
      gl.render(T);
      placeCallouts(S, m, imp, T);
    }
  }
  if (hero) {
    const hr = heroEl.getBoundingClientRect();
    if (hr.bottom > 0) hero.render(T, REDUCE ? 0 : dt, clamp(-hr.top / vh));
  }
  for (const l of loops) if (l.vis) l.fn(T, dt);
  requestAnimationFrame(frame);
}

// ============================================================ Aplicaciones: recorrido horizontal
function appsTrack() {
  const track = $('#track'), pin = $('.apps-pin');
  if (!HAS_GSAP || !track) return;
  const dist = () => Math.max(0, track.scrollWidth - innerWidth);
  G.to(track, {
    x: () => -dist(), ease: 'none',
    scrollTrigger: { trigger: pin, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1 },
  });
}

// ============================================================ Navegación y scroll suave
function chrome() {
  let lenis = null;
  if (!REDUCE && !NOLENIS && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.1 });
    if (HAS_GSAP) { lenis.on('scroll', ST.update); G.ticker.add((t) => lenis.raf(t * 1000)); }
    else { const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); }
  }
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (ev) => {
    const id = a.getAttribute('href'), tg = id === '#inicio' ? null : $(id);
    ev.preventDefault();
    const y = tg ? tg.getBoundingClientRect().top + scrollY : 0;
    if (lenis) lenis.scrollTo(y, { duration: 1.6 }); else scrollTo({ top: y, behavior: REDUCE ? 'auto' : 'smooth' });
  }));
  const links = $$('[data-nav]'), secs = links.map((a) => $('#' + a.dataset.nav));
  setInterval(() => {
    const mid = innerHeight * 0.45;
    let on = -1;
    secs.forEach((s, i) => { const r = s.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) on = i; });
    links.forEach((a, i) => a.classList.toggle('on', i === on));
  }, 200);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)), { threshold: 0.3 }) : null;
  const bvr = $('#bvr'); if (bvr) io ? io.observe(bvr) : bvr.classList.add('in-view');
}

// ============================================================ Entrada de la portada
function introFx(tch) {
  if (!HAS_GSAP || REDUCE) return;
  G.timeline({ defaults: { ease: 'expo.out' } })
    .from('.frame', { clipPath: 'inset(8% 6% 8% 6% round 40px)', duration: 1.6 })
    .from(tch, { yPercent: 110, rotateX: -90, opacity: 0, transformPerspective: 800, duration: 1.3, stagger: 0.028 }, 0.3)
    .from('.kicker, .hero-foot > *, .nav > *', { opacity: 0, y: 12, duration: 1, stagger: 0.06 }, 0.7);
}

const tch = typeFx();
appsTrack();
chrome();
introFx(tch);
requestAnimationFrame(frame);
if (HAS_GSAP) {
  addEventListener('load', () => ST.refresh());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ST.refresh());
}
