// "Blistra" written with pills, at the bottom of the project page. The letters
// are sampled from the page's own font; each sample becomes a small tablet or
// capsule that flies in when the footer appears, scatters away from the pointer
// (or a finger) and settles back. One InstancedMesh per shape.

import * as THREE from "../vendor/three.js";
import { LOW, dpr } from "./perf.js";

const rnd = (a, b) => a + Math.random() * (b - a);

/** Points inside the word, in a box about 10 units wide. */
function samplePoints(word, font, step) {
  const W = 1000, H = 260, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.textAlign = "center"; g.textBaseline = "middle";
  let size = 230; g.font = "800 " + size + "px " + font;
  while (g.measureText(word).width > W * 0.96 && size > 40) { size -= 6; g.font = "800 " + size + "px " + font; }
  g.fillText(word, W / 2, H / 2 + size * 0.04);
  const d = g.getImageData(0, 0, W, H).data, pts = [];
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    const jx = x + (y / step % 2) * step / 2;
    if (d[(y * W + Math.min(W - 1, Math.round(jx))) * 4 + 3] > 140) pts.push([(jx - W / 2) / 100, -(y - H / 2) / 100]);
  }
  return pts;
}

export function mountPillText(host, opts) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); } catch (e) { return null; }
  const o = Object.assign({ word: "Blistra", font: "sans-serif", pills: ["#FFC93C", "#F59AB8", "#FFFFFF", "#5ED3A6"] }, opts);
  renderer.setPixelRatio(dpr(1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 9.5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1b2c4a, 1.3));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.4); key.position.set(3, 5, 8); scene.add(key);

  const small = host.clientWidth < 700;
  const pts = samplePoints(o.word, o.font, small || LOW ? 15 : 11);
  const n = pts.length, nCap = Math.floor(n * 0.35), nTab = n - nCap;
  const tabG = new THREE.SphereGeometry(0.075, 10, 6); tabG.scale(1, 1, 0.55);
  const capG = new THREE.CapsuleGeometry(0.05, 0.09, 3, 8);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.02 });
  const tabs = new THREE.InstancedMesh(tabG, mat, nTab), caps = new THREE.InstancedMesh(capG, mat, nCap);
  [tabs, caps].forEach(m => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); });

  const cs = o.pills.map(c => new THREE.Color(c));
  const P = pts.map(([x, y], i) => {
    const cap = i >= nTab, k = cap ? i - nTab : i;
    (cap ? caps : tabs).setColorAt(k, cs[(i * 7) % cs.length]);
    return { cap, k, home: new THREE.Vector3(x, y, rnd(-0.08, 0.08)), p: new THREE.Vector3(rnd(-14, 14), rnd(-8, 8), rnd(-10, 4)), v: new THREE.Vector3(),
      r: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)), w: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), delay: Math.random() * 0.9 };
  });
  [tabs, caps].forEach(m => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });

  // pointer on the plane z = 0
  const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), hit = new THREE.Vector3();
  let ptrOn = false;
  const onMove = ev => {
    const r = host.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const t = -ray.ray.origin.z / ray.ray.direction.z; hit.copy(ray.ray.direction).multiplyScalar(t).add(ray.ray.origin);
    ptrOn = true; wake();
  };
  const onLeave = () => { ptrOn = false; };
  const zone = host.parentElement || host;
  zone.addEventListener("pointermove", onMove, { passive: true });
  zone.addEventListener("pointerdown", onMove, { passive: true });
  zone.addEventListener("pointerleave", onLeave);

  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // fit the word's width (about 10 units) to the box
    const half = 5.2, fov = 30 * Math.PI / 180;
    camera.position.z = Math.max(half / (Math.tan(fov / 2) * camera.aspect), 1.6 / Math.tan(fov / 2));
    camera.updateProjectionMatrix(); wake();
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), tmp = new THREE.Vector3();
  let raf = 0, alive = true, visible = false, started = 0, last = 0, calmFor = 0;
  function frame(now) {
    raf = 0; if (!alive) return;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    const el = (now - started) / 1000;
    let moving = 0;
    for (const x of P) {
      if (el < x.delay) continue;
      tmp.subVectors(x.home, x.p); x.v.addScaledVector(tmp, dt * 9);
      if (ptrOn) {
        tmp.subVectors(x.p, hit); tmp.z = 0; const d = tmp.length();
        if (d < 1.1 && d > 1e-4) { x.v.addScaledVector(tmp.normalize(), (1.1 - d) * dt * 60); x.v.z += (1.1 - d) * dt * 30; }
      }
      x.v.multiplyScalar(Math.pow(0.02, dt));
      x.p.addScaledVector(x.v, dt);
      const sp = x.v.lengthSq(); if (sp > 1e-5) moving++;
      x.r.x += x.w.x * dt * (0.3 + sp * 2); x.r.y += x.w.y * dt * (0.3 + sp * 2);
      q.setFromEuler(x.r); m4.compose(x.p, q, one);
      (x.cap ? caps : tabs).setMatrixAt(x.k, m4);
    }
    tabs.instanceMatrix.needsUpdate = true; caps.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    calmFor = moving ? 0 : calmFor + dt;
    // keep a gentle idle spin for a while, then sleep until the pointer comes back
    if (visible && !document.hidden && (el < 4 || calmFor < 1.5 || ptrOn)) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && alive && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  const io = new IntersectionObserver(es => {
    visible = es[0].isIntersecting;
    if (visible && !started) started = performance.now();
    if (visible) wake();
  }, { threshold: 0.15 });
  io.observe(host);
  const ro = new ResizeObserver(resize); ro.observe(host);
  resize();

  return {
    destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      zone.removeEventListener("pointermove", onMove); zone.removeEventListener("pointerdown", onMove); zone.removeEventListener("pointerleave", onLeave);
      tabG.dispose(); capG.dispose(); mat.dispose(); tabs.dispose(); caps.dispose(); renderer.dispose(); renderer.domElement.remove();
    }
  };
}
