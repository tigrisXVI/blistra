// The project page's moving parts, kept alive across re-renders: the floating
// pills behind the hero, the scroll-driven S-pill story, cards that tilt under
// the pointer, the phone that turns as it scrolls by, and a soft light that
// follows the cursor across the hero. All of it stays still with "reduce motion"
// (system setting or Studio switch), and the page reads the same without it.

// where each caption of the S-pill story starts (0..1 of its scroll)
const CHAPTERS = [0, 0.12, 0.36, 0.5, 0.64, 0.8];

const calm = () => document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = () => window.matchMedia("(pointer: fine)").matches;
const html = document.documentElement;

let fieldEl = null, field = null, fieldSig = "";
let storyEl = null, story = null, storyState = "idle"; // idle | waiting | loading | on | off
let wired = false;

function webgl() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}

/** Captions, weight badge and progress bar follow the story. */
function onStory(p) {
  let i = 0; while (i < CHAPTERS.length - 1 && p >= CHAPTERS[i + 1]) i++;
  document.querySelectorAll(".story-steps li").forEach((li, k) => li.classList.toggle("on", k === i));
  const w = document.querySelector(".story-weight"); if (w) w.classList.toggle("on", p > 0.66 && p < 0.97);
  const bar = document.querySelector(".story-bar i"); if (bar) bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
}

function placeField(look) {
  const slot = document.querySelector("[data-field-slot]");
  if (!slot || calm()) return;
  if (!fieldEl) {
    fieldEl = document.createElement("div"); fieldEl.className = "field";
    import("./pillfield.js").then(m => {
      field = m.mountPillField(fieldEl, { pills: look.pills, hero: look.hero, sun: look.sun });
      if (!field) fieldEl.remove(); else requestAnimationFrame(() => fieldEl.classList.add("in"));
    }).catch(e => console.warn("3D", e));
  }
  if (fieldEl.parentElement !== slot) slot.appendChild(fieldEl);
  const sig = JSON.stringify([look.pills, look.hero, look.sun]);
  if (field && sig !== fieldSig) field.update({ pills: look.pills, hero: look.hero, sun: look.sun });
  fieldSig = sig;
}

function placeStory() {
  const slot = document.querySelector("[data-story-slot]");
  if (!slot) return;
  if (storyState === "idle") storyState = calm() || !webgl() ? "off" : "waiting";
  html.classList.toggle("story-on", storyState !== "off");
  if (storyState === "off") return;
  if (!storyEl) { storyEl = document.createElement("div"); storyEl.className = "story-canvas"; }
  if (storyEl.parentElement !== slot) slot.appendChild(storyEl);
  if (story) { story.refresh(); return; }
  if (storyState !== "waiting") return;
  // load the model only when the section is close
  const track = document.querySelector("[data-story-track]");
  const near = new IntersectionObserver(es => {
    if (!es[0].isIntersecting || storyState !== "waiting") return;
    near.disconnect(); storyState = "loading";
    import("./spillstory.js")
      .then(m => m.mountSpillStory(storyEl, () => document.querySelector("[data-story-track]"), onStory))
      .then(s => { if (!s) throw new Error("no story"); story = s; storyState = "on"; storyEl.classList.add("in"); })
      .catch(e => { console.warn("3D", e); storyState = "off"; html.classList.remove("story-on"); });
  }, { rootMargin: "900px 0px" });
  if (track) near.observe(track);
}

/** Pointer and scroll effects, wired once for the whole document. */
function wire() {
  if (wired) return; wired = true;
  let tilted = null, pmRaf = 0, pmEv = null;
  document.addEventListener("pointermove", ev => { pmEv = ev; if (!pmRaf) pmRaf = requestAnimationFrame(() => { pmRaf = 0; onPointer(pmEv); }); }, { passive: true });
  function onPointer(ev) {
    if (calm()) return;
    const hero = ev.target.closest && ev.target.closest(".hero");
    if (hero) { const r = hero.getBoundingClientRect(); hero.style.setProperty("--mx", ((ev.clientX - r.left) / r.width * 100).toFixed(1) + "%"); hero.style.setProperty("--my", ((ev.clientY - r.top) / r.height * 100).toFixed(1) + "%"); }
    if (!finePointer()) return;
    const card = ev.target.closest && ev.target.closest(".bento li, .tilt");
    if (tilted && tilted !== card) { tilted.style.removeProperty("--rx"); tilted.style.removeProperty("--ry"); tilted.classList.remove("tilting"); }
    tilted = card;
    if (!card) return;
    const r = card.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    card.classList.add("tilting");
    card.style.setProperty("--rx", ((0.5 - y) * 10).toFixed(2) + "deg");
    card.style.setProperty("--ry", ((x - 0.5) * 12).toFixed(2) + "deg");
    card.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
    card.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
  }
  const onScroll = () => {
    if (calm()) return;
    const ph = document.querySelector(".phone");
    if (ph) { const r = ph.getBoundingClientRect(), k = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; ph.style.setProperty("--ph", Math.max(-1, Math.min(1, k)).toFixed(3)); }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
}

// ---- the extras: intro, cursor ring, scroll pill, moving bands, words that light up, magnetic buttons ----

let introDone = false;
function intro() {
  if (introDone) return; introDone = true;
  let seen = false;
  try { seen = sessionStorage.getItem("blistra-intro") === "1"; sessionStorage.setItem("blistra-intro", "1"); } catch (e) { seen = true; }
  if (seen || calm() || !document.querySelector(".hero")) return;
  const el = document.createElement("div");
  el.className = "intro"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<div class="intro-pill"><i></i><i></i></div><b>Blistra</b>';
  document.body.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("go")));
  setTimeout(() => el.classList.add("out"), 1150);
  setTimeout(() => el.remove(), 1900);
  el.addEventListener("click", () => el.remove());
}

let ring = null, bar = null;
function chrome(onLanding) {
  html.classList.toggle("fx-landing", onLanding);
  if (!bar) { bar = document.createElement("div"); bar.className = "scroll-pill"; bar.setAttribute("aria-hidden", "true"); bar.innerHTML = "<i></i>"; document.body.appendChild(bar); }
  if (!ring && finePointer() && !calm()) {
    ring = document.createElement("div"); ring.className = "cur-ring"; ring.setAttribute("aria-hidden", "true"); document.body.appendChild(ring);
    const pos = { x: -100, y: -100, tx: -100, ty: -100 }; let raf = 0;
    const step = () => { raf = 0; pos.x += (pos.tx - pos.x) * 0.22; pos.y += (pos.ty - pos.y) * 0.22;
      ring.style.transform = "translate(" + pos.x.toFixed(1) + "px," + pos.y.toFixed(1) + "px)";
      if (Math.abs(pos.tx - pos.x) + Math.abs(pos.ty - pos.y) > 0.3) raf = requestAnimationFrame(step); };
    document.addEventListener("pointermove", ev => {
      if (ev.pointerType !== "mouse") return;
      pos.tx = ev.clientX; pos.ty = ev.clientY; ring.classList.add("on");
      const hot = ev.target.closest && ev.target.closest("a, button, [role=button], .bento li, .ph-screen, canvas");
      ring.classList.toggle("big", !!hot);
      if (!raf) raf = requestAnimationFrame(step);
    }, { passive: true });
    document.addEventListener("pointerleave", () => ring.classList.remove("on"));
    document.addEventListener("pointerdown", () => { ring.classList.add("press"); setTimeout(() => ring.classList.remove("press"), 180); });
  }
}

// moving bands + words + scroll pill share one scroll-driven loop
let lastY = window.scrollY, vel = 0, mqOff = 0, loop = 0, loopWired = false, litN = -1, litEl = null;
let widths = new WeakMap();
window.addEventListener("resize", () => { widths = new WeakMap(); }, { passive: true });   // band widths, measured once per element (reading them every frame forces layout)
function tick() {
  loop = 0;
  const y = window.scrollY, d = y - lastY; lastY = y;
  vel += (d - vel) * 0.15;
  const max = document.documentElement.scrollHeight - innerHeight;
  if (bar) bar.firstChild.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0).toFixed(4) + ")";
  const rows = document.querySelectorAll("[data-mq]");
  let live = Math.abs(vel) > 0.05;
  if (rows.length && !calm()) {
    mqOff += 0.6 + Math.abs(vel) * 0.6;
    rows.forEach(r => {
      const t = r.firstChild, dir = +r.dataset.mq;
      let w = widths.get(t); if (!w) { w = t.scrollWidth / 3 || 1; widths.set(t, w); }
      const x = -((mqOff % w) + w) % w;
      t.style.transform = "translateX(" + (dir > 0 ? x : -w - x).toFixed(1) + "px) skewX(" + Math.max(-12, Math.min(12, -vel * 0.4)).toFixed(2) + "deg)";
    });
    const r = rows[0].getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) live = true;
  }
  const scrub = document.querySelector(".scrub");
  if (scrub) {
    const r = scrub.getBoundingClientRect(), p = Math.max(0, Math.min(1, (innerHeight * 0.95 - r.top) / (r.height * 0.6 + innerHeight * 0.3)));
    const ws = scrub.querySelectorAll(".sw"), n = calm() ? ws.length : Math.round(p * ws.length);
    if (n !== litN || scrub !== litEl) { ws.forEach((w, i) => w.classList.toggle("lit", i < n)); litN = n; litEl = scrub; }
  }
  if (live && !document.hidden) loop = requestAnimationFrame(tick);
}
const kick = () => { if (!loop) loop = requestAnimationFrame(tick); };
function wireLoop() {
  if (loopWired) return; loopWired = true;
  window.addEventListener("scroll", kick, { passive: true });
  document.addEventListener("visibilitychange", kick);
  // magnetic yellow buttons (at most once per frame)
  let magRaf = 0, magEv = null;
  document.addEventListener("pointermove", ev => {
    if (calm() || ev.pointerType !== "mouse" || !html.classList.contains("fx-landing")) return;
    magEv = ev; if (!magRaf) magRaf = requestAnimationFrame(magnet);
  }, { passive: true });
  function magnet() {
    magRaf = 0; const ev = magEv;
    document.querySelectorAll(".pub .btn.big-cta").forEach(b => {
      const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = ev.clientX - cx, dy = ev.clientY - cy;
      const near = Math.abs(dx) < r.width / 2 + 40 && Math.abs(dy) < r.height / 2 + 40;
      b.style.transform = near ? "translate(" + (dx * 0.22).toFixed(1) + "px," + (dy * 0.3).toFixed(1) + "px)" : "";
    });
  }
}

// ---- "Blistra" made of pills in the footer ----
let textEl = null, ptext = null;
function placeText(look) {
  const slot = document.querySelector("[data-text-slot]");
  if (!slot || calm() || !webgl()) return;
  if (!textEl) {
    textEl = document.createElement("div"); textEl.className = "ptext";
    const font = getComputedStyle(document.documentElement).getPropertyValue("--display").trim() || "sans-serif";
    const go = () => import("./pilltext.js").then(m => {
      ptext = m.mountPillText(textEl, { font, pills: look.pills });
      if (ptext) html.classList.add("ptext-on"); else textEl.remove();
    }).catch(e => console.warn("3D", e));
    // wait for the page font, or the letters would be drawn in a fallback face
    (document.fonts && document.fonts.load ? document.fonts.load("800 100px " + font).catch(() => {}) : Promise.resolve()).then(go);
  }
  if (textEl.parentElement !== slot) slot.appendChild(textEl);
}

// ---- pills that jump out wherever you click on an empty part of the page ----
let confetti = null;
export function burst(x, y) {
  if (!confetti) {
    const c = document.createElement("canvas"); c.className = "confetti"; c.setAttribute("aria-hidden", "true"); document.body.appendChild(c);
    confetti = { c, g: c.getContext("2d"), list: [], raf: 0 };
  }
  const C = confetti, dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (C.c.width !== innerWidth * dpr || C.c.height !== innerHeight * dpr) { C.c.width = innerWidth * dpr; C.c.height = innerHeight * dpr; }
  const cols = [["#FFC93C", "#ffffff"], ["#F59AB8", "#ffffff"], ["#5ED3A6", "#5ED3A6"], ["#ffffff", "#ffffff"], ["#FFC93C", "#F59AB8"]];
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = 380 + Math.random() * 420;
    C.list.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, cap: Math.random() < 0.6, col: cols[(Math.random() * cols.length) | 0], s: 0.8 + Math.random() * 0.6, life: 0 });
  }
  let last = performance.now();
  const step = now => {
    C.raf = 0; const dt = Math.min(0.04, (now - last) / 1000); last = now;
    const g = C.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    C.list = C.list.filter(p => p.life < 2.6);
    for (const p of C.list) {
      p.life += dt; p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      if (p.y > innerHeight - 8 && p.vy > 0) { p.y = innerHeight - 8; p.vy *= -0.45; p.vx *= 0.7; p.vr *= 0.6; }
      g.save(); g.globalAlpha = Math.min(1, (2.6 - p.life) * 2); g.translate(p.x, p.y); g.rotate(p.r); g.scale(p.s, p.s);
      if (p.cap) {
        g.beginPath(); g.roundRect(-14, -6, 14, 12, [6, 0, 0, 6]); g.fillStyle = p.col[0]; g.fill();
        g.beginPath(); g.roundRect(0, -6, 14, 12, [0, 6, 6, 0]); g.fillStyle = p.col[1]; g.fill();
        g.strokeStyle = "rgba(19,41,75,.25)"; g.lineWidth = 1; g.beginPath(); g.roundRect(-14, -6, 28, 12, 6); g.stroke();
      } else { g.beginPath(); g.ellipse(0, 0, 9, 7, 0, 0, Math.PI * 2); g.fillStyle = p.col[0]; g.fill(); g.strokeStyle = "rgba(19,41,75,.25)"; g.stroke(); }
      g.restore();
    }
    if (C.list.length) C.raf = requestAnimationFrame(step); else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  if (!C.raf) C.raf = requestAnimationFrame(step);
}
let burstWired = false;
function wireBurst() {
  if (burstWired) return; burstWired = true;
  document.addEventListener("click", ev => {
    if (calm() || !html.classList.contains("fx-landing")) return;
    if (ev.target.closest("a, button, input, textarea, select, label, [role=button], .hero-stage, .ptext, .story-3d, summary")) return;
    if (window.getSelection && String(window.getSelection())) return;
    burst(ev.clientX, ev.clientY);
  });
}

/** Called after every render of the page. */
export function placeFx(look) {
  wireBurst();
  placeText(look);
  wire();
  const landing = !!document.querySelector(".pub .hero");
  chrome(landing);
  if (landing) intro();
  wireLoop(); kick();
  placeField(look);
  placeStory();
}
