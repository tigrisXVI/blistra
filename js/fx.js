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
  let tilted = null;
  document.addEventListener("pointermove", ev => {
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
  }, { passive: true });
  const onScroll = () => {
    if (calm()) return;
    const ph = document.querySelector(".phone");
    if (ph) { const r = ph.getBoundingClientRect(), k = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; ph.style.setProperty("--ph", Math.max(-1, Math.min(1, k)).toFixed(3)); }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
}

/** Called after every render of the page. */
export function placeFx(look) {
  wire();
  placeField(look);
  placeStory();
}
