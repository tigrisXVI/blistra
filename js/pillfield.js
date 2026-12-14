// The pills floating behind the hero: tablets and two-tone capsules drifting in
// depth, fading into the night-blue background. They lean towards the pointer
// (or the phone's tilt), scatter away from it, and fly apart as the page scrolls.
//
// One InstancedMesh per shape, so even 60 pills are a handful of draw calls.
// The scene sleeps off screen and is not mounted at all with "reduce motion".

import * as THREE from "../vendor/three.js";
import { LOW, dpr, slowWatch } from "./perf.js";

const rnd = (a, b) => a + Math.random() * (b - a);

function tablet() {
  const pts = [], th = 0.16, r = 0.3, steps = 8;
  pts.push(new THREE.Vector2(0, -th / 2));
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI;
    pts.push(new THREE.Vector2(r - th / 2 + Math.cos(a) * th / 2, Math.sin(a) * th / 2));
  }
  pts.push(new THREE.Vector2(0, th / 2));
  return new THREE.LatheGeometry(pts, 32);
}
/** Half a capsule (a cylinder with one round end), so each half can take its own colour. */
function halfCapsule(flip) {
  const pts = [], r = 0.16, len = 0.24, steps = 8;
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(r, 0));
  pts.push(new THREE.Vector2(r, len));
  for (let i = 1; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r, len + Math.sin(a) * r)); }
  const g = new THREE.LatheGeometry(pts, 28);
  if (flip) g.rotateX(Math.PI);
  return g;
}

/**
 * Mounts the field in `host` (absolutely placed behind the hero text).
 * opts: { pills: [hex], hero: hex, sun: hex }. Returns { update(opts), destroy() } or null.
 */
export function mountPillField(host, opts) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "low-power" }); } catch (e) { return null; }
  const o = Object.assign({ pills: ["#FFC93C", "#F59AB8", "#FFFFFF", "#5ED3A6"], hero: "#13294B", sun: "#FFC93C" }, opts);
  renderer.setPixelRatio(dpr(1.25));   // background pills sit in fog: they need few pixels
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(o.hero, 7, 19);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
  camera.position.set(0, 0, 8);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1b2c4a, 1.1));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.2); key.position.set(4, 6, 8); scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(o.sun), 1.4); rim.position.set(-6, -2, -4); scene.add(rim);

  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const N_TAB = small || LOW ? 14 : 28, N_CAP = small || LOW ? 10 : 20;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.02 });
  const tabs = new THREE.InstancedMesh(tablet(), mat, N_TAB);
  const capA = new THREE.InstancedMesh(halfCapsule(false), mat, N_CAP);
  const capB = new THREE.InstancedMesh(halfCapsule(true), mat, N_CAP);
  [tabs, capA, capB].forEach(m => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); });

  // Each pill: a home position, a slow spin, a bob, and a push that springs back.
  const pills = [];
  const spread = () => ({ x: rnd(-9, 9), y: rnd(-5, 5), z: rnd(-9, 2.5) });
  const portrait = host.clientHeight > host.clientWidth * 1.1;
  for (let i = 0; i < N_TAB + N_CAP; i++) {
    const h = spread();
    // keep the text clear: on wide screens the headline is on the left,
    // on phones the text fills the top, so pills there go far back into the fog
    if (!portrait && h.z > -3 && h.x < 1.5 && Math.abs(h.y) < 3.5) h.z -= 6;
    if (portrait && h.y > -1.5 && h.z > -5) h.z = rnd(-11, -6);
    pills.push({
      cap: i >= N_TAB, k: i >= N_TAB ? i - N_TAB : i, home: h, p: new THREE.Vector3(h.x, h.y, h.z), v: new THREE.Vector3(),
      rot: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)), spin: new THREE.Vector3(rnd(-0.5, 0.5), rnd(-0.6, 0.6), rnd(-0.3, 0.3)),
      bob: rnd(0, 6.28), s: rnd(0.8, 1.35), oval: Math.random() < 0.35
    });
  }
  function paint() {
    const cs = o.pills.map(c => new THREE.Color(c)), white = new THREE.Color("#F4F6F8");
    pills.forEach((q, i) => {
      if (!q.cap) tabs.setColorAt(q.k, cs[i % cs.length]);
      else { capA.setColorAt(q.k, cs[i % cs.length]); capB.setColorAt(q.k, i % 3 ? white : cs[(i + 1) % cs.length]); }
    });
    [tabs, capA, capB].forEach(m => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
  paint();

  // ---- pointer, tilt and scroll ------------------------------------------------
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: false }, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hero = host.closest(".hero") || host.parentElement;
  const onMove = ev => {
    const r = hero.getBoundingClientRect();
    ptr.tx = ((ev.clientX - r.left) / r.width) * 2 - 1; ptr.ty = -(((ev.clientY - r.top) / r.height) * 2 - 1); ptr.on = true;
  };
  const onLeave = () => { ptr.on = false; ptr.tx = ptr.ty = 0; };
  const onTilt = ev => { if (ev.gamma == null) return; ptr.tx = Math.max(-1, Math.min(1, ev.gamma / 30)); ptr.ty = Math.max(-1, Math.min(1, (ev.beta - 45) / 30)); };
  hero.addEventListener("pointermove", onMove, { passive: true });
  hero.addEventListener("pointerleave", onLeave);
  window.addEventListener("deviceorientation", onTilt, { passive: true });
  let scrollP = 0;
  const onScroll = () => { const r = hero.getBoundingClientRect(); scrollP = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height))); wake(); };
  window.addEventListener("scroll", onScroll, { passive: true });

  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  // ---- loop ---------------------------------------------------------------------
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sc = new THREE.Vector3(), off = new THREE.Vector3(), tmp = new THREE.Vector3();
  let raf = 0, alive = true, visible = true, last = performance.now();
  // too slow? fewer pixels and half the pills
  const watch = slowWatch(() => { renderer.setPixelRatio(0.75); resize(); [tabs, capA, capB].forEach(m => { m.count = Math.ceil(m.count / 2); }); });
  const t0 = last;
  function frame(now) {
    raf = 0; if (!alive) return;
    watch(now);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const el = (now - t0) / 1000, enter = Math.min(1, el / 1.8), ease = 1 - Math.pow(1 - enter, 3);
    ptr.x += (ptr.tx - ptr.x) * 0.05; ptr.y += (ptr.ty - ptr.y) * 0.05;
    camera.position.set(ptr.x * 0.9, ptr.y * 0.6 - scrollP * 2.5, 8 - scrollP * 3);
    camera.lookAt(0, -scrollP * 1.5, -3);
    ndc.set(ptr.tx, ptr.ty); ray.setFromCamera(ndc, camera);
    const burst = 1 + scrollP * 1.6;
    for (const q of pills) {
      // spring towards home (pushed outwards while scrolling), plus a gentle bob
      tmp.set(q.home.x * burst, q.home.y * burst + Math.sin(el * 0.6 + q.bob) * 0.25, q.home.z + (1 - ease) * -14);
      q.v.addScaledVector(tmp.sub(q.p), dt * 2.2);
      // scatter from the pointer: distance from the pointer's ray
      if (ptr.on) {
        off.copy(q.p).sub(ray.ray.origin); const along = off.dot(ray.ray.direction);
        off.copy(ray.ray.direction).multiplyScalar(along).add(ray.ray.origin);
        off.subVectors(q.p, off); const d = off.length();
        if (d < 1.8 && d > 1e-3) { q.v.addScaledVector(off.normalize(), (1.8 - d) * dt * 9); q.spinBoost = 1; }
      }
      q.v.multiplyScalar(Math.pow(0.12, dt));
      q.p.addScaledVector(q.v, dt * 2.4);
      const boost = 1 + (q.spinBoost || 0) * 3; q.spinBoost = Math.max(0, (q.spinBoost || 0) - dt);
      q.rot.x += q.spin.x * dt * boost; q.rot.y += q.spin.y * dt * boost; q.rot.z += q.spin.z * dt * boost;
      q4.setFromEuler(q.rot);
      if (!q.cap) {
        sc.set(q.s * (q.oval ? 1.35 : 1), q.s, q.s * (q.oval ? 0.85 : 1));
        m4.compose(q.p, q4, sc); tabs.setMatrixAt(q.k, m4);
      } else {
        sc.setScalar(q.s); m4.compose(q.p, q4, sc);
        capA.setMatrixAt(q.k, m4); capB.setMatrixAt(q.k, m4);
      }
    }
    [tabs, capA, capB].forEach(m => { m.instanceMatrix.needsUpdate = true; });
    renderer.render(scene, camera);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && alive && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  const ro = new ResizeObserver(() => { resize(); wake(); }); ro.observe(host);
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) wake(); }); io.observe(host);
  const onVis = () => wake(); document.addEventListener("visibilitychange", onVis);
  resize(); wake();

  return {
    update(next) { Object.assign(o, next); scene.fog.color.set(o.hero); rim.color.set(o.sun); paint(); wake(); },
    destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", onVis);
      hero.removeEventListener("pointermove", onMove); hero.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("deviceorientation", onTilt); window.removeEventListener("scroll", onScroll);
      [tabs, capA, capB].forEach(m => { m.geometry.dispose(); m.dispose(); }); mat.dispose();
      renderer.dispose(); renderer.domElement.remove();
    }
  };
}
