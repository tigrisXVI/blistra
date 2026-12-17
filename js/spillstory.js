// S-pill the tea, told by scrolling. The real 3D model of the dispenser (the
// same parts that get printed) comes apart, goes back together, then gives a
// dose: the crank turns, the Maltese cross moves the wheel by one compartment,
// a pill drops onto the weighed tray, the tray tips it into the cup and the cup
// slides out. The scroll position is the clock: scrolling back plays it back.
//
// The model (img/spill3d/) is loaded only when the section comes near, and the
// whole thing is skipped with "reduce motion" or without WebGL.

import * as THREE from "../vendor/three.js";
import { dpr } from "./perf.js";

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const D2R = Math.PI / 180;


async function loadModel(base) {
  const [hdr, bin] = await Promise.all([
    fetch(base + "spill.json").then(r => { if (!r.ok) throw new Error("model"); return r.json(); }),
    fetch(base + "spill.bin").then(r => { if (!r.ok) throw new Error("model"); return r.arrayBuffer(); })
  ]);
  return { hdr, bin };
}

function partGeometry(hdr, bin, p) {
  const q = new Int16Array(bin, p.vo, p.nv * 3), pos = new Float32Array(p.nv * 3);
  for (let i = 0; i < q.length; i++) pos[i] = q[i] * hdr.scale;
  const idx = new Uint16Array(bin, hdr.vbytes + p.io, p.ni);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  return g;
}

/**
 * host: the sticky box that holds the canvas. track(): returns the tall element
 * whose scroll drives the story (the page re-renders, so it is looked up each time). onProgress(p) is called with 0..1 as it plays.
 * Resolves to { destroy() }, or null when it cannot run.
 */
export async function mountSpillStory(host, track, onProgress) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); } catch (e) { return null; }
  let model;
  try { model = await loadModel("img/spill3d/"); } catch (e) { renderer.dispose(); return null; }
  const { hdr, bin } = model, M = hdr.meta;

  renderer.setPixelRatio(dpr(1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1530, 0.5));
  const key = new THREE.DirectionalLight(0xfff3dd, 1.3); key.position.set(200, 400, 300); scene.add(key);
  const glow = new THREE.PointLight(0xc6ff3d, 0, 260, 1.6); scene.add(glow);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 4000);

  // ---- build the machine, with a pivot for everything that moves ---------------
  const root = new THREE.Group(); scene.add(root);
  const pivot = (x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); root.add(g); return g; };
  const wheelPivot = pivot(M.XA, M.ZA);
  const crankPivot = { 1: pivot(M.crank["1"][0], M.crank["1"][1]), "-1": pivot(M.crank["-1"][0], M.crank["-1"][1]) };
  const trayPivot = pivot(M.rod[0], M.rod[1]);
  const cup = new THREE.Group(); root.add(cup);
  const CENTER = new THREE.Vector3(0, 90, 0);
  const parts = [];
  const shellMats = [];
  for (const p of hdr.parts) {
    const shell = p.grp === "guscio";
    const mat = new THREE.MeshStandardMaterial({ color: p.col, roughness: shell ? 0.55 : 0.45, metalness: p.grp === "albero" || p.grp === "asse" ? 0.8 : 0.05, flatShading: true, transparent: shell, side: THREE.DoubleSide });
    if (shell) shellMats.push(mat);
    const mesh = new THREE.Mesh(partGeometry(hdr, bin, p), mat);
    let parent = root, origin = new THREE.Vector3();
    if (p.grp === "ruota" || p.grp === "croce" || p.grp === "asse") { parent = wheelPivot; origin.copy(wheelPivot.position); }
    else if (p.grp === "manovella" || p.grp === "albero") { const g = crankPivot[p.side === -1 ? "-1" : "1"]; parent = g; origin.copy(g.position); }
    else if (p.grp === "vaschetta") { parent = trayPivot; origin.copy(trayPivot.position); }
    else if (p.grp === "bicchierino") parent = cup;
    mesh.position.copy(origin).negate();
    const holder = new THREE.Group(); holder.add(mesh); parent.add(holder);
    const c = new THREE.Vector3(...p.c), dir = c.clone().sub(CENTER);
    dir.z *= 2.2; dir.y *= 1.1;
    if (dir.lengthSq() < 1) dir.set(0, 1, 0);
    dir.normalize().multiplyScalar(shell ? 95 : p.grp === "piede" ? 55 : 45);
    parts.push({ p, holder, mat, dir, shell });
  }

  // The pill that makes the trip: a yellow and white capsule, 18 mm long.
  const capG = new THREE.CapsuleGeometry(3.6, 10, 8, 20); capG.rotateZ(Math.PI / 2);
  const col = new Float32Array(capG.attributes.position.count * 3), cy = new THREE.Color("#C6FF3D"), cw = new THREE.Color("#ffffff");
  for (let i = 0; i < capG.attributes.position.count; i++) { const c = capG.attributes.position.getX(i) < 0 ? cy : cw; col.set([c.r, c.g, c.b], i * 3); }
  capG.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const pill = new THREE.Mesh(capG, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.6, emissive: 0x7fa61a, emissiveIntensity: 0.25 }));
  pill.scale.setScalar(1.45);
  root.add(pill);

  // Where the pill goes (model millimetres; x forward, y up, z across).
  const WZ = -16, exitA = M.exit * D2R;
  const P0 = new THREE.Vector3(Math.sin(exitA) * 38, M.ZA - Math.cos(exitA) * 38, WZ);
  const TRAY_LOCAL = new THREE.Vector3(10, 6.5, WZ * 0.6);   // resting on the tray, relative to its rod
  const CUP_IN = new THREE.Vector3(38, 20, 0);

  // ---- camera path -----------------------------------------------------------
  const shots = [
    { at: 0.00, pos: [330, 170, 470], look: [0, 92, 0] },
    { at: 0.12, pos: [380, 230, 420], look: [0, 92, 0] },
    { at: 0.30, pos: [460, 300, 560], look: [0, 95, 0] },
    { at: 0.44, pos: [300, 175, 370], look: [10, 88, 0] },
    { at: 0.56, pos: [250, 150, 310], look: [14, 82, 0] },
    { at: 0.70, pos: [250, 130, 315], look: [24, 62, 0] },
    { at: 0.84, pos: [270, 115, 320], look: [34, 50, 0] },
    { at: 1.00, pos: [320, 125, 340], look: [60, 45, 0] }
  ];
  const cPos = new THREE.Vector3(), cLook = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  function cameraAt(p) {
    let i = 0; while (i < shots.length - 2 && p > shots[i + 1].at) i++;
    const s0 = shots[i], s1 = shots[i + 1], t = smooth(seg(p, s0.at, s1.at));
    cPos.copy(a.fromArray(s0.pos)).lerp(b.fromArray(s1.pos), t);
    cLook.copy(a.fromArray(s0.look)).lerp(b.fromArray(s1.look), t);
    // a slow orbit during the first chapters makes the model feel solid
    const orbit = (1 - seg(p, 0.3, 0.5)) * (p * 1.4 - 0.3);
    const r = Math.hypot(cPos.x, cPos.z), ang = Math.atan2(cPos.z, cPos.x) + orbit;
    cPos.x = Math.cos(ang) * r; cPos.z = Math.sin(ang) * r;
    if (host.clientWidth < 760) cPos.sub(cLook).multiplyScalar(1.3).add(cLook);   // phones: step back a little
    camera.position.copy(cPos); camera.lookAt(cLook);
  }

  // ---- one frame of the story at progress p --------------------------------------
  function pose(p) {
    // apart and back together
    const k = smooth(seg(p, 0.12, 0.26)) * (1 - smooth(seg(p, 0.36, 0.48)));
    for (const x of parts) x.holder.position.copy(x.dir).multiplyScalar(k);
    // the shell turns to glass so the inside shows
    const ghost = lerp(1, 0.16, smooth(seg(p, 0.06, 0.2)));
    for (const m of shellMats) { m.opacity = ghost; m.depthWrite = ghost > 0.95; }

    // the crank turns once; the Maltese cross (and the wheel) step by 360/N
    const turn = smooth(seg(p, 0.5, 0.6)), phi = turn * 360;
    crankPivot["1"].rotation.z = -phi * D2R; crankPivot["-1"].rotation.z = phi * D2R;
    const g = smooth(seg(phi, 102, 258));
    wheelPivot.rotation.z = g * (360 / M.N) * D2R;

    // the tray tips and comes back; the cup slides out at the end
    const tip = smooth(seg(p, 0.8, 0.88)) * (1 - smooth(seg(p, 0.9, 0.95)));
    trayPivot.rotation.z = -(M.rest + M.tilt) * D2R * tip;
    cup.position.x = smooth(seg(p, 0.92, 1)) * 72;

    // the pill: hidden, drops from the wheel, sits on the tray, slides into the cup
    const drop = seg(p, 0.58, 0.64), slide = seg(p, 0.81, 0.89);
    pill.visible = p > 0.58;
    if (slide <= 0) {
      const onTray = TRAY_LOCAL.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), trayPivot.rotation.z).add(trayPivot.position);
      pill.position.lerpVectors(P0, onTray, drop);
      pill.position.y += Math.sin(drop * Math.PI) * 6 - (drop < 1 ? 0 : 0);
      pill.rotation.set(drop * 2.5, 0.4, -drop * 1.2);
      // a tiny bounce while it is weighed
      const w = seg(p, 0.64, 0.7); pill.position.y += Math.sin(w * Math.PI * 3) * (1 - w) * 1.5;
    } else {
      const local = TRAY_LOCAL.clone().add(new THREE.Vector3(slide * 30, 0, 0));
      const onTray = local.applyAxisAngle(new THREE.Vector3(0, 0, 1), trayPivot.rotation.z).add(trayPivot.position);
      const fall = seg(slide, 0.55, 1);
      pill.position.lerpVectors(onTray, CUP_IN, smooth(fall));
      pill.rotation.set(2.5 + slide * 4, 0.4 + slide, -1.2 - slide * 3);
    }
    if (p > 0.92) pill.position.x = CUP_IN.x + cup.position.x;
    glow.intensity = 5e3 * seg(p, 0.62, 0.66) * (1 - seg(p, 0.78, 0.82));
    glow.position.copy(pill.position).add(new THREE.Vector3(0, 14, 18));
    cameraAt(p);
  }

  // ---- scroll drives it -------------------------------------------------------------
  let target = 0, shown = -1, raf = 0, alive = true;
  const readScroll = () => {
    const el = track(); if (!el) return;
    const r = el.getBoundingClientRect(), span = Math.max(1, r.height - window.innerHeight);
    target = clamp(-r.top / span);
  };
  function frame() {
    raf = 0; if (!alive) return;
    const d = target - (shown < 0 ? target : shown);
    shown = Math.abs(d) < 0.0005 ? target : (shown < 0 ? target : shown + d * 0.14);
    pose(shown); renderer.render(scene, camera); onProgress && onProgress(shown);
    if (shown !== target) raf = requestAnimationFrame(frame);
  }
  const wake = () => { readScroll(); if (!raf) raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) wake(); }); io.observe(host);
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // keep the machine clear of the captions: to the right on wide screens, higher up on phones
    if (w >= 760) camera.setViewOffset(w, h, -w * 0.2, 0, w, h); else camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    camera.updateProjectionMatrix(); shown = -1; wake();
  }
  window.addEventListener("scroll", wake, { passive: true });
  const ro = new ResizeObserver(resize); ro.observe(host);
  resize();

  return {
    refresh: wake,
    destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", wake); ro.disconnect(); io.disconnect();
      scene.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); });
      pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
    }
  };
}
