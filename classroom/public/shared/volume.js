import { h } from './dom.js';

export const volumeSlider = (audio) => h('label', { class: 'volume', title: 'Volume' },
  h('span', { 'aria-hidden': 'true' }, '🔊'),
  h('input', {
    type: 'range', min: 0, max: 1.5, step: 0.05, value: audio.volume, 'aria-label': 'Volume',
    oninput: (e) => audio.setVolume(Number(e.target.value)),
  }));
