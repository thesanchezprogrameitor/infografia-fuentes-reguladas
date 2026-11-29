/* Fuentes de alimentación reguladas
   Una sola escena 3D fija detrás de la página. La señal es un tubo azul que recorre
   los componentes modelados del diseño (transformador 120/15 V, puente 1N4001,
   capacitor 3300 µF, LM317T con disipador y la carga) y cambia de forma en cada etapa.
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
// Posiciones de los componentes sobre el eje x y forma de la onda en cada tramo.
const XC = [0, 10, 20, 30, 40];
const LAMBDA = 2.6, SPEED = 1.5;
const A_PRI = 1.5, A_SEC = 0.95, DROP = 0.06, PEAK = A_SEC - DROP, RIP = 0.14, FLAT = 0.46;
const BW = 1.25;
const sstep = (x, b) => smooth(clamp((x - b + BW) / (2 * BW)));
function wave(x, t) {
  const tt = (t * SPEED - x) / LAMBDA;           // tiempo local de la onda en ese punto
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
    black: new THREE.MeshPhysicalMaterial({ color: 0x0e0f14, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 }),
    core: new THREE.MeshStandardMaterial({ color: 0x25272f, metalness: 0.75, roughness: 0.34 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xcfd2dc, metalness: 1, roughness: 0.28 }),
    alu: new THREE.MeshStandardMaterial({ color: 0xb9bdc9, metalness: 0.9, roughness: 0.42 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.6 }),
  };
}
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r, h, m, seg = 40) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
function shadowAll(g) { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; }

function makeTransformer(M) {
  const g = new THREE.Group();
  const d = 0.8;
  [[0, 1.0, 2.9, 0.42], [0, -1.0, 2.9, 0.42]].forEach(([x, y, w, h]) => { const b = box(w, h, d, M.core); b.position.set(x, y, 0); g.add(b); });
  [-1.25, 1.25].forEach((x) => { const b = box(0.42, 1.6, d, M.core); b.position.set(x, 0, 0); g.add(b); });
  const c = box(0.7, 1.6, d, M.core); g.add(c);
  const tor = (r, tube, m) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 16, 64), m); t.rotation.x = Math.PI / 2; return t; };
  for (let i = 0; i < 6; i++) { const t = tor(0.66, 0.062, M.white); t.position.y = 0.13 + i * 0.112; g.add(t); }   // primario: más vueltas
  for (let i = 0; i < 3; i++) { const t = tor(0.68, 0.1, M.blue); t.position.y = -0.14 - i * 0.21; g.add(t); }       // secundario: menos vueltas
  return shadowAll(g);
}
function makeDiode(M, bandMat) {
  const g = new THREE.Group();
  const body = cyl(0.17, 0.62, M.black); body.rotation.z = Math.PI / 2; g.add(body);
  const band = cyl(0.176, 0.11, bandMat); band.rotation.z = Math.PI / 2; band.position.x = 0.21; g.add(band);
  [-1, 1].forEach((s) => { const l = cyl(0.026, 0.5, M.metal, 10); l.rotation.z = Math.PI / 2; l.position.x = s * 0.56; g.add(l); });
  return g;
}
function makeBridge(M) {
  const g = new THREE.Group();
  const R = 1.15, T = [0, R], Rn = [R, 0], B = [0, -R], L = [-R, 0];
  const mk = () => new THREE.MeshPhysicalMaterial({ color: 0xe9ebf4, roughness: 0.3, clearcoat: 1, emissive: 0x2a46ff, emissiveIntensity: 0 });
  const bands = [];
  const place = (a, b) => {
    const m = mk(); bands.push(m);
    const d = makeDiode(M, m);
    d.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
    d.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.add(d);
  };
  place(T, Rn); place(L, B);   // semiciclo positivo
  place(B, Rn); place(L, T);   // semiciclo negativo
  [T, Rn, B, L].forEach((p) => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), M.metal); s.position.set(p[0], p[1], 0); g.add(s); });
  shadowAll(g);
  return { g, a: [bands[0], bands[1]], b: [bands[2], bands[3]] };
}
function makeCapacitor(M, sleeve) {
  const g = new THREE.Group();
  const body = cyl(0.68, 1.9, sleeve || M.blueSoft, 56); g.add(body);
  const top = cyl(0.64, 0.05, M.metal, 56); top.position.y = 0.975; g.add(top);
  [0, Math.PI / 2].forEach((r) => { const k = box(0.9, 0.02, 0.05, M.dark); k.position.y = 1.0; k.rotation.y = r; g.add(k); });
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.685, 0.685, 1.7, 56, 1, true, -0.35, 0.7), M.white); g.add(stripe);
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
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(120,140,255,1)'); gr.addColorStop(0.35, 'rgba(60,85,255,.45)'); gr.addColorStop(1, 'rgba(26,47,251,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeLoad(M) {
  const g = new THREE.Group();
  const lampMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, emissive: 0x8fa0ff, emissiveIntensity: 1.4, clearcoat: 1 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), lampMat); dome.position.y = 0.35; g.add(dome);
  const body = cyl(0.5, 0.7, lampMat, 40); g.add(body);
  const rim = cyl(0.58, 0.12, M.white, 40); rim.position.y = -0.38; g.add(rim);
  [-0.18, 0.18].forEach((x) => { const l = cyl(0.03, 1.0, M.metal, 10); l.position.set(x, -0.95, 0); g.add(l); });
  shadowAll(g);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
  halo.scale.set(3.6, 3.6, 1); halo.position.y = 0.2; g.add(halo);
  return { g, lampMat, halo };
}

// ============================================================ Tubo con vértices propios (se rehace cada cuadro)
class Tube {
  constructor(n, radial, radius, mat) {
    this.n = n; this.rad = radial; this.r = radius;
    this.pts = new Float32Array(n * 3);
    const pos = new Float32Array(n * radial * 3), nor = new Float32Array(n * radial * 3);
    const idx = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) {
      const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.caps = [0, 1].map(() => { const s = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), mat); s.castShadow = true; return s; });
    this.cos = new Float32Array(radial); this.sin = new Float32Array(radial);
    for (let j = 0; j < radial; j++) { const a = j / radial * Math.PI * 2; this.cos[j] = Math.cos(a); this.sin[j] = Math.sin(a); }
  }
  add(scene) { scene.add(this.mesh, ...this.caps); }
  set visible(v) { this.mesh.visible = v; this.caps.forEach((c) => (c.visible = v)); }
  build() {
    const { n, rad, r, pts, cos, sin } = this;
    const pos = this.mesh.geometry.attributes.position.array, nor = this.mesh.geometry.attributes.normal.array;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1) * 3, i1 = Math.min(n - 1, i + 1) * 3;
      let tx = pts[i1] - pts[i0], ty = pts[i1 + 1] - pts[i0 + 1], tz = pts[i1 + 2] - pts[i0 + 2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      // referencia: eje z salvo que la tangente sea casi paralela a él
      let ux = 0, uy = 0, uz = 1;
      if (Math.abs(tz) > 0.9) { ux = 0; uy = 1; uz = 0; }
      let nx = ty * uz - tz * uy, ny = tz * ux - tx * uz, nz = tx * uy - ty * ux;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const px = pts[i * 3], py = pts[i * 3 + 1], pz = pts[i * 3 + 2];
      for (let j = 0; j < rad; j++) {
        const vx = cos[j] * nx + sin[j] * bx, vy = cos[j] * ny + sin[j] * by, vz = cos[j] * nz + sin[j] * bz;
        const k = (i * rad + j) * 3;
        nor[k] = vx; nor[k + 1] = vy; nor[k + 2] = vz;
        pos[k] = px + r * vx; pos[k + 1] = py + r * vy; pos[k + 2] = pz + r * vz;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.normal.needsUpdate = true;
    this.caps[0].position.set(pts[0], pts[1], pts[2]);
    this.caps[1].position.set(pts[(n - 1) * 3], pts[(n - 1) * 3 + 1], pts[(n - 1) * 3 + 2]);
  }
}

// ============================================================ Escena principal
function mainScene() {
  const canvas = $('#gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { document.documentElement.classList.add('no-gl'); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 400);

  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0004;
  const sc = key.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 40;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dcf0, 0.5));

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 60), new THREE.ShadowMaterial({ opacity: 0.11 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(40, -2.05, 0); ground.receiveShadow = true;
  scene.add(ground);

  const M = materials();
  const tr = makeTransformer(M); tr.position.set(XC[0], 0, -0.1); tr.rotation.y = -0.32; scene.add(tr);
  const br = makeBridge(M); br.g.position.set(XC[1], 0.35, -0.6); br.g.rotation.y = -0.28; scene.add(br.g);
  const cp = makeCapacitor(M); cp.g.position.set(XC[2], -0.1, -1.0); scene.add(cp.g);
  const rg = makeRegulator(M); rg.g.position.set(XC[3], 0.2, 0.05); rg.g.rotation.y = 0.75; scene.add(rg.g);
  const ld = makeLoad(M); ld.g.position.set(XC[4], 0.6, -0.2); scene.add(ld.g);
  const parts = [tr, br.g, cp.g, rg.g, ld.g].map((o) => [o, o.scale.x]);

  // Tubo de la señal: de x = -34 a x = 96
  const XA = -34, XB = 96, PER_UNIT = 15;
  const N = Math.round((XB - XA) * PER_UNIT);
  const sig = new Tube(N, 14, 0.11, M.blue); sig.add(scene);
  // Curva de la portada: un lazo amplio que luego se desenrolla en la señal
  const swoosh = new THREE.CatmullRomCurve3([
    [-30, -9, -8], [-16, -5, -2], [-9, 2.5, 2], [-3, 5.2, 0], [4, 3.6, -3], [6.5, -1, -2], [2, -3.6, 1], [-3.2, -1.2, 3],
    [-1, 2.6, 4], [6, 4.4, 1], [13, 2, -3], [20, -4, -6], [34, -8, -10],
  ].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  const swPts = new Float32Array(N * 3);
  { const v = new THREE.Vector3(); for (let i = 0; i < N; i++) { swoosh.getPointAt(i / (N - 1), v); swPts[i * 3] = v.x; swPts[i * 3 + 1] = v.y; swPts[i * 3 + 2] = v.z; } }

  // Señal sin regular (importancia): tubo negro bajo la regulada
  const XU0 = 56, XU1 = 98, NU = Math.round((XU1 - XU0) * 14);
  const un = new Tube(NU, 12, 0.11, M.black); un.add(scene);
  const UN_Y = -1.35;
  const CYC = 13;
  const EV = [{ a: 2.5, b: 6, s: 'La red baja' }, { a: 8, b: 11.8, s: 'La carga pide más corriente' }];
  const edge = (c, a, b) => smooth(clamp((c - a) / 0.6)) * (1 - smooth(clamp((c - b) / 0.6)));
  function unreg(x, t) {
    const tq = t - (x - XU0) / 6;
    const c = frac(tq / CYC) * CYC;
    const e1 = edge(c, EV[0].a, EV[0].b), e2 = edge(c, EV[1].a, EV[1].b);
    const ripple = 0.1 * lerp(1, 2.6, e2) * (frac((t * SPEED - x) / LAMBDA * 2) - 0.5);
    return UN_Y - 0.55 * e1 - 0.42 * e2 - ripple;
  }
  function eventAt(x, t) {
    const c = frac((t - (x - XU0) / 6) / CYC) * CYC;
    const e = EV.find((v) => c > v.a + 0.3 && c < v.b + 0.3);
    return e ? e.s : '';
  }

  // Cámara: claves
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function fitDist(halfW, halfH) {
    const vf = cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
    return Math.max(halfW / Math.tan(hf), halfH / Math.tan(vf));
  }
  function stageCam(k) {
    if (k === 5) { const d = fitDist(27, 6); return { p: v3(18, d * 0.22, d), l: v3(18, -0.4, 0) }; }
    const x = XC[k];
    if (mobile()) { const d = fitDist(3.6, 4.2); return { p: v3(x - 1.2, 1.6, d), l: v3(x, -0.1, 0) }; }
    const d = fitDist(5.2, 2.6);
    return { p: v3(x - 3.0, 1.9, d), l: v3(x - 1.9, 0.25, 0) };
  }
  function heroCam() { const d = mobile() ? 30 : 22; return { p: v3(0, 0.4, d), l: v3(0, 0, 0) }; }
  function impCam() { const d = fitDist(mobile() ? 8 : 12.5, 3.4); return { p: v3(76, 0.6, d), l: v3(76, -0.4, 0) }; }

  const st = { m: 0, S: 0, imp: 0, vis: true };
  const P = new THREE.Vector3(), L = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  function render(t) {
    // --- forma del tubo: lazo → señal
    const m = st.m;
    const pts = sig.pts;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      const x = XA + (XB - XA) * s;
      const y = wave(x, t);
      const mi = m >= 1 ? 1 : m <= 0 ? 0 : ease(clamp(m * 1.7 - (1 - s) * 0.7));
      const k = i * 3;
      if (mi >= 1) { pts[k] = x; pts[k + 1] = y; pts[k + 2] = 0; }
      else {
        // el lazo también respira para que la portada no quede quieta
        const wob = 0.18 * Math.sin(t * 0.8 + s * 9);
        const sx = swPts[k], sy = swPts[k + 1] + wob, sz = swPts[k + 2];
        pts[k] = lerp(sx, x, mi); pts[k + 1] = lerp(sy, y, mi); pts[k + 2] = lerp(sz, 0, mi);
      }
    }
    sig.build();

    // --- tubo sin regular
    const showU = st.imp > 0.02;
    un.visible = showU;
    if (showU) {
      const up = un.pts, grow = ease(clamp(st.imp * 1.4 - 0.2));
      for (let i = 0; i < NU; i++) {
        const s = i / (NU - 1), x = XU0 + (XU1 - XU0) * s;
        const k = i * 3, y = unreg(x, t);
        up[k] = x; up[k + 1] = lerp(FLAT, y, grow); up[k + 2] = lerp(0, 0.6, grow);
      }
      un.build();
    }

    // --- detalles vivos de cada componente
    const pos = sinAt(XC[1], t) >= 0;
    br.a.forEach((mt) => (mt.emissiveIntensity = pos ? 2.4 : 0));
    br.b.forEach((mt) => (mt.emissiveIntensity = pos ? 0 : 2.4));
    cp.ringMat.opacity = charging(XC[2] + 0.4, t) ? 1 : Math.max(0, cp.ringMat.opacity - 0.06);
    const heat = clamp(1 - Math.abs(st.S - 3) * 0.9) * (st.m > 0.9 ? 1 : 0);
    rg.heatMat.emissiveIntensity = heat * (0.16 + 0.08 * Math.sin(t * 2.4));
    ld.halo.material.opacity = 0.75 + 0.05 * Math.sin(t * 1.3);

    // --- los componentes aparecen cuando el lazo se vuelve señal
    const gP = ease(clamp((m - 0.35) / 0.5));
    parts.forEach(([o, s0]) => { o.scale.setScalar(Math.max(0.0001, s0 * gP)); o.visible = gP > 0.002; });

    // --- cámara: portada → etapa S → importancia
    const H = heroCam();
    const S = st.S, k = Math.min(4, Math.floor(S)), e = ease(clamp(S - k));
    const c0 = stageCam(k), c1 = stageCam(k + 1);
    A.lerpVectors(c0.p, c1.p, e); B.lerpVectors(c0.l, c1.l, e);
    const me = ease(clamp(m));
    P.lerpVectors(H.p, A, me); L.lerpVectors(H.l, B, me);
    if (st.imp > 0) { const I = impCam(), ie = ease(st.imp); P.lerp(I.p, ie); L.lerp(I.l, ie); }
    // leve vaivén para que la escena respire
    P.x += Math.sin(t * 0.35) * 0.15; P.y += Math.sin(t * 0.27) * 0.1;
    cam.position.copy(P); cam.lookAt(L);
    key.position.set(L.x + 4, 9, 6); key.target.position.copy(L);
    const wide = clamp(S - 4) * me + st.imp;
    const ext = lerp(9, 30, clamp(wide));
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix();
    renderer.render(scene, cam);
  }

  return {
    st, render,
    project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, v.z]; },
    unregAt: (x, t) => unreg(x, t), eventAt,
    UN_Y, FLAT,
  };
}

// ============================================================ Portada: racimo de componentes en el marco oscuro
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
  const whiteSleeve = M.white;
  const makers = [
    () => makeCapacitor(M, M.blue).g, () => makeCapacitor(M, blackSleeve).g, () => makeCapacitor(M, whiteSleeve).g,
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
    const s = 0.9 + rnd() * 0.5; o.scale.multiplyScalar(s);
    cluster.add(o);
    items.push({ o, base: o.position.clone(), sp: (rnd() - 0.5) * 0.5, ph: rnd() * 6.28, rx: (rnd() - 0.5) * 0.4, ry: (rnd() - 0.5) * 0.4 });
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
    render(t, dt, scrollOut) {
      mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
      cluster.rotation.y = mx * 0.5 + t * 0.04;
      cluster.rotation.x = my * 0.3;
      items.forEach((it) => {
        it.o.rotation.x += it.rx * dt; it.o.rotation.y += it.ry * dt;
        it.o.position.y = it.base.y + Math.sin(t * 0.6 + it.ph) * 0.25;
      });
      cam.position.y = -scrollOut * 2.5;
      cam.lookAt(0, -scrollOut * 2.5, 0);
      renderer.render(scene, cam);
    },
  };
}

// ============================================================ Partes 2D: efectos, perilla y fuente de banco
const R2 = (v) => (v - 1.25) / (1.25 / 240 + 50e-6); // Ω, incluye I_ADJ · R2
function effects2d(loops) {
  const amp = $('#fx-amp'), dig = $('#fx-dig'), mu = $('#m-u');
  if (amp) {
    const ref = svgEl('path', { class: 'p-ref' }, amp), bad = svgEl('path', { class: 'p-bad' }, amp);
    loops.push({ el: amp, fn: (t) => {
      let a = '', b = '';
      for (let i = 0; i <= 120; i++) {
        const x = i * 2, u = x / 240;
        const m = 11 * Math.sin(2 * Math.PI * (u * 2.2 - t * 0.35)) * (0.6 + 0.4 * Math.sin(2 * Math.PI * u * 0.7));
        const hum = 6 * Math.sin(2 * Math.PI * (u * 16 - t * 1.6));
        a += (i ? 'L' : 'M') + x + ' ' + (32 + m).toFixed(1);
        b += (i ? 'L' : 'M') + x + ' ' + (32 + m + hum).toFixed(1);
      }
      ref.setAttribute('d', a); bad.setAttribute('d', b);
    } });
  }
  if (dig) {
    const ref = svgEl('path', { class: 'p-ink' }, dig), bad = svgEl('path', { class: 'p-bad' }, dig);
    loops.push({ el: dig, fn: (t) => {
      const per = 40, off = (t * 30) % per, glitch = Math.floor(t / 1.6) % 6;
      let d = '', g = '';
      for (let k = -1; k < 7; k++) {
        const x = k * per - off;
        d += `M${x} 52V14H${x + per / 2}V52H${x + per}`;
        if (k === glitch) g += `M${x + per / 2 + 6} 52V28H${x + per / 2 + 11}V52`;
      }
      ref.setAttribute('d', d); bad.setAttribute('d', g);
    } });
  }
  if (mu) {
    let acc = 0;
    loops.push({ el: mu, fn: (t, dt) => {
      acc += dt; if (acc < 0.22) return; acc = 0;
      mu.textContent = (10 + 0.42 * Math.sin(t * 2.3) + 0.18 * Math.sin(t * 7.1)).toFixed(2) + ' V';
    } });
  }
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
function watch(l) {
  l.vis = !l.el;
  if (l.el && 'IntersectionObserver' in window) new IntersectionObserver((e) => { l.vis = e[0].isIntersecting; }, { rootMargin: '60px' }).observe(l.el);
  else l.vis = true;
}
effects2d(loops);
loops.forEach(watch);

const gl = mainScene();
const hero = gl ? heroScene() : null;

const theory = $('#teoria'), scene = $('#scene'), impA = $('.imp-a'), heroEl = $('#inicio');
const sts = $$('#stages .st'), ros = $$('#reads .ro'), chips = $$('#chain li');
const labR = $('#lab-r'), labU = $('#lab-u'), evEl = $('#ev'), labs = $('.tube-labels'), hint = $('#hint');
const NSTEP = 6;

function theoryS() {
  const r = theory.getBoundingClientRect();
  const total = theory.offsetHeight - scene.offsetHeight;
  const p = clamp(-r.top / Math.max(1, total));
  const seg = p * (NSTEP - 1), k = Math.min(NSTEP - 2, Math.floor(seg)), f = seg - k;
  return k + smooth(clamp((f - 0.28) / 0.5));
}

let S = 0, m = 0, imp = 0, lastK = -1;
function updateDom(Sv, t) {
  for (let i = 0; i < NSTEP; i++) {
    const a = clamp(1 - Math.abs(Sv - i) * 2.2);
    const y = (i - Sv) * 26;
    const vis = a > 0.01 ? 'visible' : 'hidden';
    sts[i].style.opacity = a.toFixed(3); sts[i].style.transform = `translateY(${y.toFixed(1)}px)`; sts[i].style.visibility = vis;
    ros[i].style.opacity = a.toFixed(3); ros[i].style.transform = `translateY(${(y * 0.6).toFixed(1)}px)`; ros[i].style.visibility = vis;
  }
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
  // morfosis del lazo en la señal: mientras la sección de teoría sube
  const tr = theory.getBoundingClientRect();
  const mT = clamp(1 - tr.top / vh);
  const sT = theoryS();
  const ir = impA.getBoundingClientRect();
  const iT = clamp(1 - ir.top / vh);
  const k = REDUCE || NOLENIS ? 1 : 1 - Math.exp(-rdt * 7);
  m += (mT - m) * k; S += (sT - S) * k; imp += (iT - imp) * k;
  if (Math.abs(mT - m) < 1e-4) m = mT;
  if (Math.abs(sT - S) < 1e-4) S = sT;
  if (Math.abs(iT - imp) < 1e-4) imp = iT;

  updateDom(S, T);

  const showMain = ir.bottom > 0;
  if (gl) {
    $('#gl').style.visibility = showMain ? 'visible' : 'hidden';
    if (showMain) {
      gl.st.m = m; gl.st.S = S; gl.st.imp = imp;
      gl.render(T);
      // etiquetas de los dos tubos en importancia
      if (imp > 0.6) {
        const xr = mobile() ? 70 : 64;
        const [ax, ay] = gl.project(xr, gl.FLAT, 0);
        const [bx, by] = gl.project(xr, gl.unregAt(xr, T), 0.6);
        const base = labs.getBoundingClientRect();
        labR.style.transform = `translate(${(ax - base.left).toFixed(0)}px, ${(ay - base.top - 46).toFixed(0)}px)`;
        labU.style.transform = `translate(${(bx - base.left).toFixed(0)}px, ${(by - base.top + 18).toFixed(0)}px)`;
        evEl.textContent = gl.eventAt(xr + 8, T);
        labs.classList.add('show');
      } else labs.classList.remove('show');
    }
  }
  if (hero) {
    const hr = heroEl.getBoundingClientRect();
    if (hr.bottom > 0) hero.render(T, REDUCE ? 0 : dt, clamp(-hr.top / vh));
  }
  for (const l of loops) if (l.vis) l.fn(T, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ============================================================ Aplicaciones: recorrido horizontal
function appsTrack() {
  const track = $('#track'), pin = $('.apps-pin');
  if (!HAS_GSAP || !track || mobile() && false) return;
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
function intro() {
  if (!HAS_GSAP || REDUCE) return;
  G.timeline({ defaults: { ease: 'expo.out' } })
    .from('.frame', { clipPath: 'inset(8% 6% 8% 6% round 40px)', duration: 1.6 })
    .from('.frame-txt .ln > span', { yPercent: 110, duration: 1.3, stagger: 0.1 }, 0.35)
    .from('.kicker, .hero-foot > *, .nav > *', { opacity: 0, y: 12, duration: 1, stagger: 0.06 }, 0.6);
}

appsTrack();
chrome();
intro();
if (HAS_GSAP) addEventListener('load', () => ST.refresh());
