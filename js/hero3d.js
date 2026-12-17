// The 3D blister pack on the project page.
//
// A sheet of foil with eight plastic domes, each holding a pill. Tap a dome and
// the pill pops out, leaving a torn hole, exactly like the real thing. When all
// eight are gone the pack refills. The scene sleeps when it is off screen, and
// with "reduce motion" turned on it stays still and pops without animation.
//
// three.js is loaded only when this module is used (vendor/three.js is a trimmed
// build containing just the classes imported here).

import * as THREE from "../vendor/three.js";
import { dpr, slowWatch } from "./perf.js";
import { createField } from "./pillfield.js";

const COLS = 4, ROWS = 2, GAP_X = 1.06, GAP_Y = 1.08, DOME_R = 0.4;
const CARD_W = COLS * GAP_X + 0.5, CARD_H = ROWS * GAP_Y + 0.5;
const easeOut = t => 1 - Math.pow(1 - t, 3);

function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Round tablet: a lathe profile with softly rounded edges, lying flat. */
function tabletGeometry(radius, thick) {
  const pts = [], steps = 10;
  pts.push(new THREE.Vector2(0, -thick / 2));
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI;
    pts.push(new THREE.Vector2(radius - thick / 2 + Math.cos(a) * thick / 2, Math.sin(a) * thick / 2));
  }
  pts.push(new THREE.Vector2(0, thick / 2));
  const g = new THREE.LatheGeometry(pts, 48);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Two-tone capsule: vertex colours split at the middle. */
function capsuleGeometry(colorA, colorB) {
  const g = new THREE.CapsuleGeometry(0.15, 0.38, 10, 28);
  g.rotateZ(Math.PI / 2);
  const pos = g.attributes.position, cols = new Float32Array(pos.count * 3);
  const a = new THREE.Color(colorA), b = new THREE.Color(colorB);
  for (let i = 0; i < pos.count; i++) { const c = pos.getX(i) < 0 ? a : b; cols.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return g;
}

/** Dark torn hole left in the foil after a pill is pushed out. */
function holeGeometry() {
  const g = new THREE.CircleGeometry(DOME_R * 0.9, 40), p = g.attributes.position;
  for (let i = 1; i < p.count; i++) {
    const k = 1 - (i % 2) * 0.07 - ((i * 7) % 5) * 0.012;
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  return g;
}

/**
 * Mounts the scene inside `host`. Returns { update(opts), destroy() }, or null
 * when the device has no WebGL (the caller then shows a flat drawing).
 * opts: { pills: [4 hex colours], spin: 0..3, motion: boolean }
 */
export function mountHero3D(host, opts) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch (e) { return null; }
  const o = Object.assign({ pills: ["#C6FF3D", "#8B7CFF", "#F1F3F7", "#5B6378"], spin: 1, motion: true, sun: "#C6FF3D" }, opts);
  const still = () => !o.motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  renderer.setPixelRatio(dpr(1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1530, 0.55));
  // coloured rim lights give the foil and the pills more depth: lime from the left, violet from the right
  const rimL = new THREE.PointLight(0xc6ff3d, 18, 14, 1.6); rimL.position.set(-4.5, 1.5, 2.5); scene.add(rimL);
  const rimR = new THREE.PointLight(0x8b7cff, 24, 14, 1.6); rimR.position.set(4.5, -1, 2.5); scene.add(rimR);
  const key = new THREE.DirectionalLight(0xfff3dd, 1.6); key.position.set(3, 4, 6); scene.add(key);


  const pack = new THREE.Group(); scene.add(pack);

  // Foil card.
  const foilMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, metalness: 1, roughness: 0.3 });
  const card = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(CARD_W, CARD_H, 0.22), { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 12 }), foilMat);
  card.position.z = -0.05; pack.add(card);

  // Perforation line between the two rows, like a real pack you can split.
  const perfMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.6, roughness: 0.5 });
  const perf = new THREE.InstancedMesh(new THREE.CircleGeometry(0.018, 8), perfMat, 34), pm = new THREE.Matrix4();
  for (let i = 0; i < 34; i++) { pm.makeTranslation(-CARD_W / 2 + 0.2 + i * (CARD_W - 0.4) / 33, 0, 0.022); perf.setMatrixAt(i, pm); }
  pack.add(perf);   // one draw call for the whole perforation line

  const domeGeo = new THREE.SphereGeometry(DOME_R, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  domeGeo.rotateX(Math.PI / 2);
  const holeGeo = holeGeometry();
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x4a5568, metalness: 0.5, roughness: 0.75 });
  const tablet = tabletGeometry(0.27, 0.14);

  const pockets = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const i = r * COLS + c;
    const x = (c - (COLS - 1) / 2) * GAP_X, y = ((ROWS - 1) / 2 - r) * GAP_Y;
    const domeMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.06, transparent: true, opacity: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false });
    const dome = new THREE.Mesh(domeGeo, domeMat); dome.position.set(x, y, 0.03); dome.scale.z = 0.62;
    const kind = i % 3; // 0 round, 1 capsule, 2 oval
    const col = o.pills[i % o.pills.length];
    const pillMat = new THREE.MeshPhysicalMaterial({ color: kind === 1 ? 0xffffff : col, vertexColors: kind === 1, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.45, transparent: true, opacity: 1 });
    const pill = new THREE.Mesh(kind === 1 ? capsuleGeometry(col, o.pills[(i + 1) % o.pills.length]) : tablet, pillMat);
    if (kind === 2) pill.scale.set(1.3, 0.85, 1);
    pill.rotation.z = (i * 0.7) % 1.2 - 0.6;
    pill.position.set(x, y, 0.12);
    const hole = new THREE.Mesh(holeGeo, holeMat); hole.position.set(x, y, 0.026); hole.visible = false;
    pack.add(hole, pill, dome);
    pockets.push({ i, x, y, kind, dome, pill, hole, popped: false, t: -1 });
  }

  // ---- the floating pills share this scene (only on the project page) ---------
  let frameEl = null;                     // where the pack sits when the canvas covers the whole hero
  const field = createField(scene, camera, o);
  field.group.visible = false;
  const heroBg = () => getComputedStyle(document.documentElement).getPropertyValue("--hero").trim() || "#12151D";

  // ---- layout ---------------------------------------------------------------
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    let fw = w, fh = h, fx = 0, fy = 0;
    if (frameEl) {
      const hr = host.getBoundingClientRect(), fr = frameEl.getBoundingClientRect();
      fw = Math.max(1, fr.width); fh = Math.max(1, fr.height); fx = fr.left - hr.left; fy = fr.top - hr.top;
    }
    camera.aspect = fw / fh;
    const needW = CARD_W + 1.2, needH = CARD_H + 1.6, t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, 0, Math.max(needH / (2 * t), needW / (2 * t * camera.aspect)));
    // the camera frames the pack inside frameEl, while the canvas covers the whole hero
    if (frameEl) camera.setViewOffset(fw, fh, -fx, -fy, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    field.group.visible = !!frameEl;
    if (frameEl) {
      scene.fog = scene.fog || new THREE.Fog(heroBg(), 1, 2);
      scene.fog.near = camera.position.z + 1.5; scene.fog.far = camera.position.z + 13;
      const copy = host.closest(".hero") && host.closest(".hero").querySelector(".hero-copy");
      let box = null;
      if (copy) {
        const hr = host.getBoundingClientRect(), cr = copy.getBoundingClientRect();
        box = [((cr.left - hr.left) / w) * 2 - 1, -(((cr.bottom - hr.top) / h) * 2 - 1), ((cr.right - hr.left) / w) * 2 - 1, -(((cr.top - hr.top) / h) * 2 - 1)];
      }
      field.layout(box);
    } else scene.fog = null;
    draw();
  }

  // ---- interaction ----------------------------------------------------------
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  function pocketAt(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(pockets.flatMap(p => [p.dome, p.pill]), false)[0];
    return hit ? pockets.find(p => p.dome === hit.object || p.pill === hit.object) : null;
  }
  function pop(p) {
    if (!p || p.popped) return;
    p.popped = true; p.t = still() ? 1 : 0; p.hole.visible = true;
    if (still()) finishPop(p);
    wake();
    if (pockets.every(q => q.popped)) setTimeout(refill, still() ? 1200 : 1800);
  }
  function finishPop(p) { p.pill.visible = false; p.dome.scale.z = 0.18; p.dome.material.opacity = 0.18; }
  function refill() {
    pockets.forEach(p => {
      p.popped = false; p.t = -1; p.hole.visible = false; p.pill.visible = true;
      p.pill.position.set(p.x, p.y, 0.12); p.pill.material.opacity = 1; p.pill.rotation.x = p.pill.rotation.y = 0;
      p.dome.scale.z = 0.62; p.dome.material.opacity = 0.3;
    });
    wake();
  }
  let touched = false;
  // Grab the pack and turn it freely: all the way round sideways, up to about 70 degrees up and down.
  // It keeps spinning a little when let go, and a double click puts it back.
  const spin = { x: 0, y: 0, vx: 0, vy: 0, on: false, moved: 0, px: 0, py: 0, id: -1 };
  const onPackAt = ev => {
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return ray.intersectObject(pack, true).length > 0;
  };
  const onDown = ev => {
    if (ev.button > 0 || !onPackAt(ev)) return;
    spin.on = true; spin.moved = 0; spin.px = ev.clientX; spin.py = ev.clientY; spin.vx = spin.vy = 0; spin.id = ev.pointerId;
    try { renderer.domElement.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    renderer.domElement.style.cursor = "grabbing"; touched = true; wake();
  };
  const onDrag = ev => {
    if (!spin.on || ev.pointerId !== spin.id) return;
    const dx = ev.clientX - spin.px, dy = ev.clientY - spin.py; spin.px = ev.clientX; spin.py = ev.clientY;
    spin.moved += Math.abs(dx) + Math.abs(dy);
    spin.vy = dx * 0.012; spin.vx = dy * 0.012;
    spin.y += spin.vy; spin.x = Math.max(-1.2, Math.min(1.2, spin.x + spin.vx));
    movedAt = performance.now(); wake();
  };
  const onUp = ev => {
    if (!spin.on || ev.pointerId !== spin.id) return;
    spin.on = false; renderer.domElement.style.cursor = "grab";
    try { renderer.domElement.releasePointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    wake();
  };
  const onReset = () => { spin.x = spin.y = spin.vx = spin.vy = 0; wake(); };
  renderer.domElement.style.touchAction = "pan-y";   // sideways drags turn the pack, up and down still scrolls the page
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointermove", onDrag);
  renderer.domElement.addEventListener("pointerup", onUp);
  renderer.domElement.addEventListener("pointercancel", onUp);
  renderer.domElement.addEventListener("dblclick", onReset);
  const onClick = ev => { touched = true; if (spin.moved > 6) { spin.moved = 0; return; } pop(pocketAt(ev)); };
  let fieldRay = null, movedAt = 0;
  const onMove = ev => {
    const r = (frameEl || host).getBoundingClientRect();
    tilt.tx = Math.max(-0.4, Math.min(0.4, ((ev.clientY - r.top) / r.height - 0.5) * 0.3));
    tilt.ty = Math.max(-0.5, Math.min(0.5, ((ev.clientX - r.left) / r.width - 0.5) * 0.4));
    const p = pocketAt(ev);   // also aims `ray` at the pointer
    if (!spin.on) renderer.domElement.style.cursor = p && !p.popped ? "pointer" : (onPackAt(ev) ? "grab" : "default");
    fieldRay = ray.ray.clone(); movedAt = performance.now();
    wake();
  };
  const onLeave = () => { tilt.tx = tilt.ty = 0; fieldRay = null; };
  const zone = () => host.closest(".hero") || host;
  let zoneEl = zone();
  renderer.domElement.addEventListener("click", onClick);
  zoneEl.addEventListener("pointermove", onMove);
  zoneEl.addEventListener("pointerleave", onLeave);
  // Scrolling away tips the pack over, as if it were being put down.
  let scrollK = 0, scrollS = 0;
  const onScroll = () => { const hero = host.closest(".hero"); if (!hero) return; const r = hero.getBoundingClientRect(); scrollK = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height))); wake(); };
  window.addEventListener("scroll", onScroll, { passive: true });
  // A first pill pops by itself, to show that the pack can be touched.
  const hint = setTimeout(() => { if (!touched && !still() && alive) pop(pockets[2]); }, 2600);

  // ---- animation loop -----------------------------------------------------------
  const REST = { x: -0.42, y: -0.32, z: 0.1 };
  let start = performance.now(), last = start, raf = 0, visible = true, alive = true, popping = false;
  function draw() { renderer.render(scene, camera); }
  const watch = slowWatch(() => { renderer.setPixelRatio(1); field.thin(); resize(); });
  function frame(now) {
    raf = 0;
    if (!alive) return;
    // nothing being touched: 30 frames a second are plenty for pills drifting in the fog
    const idle = !popping && now - movedAt > 1200 && Math.abs(scrollK - scrollS) < 0.002 && now - start > 1800;
    if (idle && now - last < 32) { raf = requestAnimationFrame(frame); return; }
    watch(now);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    const s = still(), el = (now - start) / 1000;
    const enter = s ? 1 : easeOut(Math.min(1, el / 1.6));
    tilt.x += (tilt.tx - tilt.x) * 0.08; tilt.y += (tilt.ty - tilt.y) * 0.08;
    if (!spin.on && (Math.abs(spin.vx) + Math.abs(spin.vy) > 0.0005)) {   // let go: it keeps turning and slows down
      const f = Math.pow(0.04, dt); spin.vx *= f; spin.vy *= f;
      spin.y += spin.vy; spin.x = Math.max(-1.2, Math.min(1.2, spin.x + spin.vx));
    }
    scrollS += ((s ? 0 : scrollK) - scrollS) * 0.12;
    const sway = s ? 0 : Math.sin(el * 0.5 * o.spin) * 0.12 * Math.min(1, o.spin);
    pack.rotation.set(REST.x - 0.9 * (1 - enter) + tilt.x + spin.x, REST.y + 0.8 * (1 - enter) + sway + tilt.y + spin.y, REST.z + 0.35 * (1 - enter));
    pack.position.y = -1.2 * (1 - enter) + (s ? 0 : Math.sin(el * 0.9) * 0.05 * Math.min(1, o.spin)) + scrollS * 1.4;
    pack.rotation.x -= scrollS * 1.1; pack.rotation.z += scrollS * 0.6; pack.position.z = scrollS * 1.5;
    let busy = !s && (enter < 1 || o.spin > 0 || field.group.visible || Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) > 0.001 || Math.abs(scrollK - scrollS) > 0.001 || spin.on || Math.abs(spin.vx) + Math.abs(spin.vy) > 0.0005);
    if (field.group.visible && !s) field.step(dt, el, fieldRay, scrollS, tilt);
    popping = false;
    for (const p of pockets) {
      if (!p.popped || p.t >= 1 || p.t < 0) continue;
      p.t = Math.min(1, p.t + dt / 1.1); busy = true; popping = true;
      const k = p.t;
      p.dome.scale.z = 0.62 - 0.44 * Math.min(1, k * 3);
      p.dome.material.opacity = 0.3 - 0.12 * Math.min(1, k * 3);
      p.pill.position.set(p.x + k * 0.6, p.y + Math.sin(k * Math.PI) * 0.9 - k * k * 1.6, 0.12 + k * 1.4);
      p.pill.rotation.x = k * 5; p.pill.rotation.y = k * 3;
      p.pill.material.opacity = 1 - Math.max(0, (k - 0.6) / 0.4);
      if (p.t >= 1) finishPop(p);
    }
    draw();
    if (busy && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && alive && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  const ro = new ResizeObserver(resize); ro.observe(host);
  // the page may move the stage to another hero, or to a page without one
  function setFrame(el) {
    if (el === frameEl) { const z = zone(); if (z !== zoneEl) { zoneEl.removeEventListener("pointermove", onMove); zoneEl.removeEventListener("pointerleave", onLeave); zoneEl = z; zoneEl.addEventListener("pointermove", onMove); zoneEl.addEventListener("pointerleave", onLeave); } return; }
    if (frameEl) ro.unobserve(frameEl);
    frameEl = el; if (el) ro.observe(el);
    const z = zone(); if (z !== zoneEl) { zoneEl.removeEventListener("pointermove", onMove); zoneEl.removeEventListener("pointerleave", onLeave); zoneEl = z; zoneEl.addEventListener("pointermove", onMove); zoneEl.addEventListener("pointerleave", onLeave); }
    resize(); wake();
  }
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) wake(); }); io.observe(host);
  const onVis = () => wake();
  document.addEventListener("visibilitychange", onVis);
  resize(); start = performance.now(); wake();

  return {
    update(next) {
      Object.assign(o, next);
      pockets.forEach(p => {
        const col = o.pills[p.i % o.pills.length];
        if (p.kind === 1) { p.pill.geometry.dispose(); p.pill.geometry = capsuleGeometry(col, o.pills[(p.i + 1) % o.pills.length]); }
        else p.pill.material.color.set(col);
      });
      field.paint(o.pills); if (scene.fog) scene.fog.color.set(heroBg());
      wake(); draw();
    },
    setFrame,
    popOne() { pop(pockets.find(p => !p.popped)); },
    destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf); clearTimeout(hint);
      window.removeEventListener("scroll", onScroll);
      ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", onVis);
      zoneEl.removeEventListener("pointermove", onMove); zoneEl.removeEventListener("pointerleave", onLeave); field.dispose();
      scene.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) { if (x.material.map) x.material.map.dispose(); x.material.dispose(); } });
      pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
    }
  };
}
