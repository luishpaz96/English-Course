// Microphone capture and voice playback (SPEC §6). The same engine runs in both apps.
import { createVad, decodeFrame, encodeFrame, levelByte, rms } from './codec.js';

// Set by the end-to-end tests: frames are counted and silence is not filtered out.
const TEST = Boolean(window.__SE_TEST__);
const stats = TEST ? (window.__seAudio = { sent: 0, received: {}, played: 0 }) : null;

export const GUARD_LEVEL = 0.06;

const storedVolume = () => {
  const v = Number(localStorage.getItem('se.volume') ?? 1);
  return v >= 0 && v <= 1.5 ? v : 1;
};

export const micProblem = (err) => {
  if (!window.isSecureContext || !navigator.mediaDevices) return 'The microphone only works on the secure link (https://). Open the link your teacher shared.';
  if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') return 'Allow the microphone in your browser settings, then press “Try again”.';
  if (err?.name === 'NotFoundError') return 'No microphone was found. Plug one in, then press “Try again”.';
  if (err?.name === 'NotReadableError') return 'Another app is using the microphone. Close it, then press “Try again”.';
  return 'The microphone could not be started. Press “Try again”.';
};

export class AudioEngine {
  /** send(Uint8Array), onSpeaking(shortId | 'self', level), onChange() when status or errors change. */
  constructor({ send, onSpeaking, onChange, isPlaying }) {
    this.isPlaying = isPlaying || (() => false);
    // Echo guard: while this device is playing a voice, only louder speech is sent.
    this.guard = true;
    this.lastVoice = 0;
    this.send = send;
    this.onSpeaking = onSpeaking || (() => {});
    this.onChange = onChange || (() => {});
    this.context = null;
    this.ready = null;
    this.stream = null;
    this.opening = null;
    this.wantMic = false;
    this.error = '';
    this.seq = 0;
    this.vad = createVad(TEST ? { threshold: -1 } : {});
    this.volume = storedVolume();
  }

  /** True once the browser lets us play sound. */
  get running() { return this.context?.state === 'running'; }

  get supported() { return Boolean(window.AudioContext && window.AudioWorkletNode); }

  /** Must first be called from a click or tap (iOS Safari). Safe to call again. */
  unlock() {
    if (!this.supported) {
      this.error = window.isSecureContext ? 'This browser cannot play the voice chat.' : micProblem();
      return Promise.resolve(false);
    }
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      this.context.addEventListener('statechange', () => this.onChange());
      this.ready = this.build().then(() => true, (err) => {
        console.warn('Audio could not start', err);
        this.error = 'The voice chat could not start. Reload the page.';
        return false;
      });
    }
    if (this.context.state !== 'running') this.context.resume().catch(() => {});
    return this.ready;
  }

  async build() {
    const ctx = this.context;
    await Promise.all([
      ctx.audioWorklet.addModule('/shared/capture-worklet.js'),
      ctx.audioWorklet.addModule('/shared/playback-worklet.js'),
    ]);
    this.player = new AudioWorkletNode(ctx, 'se-playback', { numberOfInputs: 0, outputChannelCount: [1] });
    this.player.port.onmessage = ({ data }) => { if (stats) stats.played = data.played; };
    this.gain = ctx.createGain();
    this.gain.gain.value = this.volume;
    this.player.connect(this.gain).connect(ctx.destination);
  }

  setVolume(value) {
    this.volume = value;
    localStorage.setItem('se.volume', String(value));
    if (this.gain) this.gain.gain.value = value;
  }

  /** A binary frame from the server. */
  receive(buffer) {
    const frame = decodeFrame(buffer);
    if (!frame) return;
    if (stats) {
      stats.received[frame.source] = (stats.received[frame.source] || 0) + 1;
      stats.peak = Math.max(stats.peak || 0, frame.level);
    }
    this.onSpeaking(frame.source, frame.level);
    if (frame.level > 30) this.lastVoice = Date.now();
    if (this.player && this.running) this.player.port.postMessage({ source: frame.source, samples: frame.samples }, [frame.samples.buffer]);
  }

  /** Turn sending on or off. The first time, the browser asks for permission. */
  async setMic(on) {
    this.wantMic = on;
    if (!on) {
      for (const track of this.stream?.getTracks() || []) track.enabled = false;
      this.onSpeaking('self', 0);
      return;
    }
    if (this.error) return; // wait for "Try again"
    if (!(await this.unlock())) return this.onChange();
    if (!this.stream) {
      this.opening ??= this.openMic();
      await this.opening;
      this.opening = null;
    }
    for (const track of this.stream?.getTracks() || []) track.enabled = this.wantMic;
  }

  async openMic() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('insecure');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const source = this.context.createMediaStreamSource(stream);
      const capture = new AudioWorkletNode(this.context, 'se-capture', { channelCount: 1, channelCountMode: 'explicit' });
      capture.port.onmessage = ({ data }) => this.captured(data);
      // The silent connection keeps the capture node running in every browser.
      const silent = this.context.createGain();
      silent.gain.value = 0;
      source.connect(capture).connect(silent).connect(this.context.destination);
      // A headset unplugged mid-class: reopen next time.
      stream.getAudioTracks()[0].addEventListener('ended', () => {
        this.stream = null;
        this.error = 'The microphone was disconnected. Press “Try again”.';
        this.onChange();
      });
      this.stream = stream;
      this.nodes = [source, capture, silent];
    } catch (err) {
      this.error = micProblem(err);
    }
    this.onChange();
  }

  captured(samples) {
    if (!this.wantMic) return;
    const value = rms(samples);
    const level = levelByte(value);
    this.onSpeaking('self', level);
    const playing = this.guard && !TEST && (Date.now() - this.lastVoice < 300 || this.isPlaying());
    for (const frame of this.vad(samples, value, playing ? GUARD_LEVEL : undefined)) {
      this.send(encodeFrame(frame, levelByte(rms(frame)), this.seq));
      this.seq = (this.seq + 1) & 0xffff;
      if (stats) stats.sent += 1;
    }
  }

  retry() {
    this.error = '';
    this.onChange();
    return this.setMic(this.wantMic);
  }

  /** Release the microphone (class ended or left). */
  release() {
    this.wantMic = false;
    this.error = '';
    for (const track of this.stream?.getTracks() || []) track.stop();
    for (const node of this.nodes || []) node.disconnect();
    this.stream = null;
    this.nodes = null;
  }
}
