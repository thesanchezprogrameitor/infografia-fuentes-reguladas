/* Medidor de rendimiento. Solo se carga con ?fps en la URL (app.js lo importa a demanda).
   - ?fps          : recuadro con fps, frame time p95 de los últimos 120 frames y frames de más de 25 ms.
   - ?fps&bench    : además recorre la página sola de arriba abajo a velocidad constante y al final
                     muestra una tabla por sección (fps, p95, frames > 25 ms y > 33 ms).
                     Con &dur=60 se cambia la duración del recorrido en segundos (por defecto 45). */
const Q = new URLSearchParams(location.search);
const SECS = [
  ['Portada', '#inicio'], ['Declaración', '#intro'], ['Teoría', '#teoria'], ['Importancia', '#imp-pin'],
  ['Batería o red', '#duel-pin'], ['Variable', '#var-pin'], ['Aplicaciones', '#aplicaciones'], ['Cierre', '#final'],
];
const box = document.createElement('div');
box.style.cssText = 'position:fixed;z-index:99999;right:10px;bottom:10px;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.8);color:#fff;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre;pointer-events:auto;user-select:text;max-width:96vw;overflow:auto';
document.body.appendChild(box);

const ring = new Float64Array(120);
let ri = 0, filled = 0, long = 0, last = performance.now(), acc = 0, n = 0, bench = null;
const p95 = (a) => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]; };
function secAt() {
  const mid = innerHeight / 2;
  for (const [name, sel] of SECS) {
    if (sel === '#inicio') { if (scrollY < innerHeight * 0.95) return name; continue; }   // la portada es fija
    const e = document.querySelector(sel); if (!e) continue;
    const r = e.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) return name;
  }
  return null;
}
function tick(now) {
  const dt = now - last; last = now;
  if (dt < 500) {
    ring[ri] = dt; ri = (ri + 1) % ring.length; filled = Math.min(ring.length, filled + 1);
    if (dt > 25) long++;
    if (bench && bench.on) { const k = secAt(); if (k) (bench.per[k] ||= []).push(dt); }
  }
  acc += dt; n++;
  if (acc > 500 && !(bench && bench.done)) {
    box.textContent = `fps ${(1000 * n / acc).toFixed(0)}\np95 ${p95(Array.from(ring.subarray(0, filled))).toFixed(1)} ms\n>25 ms ${long}` + (bench && bench.on ? `\nrecorriendo… ${(bench.k * 100).toFixed(0)} %` : '');
    acc = 0; n = 0;
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

if (Q.has('bench')) {
  const DUR = (+Q.get('dur') || 45) * 1000;
  bench = { per: {}, on: false, done: false, k: 0 };
  const go = () => {
    const lenis = window.__lenis;
    const maxNow = () => document.documentElement.scrollHeight - innerHeight;   // se recalcula: la página puede crecer al acomodarse
    const to = (y) => {
      if (lenis) { if (lenis.limit < y - 2) lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); }
      else scrollTo(0, y);
      bench.reach = Math.max(bench.reach || 0, scrollY / Math.max(1, maxNow()));
    };
    to(0);
    setTimeout(() => {
      bench.on = true;
      const t0 = performance.now();
      const step = (now) => {
        bench.k = Math.min(1, (now - t0) / DUR);
        to(bench.k * maxNow());
        if (bench.k < 1) requestAnimationFrame(step);
        else setTimeout(report, 1200);
      };
      requestAnimationFrame(step);
    }, 1500);
  };
  const report = () => {
    bench.on = false; bench.done = true;
    const rows = SECS.map(([name]) => {
      const a = bench.per[name] || [];
      const mean = a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
      return { 'Sección': name, frames: a.length, fps: a.length ? +(1000 / mean).toFixed(1) : 0, 'p95 ms': +p95(a).toFixed(1), '>25 ms': a.filter((v) => v > 25).length, '>33 ms': a.filter((v) => v > 33).length };
    });
    console.table(rows);
    const pad = (s, w) => String(s).padEnd(w);
    box.textContent = `Resultado (también en la consola), recorrido ${Math.round((bench.reach || 0) * 100)} %\n` + pad('Sección', 15) + pad('fps', 7) + pad('p95', 8) + pad('>25', 6) + '>33\n'
      + rows.map((r) => pad(r['Sección'], 15) + pad(r.fps, 7) + pad(r['p95 ms'], 8) + pad(r['>25 ms'], 6) + r['>33 ms']).join('\n');
  };
  // el recorrido empieza cuando ya se crearon las escenas diferidas (o a los 12 s como mucho)
  const t00 = performance.now();
  const wait = () => ((window.__impReady && window.__endReady) || performance.now() - t00 > 12000 ? setTimeout(go, 1000) : setTimeout(wait, 200));
  if (document.readyState === 'complete') wait(); else addEventListener('load', wait);
}
