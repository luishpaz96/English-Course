// Audio player for recordings, with the current line highlighted from the cues.
import { h, clock } from './dom.js';

const audible = new Set(); // every Audio element the app plays, for the echo guard
export const track = (audio) => { audible.add(audio); return audio; };
export const anyPlaying = () => [...audible].some((a) => !a.paused && !a.ended) || Boolean(window.speechSynthesis?.speaking);

export const audioSrc = (src) => (src && !/^[a-z]+:|^\/\//i.test(src) ? `/${src.replace(/^\/+/, '')}` : '');

export function highlight(src, time) {
  for (const box of document.querySelectorAll(`[data-audio="${CSS.escape(src)}"]`)) {
    for (const line of box.querySelectorAll('[data-start]')) {
      line.classList.toggle('now', time >= Number(line.dataset.start) && time < Number(line.dataset.end));
    }
  }
}

let active = null; // one local player at a time

/** -> { el, playFrom(seconds) } */
export function createPlayer(source) {
  const src = audioSrc(source);
  let audio = null;
  let rate = 1;
  const toggle = h('button', { type: 'button', class: 'btn small play' }, '▶ Play');
  const speed = h('button', { type: 'button', class: 'btn small', 'aria-label': 'Playback speed' }, '1×');
  const seek = h('input', { type: 'range', min: 0, max: 100, step: 0.1, value: 0, 'aria-label': 'Position' });
  const time = h('span', { class: 'muted' }, '00:00');
  const el = h('div', { class: 'player' }, toggle, seek, time, speed);

  const load = () => {
    if (!audio) {
      audio = track(new Audio(src));
      audio.addEventListener('timeupdate', () => {
        // The screen was redrawn without this player: stop talking.
        if (!el.isConnected) return audio.pause();
        seek.value = audio.duration ? (100 * audio.currentTime) / audio.duration : 0;
        time.textContent = clock(audio.currentTime * 1000);
        highlight(src, audio.currentTime);
      });
      for (const type of ['play', 'pause', 'ended']) {
        audio.addEventListener(type, () => { toggle.textContent = audio.paused ? '▶ Play' : '⏸ Pause'; });
      }
    }
    audio.playbackRate = rate;
    return audio;
  };
  const play = () => {
    if (active && active !== audio) active.pause();
    active = load();
    audio.play().catch(() => {});
  };

  toggle.addEventListener('click', () => (audio && !audio.paused ? audio.pause() : play()));
  speed.addEventListener('click', () => {
    rate = rate === 1 ? 0.75 : 1;
    speed.textContent = `${rate}×`;
    if (audio) audio.playbackRate = rate;
  });
  seek.addEventListener('input', () => {
    const a = load();
    if (a.duration) a.currentTime = (Number(seek.value) / 100) * a.duration;
  });
  return { el, playFrom: (seconds) => { load().currentTime = seconds; play(); } };
}

let snippet = null;

/** Play one stretch of a recording (the model voice for a sentence). */
export function playSegment(source, start, end) {
  snippet ??= track(new Audio());
  const src = audioSrc(source);
  const begin = () => {
    snippet.currentTime = start;
    snippet.ontimeupdate = () => { if (snippet.currentTime >= end) snippet.pause(); };
    snippet.play().catch(() => {});
  };
  if (snippet.getAttribute('src') === src && snippet.readyState > 0) return begin();
  snippet.src = src;
  snippet.addEventListener('loadedmetadata', begin, { once: true });
}
