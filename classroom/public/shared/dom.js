// Tiny DOM helpers shared by the host and student apps.

/** h('button', { class: 'btn', onclick }, 'Label') */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export function fill(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export function toast(message) {
  let region = document.getElementById('toasts');
  if (!region) {
    region = h('div', { id: 'toasts', 'aria-live': 'polite', role: 'status' });
    document.body.append(region);
  }
  const el = h('div', { class: 'toast' }, message);
  region.append(el);
  setTimeout(() => el.remove(), 4500);
}

export function clientId(key = 'se.clientId') {
  let id = localStorage.getItem(key);
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    id = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(key, id);
  }
  return id;
}

export const speechSupported = () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

export const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export const setLevel = (level) => { document.body.dataset.level = level || ''; };

export const allUnits = (index) => index.courses.flatMap((c) => c.levels.flatMap((l) => l.units.map((u) => ({ ...u, level: l.level, course: c.title }))));

export const unitLabel = (u) => (u.title === `Unit ${u.number}` ? `${u.level} · Unit ${u.number}` : `${u.level} · ${u.number}. ${u.title}`);

/** The key to fetch recordings, as a cookie so that <audio> sends it. */
export const setMediaToken = (name, token) => {
  document.cookie = token ? `${name}=${token}; path=/; SameSite=Lax` : `${name}=; path=/; Max-Age=0`;
};
