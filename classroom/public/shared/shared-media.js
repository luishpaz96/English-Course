// What the teacher plays or shows to everyone: synchronised audio, a YouTube video or a link.
import { h, fill, clock } from './dom.js';
import { audioSrc, highlight, track } from './player.js';

const mmss = (text) => {
  const m = /^\s*(?:(\d+):)?(\d+)\s*$/.exec(text);
  return m ? Number(m[1] || 0) * 60 + Number(m[2]) : null;
};

/** @param opts { isHost, send(t, payload) } -> { audioBar, videoBox, update(media), unlock() } */
export function createSharedMedia({ isHost, send }) {
  const audio = track(new Audio());
  audio.preload = 'auto';
  let state = null; // the server's description of the audio
  let skew = 0;
  let videoKey = '';

  const title = h('strong', {});
  const time = h('span', { class: 'muted' });
  const tap = h('button', { type: 'button', class: 'btn primary small', hidden: true, onclick: () => apply() }, '▶ Tap to listen');
  const control = (op, extra = {}) => send('media', { kind: 'audio', op, ...extra });
  const toggle = h('button', { type: 'button', class: 'btn small', onclick: () => control(state.playing ? 'pause' : 'play') });
  const seek = h('input', {
    type: 'range', min: 0, max: 100, step: 0.5, value: 0, 'aria-label': 'Position for everyone',
    onchange: () => { if (audio.duration) control('seek', { at: (Number(seek.value) / 100) * audio.duration }); },
  });
  const audioBar = h('div', { class: 'sharedaudio', hidden: true }, h('span', { 'aria-hidden': 'true' }, '📻'), title,
    isHost ? [toggle, seek] : null, time, tap,
    isHost ? h('button', { type: 'button', class: 'btn small', onclick: () => control('stop') }, 'Stop') : null);
  const videoBox = h('div', { class: 'sharedvideo', hidden: true });

  const target = () => state.position + (state.playing ? Math.max(0, Date.now() + skew - state.updatedAt) / 1000 : 0);

  function apply() {
    if (!state || audio.readyState === 0) return;
    const at = Math.min(target(), audio.duration || Infinity);
    if (Math.abs(audio.currentTime - at) > (state.playing ? 0.5 : 0.05)) audio.currentTime = at;
    if (state.playing && at < (audio.duration || Infinity)) {
      audio.play().then(() => { tap.hidden = true; }, () => { tap.hidden = false; });
    } else audio.pause();
  }
  audio.addEventListener('loadedmetadata', apply);
  audio.addEventListener('timeupdate', () => {
    time.textContent = clock(audio.currentTime * 1000);
    if (audio.duration && document.activeElement !== seek) seek.value = (100 * audio.currentTime) / audio.duration;
    if (state) highlight(state.src, audio.currentTime);
  });
  // Keep devices together if one of them stalled.
  setInterval(() => { if (state?.playing && !audio.paused && Math.abs(audio.currentTime - target()) > 0.8) apply(); }, 3000);

  function updateAudio(next) {
    state = next;
    audioBar.hidden = !next;
    if (!next) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      return;
    }
    title.textContent = isHost ? `Playing for everyone: ${next.title}` : `Your teacher is playing: ${next.title}`;
    toggle.textContent = next.playing ? '⏸ Pause' : '▶ Play';
    const src = audioSrc(next.src);
    if (audio.getAttribute('src') !== src) {
      audio.src = src;
      audio.load();
    } else apply();
  }

  function updateVideo(video) {
    const key = video ? `${video.kind}|${video.url}|${video.nonce}` : '';
    videoBox.hidden = !video;
    if (key === videoKey) return;
    videoKey = key;
    if (!video) return fill(videoBox);
    const youtube = video.kind === 'youtube';
    const at = Math.floor(video.at || 0);
    const from = h('input', { type: 'text', size: 5, placeholder: 'mm:ss', 'aria-label': 'Play from (mm:ss)' });
    fill(videoBox, h('div', { class: 'card' },
      h('p', { class: 'eyebrow' }, isHost ? 'You are sharing' : 'Your teacher is sharing'),
      video.title ? h('h3', {}, video.title) : null,
      youtube ? h('iframe', {
        src: `https://www.youtube-nocookie.com/embed/${video.videoId}?rel=0&start=${at}${isHost ? '' : '&autoplay=1'}`,
        title: video.title || 'YouTube video', allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture',
        referrerpolicy: 'strict-origin-when-cross-origin', allowfullscreen: true,
      }) : h('p', { class: 'url' }, video.url),
      h('div', { class: 'actions' },
        h('a', { class: 'btn small', href: youtube && at ? `${video.url}&t=${at}s` : video.url, target: '_blank', rel: 'noopener noreferrer' }, youtube ? 'Open in YouTube' : 'Open link'),
        isHost && youtube ? [from, h('button', {
          type: 'button', class: 'btn small',
          onclick: () => { const s = mmss(from.value); if (s !== null) send('media', { kind: 'video', op: 'seek', at: s }); },
        }, 'Play from')] : null,
        isHost ? h('button', { type: 'button', class: 'btn small danger', onclick: () => send('media', { kind: 'video', op: 'stop' }) }, 'Stop sharing') : null)));
  }

  return {
    audioBar,
    videoBox,
    update(media) {
      if (media) skew = media.now - Date.now();
      updateAudio(media?.audio || null);
      updateVideo(media?.video || null);
    },
    /** Called from a tap: lets phones start audio later without another one. */
    unlock() { if (state?.playing && audio.paused) apply(); },
  };
}
