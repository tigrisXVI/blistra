// The pills floating behind the hero: tablets and two-tone capsules drifting in
// depth, fading into the night-blue background. They lean with the pointer (or
// the phone's tilt), scatter away from it and fly apart as the page scrolls.
//
// They live in the same scene and the same WebGL renderer as the blister
// (hero3d.js), so the hero is one canvas and one loop. One InstancedMesh per
// shape keeps it to three draw calls however many pills there are.

import * as THREE from "../vendor/three.js";
import { LOW } from "./perf.js";

const rnd = (a, b) => a + Math.random() * (b - a);

function tablet() {
  const pts = [], th = 0.16, r = 0.3, steps = 6;
  pts.push(new THREE.Vector2(0, -th / 2));
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI;
    pts.push(new THREE.Vector2(r - th / 2 + Math.cos(a) * th / 2, Math.sin(a) * th / 2));
  }
  pts.push(new THREE.Vector2(0, th / 2));
  return new THREE.LatheGeometry(pts, 24);
}
/** Half a capsule (a cylinder with one round end), so each half can take its own colour. */
function halfCapsule(flip) {
  const pts = [], r = 0.16, len = 0.24, steps = 6;
  pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(r, 0), new THREE.Vector2(r, len));
  for (let i = 1; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r, len + Math.sin(a) * r)); }
  const g = new THREE.LatheGeometry(pts, 20);
  if (flip) g.rotateX(Math.PI);
  return g;
}

/**
 * Adds the field to `scene`, seen by `camera`. Returns a controller:
 *   layout(textBox)  after the camera changes; textBox = [u0, v0, u1, v1] where the text is, in -1..1
 *   step(dt, el, ray|null, scroll, lean)  moves the pills; ray = the pointer's ray when it is over the hero
 *   paint(colours), thin(), dispose()
 */
export function createField(scene, camera, o) {
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const N_TAB = small || LOW ? 16 : 32, N_CAP = small || LOW ? 12 : 24;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.02 });
  const group = new THREE.Group(); scene.add(group);
  const tabs = new THREE.InstancedMesh(tablet(), mat, N_TAB);
  const capA = new THREE.InstancedMesh(halfCapsule(false), mat, N_CAP);
  const capB = new THREE.InstancedMesh(halfCapsule(true), mat, N_CAP);
  [tabs, capA, capB].forEach(m => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; group.add(m); });

  // each pill: a place on screen (u, v in -1..1) and a depth; its world home is worked out from the camera
  const pills = [];
  for (let i = 0; i < N_TAB + N_CAP; i++) {
    pills.push({
      cap: i >= N_TAB, k: i >= N_TAB ? i - N_TAB : i, u: rnd(-1.1, 1.1), v: rnd(-1.1, 1.1), z: rnd(-7, 0.9),
      home: new THREE.Vector3(), p: new THREE.Vector3(), v3: new THREE.Vector3(),
      rot: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)), spin: new THREE.Vector3(rnd(-0.5, 0.5), rnd(-0.6, 0.6), rnd(-0.3, 0.3)),
      bob: rnd(0, 6.28), s: rnd(0.8, 1.3), oval: Math.random() < 0.35, boost: 0, placed: false
    });
  }
  const near = new THREE.Vector3(), dir = new THREE.Vector3();
  function layout(textBox) {
    camera.updateMatrixWorld();
    for (const q of pills) {
      // keep the text clear: pills that would land on it go far back into the fog
      let z = q.z;
      if (textBox && q.u > textBox[0] - 0.12 && q.u < textBox[2] + 0.12 && q.v > textBox[1] - 0.12 && q.v < textBox[3] + 0.12) z = -9 - (q.bob % 3);
      near.set(q.u, q.v, 0.5).unproject(camera);
      dir.subVectors(near, camera.position).normalize();
      const t = (z - camera.position.z) / dir.z;
      q.home.copy(camera.position).addScaledVector(dir, t);
      if (!q.placed) { q.p.copy(q.home); q.p.z -= 12; q.placed = true; }
    }
  }
  function paint(cols) {
    const cs = cols.map(c => new THREE.Color(c)), white = new THREE.Color("#F4F6F8");
    pills.forEach((q, i) => {
      if (!q.cap) tabs.setColorAt(q.k, cs[i % cs.length]);
      else { capA.setColorAt(q.k, cs[i % cs.length]); capB.setColorAt(q.k, i % 3 ? white : cs[(i + 1) % cs.length]); }
    });
    [tabs, capA, capB].forEach(m => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
  paint(o.pills);

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sc = new THREE.Vector3(), off = new THREE.Vector3(), tmp = new THREE.Vector3();
  function step(dt, el, ray, scroll, lean) {
    group.position.set(lean.y * 0.6, -lean.x * 0.5 + scroll * 1.2, 0);
    const burst = 1 + scroll * 1.4;
    for (const q of pills) {
      tmp.set(q.home.x * burst, q.home.y * burst + Math.sin(el * 0.6 + q.bob) * 0.22, q.home.z);
      q.v3.addScaledVector(tmp.sub(q.p), dt * 2.2);
      if (ray) {
        off.copy(q.p).add(group.position).sub(ray.origin); const along = off.dot(ray.direction);
        off.copy(ray.direction).multiplyScalar(along).add(ray.origin).sub(group.position);
        off.subVectors(q.p, off); const d = off.length();
        if (d < 1.6 && d > 1e-3) { q.v3.addScaledVector(off.normalize(), (1.6 - d) * dt * 9); q.boost = 1; }
      }
      q.v3.multiplyScalar(Math.pow(0.12, dt));
      q.p.addScaledVector(q.v3, dt * 2.4);
      const b = 1 + q.boost * 3; q.boost = Math.max(0, q.boost - dt);
      q.rot.x += q.spin.x * dt * b; q.rot.y += q.spin.y * dt * b; q.rot.z += q.spin.z * dt * b;
      q4.setFromEuler(q.rot);
      if (!q.cap) { sc.set(q.s * (q.oval ? 1.35 : 1), q.s, q.s * (q.oval ? 0.85 : 1)); m4.compose(q.p, q4, sc); tabs.setMatrixAt(q.k, m4); }
      else { sc.setScalar(q.s); m4.compose(q.p, q4, sc); capA.setMatrixAt(q.k, m4); capB.setMatrixAt(q.k, m4); }
    }
    [tabs, capA, capB].forEach(m => { m.instanceMatrix.needsUpdate = true; });
  }
  return {
    group, layout, paint, step,
    thin() { [tabs, capA, capB].forEach(m => { m.count = Math.ceil(m.count / 2); }); },
    dispose() { [tabs, capA, capB].forEach(m => { m.geometry.dispose(); m.dispose(); }); mat.dispose(); scene.remove(group); }
  };
}
