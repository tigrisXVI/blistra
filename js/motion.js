// Small entrance effects for the public page: sections slide in as they come
// into view and the big numbers count up. Nothing moves when the visitor asked
// the system for less motion, or when Studio has switched motion off, and
// everything stays readable if this file never runs.

const calm = () => document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let io = null;
const seen = new Set();   // "route:index" of sections already shown, so a re-render does not replay them
const key = i => (location.hash || "#about") + ":" + i;

function countUp(el) {
  const to = parseFloat(el.dataset.count), dec = +el.dataset.dec || 0, sep = el.dataset.sep || ".";
  const pre = el.dataset.pre || "", suf = el.dataset.suf || "", final = el.textContent;
  if (!isFinite(to)) return;
  const t0 = performance.now(), dur = 1100;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = k < 1 ? pre + (to * e).toFixed(dec).replace(".", sep) + suf : final;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Called after every render of the page. */
export function enhance(root) {
  const all = [...root.querySelectorAll(".rv")];
  if (!all.length) return;
  all.forEach((x, i) => { x.dataset.rv = i; if (seen.has(key(i))) x.classList.add("in"); });
  const items = all.filter(x => !x.classList.contains("in"));
  if (calm() || !("IntersectionObserver" in window)) { all.forEach(x => x.classList.add("in")); return; }
  document.documentElement.classList.add("rv-on");
  if (io) io.disconnect();
  io = new IntersectionObserver(es => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("in");
      seen.add(key(e.target.dataset.rv));
      e.target.querySelectorAll("[data-count]").forEach(countUp);
      io.unobserve(e.target);
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  items.forEach(x => io.observe(x));
}
