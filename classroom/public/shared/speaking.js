// Talking animation next to names: any element with data-speaker="<shortId>" or "self".
const active = new Map(); // key -> { level, until }

function paint(el, level) {
  el.classList.toggle('speaking', level > 25);
  el.style.setProperty('--level', (level / 255).toFixed(2));
}

const elements = (key) => document.querySelectorAll(`[data-speaker="${key}"]`);

export function speaking(key, level) {
  // Quiet frames don't clear the mark at once: it fades after a short hold, so it doesn't flicker.
  if (level <= 25) return;
  active.set(String(key), { level, until: Date.now() + 350 });
  for (const el of elements(key)) paint(el, level);
}

/** Call after re-rendering names. */
export function repaintSpeaking() {
  for (const [key, { level }] of active) for (const el of elements(key)) paint(el, level);
}

setInterval(() => {
  for (const [key, { until }] of active) {
    if (Date.now() < until) continue;
    active.delete(key);
    for (const el of elements(key)) paint(el, 0);
  }
}, 150);
