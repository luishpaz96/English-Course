// One jitter buffer per speaker, mixed and resampled from 16 kHz to the device rate.
const SOURCE_RATE = 16000;
const START = 3; // frames buffered before a voice starts
const MAX = 10; // older frames are dropped beyond this

class Playback extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = SOURCE_RATE / sampleRate; // source samples per output sample
    this.sources = new Map();
    this.played = 0;
    this.port.onmessage = ({ data }) => this.push(data.source, data.samples);
  }

  push(id, samples) {
    let s = this.sources.get(id);
    if (!s) this.sources.set(id, (s = { queue: [], playing: false, frame: null, pos: 0, idle: 0 }));
    s.queue.push(samples);
    while (s.queue.length > MAX) s.queue.shift();
    if (!s.playing && s.queue.length >= START) s.playing = true;
    s.idle = 0;
  }

  nextSample(s) {
    while (!s.frame || s.pos >= s.frame.length) {
      if (s.frame) s.pos -= s.frame.length;
      s.frame = s.queue.shift() || null;
      if (!s.frame) { // underrun: silence until enough has arrived again
        s.playing = false;
        s.pos = 0;
        return 0;
      }
      this.played += 1;
      if (this.played % 25 === 0) this.port.postMessage({ played: this.played });
    }
    const i = Math.floor(s.pos);
    const a = s.frame[i];
    const b = i + 1 < s.frame.length ? s.frame[i + 1] : s.queue[0]?.[0] ?? a;
    const value = a + (b - a) * (s.pos - i);
    s.pos += this.step;
    return value;
  }

  process(inputs, outputs) {
    const output = outputs[0];
    const mix = output[0];
    for (const [id, s] of this.sources) {
      if (!s.playing) {
        if (++s.idle > 4000) this.sources.delete(id);
        continue;
      }
      for (let i = 0; i < mix.length && s.playing; i++) mix[i] += this.nextSample(s);
    }
    for (let i = 0; i < mix.length; i++) mix[i] = Math.max(-1, Math.min(1, mix[i]));
    for (let c = 1; c < output.length; c++) output[c].set(mix);
    return true;
  }
}

registerProcessor('se-playback', Playback);
