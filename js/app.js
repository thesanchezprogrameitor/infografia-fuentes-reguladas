/* Fuentes de alimentación reguladas
   Una escena 3D fija detrás de la página. La señal es un tubo azul que primero es la onda
   de la red, luego recorre los componentes del diseño (transformador 120/15 V, puente
   1N4001, capacitor 3300 µF, LM317T con disipador y la carga) y cambia de forma en cada
   etapa, y al final alimenta un parlante, un chip y un medidor junto a una señal sin regular.
   La onda corre sola en el tiempo; el scroll mueve la cámara y transforma la geometría. */
import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
// medidor de rendimiento: solo existe con ?fps en la URL
if (new URLSearchParams(location.search).has('fps')) import('./perf.js');

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NS = 'http://www.w3.org/2000/svg';
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NOLENIS = /[?&]reducido/.test(location.search);
const G = window.gsap, ST = window.ScrollTrigger;
const HAS_GSAP = !!(G && ST);
if (HAS_GSAP) { G.registerPlugin(ST); G.ticker.lagSmoothing(0); ST.config({ ignoreMobileResize: true }); }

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

// ============================================================ Scroll y medidas cacheadas
// Las posiciones de las secciones se miden una vez (y otra vez en cada refresh de ScrollTrigger, en resize
// y cuando cargan las fuentes); en cada frame el progreso sale del valor de scroll de Lenis, sin leer layout.
let lenisRef = null;
const scrollPos = () => (lenisRef ? lenisRef.animatedScroll : scrollY);
const BOX = {};
const BOX_SEL = { theory: '#teoria', intro: '#intro', hero: '#inicio', imp: '#imp-pin', duel: '#duel-pin', vr: '#var-pin', apps: '#aplicaciones', fin: '#final' };
const measurers = [];
function measure() {
  const sy = scrollY;
  for (const k in BOX_SEL) {
    const el = document.querySelector(BOX_SEL[k]);
    if (!el) { BOX[k] = null; continue; }
    const r = el.getBoundingClientRect();
    BOX[k] = { top: r.top + sy, h: r.height };
  }
  measurers.forEach((f) => f());
}
// ¿la sección está en pantalla (con un margen)? Sale de la caché, sin observadores ni lecturas de layout
const inView = (k, m = 60) => { const b = vbox(k); return b.bottom > -m && b.top < innerHeight + m; };
// ============================================================ Calidad adaptativa
// Cada renderer se registra con su pixelRatio máximo. Si con alguna escena 3D en pantalla los fps quedan
// por debajo de 50 durante 2 s seguidos, el tope baja un escalón (1.5 → 1.25 → 1); si sobran (> 58 fps
// durante 8 s) vuelve a subir. En un equipo que mantiene 60 fps nunca se activa.
const RENDERERS = [], QCAP = [99, 1.5, 1.25, 1];
let qAcc = 0, qN = 0, qBad = 0, qLow = 0, qHigh = 0, qWarm = performance.now() + 4000;
function regRenderer(r, base) {
  const e = { r, base, lv: 0, used: false, cool: 0, locked: false, upAt: 0 };
  RENDERERS.push(e); r.setPixelRatio(Math.min(devicePixelRatio || 1, base)); return e;
}
const applyQ = (e) => e.r.setPixelRatio(Math.min(devicePixelRatio || 1, e.base, QCAP[e.lv]));
// ventanas de 1 s: "mal" si el promedio baja de 50 fps o hay 5 o más frames de más de 25 ms (tirones).
// Dos ventanas malas seguidas bajan un escalón solo los renderers que dibujaron en ese momento.
// Ocho ventanas limpias (> 58 fps, sin tirones) suben un escalón, con 30 s de espera desde la última
// bajada; si vuelve a fallar enseguida de subir, ese renderer se queda en el escalón bajo.
function qualityTick(rdt, any3d) {
  if (!any3d || rdt > 0.25 || performance.now() < qWarm) { qAcc = 0; qN = 0; qBad = 0; RENDERERS.forEach((e) => (e.used = false)); return; }
  qAcc += rdt; qN++; if (rdt > 0.025) qBad++;
  if (qAcc < 1) return;
  const fps = qN / qAcc, bad = qBad, now = performance.now();
  qAcc = 0; qN = 0; qBad = 0;
  const used = RENDERERS.filter((e) => e.used);
  RENDERERS.forEach((e) => (e.used = false));
  if (fps < 50 || bad >= 5) { qLow++; qHigh = 0; } else if (fps > 58 && bad === 0) { qHigh++; qLow = 0; } else { qLow = 0; qHigh = 0; }
  if (qLow >= 2) {
    qLow = 0;
    used.forEach((e) => { if (e.lv < QCAP.length - 1) { if (now - e.upAt < 15000) e.locked = true; e.lv++; e.cool = now + 30000; applyQ(e); } });
  } else if (qHigh >= 8) {
    qHigh = 0;
    used.forEach((e) => { if (e.lv > 0 && !e.locked && now > e.cool) { e.lv--; e.upAt = now; applyQ(e); } });
  }
}
// resize con espera; en pantallas táctiles se ignora el cambio de alto de la barra del navegador
const TOUCH = matchMedia('(pointer: coarse)').matches;
function onResize(fn) {
  let tm = 0, w = innerWidth, hh = innerHeight;
  addEventListener('resize', () => {
    clearTimeout(tm);
    tm = setTimeout(() => {
      if (TOUCH && innerWidth === w && Math.abs(innerHeight - hh) < 160) return;
      w = innerWidth; hh = innerHeight; fn();
    }, 120);
  });
}
// escribe una propiedad de estilo solo si el valor cambió
function setS(el, prop, v) {
  const m = el._sv || (el._sv = {});
  if (m[prop] !== v) { m[prop] = v; el.style[prop] = v; }
}
function setA(el, name, v) {
  const m = el._av || (el._av = {});
  if (m[name] !== v) { m[name] = v; el.setAttribute(name, v); }
}
// caja de una sección en coordenadas de la ventana, calculada con el scroll actual
function vbox(k) {
  const b = BOX[k], sp = scrollPos();
  if (!b) return { top: 1e9, bottom: 1e9, h: 0 };
  const top = b.top - sp;
  return { top, bottom: top + b.h, h: b.h };
}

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
const GEO = new Map();
const gget = (k, make) => { let g = GEO.get(k); if (!g) { g = make(); GEO.set(k, g); } return g; };
const box = (w, h, d, m) => new THREE.Mesh(gget(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), m);
const cyl = (r, h, m, seg = 40) => new THREE.Mesh(gget(`c${r},${h},${seg}`, () => new THREE.CylinderGeometry(r, r, h, seg)), m);
const sph = (r, m) => new THREE.Mesh(gget(`s${r}`, () => new THREE.SphereGeometry(r, 20, 14)), m);
// entorno de reflejos; el generador PMREM se libera apenas termina
function envMap(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  const tex = pm.fromScene(room, 0.04).texture;
  pm.dispose(); room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.dispose) o.material.dispose(); } });
  return tex;
}
// precompila los shaders sin bloquear (si el navegador lo permite)
const precompile = (renderer, scene, cam) => { if (renderer.compileAsync) renderer.compileAsync(scene, cam).catch(() => {}); };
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
  const RQ = regRenderer(renderer, 1.75);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.environment = envMap(renderer);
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

  // Cámara
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function fitDist(halfW, halfH) {
    const vf = cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
    return Math.max(halfW / Math.tan(hf), halfH / Math.tan(vf));
  }
  const camSingle = () => { const d = mobile() ? fitDist(3.2, 5.2) : fitDist(7.2, 4.2); return { p: v3(0, 1.4, d), l: v3(0, mobile() ? -1.0 : -0.05, 0) }; };
  const camLine = () => { const d = mobile() ? fitDist(6.6, 5) : fitDist(11.5, 3.6); return { p: v3(0, 2.6, d), l: v3(0, mobile() ? 1.2 : -0.7, 0) }; };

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
  ];

  precompile(renderer, scene, cam);
  const st = { m: 0, S: 0, exit: 0 };
  const P = new THREE.Vector3(), L = new THREE.Vector3(), V = new THREE.Vector3();
  function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
  resize();
  onResize(resize);
  let lastExt = -1;

  function render(t) {
    const { m, S, exit } = st;
    const gP = ease(clamp((m - 0.84) / 0.16));
    const lt = ease(clamp(S - 4));
    const lift = exit * 9, out = 0;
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

    ground.position.y = lerp(-1.75, -0.55, lt) + lift;

    // --- cámara: producto → vitrina
    const A = camSingle(), B = camLine();
    P.lerpVectors(A.p, B.p, lt); L.lerpVectors(A.l, B.l, lt);
    P.x += Math.sin(t * 0.35) * 0.12; P.y += Math.sin(t * 0.27) * 0.08;
    cam.position.copy(P); cam.lookAt(L);
    key.target.position.copy(L); key.position.set(L.x + 3, 10, 6);
    const ext = lerp(6, 15, lt);
    if (ext !== lastExt) { lastExt = ext; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix(); }
    scene.updateMatrixWorld();
    RQ.used = true; renderer.render(scene, cam);
  }

  return {
    st, render, CO,
    project(c) {
      if (c.o) c.o.localToWorld(V.set(c.l[0], c.l[1], c.l[2])); else V.fromArray(c.w);
      V.project(cam);
      return [(V.x + 1) / 2 * innerWidth, (1 - V.y) / 2 * innerHeight, V.z];
    },
  };
}

// ============================================================ Portada: racimo de componentes
function heroScene(cSel = '#hero-gl', fSel = '#hero-frame', ring = false) {
  const canvas = $(cSel), frame = $(fSel);
  if (!canvas || document.documentElement.classList.contains('no-gl')) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  const RQ = regRenderer(renderer, 1.75);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0d12);
  scene.environment = envMap(renderer);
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
    const ang = (i / SPOTS.length) * Math.PI * 2;
    items.push({ o, base: o.position.clone(), ringP: new THREE.Vector3(Math.cos(ang) * 7.2, Math.sin(ang * 3) * 0.6, Math.sin(ang) * 7.2), ph: rnd() * 6.28, rx: (rnd() - 0.5) * 0.4, ry: (rnd() - 0.5) * 0.4 });
  });
  let mx = 0, my = 0, tx = 0, ty = 0, baseZ = 17;
  addEventListener('pointermove', (e) => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; }, { passive: true });
  function resize() {
    const r = frame.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    cam.aspect = r.width / Math.max(1, r.height);
    cam.position.z = baseZ = cam.aspect < 1 ? 26 : 17;
    if (!ring) cluster.position.x = cam.aspect > 1.3 ? 2.4 : 0;
    cam.updateProjectionMatrix();
  }
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(frame); else addEventListener('resize', resize);
  return {
    render(t, dt, out, g = 0) {
      mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
      cluster.rotation.y = mx * 0.5 + t * 0.04;
      cluster.rotation.x = my * 0.3;
      items.forEach((it) => {
        it.o.rotation.x += it.rx * dt; it.o.rotation.y += it.ry * dt;
        if (ring) { it.o.position.lerpVectors(it.base, it.ringP, ease(g)); it.o.position.y += Math.sin(t * 0.6 + it.ph) * 0.25; }
        else it.o.position.y = it.base.y + Math.sin(t * 0.6 + it.ph) * 0.25;
      });
      if (ring) { cluster.rotation.y = mx * 0.5 + t * 0.12; cluster.rotation.x = 0.38 + my * 0.2; cluster.position.y = 2.2; cam.position.set(0, 0, cam.aspect < 1 ? 34 : 25); cam.lookAt(0, 0, 0); }
      else { const k = ease(out); cluster.rotation.y += k * 1.4; cluster.rotation.z = -k * 0.35; cam.position.set(0, 0, baseZ - k * 7); cam.lookAt(0, 0, 0); }
      RQ.used = true; renderer.render(scene, cam);
    },
  };
}

// ============================================================ Despedida: los componentes escriben el crédito
// Se dibuja el texto en un lienzo 2D, se toman puntos de una rejilla dentro de las letras y en cada
// punto aterriza un componente (capacitor azul, diodo negro o terminal metálico) que llega volando,
// de izquierda a derecha, como si escribiera. El puntero los aparta.
function creditScene() {
  const canvas = $('#end-gl'), sec = $('#final');
  if (!canvas) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  const RQ = regRenderer(renderer, 1.5);
  renderer.setClearColor(0xffffff, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.environment = envMap(renderer);
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(-4, 6, 10); scene.add(key);
  const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 200);
  const K = 0.01; // unidades de escena por píxel del lienzo de texto
  const TYPES = [
    { m: new THREE.MeshPhysicalMaterial({ color: 0x0b0c10, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }), w: 0.5 },
    { m: new THREE.MeshPhysicalMaterial({ color: 0x1a1b21, roughness: 0.55, clearcoat: 0.3 }), w: 0.3 },
    { m: new THREE.MeshStandardMaterial({ color: 0x34363e, metalness: 1, roughness: 0.32 }), w: 0.2 },
  ];
  let meshes = [], parts = [], built = false, ready = true, t0 = null, half = [1, 1], solid = null, doneDrawn = false;
  // con el nombre ya sólido, el puntero abre un hueco y ahí el nombre se desarma en piezas
  let hs = 0, HR = 1.4, wasActive = false;
  const HU = { uM: { value: new THREE.Vector2(99, 99) }, uR: { value: 1.4 }, uH: { value: 0 } };
  const O = new THREE.Object3D(), mouse = new THREE.Vector2(9, 9), hit = new THREE.Vector3(), ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  function build() {
    meshes.forEach((m) => { scene.remove(m); m.geometry.dispose(); });
    if (solid) { scene.remove(solid); solid.geometry.dispose(); solid.material.map.dispose(); solid.material.dispose(); }
    meshes = []; parts = []; seed = 11;
    const lines = mobile() ? ['Trabajo', 'realizado', 'por Leonardo', 'Sánchez', 'Montoya'] : ['Trabajo realizado', 'por Leonardo', 'Sánchez Montoya'];
    const FS = mobile() ? 170 : 150, LH = FS * 0.92, STEP = mobile() ? 11 : 8;
    const c = document.createElement('canvas'), x = c.getContext('2d');
    x.font = `900 ${FS}px Archivo, sans-serif`;
    const W = Math.ceil(Math.max(...lines.map((l) => x.measureText(l.toUpperCase()).width))) + 20, H = Math.ceil(LH * lines.length + FS * 0.2);
    c.width = W; c.height = H;
    x.font = `900 ${FS}px Archivo, sans-serif`; x.textBaseline = 'top'; x.fillStyle = '#000';
    lines.forEach((l, i) => x.fillText(l.toUpperCase(), 10, i * LH));
    const data = x.getImageData(0, 0, W, H).data;
    const pts = [[], [], []];
    for (let py = STEP / 2; py < H; py += STEP) for (let px = STEP / 2; px < W; px += STEP) {
      if (data[(Math.floor(py) * W + Math.floor(px)) * 4 + 3] < 128) continue;
      const u = rnd(), ti = u < TYPES[0].w ? 0 : u < TYPES[0].w + TYPES[1].w ? 1 : 2;
      pts[ti].push([(px - W / 2) * K, -(py - H / 2) * K, px / W, Math.floor(py / LH)]);
    }
    half = [W / 2 * K, H / 2 * K];
    const c2 = document.createElement('canvas'), x2 = c2.getContext('2d'), SC = 2;
    c2.width = W * SC; c2.height = H * SC; x2.scale(SC, SC);
    x2.font = `900 ${FS}px Archivo, sans-serif`; x2.textBaseline = 'top'; x2.fillStyle = '#0b0c10';
    lines.forEach((l, i) => x2.fillText(l.toUpperCase(), 10, i * LH));
    const tex = new THREE.CanvasTexture(c2); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    solid = new THREE.Mesh(new THREE.PlaneGeometry(W * K, H * K), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    HR = FS * K * 1.35; HU.uR.value = HR;
    solid.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, HU);
      sh.vertexShader = 'varying vec2 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWP = position.xy;');
      sh.fragmentShader = 'varying vec2 vWP;\nuniform vec2 uM;\nuniform float uR;\nuniform float uH;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>',
        '#include <alphamap_fragment>\n  diffuseColor.a *= 1.0 - uH * (1.0 - smoothstep(uR * 0.45, uR * 0.8, distance(vWP, uM)));');
    };
    scene.add(solid);
    const s = STEP * K;
    const geo = new THREE.CylinderGeometry(s * 0.34, s * 0.34, s * 0.86, 10); geo.rotateZ(Math.PI / 2);
    pts.forEach((list, ti) => {
      const mesh = new THREE.InstancedMesh(geo, TYPES[ti].m, list.length);
      mesh.frustumCulled = false; scene.add(mesh); meshes.push(mesh);
      list.forEach((p, i) => {
        const a = rnd() * Math.PI * 2, rr = 4 + rnd() * 12;
        parts.push({
          mesh, i, tx: p[0], ty: p[1],
          fx: p[0] + Math.cos(a) * rr, fy: p[1] + Math.sin(a) * rr * 0.7, fz: -6 + rnd() * 22,
          rx: (rnd() - 0.5) * 30, ry: (rnd() - 0.5) * 30, rz: (rnd() - 0.5) * 30,
          cx: (rnd() - 0.5) * 6, cy: (rnd() - 0.5) * 5, sd: rnd() * 0.45, dur: 0.5 + rnd() * 0.5,
          delay: rnd() * 0.7, ph: rnd() * 6.28, ox: 0, oy: 0, oz: 0,
          jz: (rnd() - 0.5) * 0.25, jy: (rnd() - 0.5) * 0.3, dz: (rnd() - 0.5) * s * 0.8,
        });
      });
    });
    built = true;
    resize();
    if (renderer.compileAsync) { ready = false; renderer.compileAsync(scene, cam).then(() => (ready = true), () => (ready = true)); }
  }
  function resize() {
    const w = sec.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / Math.max(1, h);
    const vf = cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
    const d = Math.max((half[0] * 1.02) / Math.tan(hf), (half[1] * 1.15) / Math.tan(vf));
    cam.position.set(0, 0, d); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  }
  let lastMobile = mobile();
  onResize(() => { if (mobile() !== lastMobile) { lastMobile = mobile(); build(); } else resize(); });
  sec.addEventListener('pointermove', (e) => { const b = canvas.getBoundingClientRect(); mouse.set((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); });
  sec.addEventListener('pointerleave', () => mouse.set(9, 9));
  (document.fonts ? document.fonts.load('900 150px Archivo').catch(() => {}) : Promise.resolve()).then(build);

  return {
    render(t) {
      if (!built || !ready) return;
      const r = vbox('fin'), vh = innerHeight;
      if (r.top > vh || r.bottom < 0) { if (r.top > vh * 1.2) { t0 = null; doneDrawn = false; } return false; }
      if (t0 === null && r.top < vh * 0.55) t0 = t;
      const el = t0 === null ? -1 : t - t0;
      const sol = REDUCE || NOLENIS ? 1 : el < 0 ? 0 : smooth(clamp((el - 1.5) / 0.45));
      solid.material.opacity = sol;
      // terminado: las piezas ya se hundieron; solo se vuelve a dibujar si la cámara se mueve o el puntero desarma el nombre
      const done = sol >= 1 && (REDUCE || NOLENIS || el > 2.4);
      let mx = 99, my = 99;
      if (mouse.x < 5) { ray.setFromCamera(mouse, cam); if (ray.ray.intersectPlane(plane, hit)) { mx = hit.x; my = hit.y; } }
      const hoverOn = done && !REDUCE && Math.abs(mx) < half[0] + HR * 0.5 && Math.abs(my) < half[1] + HR * 0.5;
      if (hoverOn) {
        if (hs < 0.01) HU.uM.value.set(mx, my);
        HU.uM.value.x += (mx - HU.uM.value.x) * 0.3; HU.uM.value.y += (my - HU.uM.value.y) * 0.3;
      }
      hs += ((hoverOn ? 1 : 0) - hs) * 0.12;
      if (hs < 0.003) hs = 0;
      const active = done && (hs > 0 || parts.some((p) => p.oz > 0.01));
      HU.uH.value = done ? hs : 0;
      const tx0 = mouse.x < 5 ? mouse.x * 1.2 : 0, ty0 = mouse.x < 5 ? mouse.y * 0.8 : 0;
      const still = Math.abs(tx0 - cam.position.x) < 1e-3 && Math.abs(ty0 - cam.position.y) < 1e-3;
      if (done && doneDrawn && still && !active && !wasActive) return;
      wasActive = active;
      meshes.forEach((mm) => (mm.visible = !done || active));
      const hmx = HU.uM.value.x, hmy = HU.uM.value.y;
      if (done && active) for (const p of parts) {
        // cerca del puntero las piezas se sueltan del nombre: salen hacia afuera y hacia la cámara, girando
        const dx = p.tx - hmx, dy = p.ty - hmy, dd = Math.hypot(dx, dy);
        const show = hs * (1 - smooth(clamp((dd - HR * 0.45) / (HR * 0.35))));
        const k = hs * smooth(clamp(1 - dd / (HR * 0.8)));
        const nx = dd > 1e-4 ? dx / dd : 0, ny = dd > 1e-4 ? dy / dd : 0;
        p.ox += ((nx * 0.9 + p.cx * 0.1) * k + 0.06 * Math.sin(t * 2 + p.ph) * k - p.ox) * 0.15;
        p.oy += ((ny * 0.9 + p.cy * 0.1) * k + 0.06 * Math.cos(t * 1.7 + p.ph) * k - p.oy) * 0.15;
        p.oz += (k * (1.2 + p.sd * 5) - p.oz) * 0.15;
        O.position.set(p.tx + p.ox, p.ty + p.oy, p.dz + p.oz);
        O.rotation.set(p.oz * 1.4 + p.rx * 0.04 * p.oz, p.jy + p.ry * 0.04 * p.oz, p.jz + p.rz * 0.03 * p.oz);
        O.scale.setScalar(p.oz > 0.01 ? 1 : Math.max(0.0001, show));
        O.updateMatrix();
        p.mesh.setMatrixAt(p.i, O.matrix);
      }
      if (!done) for (const p of parts) {
        const u = REDUCE || NOLENIS ? 1 : el < 0 ? 0 : ease(clamp((el - p.delay) / p.dur));
        // el puntero aparta los componentes y los acerca a la cámara
        const dx = p.tx - mx, dy = p.ty - my, dd = Math.hypot(dx, dy), push = u >= 1 && sol < 0.01 ? Math.max(0, 1 - dd / 0.9) : 0;
        const k = push * push;
        p.ox += ((dd > 1e-4 ? dx / dd : 0) * k * 0.35 - p.ox) * 0.18;
        p.oy += ((dd > 1e-4 ? dy / dd : 0) * k * 0.35 - p.oy) * 0.18;
        p.oz += (k * 0.9 - p.oz) * 0.18;
        const arc = Math.sin(Math.PI * u);
        O.position.set(lerp(p.fx, p.tx, u) + arc * p.cx + p.ox, lerp(p.fy, p.ty, u) + arc * p.cy + p.oy, lerp(p.fz, p.dz, u) + p.oz + 0.015 * Math.sin(t * 1.6 + p.tx * 2 + p.ph * 0.2) * u);
        const sp = 1 - u;
        O.rotation.set(p.rx * sp + p.oz * 1.4, p.ry * sp + p.jy * u + 0.06 * Math.sin(t * 0.9 + p.ph) * u, p.rz * sp + p.jz * u);
        const gone = smooth(clamp((sol * 1.6 - p.sd)));        // al volverse sólido, las piezas se hunden en el nombre
        O.scale.setScalar(el < 0 && !(REDUCE || NOLENIS) ? 0.0001 : Math.max(0.0001, 1 - gone));
        O.updateMatrix();
        p.mesh.setMatrixAt(p.i, O.matrix);
      }
      if (!done || active) meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
      doneDrawn = done;
      const tx = mouse.x < 5 ? mouse.x : 0, ty = mouse.x < 5 ? mouse.y : 0;
      cam.position.x += (tx * 1.2 - cam.position.x) * 0.05; cam.position.y += (ty * 0.8 - cam.position.y) * 0.05;
      cam.lookAt(0, 0, 0);
      RQ.used = true; renderer.render(scene, cam);
      return true;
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
    ST.create({ trigger: h, start: 'top 88%', once: true, onEnter: () => { G.set(chs, { willChange: 'transform' }); G.to(chs, { yPercent: 0, rotateX: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.022, onComplete: () => G.set(chs, { willChange: 'auto' }) }); } });
  });
  // el título de la portada se ensancha cerca del puntero
  if (tch.length && !REDUCE && matchMedia('(hover: hover)').matches) {
    let raf = 0, px = -1e4, py = -1e4, cen = null, tw0 = 1;
    const cache = () => {
      const tr0 = title.getBoundingClientRect();
      tw0 = tr0.width || 1;
      cen = tch.map((c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2 - tr0.left, r.top + r.height / 2 - tr0.top]; });
    };
    addEventListener('resize', () => (cen = null));
    if (HAS_GSAP) ST.addEventListener('refresh', () => (cen = null));
    const apply = () => {
      raf = 0;
      if (!cen || performance.now() < 3500) cache();   // durante la entrada las letras aún se mueven
      const tr0 = title.getBoundingClientRect(), k = tr0.width / tw0;   // una sola lectura; el marco puede estar escalado
      tch.forEach((c, i) => {
        const d = Math.hypot(tr0.left + cen[i][0] * k - px, tr0.top + cen[i][1] * k - py);
        const f = smooth(clamp(1 - d / 260));
        setS(c, 'fontVariationSettings', `"wdth" ${(100 + 25 * f).toFixed(1)}, "wght" ${(650 + 250 * f).toFixed(0)}`);
      });
    };
    $('#inicio').addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(apply); });
    $('#inicio').addEventListener('pointerleave', () => { px = py = -1e4; if (!raf) raf = requestAnimationFrame(apply); });
  }
  // frases que se llenan palabra por palabra con el scroll
  [['#statement', '#intro', 'top -55%', 'top -175%']].forEach(([sel, trig, start, end]) => {
    const el = $(sel); if (!el) return;
    const ws = splitWords(el);
    if (!HAS_GSAP || REDUCE) { ws.forEach((w) => (w.style.opacity = 1)); return; }
    G.to(ws, { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: trig, start, end, scrub: true } });
  });
  return tch;
}

// ============================================================ Declaración: alterna → continua
function scramble(el, to, dur = 0.7) {
  if (REDUCE) { el.textContent = to; return; }
  if (el._t) { if (HAS_GSAP) G.ticker.remove(el._t); else clearInterval(el._t); el._t = null; }
  const from = el.textContent, pool = '0123456789.,V~', n = Math.max(from.length, to.length), t0 = performance.now();
  let lastW = 0;
  const stop = () => { if (HAS_GSAP) G.ticker.remove(step); else clearInterval(el._t); el._t = null; };
  const step = () => {
    const now = performance.now();
    if (HAS_GSAP && now - lastW < 32) return;
    lastW = now;
    const k = clamp((now - t0) / (dur * 1000));
    let out = '';
    for (let i = 0; i < n; i++) {
      const ch = to[i] || '';
      if (i / n < k) out += ch;
      else out += ch === ' ' ? ' ' : pool[Math.floor(Math.random() * pool.length)];
    }
    el.textContent = out.trimEnd();
    if (k >= 1) { stop(); el.textContent = to; }
  };
  if (HAS_GSAP) { el._t = step; G.ticker.add(step); } else el._t = setInterval(step, 32);
}
function glyph(loops) {
  const sec = $('#intro'), wave = $('#g-wave'), ring = $('#g-ring'), dash = $('#g-dash'), lab = $('#g-lab');
  const rk = $('#rd-k'), rv = $('#rd-v'), rs = $('#rd-s');
  if (!sec || !wave) return;
  let side = 0, lastLab = -1;
  const LABS = ['Corriente alterna', 'Rectificada, 120 Hz', 'Filtrada, con rizo', 'Corriente continua'];
  const gbuf = new Array(141);
  loops.push({ key: 'intro', fn: (t) => {
    const r = vbox('intro'), vh = innerHeight;
    const p = clamp((-r.top - vh) / Math.max(1, r.h - 2 * vh));
    const q = clamp((p - 0.1) / 0.78), ph = q * 3, i0 = Math.min(2, Math.floor(ph)), f = smooth(clamp(ph - i0)), qs = smooth(q);
    const x0 = lerp(92, 70, qs), x1 = lerp(308, 330, qs);
    for (let i = 0; i <= 140; i++) {
      const u = i / 140, sn = Math.sin(2 * Math.PI * (u * 1.5 - t * 0.45)), ab = Math.abs(sn);
      // 0 alterna, 1 rectificada (|sen|, el doble de pulsos), 2 filtrada (casi plana, con rizo), 3 continua
      const ya = i0 === 0 ? 200 - 72 * sn : i0 === 1 ? 242 - 72 * ab : 242 - 72 * (0.86 + 0.14 * ab);
      const yb = i0 === 0 ? 242 - 72 * ab : i0 === 1 ? 242 - 72 * (0.86 + 0.14 * ab) : 170;
      gbuf[i] = (i ? 'L' : 'M') + lerp(x0, x1, u).toFixed(1) + ' ' + lerp(ya, yb, f).toFixed(1);
    }
    wave.setAttribute('d', gbuf.join(''));
    setS(ring, 'strokeDashoffset', (1068.1 * qs).toFixed(1));
    setS(ring, 'opacity', (1 - 0.4 * qs).toFixed(3));
    const dq = smooth(clamp((q - 0.78) / 0.22));
    setS(dash, 'opacity', dq.toFixed(3));
    setS(dash, 'transform', `translateY(${lerp(40, 0, dq).toFixed(1)}px)`);
    const li = Math.min(3, Math.round(ph));
    if (li !== lastLab) { lastLab = li; lab.textContent = LABS[li]; ring.classList.toggle('dc', li === 3); }
    const s = q > 0.9 ? 1 : 0;
    if (s !== side) {
      side = s;
      rk.textContent = s ? 'Sale' : 'Entra';
      rs.textContent = s ? 'continua y fija' : 'alterna, 60 Hz';
      scramble(rv, s ? '1.25 a 15 V' : '120 V');
    }
  } });
}

// ============================================================ Importancia: osciloscopio y efectos (gráficos propios)
const ICYC = 14;
const IEV = [{ a: 2.5, b: 6.2, s: 'La red baja' }, { a: 8.6, b: 12.2, s: 'La carga pide más corriente' }];
const iedge = (c, a, b) => smooth(clamp((c - a) / 0.6)) * (1 - smooth(clamp((c - b) / 0.6)));
function iev(tau) { const c = frac(tau / ICYC) * ICYC; return [iedge(c, IEV[0].a, IEV[0].b), iedge(c, IEV[1].a, IEV[1].b), c]; }
function unregV(tau) {
  const [e1, e2] = iev(tau);
  return 19.65 * lerp(1, 0.9, e1) - 1.4 * e2 - 0.45 * (1 + 1.6 * e2) * (frac(tau * 3.2) - 0.5);
}
// Un campo de columnas: la altura es el voltaje. Sin regular sube, baja y tiembla (naranja);
// el LM317 baja al centro y, al aterrizar, el orden se expande en onda: todas quedan en 10 V (azul).
function impScene() {
  const canvas = $('#imp-gl'), stick = $('#imp-stick'), pin = $('#imp-pin');
  if (!canvas || document.documentElement.classList.contains('no-gl')) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  const RQ = regRenderer(renderer, 1.6);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f1fa);
  scene.fog = new THREE.Fog(0xf0f1fa, 26, 52);
  scene.environment = envMap(renderer);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-6, 14, 8); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 40 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.7); rim.position.set(8, 4, -10); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dcf0, 0.6));
  const glow = new THREE.PointLight(0x4d63ff, 0, 14, 1.6); scene.add(glow);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // columnas
  const NX = mobile() ? 11 : 19, NZ = mobile() ? 11 : 9, GAP = mobile() ? 0.78 : 0.8;
  const geo = new THREE.CylinderGeometry(0.17, 0.17, 1, 24); geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.5 });
  const N = NX * NZ, bars = new THREE.InstancedMesh(geo, mat, N);
  bars.castShadow = true; bars.receiveShadow = true; scene.add(bars);
  bars.setColorAt(0, new THREE.Color());
  const MA = bars.instanceMatrix.array, CA = bars.instanceColor.array;
  const cells = [];
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
    const x = (ix - (NX - 1) / 2) * GAP, z = (iz - (NZ - 1) / 2) * GAP;
    cells.push({ x, z, d: Math.hypot(x, z), ph: Math.sin(ix * 12.9898 + iz * 78.233) * 43758.5453 % 1 });
  }
  const maxD = Math.max(...cells.map((c) => c.d));
  // matriz base de cada columna: identidad con su posición; por frame solo cambia la escala Y (índice 5)
  cells.forEach((c, i) => { const o = i * 16; MA.fill(0, o, o + 16); MA[o] = 1; MA[o + 5] = 1; MA[o + 10] = 1; MA[o + 12] = c.x; MA[o + 14] = c.z; MA[o + 15] = 1; });
  const WHITE = new THREE.Color(0xffffff), HOT = new THREE.Color(0xff5a1f), COOL = new THREE.Color(0x1a2ffb), C = new THREE.Color();
  const hv = (v) => 0.5 + (v - 9) * 0.19; // altura de la columna según el voltaje

  // el regulador
  const M = materials();
  const rg = makeRegulator(M);
  const reg = new THREE.Group(); reg.add(rg.g); rg.g.position.set(0, 1.2, 0.5); scene.add(reg);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x1a2ffb, transparent: true, opacity: 0, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; scene.add(ring);

  function resize() {
    const r = stick.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix();
  }
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stick); else addEventListener('resize', resize);
  let mx = 0, tx = 0;
  addEventListener('pointermove', (e) => { tx = e.clientX / innerWidth - 0.5; }, { passive: true });

  const els = { u: $('#imp-u'), ev: $('#imp-ev'), ru: $('#imp-ru'), rr: $('#imp-rr'), rrb: $('#imp-rr b'), fx: $('#imp-fx'), end: $('#imp-end'), flash: $('#imp-flash') };
  // textos: la frase de arriba entra letra por letra; la final se arma con el scroll
  const leadCh = splitChars($('#imp-lead')), endCh = splitChars(els.end);
  if (HAS_GSAP && !REDUCE) {
    G.set(leadCh, { opacity: 0, yPercent: 60 });
    ST.create({ trigger: pin, start: 'top 55%', once: true, onEnter: () => G.to(leadCh, { opacity: 1, yPercent: 0, duration: 0.8, ease: 'expo.out', stagger: 0.012 }) });
  }
  let acc = 0, hitT = -1, lastPh3 = -1, ready = !renderer.compileAsync;
  if (!ready) renderer.compileAsync(scene, cam).then(() => (ready = true), () => (ready = true));
  return {
    progress() { const r = vbox('imp'); return clamp((-r.top - innerHeight) / Math.max(1, r.h - 2.7 * innerHeight)); },
    visible() { const r = vbox('imp'); return r.bottom > 0 && r.top < innerHeight; },
    render(t, dt, p) {
      if (!ready) return;
      const rise = ease(clamp(p / 0.12 + 0.35));                 // las columnas crecen al entrar
      const land = clamp((p - 0.3) / 0.22);                      // el regulador baja
      const L = ease(land);
      const front = clamp((p - 0.5) / 0.26) * (maxD + 2.5);      // frente de la onda de orden
      // columnas
      for (let i = 0; i < N; i++) {
        const c = cells[i];
        const tau = t * 0.9 - c.x * 0.45 + c.z * 0.12;
        const vu = unregV(tau) + 1.5 * Math.sin(2 * Math.PI * (t * 1.1 - c.x * 0.09 - c.z * 0.05)) + 0.6 * Math.sin(t * 5.3 + c.ph * 40) + 3 * Math.pow(Math.max(0, Math.sin(t * 2.7 + c.ph * 90)), 24);
        const w = smooth(clamp((front - c.d) / 1.4));
        const kick = front > 0 ? Math.exp(-Math.pow((front - c.d) / 0.7, 2)) * (1 - clamp(p - 0.76) * 4) : 0;
        const hole = smooth(clamp((c.d - 1.3) / 0.8));
        const shrink = lerp(1, hole, L);
        const h = Math.max(0.02, (hv(lerp(vu, 10, w)) + kick * 0.7) * rise * shrink);
        MA[i * 16 + 5] = h;
        C.copy(HOT).lerp(COOL, w).multiplyScalar(lerp(0.62 + 0.38 * Math.max(0, Math.sin(t * 9 + c.ph * 30)), 1, w)).lerp(WHITE, kick * 0.75);
        CA[i * 3] = C.r; CA[i * 3 + 1] = C.g; CA[i * 3 + 2] = C.b;
      }
      bars.instanceMatrix.needsUpdate = true; bars.instanceColor.needsUpdate = true;
      // regulador: baja girando y se asienta en el centro
      reg.visible = land > 0.001;
      reg.position.set(0, 1.6 * Math.sin(Math.PI * L) * (1 - L) + lerp(0.6, 0, L), lerp(-7, 0, L));
      reg.rotation.y = lerp(2.6, -0.42, L) + 0.12 * Math.sin(t * 0.5) * L;
      reg.scale.setScalar(1.15 * ease(clamp(land * 2.2)));
      rg.heatMat.emissiveIntensity = 0;
      if (land >= 1 && hitT < 0) hitT = t;
      if (land < 0.9) hitT = -1;
      const hit = hitT < 0 || REDUCE ? 0 : Math.exp(-(t - hitT) * 4);
      glow.position.set(0, 1.8, 1.6); glow.intensity = 14 * smooth(clamp((p - 0.5) / 0.1)) + 60 * hit;
      const fo = (0.55 * hit).toFixed(3);
      setS(els.flash, 'opacity', fo); setS(els.flash, 'visibility', hit > 0.002 ? 'visible' : 'hidden');
      if (stick._reg !== (land >= 1)) { stick._reg = land >= 1; stick.classList.toggle('reg', stick._reg); }
      const rp = clamp((p - 0.5) / 0.26);
      ring.scale.setScalar(0.5 + front); ringMat.opacity = rp > 0 && rp < 1 ? 0.8 * (1 - rp) : 0;
      // cámara
      mx += (tx - mx) * 0.04;
      const mob = mobile(), orb = lerp(-0.35, 0.3, p) + mx * 0.25;
      const R = mob ? 22 : 18, Y = lerp(mob ? 13 : 9, mob ? 11 : 6.8, p);
      cam.position.set(Math.sin(orb) * R + Math.sin(t * 61) * 0.35 * hit, Y + Math.sin(t * 47) * 0.3 * hit, Math.cos(orb) * R);
      cam.lookAt(0, mob ? 0.2 : 0.8, 0);
      RQ.used = true; renderer.render(scene, cam);

      // texto, por fases
      const ph2 = smooth(clamp((p - 0.52) / 0.12)), ph3 = smooth(clamp((p - 0.8) / 0.1));
      setS(els.ru, 'opacity', (1 - ph2).toFixed(3)); setS(els.ru, 'transform', `translateY(${(-24 * ph2).toFixed(1)}px)`);
      setS(els.rr, 'opacity', (ph2 * (1 - ph3)).toFixed(3)); setS(els.rr, 'transform', `translateY(${(24 * (1 - ph2) - 24 * ph3).toFixed(1)}px)`);
      setS(els.fx, 'opacity', (1 - ph2).toFixed(3));
      setS(els.rrb, 'transform', `scale(${(1 + 0.18 * hit).toFixed(3)})`);
      if (Math.abs(ph3 - lastPh3) > 0.002) {
        lastPh3 = ph3;
        els.end.style.opacity = ph3 > 0 ? 1 : 0;
        const n = endCh.length;
        endCh.forEach((ch, i) => {
          const q = ease(clamp(ph3 * 1.8 - (i / n) * 0.8));
          ch.style.opacity = q.toFixed(3);
          ch.style.transform = `translateY(${(70 * (1 - q)).toFixed(1)}%) rotateX(${(-80 * (1 - q)).toFixed(1)}deg)`;
        });
      }
      acc += dt;
      if (acc > 0.14 || REDUCE) {
        acc = 0;
        els.u.textContent = unregV(t * 0.9).toFixed(2) + ' V';
        const cc = iev(t * 0.9)[2], e = IEV.find((v) => cc > v.a + 0.3 && cc < v.b + 0.3);
        els.ev.textContent = e ? e.s : 'Rizo del filtro';
      }
    },
  };
}

// ============================================================ Transiciones entre zonas (cada una distinta)
function zoneFx() {
  if (!HAS_GSAP || REDUCE) return;
  // importancia: telón oscuro que sube con esquinas redondeadas
  // tarjetas: entran girando desde abajo
  // duelo: cada lado llega desde su borde, la O cae en medio
  // variable: la sección entra inclinada como una página que se asienta
  G.from('#var', { rotateX: 12, scale: 0.86, borderRadius: 56, transformPerspective: 1600, transformOrigin: '50% 0%', ease: 'none', scrollTrigger: { trigger: '#var-pin', start: 'top bottom', end: 'top top', scrub: true } });
  // cierre: sube y se asienta
  G.from('.end-foot > *', { y: 30, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: '.end-foot', start: 'top 98%' } });
}

// ============================================================ Partes 2D
const R2 = (v) => (v - 1.25) / (1.25 / 240 + 50e-6); // Ω, incluye I_ADJ · R2
function parts2d(loops) {
  const mark = $('#mark');
  const mbuf = new Array(41);
  if (mark) loops.push({ el: null, fn: (t) => {
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, x = 3 + u * 54, flat = smooth(clamp((u - 0.45) / 0.3));
      const y = 12 - (1 - flat) * 8 * Math.sin(2 * Math.PI * (u * 2.2 - t * 0.6));
      mbuf[i] = (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    mark.setAttribute('d', mbuf.join(''));
  } });
  const vEl = $('#bench-v'), knob = $('#bench-knob');
  if (vEl && knob) {
    const VALS = [3.3, 5, 9, 12, 15];
    let cur = 5, from = 5, to = 5, t0 = 0, idx = 1;
    loops.push({ key: 'apps', fn: (t) => {
      if (REDUCE) return;
      if (t - t0 > 2.6) { from = cur; idx = (idx + 1) % VALS.length; to = VALS[idx]; t0 = t; }
      cur = lerp(from, to, smooth(clamp((t - t0) / 1.1)));
      vEl.textContent = cur.toFixed(2);
      knob.setAttribute('transform', `translate(300 82) rotate(${(-135 + 270 * (cur - 1.25) / 13.75).toFixed(1)})`);
    } });
  }
}

// ============================================================ Batería o red, y la fuente variable
let duelK = 0;   // 1 cuando el duelo ya tapa Importancia
let cubeT = 0;   // giro del cubo entre la variable y Aplicaciones
function duelVar(loops) {
  const pinD = $('#duel-pin');
  if (pinD) {
    // Entrada: la pantalla se parte en dos. Franjas naranjas entran desde la izquierda y azules desde la
    // derecha, primero las del centro, como una cremallera que se cierra sobre Importancia; al cerrarse,
    // esas franjas son los dos lados del duelo. Después, el lado de la batería se vacía con el scroll
    // (y se cambia por una nueva) mientras el de la red se queda siempre igual.
    const duel = $('#duel'), fill = $('#bat-fill'), pct = $('#bat-pct'), nEl = $('#bat-n'), pile = $$('#duel .pile span'), dzL = $('#dz-l');
    const sl = [$$('#dz-l .dz-sl i'), $$('#dz-r .dz-sl i')], arc = $('#duel-arc'), ringG = $('#duel-ring'), txt = $$('.dz-txt'), badge = $('.dz-badge'), dzR = $('#dz-r');
    const bO = $('.dz-badge b'), bFace = $$('.dz-badge .trk, .dz-badge .arc, #duel-ring');
    const CYC = 4.2, NS = sl[0].length, ARC = 552.9;
    let lastN = -1, lastK = -1, lastP = -1, lastK2 = -1, bz = 0;
    // salida: los dos bloques se abren (uno sube y el otro baja) y el sello "O" viaja, gira y se encoge
    // hasta quedar exactamente sobre la perilla del bloque siguiente, que ya está debajo
    const BK = { dx: 0, dy: 0, s: 0.5, ok: false };
    measurers.push(() => { BK.ok = false; lastK2 = -1; });
    // se mide al empezar la salida, cuando las dos escenas ya están fijas arriba
    const bkMeasure = () => {
      const st = $('#var'), dl = $('#var-dial'), d = $('#duel');
      BK.ok = true;
      if (!st || !dl || !d) return;
      const sr = st.getBoundingClientRect(), dr = dl.getBoundingClientRect();
      BK.dx = dr.left - sr.left + dr.width / 2 - d.clientWidth / 2;
      BK.dy = dr.top - sr.top + dr.height / 2 - d.clientHeight / 2;
      BK.s = (dr.width * 148 / 300) / Math.max(1, badge.offsetWidth * 198 / 200);
    };
    const badgeTf = (k2) => {
      const e = ease(k2);
      setS(badge, 'opacity', (k2 >= 1 ? 0 : bz).toFixed(3));
      setS(badge, 'transform', `translate(-50%, -50%) translate(${(BK.dx * e).toFixed(1)}px, ${(BK.dy * e).toFixed(1)}px) scale(${(lerp(0.3, 1, bz) * lerp(1, BK.s, e)).toFixed(3)}) rotate(${((1 - bz) * -120 + e * 230).toFixed(1)}deg)`);
      const f = (1 - smooth(clamp(k2 * 1.6))).toFixed(3);
      setS(bO, 'opacity', f); bFace.forEach((el) => setS(el, 'opacity', f));
    };
    loops.push({ key: 'duel', fn: () => {
      const r = vbox('duel'), vh = innerHeight;
      const k = clamp(-r.top / (0.6 * vh)), p = clamp((-r.top - 0.6 * vh) / Math.max(1, r.h - 2.4 * vh));
      const k2 = clamp((-r.top - (r.h - 1.8 * vh)) / (0.8 * vh));
      duelK = k;
      if (k !== lastK) {
        lastK = k;
        setS(duel, 'visibility', k > 0 ? 'visible' : 'hidden');
        const closed = k >= 1;
        if (duel._c !== closed) { duel._c = closed; duel.classList.toggle('closed', closed); }
        if (!closed) sl.forEach((arr, side) => arr.forEach((el, i) => {
          const d = Math.abs(i - (NS - 1) / 2) / ((NS - 1) / 2) * 0.3 + (side ? 0.05 : 0);
          const e = ease(clamp((k - d) / 0.62));
          setS(el, 'transform', `translate3d(${((side ? 1 : -1) * (1 - e) * 101).toFixed(2)}%, 0, 0) skewX(${((side ? -1 : 1) * Math.sin(Math.PI * e) * 14).toFixed(2)}deg)`);
        }));
        const tx = smooth(clamp((k - 0.72) / 0.28));
        txt.forEach((el, j) => { setS(el, 'opacity', tx.toFixed(3)); setS(el, 'transform', `translate3d(0, ${((1 - tx) * (j ? -40 : 40)).toFixed(1)}px, 0)`); });
        bz = ease(clamp((k - 0.8) / 0.2));
        badgeTf(k2);
      }
      if (k2 !== lastK2) {
        lastK2 = k2;
        if (k2 <= 0) BK.ok = false; else if (!BK.ok) bkMeasure();
        const el = ease(clamp(k2 / 0.8)), er = ease(clamp((k2 - 0.12) / 0.8));
        setS(dzL, 'transform', k2 > 0 ? `translate3d(0, ${(-101 * el).toFixed(2)}%, 0) rotate(${(-3 * Math.sin(Math.PI * el)).toFixed(2)}deg)` : '');
        setS(dzR, 'transform', k2 > 0 ? `translate3d(0, ${(101 * er).toFixed(2)}%, 0) rotate(${(-3 * Math.sin(Math.PI * er)).toFixed(2)}deg)` : '');
        badgeTf(k2);
      }
      if (p === lastP) return;
      lastP = p;
      const x = p * 0.999, n = Math.floor(x * CYC), lv = 1 - frac(x * CYC);
      setS(fill, 'transform', `translate3d(0, ${((1 - lv) * 100).toFixed(2)}%, 0)`);
      const pc = String(Math.round(lv * 100));
      if (pct._t !== pc) { pct._t = pc; pct.textContent = pc; }
      if (n !== lastN) {
        if (lastN >= 0 && n > lastN) { dzL.classList.remove('swap'); void dzL.offsetWidth; dzL.classList.add('swap'); }
        lastN = n; nEl.textContent = n;
        pile.forEach((el, i) => el.classList.toggle('on', i < n));
      }
      setS(arc, 'strokeDashoffset', (ARC * (1 - p)).toFixed(1));
      setS(ringG, 'transform', `rotate(${(p * 300).toFixed(1)}deg)`);
    } });
  }

  const pinV = $('#var-pin'), dial = $('#var-dial');
  if (pinV && dial) {
    // Concepto: el dial de una radio. Una cinta negra con la escala de 1.25 V a 15 V corre por debajo de una
    // aguja naranja fija. Con el scroll la perilla gira y la cinta se detiene en voltajes de equipos reales;
    // en cada parada se enciende el equipo que se podría alimentar con ese voltaje.
    const cx = 150, cy = 150, R = 112, A0 = -135, A1 = 135, NT = 28;
    const pt = (a, rr) => [cx + rr * Math.sin(a * Math.PI / 180), cy - rr * Math.cos(a * Math.PI / 180)];
    const ticks = [];
    for (let i = 0; i <= NT; i++) { const a = lerp(A0, A1, i / NT), q = pt(a, R + 6), w = pt(a, R + (i % 7 === 0 ? 30 : 20)); ticks.push(svgEl('line', { class: 'tk', x1: q[0], y1: q[1], x2: w[0], y2: w[1] }, dial)); }
    const e0 = pt(A0, R + 44), e1 = pt(A1, R + 44);
    svgEl('text', { class: 'end', x: e0[0], y: e0[1] + 10 }, dial).textContent = '1.25 V';
    svgEl('text', { class: 'end', x: e1[0], y: e1[1] + 10 }, dial).textContent = '15 V';
    svgEl('circle', { class: 'kn', cx, cy, r: 74 }, dial);
    svgEl('circle', { class: 'kr', cx, cy, r: 60 }, dial);
    for (let i = 0; i < 36; i++) { const a = i * 10, q = pt(a, 66), w = pt(a, 72); svgEl('line', { class: 'gr', x1: q[0], y1: q[1], x2: w[0], y2: w[1] }, dial); }
    const nd = svgEl('circle', { class: 'nd', cx, cy: cy - 46, r: 7 }, dial);

    const STOPS = [
      { v: 1.25, n: 'Mínimo del LM317' }, { v: 3.3, n: 'Microcontrolador' }, { v: 5, n: 'USB y Arduino' },
      { v: 9, n: 'Pedal de guitarra' }, { v: 12, n: 'Ventilador de PC' }, { v: 15, n: 'Máximo del diseño' },
    ];
    const strip = $('#var-strip'), vEl = $('#var-v'), devEl = $('#var-dev'), r2El = $('#var-r2'), knob = $('.var-knob'), hint = $('.var-hint');
    const PX = () => (mobile() ? 64 : 150);     // píxeles por voltio en la cinta
    const marks = [];
    const buildStrip = () => {
      strip.textContent = ''; marks.length = 0;
      const k = PX();
      for (let v = 1.25; v <= 15.001; v += 0.25) {
        const big = Math.abs(v - Math.round(v)) < 0.01, x = (v - 1.25) * k;
        const t = document.createElement('i'); t.className = 'vt' + (big ? ' big' : ''); t.style.left = x + 'px'; strip.appendChild(t);
        if (big) { const n = document.createElement('b'); n.className = 'vn'; n.style.left = x + 'px'; n.textContent = Math.round(v); strip.appendChild(n); }
      }
      STOPS.forEach((st) => { const d = document.createElement('span'); d.className = 'dv'; d.style.left = (st.v - 1.25) * k + 'px'; d.textContent = st.n; strip.appendChild(d); marks.push(d); });
    };
    buildStrip();
    let lastMob = mobile();
    onResize(() => { if (mobile() !== lastMob) { lastMob = mobile(); buildStrip(); } });

    let man = null, manP = 0, cur = 1.25, lastTk = -1, lastDev = -2;
    const uOf = (v) => (v - 1.25) / 13.75;
    function fromPointer(e) {
      const b = dial.getBoundingClientRect();
      let a = Math.atan2(e.clientX - (b.left + b.width / 2), -(e.clientY - (b.top + b.height / 2))) * 180 / Math.PI;
      a = clamp(a, A0, A1);
      man = 1.25 + 13.75 * (a - A0) / (A1 - A0);
    }
    let drag = false;
    dial.addEventListener('pointerdown', (e) => { drag = true; dial.setPointerCapture(e.pointerId); fromPointer(e); manP = progress(); });
    dial.addEventListener('pointermove', (e) => { if (drag) fromPointer(e); });
    dial.addEventListener('pointerup', () => { drag = false; });
    dial.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 0.25 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -0.25 : 0;
      if (d) { e.preventDefault(); man = clamp((man ?? cur) + d, 1.25, 15); manP = progress(); }
    });
    const progress = () => { const r = vbox('vr'); return clamp((-r.top - 0.8 * innerHeight) / Math.max(1, r.h - 2.6 * innerHeight)); };
    // recorrido con paradas: entre parada y parada la perilla gira y luego se queda quieta un rato
    const NS = STOPS.length - 1;
    const scrollV = (p) => {
      const x = clamp(p) * NS, i = Math.min(NS - 1, Math.floor(x)), f = x - i;
      return lerp(STOPS[i].v, STOPS[i + 1].v, ease(clamp(f / 0.6)));
    };
    loops.push({ key: 'vr', fn: (t, dt) => {
      const p = progress();
      if (man !== null && !drag && Math.abs(p - manP) > 0.03) man = null;   // al volver a hacer scroll manda el scroll
      const target = man !== null ? man : scrollV(p);
      cur += (target - cur) * (REDUCE || NOLENIS ? 1 : 1 - Math.exp(-dt * 10));
      const u = uOf(cur), a = lerp(A0, A1, u);
      setA(nd, 'transform', `rotate(${a.toFixed(2)} ${cx} ${cy})`);
      const nt = Math.round(u * NT);
      if (nt !== lastTk) { lastTk = nt; ticks.forEach((el, i) => el.classList.toggle('on', i <= nt)); }
      setS(strip, 'transform', `translate3d(${(-(cur - 1.25) * PX() - Math.pow(cubeT, 2) * innerWidth * 2.2).toFixed(1)}px, 0, 0)`);
      const cs = cur.toFixed(2);
      if (vEl._t !== cs) {
        vEl._t = cs; vEl.textContent = cs;
        r2El.textContent = (R2(cur) >= 1000 ? (R2(cur) / 1000).toFixed(2) + ' kΩ' : Math.round(R2(cur)) + ' Ω');
        dial.setAttribute('aria-valuenow', cs);
      }
      const di = STOPS.findIndex((st) => Math.abs(st.v - cur) < 0.12);
      if (di !== lastDev) {
        lastDev = di;
        marks.forEach((m, i) => m.classList.toggle('on', i === di));
        devEl.textContent = di >= 0 ? STOPS[di].n : '\u00a0';
        devEl.classList.toggle('on', di >= 0);
      }
      // la perilla aparece cuando el sello "O" termina de llegar; el aviso se va al empezar a girar
      const rv = vbox('vr'), kv = clamp(-rv.top / (0.8 * innerHeight));
      setS(knob, 'opacity', smooth(clamp((kv - 0.88) / 0.12)).toFixed(3));
      setS(hint, 'opacity', man !== null || p > 0.06 ? '0' : '1');
    } });
  }
}

// ============================================================ Orquestación
const loops = [];
parts2d(loops);
glyph(loops);
duelVar(loops);

const gl = mainScene();
const hero = gl ? heroScene() : null;
let impS = null, endS = null;
if (gl) {
  const mkImp = () => { if (!impS) impS = impScene(); };
  const mkEnd = () => { if (!endS) endS = creditScene(); };
  const near = (sel, f) => {
    const el = $(sel);
    if (!el || !('IntersectionObserver' in window)) return f();
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); f(); } }, { rootMargin: '150% 0px' });
    io.observe(el);
  };
  near('#importancia', mkImp); near('#final', mkEnd);
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 2500 }) : (f) => setTimeout(f, 600);
  // se crean cuando el navegador está libre y la persona no está haciendo scroll (medio segundo quieto),
  // para que el frame que cuesta crearlas no caiga en medio de un movimiento
  let lastScroll = 0;
  addEventListener('scroll', () => (lastScroll = performance.now()), { passive: true });
  const whenQuiet = (f) => idle(() => (performance.now() - lastScroll > 500 ? f() : setTimeout(() => whenQuiet(f), 300)));
  whenQuiet(() => { mkImp(); window.__impReady = true; whenQuiet(() => { mkEnd(); window.__endReady = true; }); });
}

const theory = $('#teoria'), scene = $('#scene'), heroEl = $('#inicio'), intro = $('#intro'), glEl = $('#gl');

// ============================================================ Portada → declaración
// La portada queda fija encima de la declaración. Con el scroll, el marco oscuro se cierra en un círculo
// que cae justo sobre el anillo del símbolo de alterna, la cámara se mete entre los componentes, el título
// se va de lado y, al final, el disco oscuro se apaga y deja ver el anillo con la onda.
const heroFrame = $('#hero-frame'), heroFoot = $('.hero-foot'), heroLines = $$('#title .ln'), heroBits = $$('.frame-spec, .cue');
const stCopy = $('.st-copy'), glyphEl = $('#glyph');
const HT = { cx: 0, cy: 0, r: 100, R: 3000 };
let lastHP = -1, introTL = null;
function heroMeasure() {
  if (!heroFrame || !glyphEl) return;
  const fr = heroFrame.getBoundingClientRect(), st = $('.st-stick').getBoundingClientRect(), g = glyphEl.getBoundingClientRect();
  const k = Math.min(g.width / 400, g.height / 420), ox = (g.width - 400 * k) / 2, oy = (g.height - 420 * k) / 2;
  // centro del anillo con la franja de la declaración arriba (es sticky en top 0 durante la transición)
  HT.cx = g.left - st.left + ox + 200 * k - fr.left;
  HT.cy = g.top - st.top + oy + 200 * k - fr.top;
  HT.r = 170 * k;
  HT.R = Math.hypot(Math.max(HT.cx, fr.width - HT.cx), Math.max(HT.cy, fr.height - HT.cy)) + 4;
  lastHP = -1;
}
measurers.push(heroMeasure);
const flyBox = document.createElement('div');
flyBox.className = 'dash-fly'; flyBox.setAttribute('aria-hidden', 'true');
// cada trazo lleva tres fantasmas detrás (estela) y gira sobre sí mismo mientras vuela
const FLY = [0, 1, 2, 3, 4].map(() => [0, 1, 2, 3].map((j) => { const e = flyBox.appendChild(document.createElement('i')); if (j) e.className = 'gh'; return e; }));
document.body.appendChild(flyBox);
const gDash = $('#g-dash'), gWave = $('#g-wave'), chainLis = $$('#chain li'), stBig = $('#statement'), stRead = $('.st-read');
const DF = { ok: false, d: [], c: [] };
let lastFly = -1;
function flyMeasure() {
  if (!glyphEl || !chainLis.length) return;
  const st = $('.st-stick').getBoundingClientRect(), g = glyphEl.getBoundingClientRect();
  const k = Math.min(g.width / 400, g.height / 420), gx = g.left - st.left + (g.width - 400 * k) / 2, gy = g.top - st.top + (g.height - 420 * k) / 2;
  // trazos de la línea punteada: M70 245H330 con dasharray 36 22 (el último mide 28)
  DF.d = FLY.map((_, i) => { const x = 70 + i * 58; return [gx + x * k, gy + 236 * k, Math.min(36, 330 - x) * k, 18 * k]; });
  DF.c = chainLis.map((li) => [li.offsetLeft, li.offsetTop, li.offsetWidth, li.offsetHeight]);
  DF.ok = true; lastFly = -1;
}
measurers.push(flyMeasure);
function dashFly(mv, ir, tr, vh) {
  if (!DF.ok) return;
  const key = mv <= 0 ? 0 : mv >= 1 ? 1 : mv;
  if (key === lastFly) return;
  lastFly = key;
  const on = mv > 0 && mv < 1;
  setS(flyBox, 'visibility', on ? 'visible' : 'hidden');
  setS(gDash, 'visibility', mv > 0 ? 'hidden' : 'visible');
  // la línea continua se estira como una descarga y se apaga; el texto se va hacia arriba
  const kw = smooth(clamp(mv / 0.3));
  setS(gWave, 'transform', mv > 0 ? `scaleX(${(1 + kw * 1.6).toFixed(3)}) scaleY(${(1 - kw * 0.8).toFixed(3)})` : '');
  setS(gWave, 'opacity', (1 - kw).toFixed(3));
  const ko = smooth(clamp(mv / 0.55));
  [stBig, stRead].forEach((el, j) => {
    setS(el, 'opacity', (1 - ko).toFixed(3));
    setS(el, 'transform', mv > 0 ? `translateY(${(-ko * (60 + j * 50)).toFixed(1)}px)` : '');
  });
  const stTop = Math.min(Math.max(ir.top, 0), ir.top + ir.h - vh);          // la franja de la declaración, fija arriba hasta que se va
  const scTop = Math.min(Math.max(tr.top, 0), tr.top + tr.h - vh);          // la escena de la teoría
  const at = (i, e) => {
    const a = Math.sin(Math.PI * e), d = DF.d[i], c = DF.c[i] || DF.c[DF.c.length - 1];
    return [lerp(d[0], c[0], e) + a * (i - 2) * 34, lerp(stTop + d[1], scTop + c[1], e) - a * (70 + i * 22), lerp(d[2], c[2], e), lerp(d[3], c[3], e), a];
  };
  FLY.forEach((els, i) => {
    const e = on ? ease(clamp((mv - 0.04 - i * 0.06) / 0.62)) : mv >= 1 ? 1 : 0;
    const land = smooth(clamp((e - 0.9) / 0.1));
    const li = chainLis[i];
    if (li) {
      setS(li, 'opacity', land.toFixed(3));
      setS(li, 'transform', land > 0 && land < 1 ? `scale(${(1 + 0.16 * Math.sin(Math.PI * land)).toFixed(3)})` : '');
    }
    if (!on) return;
    // la primera etapa queda azul (activa); las demás se aclaran hasta el gris de los botones
    const wv = i === 0 ? 0 : smooth(clamp((e - 0.55) / 0.45));
    const bg = `rgba(${Math.round(lerp(26, 255, wv))}, ${Math.round(lerp(47, 255, wv))}, ${Math.round(lerp(251, 255, wv))}, ${lerp(1, 0.55, wv).toFixed(3)})`;
    els.forEach((el, j) => {
      const ej = j ? clamp(e - j * 0.045) : e;
      const [x, y, w, h, a] = at(i, ej);
      setS(el, 'width', w.toFixed(1) + 'px'); setS(el, 'height', h.toFixed(1) + 'px');
      setS(el, 'borderRadius', (h * Math.max(ej, 0.15) * 0.5).toFixed(1) + 'px');
      setS(el, 'transform', `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${(a * (i - 2) * 10).toFixed(2)}deg) rotateX(${(ej * 360).toFixed(1)}deg)`);
      setS(el, 'background', j ? '#1a2ffb' : bg);
      setS(el, 'opacity', (j ? (0.34 / j) * a * (1 - land) : 1 - land).toFixed(3));
    });
  });
}

// Teoría → Importancia. Importancia se monta sobre el final de la teoría y las dos quedan fijas una pantalla.
// En esa pantalla suben columnas oscuras desde abajo, desparejas y temblando con borde naranja (voltaje sin
// regular); cuando tapan todo se emparejan y el borde se vuelve azul (regulado); ahí se cambia de escena y
// salen hacia arriba, primero las del centro, dejando ver Importancia. Solo se animan transformaciones.
const BAR_SWAP = 0.56;
const impSec = $('#importancia'), barBox = document.createElement('div');
barBox.className = 'bars-fx'; barBox.setAttribute('aria-hidden', 'true');
document.body.appendChild(barBox);
let BARS = [], barsN = 0, lastBars = -1, navApply = () => {};
function barsBuild() {
  const n = mobile() ? 8 : 16;
  if (n === barsN) return;
  barsN = n; barBox.textContent = '';
  let sd = 5;
  const rr = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  BARS = Array.from({ length: n }, (_, i) => {
    const el = barBox.appendChild(document.createElement('i'));
    el.style.left = (i * 100 / n) + '%'; el.style.width = `calc(${100 / n}% + 1px)`;
    return { el, d: rr() * 0.14, ph: rr() * 6.28, f: 4 + rr() * 4, out: Math.abs(i - (n - 1) / 2) / ((n - 1) / 2) };
  });
}
barsBuild();
onResize(barsBuild);
function barsFx(dv, t) {
  if (!impSec) return;
  const vh = innerHeight;
  const on = dv > 0 && dv < 1;
  if (!on && lastBars === dv) return;
  lastBars = dv;
  setS(barBox, 'visibility', on ? 'visible' : 'hidden');
  const vis = dv >= BAR_SWAP ? 'visible' : 'hidden';
  if (impSec.style.visibility !== vis) { setS(impSec, 'visibility', vis); navApply(); }
  setS(coLayer, 'opacity', (1 - smooth(clamp(dv / 0.25))).toFixed(3));
  if (!on) return;
  const calm = smooth(clamp((dv - 0.38) / 0.16));          // 0 = sin regular, 1 = regulado
  const capC = `rgb(255, ${Math.round(lerp(90, 255, calm))}, ${Math.round(lerp(31, 255, calm))})`;
  BARS.forEach((b) => {
    const rise = ease(clamp((dv - b.d) / 0.36));
    const jit = (0.1 * Math.sin(t * b.f + b.ph) + 0.05 * Math.sin(t * b.f * 2.3 + b.ph * 1.7)) * (1 - calm);
    const h = rise * (1.03 + jit * rise);
    const go = ease(clamp((dv - 0.58 - b.out * 0.12) / 0.3));
    setS(b.el, 'transform', `translate3d(0, ${(vh * (1 - h) - go * vh * 1.4).toFixed(1)}px, 0)`);
    setS(b.el, 'borderTopColor', capC);
  });
}

// Variable → Aplicaciones: un cubo que gira. Aplicaciones se monta sobre la última pantalla de la variable;
// mientras sube por debajo está oculta, y en las últimas 0.8 pantallas las dos caras giran alrededor del
// centro de un cubo (la variable se va por la izquierda, Aplicaciones entra por la derecha).
const appsSec = $('#aplicaciones'), varStage = $('#var');
const mkShade = (host) => { if (!host) return null; const e = document.createElement('i'); e.className = 'cube-shade'; host.appendChild(e); return e; };
const shV = mkShade(varStage), shA = mkShade(appsSec);
let lastCube = -2;
function cubeFx(vh) {
  if (!appsSec || !varStage) return;
  const A = vbox('apps').top, W = innerWidth, span = 0.8 * vh;
  const t = clamp((span - A) / span), key = A >= span ? -1 : t;
  if (key === lastCube) return;
  lastCube = key; cubeT = key < 0 ? 0 : t;
  if (key < 0 || t >= 1) {
    setS(appsSec, 'visibility', A < span ? 'visible' : 'hidden'); setS(varStage, 'visibility', '');
    setS(varStage, 'transform', ''); setS(appsSec, 'transform', '');
    setS(shV, 'opacity', '0'); setS(shA, 'opacity', '0');
    return;
  }
  const e = ease(t), Pn = Math.max(1400, W * 1.3), P = Pn.toFixed(0), hz = (W / 2).toFixed(1);
  // una cara se ve de frente solo si (P + W/2)·cos(ángulo) > W/2; si no, se esconde (las tarjetas 3D de
  // Aplicaciones no respetan backface-visibility y se verían en espejo)
  const front = (deg) => (Pn + W / 2) * Math.cos(deg * Math.PI / 180) - W / 2 > 0;
  setS(appsSec, 'visibility', front(90 * (1 - e)) ? 'visible' : 'hidden');
  setS(varStage, 'visibility', front(90 * e) ? 'visible' : 'hidden');
  setS(varStage, 'transform', `perspective(${P}px) translateZ(-${hz}px) rotateY(${(-90 * e).toFixed(2)}deg) translateZ(${hz}px)`);
  setS(appsSec, 'transform', `translate3d(0, ${(-A).toFixed(1)}px, 0) perspective(${P}px) translateZ(-${hz}px) rotateY(${(90 * (1 - e)).toFixed(2)}deg) translateZ(${hz}px)`);
  setS(shV, 'opacity', (e * 0.55).toFixed(3)); setS(shA, 'opacity', ((1 - e) * 0.55).toFixed(3));
}
if (HAS_GSAP) ST.addEventListener('refreshInit', () => { setS(varStage, 'transform', ''); setS(appsSec, 'transform', ''); lastCube = -2; });

function heroOut(p) {
  if (!heroFrame || p === lastHP) return;
  lastHP = p;
  const a = ease(clamp(p / 0.8));
  if (p > 0 && introTL && introTL.progress() < 1) introTL.progress(1);
  setS(heroFrame, 'clipPath', p <= 0 ? '' : `circle(${lerp(HT.R, HT.r, a).toFixed(1)}px at ${HT.cx.toFixed(1)}px ${HT.cy.toFixed(1)}px)`);
  setS(heroFrame, 'opacity', (1 - smooth(clamp((p - 0.8) / 0.17))).toFixed(3));
  setS(heroEl, 'visibility', p >= 1 ? 'hidden' : 'visible');
  const f = smooth(clamp(p / 0.22));
  setS(heroFoot, 'opacity', (1 - f).toFixed(3));
  setS(heroFoot, 'transform', `translateY(${(f * 30).toFixed(1)}px)`);
  heroBits.forEach((b) => setS(b, 'opacity', (1 - f).toFixed(3)));
  heroLines.forEach((l, i) => setS(l, 'transform', p <= 0 ? '' : `translate3d(${(-a * (14 + i * 12)).toFixed(2)}vw,0,0) skewX(${(-a * 14).toFixed(2)}deg)`));
  setS(stCopy, 'opacity', smooth(clamp((p - 0.3) / 0.5)).toFixed(3));
  setS(glyphEl, 'opacity', smooth(clamp((p - 0.74) / 0.22)).toFixed(3));
}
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
// medidas de la escena de la teoría relativas a su borde superior (no cambian mientras está fija)
const TH = { head: 0, stages: 0, sig: 0, h: 0 };
measurers.push(() => {
  const sc0 = scene.getBoundingClientRect().top;
  TH.h = scene.offsetHeight;
  TH.head = $('.t-head').getBoundingClientRect().bottom - sc0;
  TH.stages = $('#stages').getBoundingClientRect().top - sc0;
  TH.sig = sigEl ? sigEl.getBoundingClientRect().top - sc0 : 1e5;
  cos.forEach((c) => (c.w = c.el.offsetWidth));
});
function placeCallouts(S, m, imp, t, tr) {
  const vw = innerWidth, vh = innerHeight, sc = mobile() ? 0.42 : 1;
  const inTheory = clamp((m - 0.85) / 0.15) * (1 - clamp(imp * 3));
  const sTop = Math.min(Math.max(tr.top, 0), tr.bottom - (TH.h || vh));   // borde superior de la escena fija
  const hb = sTop + TH.head, sb = mobile() ? Math.min(sTop + TH.stages, sTop + TH.sig, vh) : vh * 0.66;
  const band = [hb + 34, Math.max(hb + 60, sb - 30)];
  cos.forEach((c) => {
    let w;
    if (c.s === 'i' || c.s === 'c') w = clamp((imp - 0.82) / 0.18);
    else w = mobile() && c.rank > 2 ? 0 : clamp(1 - Math.abs(S - c.s) * 2.6) * inTheory;
    if (w < 0.01) {
      if (c.w0 !== 0) { setS(c.el, 'opacity', '0'); if (c.line) { setS(c.line, 'opacity', '0'); setS(c.ring, 'opacity', '0'); setS(c.dot, 'opacity', '0'); } c.w0 = 0; }
      return;
    }
    c.w0 = w;
    const [sx, sy] = gl.project(c);
    let ox = c.off[0] * sc, oy = c.off[1] * (mobile() ? 0.6 : 1);
    const width = c.w || 0;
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
    setS(c.el, 'opacity', w.toFixed(3));
    setS(c.el, 'transform', `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) translate(${tx}, -50%)`);
    if (c.line) {
      const ex = c.left ? sx : lx, ey = c.left ? ly + 18 : ly;
      c.line.setAttribute('x1', sx.toFixed(1)); c.line.setAttribute('y1', sy.toFixed(1));
      c.line.setAttribute('x2', ex.toFixed(1)); c.line.setAttribute('y2', ey.toFixed(1));
      c.dot.setAttribute('cx', sx.toFixed(1)); c.dot.setAttribute('cy', sy.toFixed(1));
      c.ring.setAttribute('cx', sx.toFixed(1)); c.ring.setAttribute('cy', sy.toFixed(1));
      c.ring.setAttribute('r', (6 + 3 * Math.sin(t * 3)).toFixed(2));
      setS(c.line, 'opacity', (w * 0.7).toFixed(3)); setS(c.dot, 'opacity', w.toFixed(3)); setS(c.ring, 'opacity', (w * 0.6).toFixed(3));
    }
    if (c.evEl) c.evEl.textContent = gl.eventAt(t);
  });
}

function theoryS(tb) {
  const total = tb.h - 2.4 * innerHeight;
  const p = clamp(-tb.top / Math.max(1, total));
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
const SBUF = new Array(161);
function sigDraw(Sv, mv, t) {
  if (!sigEl) return;
  const a = clamp((mv - 0.9) / 0.1) * (1 - clamp((Sv - 4.3) / 0.4));
  setS(sigEl, 'opacity', a.toFixed(3));
  setS(sigEl, 'visibility', a > 0.01 ? 'visible' : 'hidden');
  if (a < 0.01) return;
  const k = Math.min(3, Math.floor(Sv)), e = smooth(clamp(Sv - k));
  const path = (off) => {
    const fa = F2[k + off], fb = F2[k + 1 + off];
    for (let i = 0; i <= 160; i++) {
      const u = i / 160, tt = t * 0.45 - u * 3;
      const v = lerp(fa(tt), fb(tt), e);
      SBUF[i] = (i ? 'L' : 'M') + (u * 400).toFixed(1) + ' ' + (60 - v * 32).toFixed(1);
    }
    return SBUF.join('');
  };
  sigIn.setAttribute('d', path(0));
  sigOut.setAttribute('d', path(1));
}
const barSpans = bars ? $$('.bar span', bars) : [];
function updateDom(Sv) {
  for (let i = 0; i < NSTEP; i++) {
    const a = clamp(1 - Math.abs(Sv - i) * 2.2), y = (i - Sv) * 30;
    setS(sts[i], 'opacity', a.toFixed(3));
    setS(sts[i], 'visibility', a > 0.01 ? 'visible' : 'hidden');
    if (a > 0.01) setS(sts[i], 'transform', `translateY(${y.toFixed(1)}px)`);
  }
  const b = clamp((Sv - 4.4) / 0.5);
  setS(bars, 'opacity', b.toFixed(3));
  setS(bars, 'visibility', b > 0.01 ? 'visible' : 'hidden');
  const bs = `scaleY(${ease(b).toFixed(3)})`;
  barSpans.forEach((sp) => setS(sp, 'transform', bs));
  const k = Math.round(Sv);
  if (k !== lastK) {
    lastK = k;
    chips.forEach((c, i) => { c.classList.toggle('on', i === k || k === 5); c.classList.toggle('done', i < k && k !== 5); });
  }
  setS(hint, 'opacity', Sv < 0.15 ? '1' : '0');
}

let T = REDUCE ? 2.2 : 0, last = performance.now();
function frame(now) {
  const rdt = Math.min(0.25, (now - last) / 1000), dt = Math.min(0.05, rdt);
  last = now;
  if (!REDUCE) T += dt;
  const vh = innerHeight;
  const tr = vbox('theory');
  m = clamp(1 - tr.top / vh);
  S = theoryS(tr);
  const ir2 = vbox('imp');
  const dive = clamp(-ir2.top / vh);
  imp = 0;

  updateDom(S);
  const showMain = tr.bottom > 0 && tr.top < vh && dive < BAR_SWAP;
  if (gl) {
    setS(glEl, 'visibility', showMain ? 'visible' : 'hidden');
    setS(coLayer, 'visibility', showMain ? 'visible' : 'hidden');
    if (showMain) {
      Object.assign(gl.st, { m, S, exit: smooth(clamp(dive / BAR_SWAP)) });
      sigDraw(S, m, T);
      gl.render(T);
      placeCallouts(S, m, imp, T, tr);
    }
  }
  dashFly(REDUCE ? (m > 0.5 ? 1 : 0) : m, vbox('intro'), tr, vh);
  barsFx(dive, T);
  cubeFx(vh);
  const hp = clamp(scrollPos() / (vh * 0.95));
  heroOut(hp);
  if (hero && hp < 1) hero.render(T, REDUCE ? 0 : dt, hp);
  let any3d = showMain || (hero && hp < 1);
  if (impS && impS.visible() && dive >= BAR_SWAP && duelK < 1) { impS.render(T, dt, impS.progress()); any3d = true; }
  if (endS && endS.render(T)) any3d = true;
  qualityTick(rdt, any3d);
  for (const l of loops) if (!l.key || inView(l.key)) l.fn(T, dt);
  if (!HAS_GSAP) requestAnimationFrame(frame);
}

// ============================================================ Aplicaciones: recorrido horizontal
function appsTrack(loops) {
  const track = $('#track'), pin = $('.apps-pin'), title = $('.apps h2'), wrap = $('.track-wrap');
  if (!HAS_GSAP || !track) return;
  const dist = () => Math.max(0, track.scrollWidth - innerWidth);
  const tw = G.to(track, {
    x: () => -dist(), ease: 'none',
    scrollTrigger: { trigger: pin, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: true, invalidateOnRefresh: true, anticipatePin: 1 },
  });
  if (REDUCE) return;
  // cada card entra girando desde la derecha y su dibujo se descubre
  $$('.tile', track).forEach((tile) => {
    const st = { containerAnimation: tw, trigger: tile, start: 'left 100%', end: 'left 55%', scrub: true };
    G.fromTo(tile, { rotateY: -28, scale: 0.86, transformPerspective: 1400, transformOrigin: '0% 50%' }, { rotateY: 0, scale: 1, ease: 'none', scrollTrigger: st });
    G.fromTo($('svg', tile), { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: { ...st, start: 'left 90%', end: 'left 50%' } });
  });
  // el título respira: una ola de ancho y peso que corre por las letras; con la velocidad del scroll se estira
  // y el carrusel se inclina en la dirección del movimiento
  let chs = [], sk = 0, stretch = 0;
  const item = { key: 'apps', fn: (t, dt) => {
    if (!chs.length) chs = $$('.ch', title);
    const v = tw.scrollTrigger ? tw.scrollTrigger.getVelocity() : 0;
    sk += (clamp(-v / 260, -7, 7) - sk) * Math.min(1, dt * 6);
    stretch += (clamp(Math.abs(v) / 1800) - stretch) * Math.min(1, dt * 5);
    setS(wrap, 'transform', `skewX(${sk.toFixed(2)}deg)`);
    const ph = t * 1.6 + (tw.scrollTrigger ? tw.scrollTrigger.progress * 9 : 0);
    chs.forEach((c, i) => {
      const w = Math.sin(ph - i * 0.55);
      setS(c, 'fontVariationSettings', `"wdth" ${(100 + 14 * w + 20 * stretch).toFixed(0)}, "wght" ${(700 + 120 * w).toFixed(0)}`);
    });
  } };
  loops.push(item);
}

// ============================================================ Navegación y scroll suave
function chrome() {
  let lenis = null;
  if (!REDUCE && !NOLENIS && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.1 });
    if (HAS_GSAP) { lenis.on('scroll', ST.update); G.ticker.add((t) => lenis.raf(t * 1000)); }
    else { const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); }
    lenisRef = lenis; window.__lenis = lenis;
  }
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (ev) => {
    const id = a.getAttribute('href'), tg = id === '#inicio' ? null : $(id);
    ev.preventDefault();
    const y = tg ? tg.getBoundingClientRect().top + scrollY + (id === '#importancia' ? innerHeight : 0) : 0;   // Importancia empieza tras la zambullida
    if (lenis) lenis.scrollTo(y, { duration: 1.6 }); else scrollTo({ top: y, behavior: REDUCE ? 'auto' : 'smooth' });
  }));
  const links = $$('[data-nav]'), secs = links.map((a) => $('#' + a.dataset.nav));
  // la sección activa es la que cruza la línea al 45 % de la altura de la ventana
  if ('IntersectionObserver' in window) {
    const hit = new Set();
    // Importancia se monta sobre el final de la teoría: mientras está oculta, la activa sigue siendo la teoría
    navApply = () => {
      const on = secs.filter((x) => hit.has(x) && !(x === impSec && impSec.style.visibility === 'hidden'));
      links.forEach((a, i) => a.classList.toggle('on', on.length > 0 && on[on.length - 1] === secs[i]));
    };
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? hit.add(e.target) : hit.delete(e.target)));
      navApply();
    }, { rootMargin: '-45% 0px -55% 0px', threshold: 0 });
    secs.forEach((s) => s && io.observe(s));
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('anim-off', !e.isIntersecting)), { rootMargin: '80px' });
    ['#imp-stick', '#duel', '.apps-pin', '#scene', '#var'].forEach((sel) => { const el = $(sel); if (el) io.observe(el); });
  }
}

// ============================================================ Entrada de la portada
function introFx(tch) {
  if (!HAS_GSAP || REDUCE) return;
  introTL = G.timeline({ defaults: { ease: 'expo.out' } });
  introTL.from('.frame', { clipPath: 'inset(8% 6% 8% 6% round 40px)', duration: 1.6 })
    .from(tch, { yPercent: 110, rotateX: -90, opacity: 0, transformPerspective: 800, duration: 1.3, stagger: 0.028, onStart: () => G.set(tch, { willChange: 'transform' }), onComplete: () => G.set(tch, { willChange: 'auto' }) }, 0.3)
    .from('.kicker, .frame-spec, .cue, .hero-foot > *, .nav > *', { opacity: 0, y: 12, duration: 1, stagger: 0.06 }, 0.7);
}

const tch = typeFx();
appsTrack(loops);
zoneFx();
chrome();
introFx(tch);
// un solo bucle: Lenis avanza y actualiza ScrollTrigger, y justo después corre frame() en el mismo tick
if (HAS_GSAP) {
  G.ticker.add(() => frame(performance.now()));
  ST.addEventListener('refresh', measure);
  // un solo refresh, cuando ya cargó todo y están las fuentes (antes eran dos y cada uno podía mover el layout)
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((res) => addEventListener('load', res, { once: true }));
  Promise.all([loaded, document.fonts ? document.fonts.ready : null]).then(() => ST.refresh());
} else {
  addEventListener('resize', measure);
  addEventListener('load', measure);
  requestAnimationFrame(frame);
}
measure();
