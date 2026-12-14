// How much the 3D may cost on this device. Phones and older computers get fewer
// pixels and fewer pills; the moving scenes also watch their own frame times and
// step down by themselves if the device cannot keep up.

const n = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
const smallScreen = Math.min(screen.width, screen.height) < 500;
export const LOW = n <= 4 || mem <= 3 || (smallScreen && n <= 6);

/** Pixel ratio for a canvas: crisp where it matters, cheap where it doesn't. */
export function dpr(max) { return Math.min(window.devicePixelRatio || 1, LOW ? Math.min(max, 1.25) : max); }

/** Watches frame times; calls onSlow() once if the average stays above ~22 ms. */
export function slowWatch(onSlow) {
  let k = 0, sum = 0, done = false, last = 0;
  return now => {
    if (done) return;
    if (last) { const d = now - last; if (d < 200) { sum += d; k++; } }
    last = now;
    if (k >= 60) { if (sum / k > 22) { done = true; onSlow(); } else { k = 0; sum = 0; } }
  };
}
