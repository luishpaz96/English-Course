// Microphone capture and voice playback (SPEC §6). The same engine runs in both apps.
import { createVad, decodeFrame, encodeFrame, levelByte, rms } from './codec.js';
import { blockedHelp, browserAdvice, createMicWatch } from './mic-state.js';

// Set by the end-to-end tests: frames are counted and silence is not filtered out.
const TEST = Boolean(window.__SE_TEST__);
const stats = TEST ? (window.__seAudio = { sent: 0, received: {}, played: 0 }) : null;

export const GUARD_LEVEL = 0.035;
const SPEECH_LEVEL = 0.008;
const TEST_MS = 8000;

const storedVolume = () => {
  const v = Number(localStorage.getItem('se.volume') ?? 1);
  return v >= 0 && v <= 1.5 ? v : 1;
};

const isBlocked = (err) => err?.name === 'NotAllowedError' || err?.name === 'SecurityError';

const getMic = () => (navigator.mediaDevices?.getUserMedia
  ? navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  : Promise.reject(new Error('insecure')));

const stopTracks = (stream) => { for (const track of stream?.getTracks() || []) track.stop(); };

/** "Use another browser", when this one is known to get in the way of the microphone. */
export const micAdvice = () => browserAdvice(navigator.userAgent, {
  brave: Boolean(navigator.brave),
  hasMedia: !window.isSecureContext || Boolean(navigator.mediaDevices?.getUserMedia),
});

export const micProblem = (err) => {
  // A missing device or one in use has nothing to do with the browser.
  if (window.isSecureContext && !['NotFoundError', 'NotReadableError'].includes(err?.name) && micAdvice()) return micAdvice();
  if (!window.isSecureContext || !navigator.mediaDevices) return 'The microphone only works on the secure link (https://). Open the link your teacher shared.';
  if (isBlocked(err)) return `The microphone is blocked. ${blockedHelp(navigator.userAgent)} Then press “Try again”.`;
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
    this.blocked = false;
    this.pending = false; // waiting for the permission question
    this.needsTap = false; // only a tap by the user can get the microphone going
    this.watch = createMicWatch();
    this.timer = null;
    this.test = null;
    this.seq = 0;
    this.vad = createVad(TEST ? { threshold: -1 } : {});
    this.volume = storedVolume();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.resume(); });
  }

  /** The microphone is really delivering sound. */
  get live() { return Boolean(this.wantMic && this.stream && !this.needsTap && !this.error && this.running && this.watch.heard); }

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
      const context = this.context;
      context.addEventListener('statechange', () => {
        if (context !== this.context) return;
        this.resume(); // iOS "interrupted" (a call, another app) often recovers by itself
        this.onChange();
      });
      this.ready = this.build().then(() => true, (err) => {
        console.warn('Audio could not start', err);
        this.error = 'The voice chat could not start. Reload the page.';
        return false;
      });
    }
    this.resume();
    return this.ready;
  }

  /** Without a tap this may simply stay pending, so nothing waits for it. */
  resume() {
    if (this.context && this.context.state !== 'running' && this.context.state !== 'closed') this.context.resume().catch(() => {});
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
    const was = this.wantMic;
    this.wantMic = on;
    if (!on) {
      for (const track of this.stream?.getTracks() || []) track.enabled = false;
      this.needsTap = false;
      clearInterval(this.timer);
      this.timer = null;
      this.onSpeaking('self', 0);
      return;
    }
    this.endTest();
    if (this.error) return; // wait for "Try again"
    if (!(await this.unlock())) return this.onChange();
    if (!this.stream) {
      this.opening ??= this.openMic();
      await this.opening;
      this.opening = null;
    }
    for (const track of this.stream?.getTracks() || []) track.enabled = this.wantMic;
    if (this.wantMic && this.stream && (!was || !this.timer)) this.startWatch();
  }

  async openMic() {
    this.pending = true;
    this.onChange();
    try {
      this.adopt(await getMic());
    } catch (err) {
      this.fail(err);
    }
    this.pending = false;
    this.onChange();
  }

  fail(err) {
    this.blocked = isBlocked(err);
    this.error = micProblem(err);
    this.needsTap = this.wantMic; // some browsers only ask (or agree) after a tap
  }

  /** Use this stream: the capture graph is built only once the microphone is open (iOS). */
  adopt(stream) {
    this.disconnect();
    const source = this.context.createMediaStreamSource(stream);
    const capture = new AudioWorkletNode(this.context, 'se-capture', { channelCount: 1, channelCountMode: 'explicit' });
    capture.port.onmessage = ({ data }) => this.captured(data);
    // The silent connection keeps the capture node running in every browser.
    const silent = this.context.createGain();
    silent.gain.value = 0;
    source.connect(capture).connect(silent).connect(this.context.destination);
    // A headset unplugged mid-class: reopen next time.
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      if (this.stream !== stream) return;
      this.stream = null;
      this.error = 'The microphone was disconnected. Press “Try again”.';
      this.onChange();
    });
    this.stream = stream;
    this.nodes = [source, capture, silent];
    this.announced = false;
  }

  disconnect() {
    for (const node of this.nodes || []) node.disconnect();
    this.nodes = null;
  }

  drop() {
    this.disconnect();
    stopTracks(this.stream);
    this.stream = null;
  }

  startWatch(options) {
    this.watch.start(Date.now(), options);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.checkMic(), 250);
  }

  checkMic() {
    if (!this.wantMic || !this.stream || this.opening) return;
    let verdict = this.watch.check(Date.now());
    if (!this.running) {
      this.resume();
      if (verdict !== 'wait') verdict = 'tap';
    }
    if (verdict === 'restart') return this.restart();
    if (verdict === 'tap' && !this.needsTap) {
      this.needsTap = true;
      this.onChange();
    }
  }

  async restart() {
    this.drop();
    this.opening = this.openMic();
    await this.opening;
    this.opening = null;
    if (this.wantMic && this.stream) this.startWatch({ fresh: false });
  }

  /**
   * Open the microphone from inside a tap. The browser calls that need the gesture
   * (resume and getUserMedia) are made before anything is awaited.
   */
  async openInTap() {
    this.unlock();
    const stream = await getMic();
    const rate = stream.getAudioTracks()[0].getSettings?.().sampleRate;
    // A context that is stuck, silent or at another rate than the microphone is replaced.
    if (!this.running || this.needsTap || (rate && rate !== this.context.sampleRate)) await this.renewContext();
    else await this.ready;
    return stream;
  }

  async renewContext() {
    const old = this.context;
    this.disconnect();
    this.context = null;
    old?.close().catch(() => {});
    if (!(await this.unlock())) throw new Error('no audio');
  }

  /** The "Tap to turn on your microphone" button. */
  async tap() {
    this.error = '';
    this.blocked = false;
    this.endTest();
    this.drop();
    this.pending = true;
    this.onChange();
    this.opening = (async () => {
      try {
        const stream = await this.openInTap();
        this.adopt(stream);
        this.needsTap = false;
      } catch (err) {
        this.fail(err);
      }
    })();
    await this.opening;
    this.opening = null;
    this.pending = false;
    for (const track of this.stream?.getTracks() || []) track.enabled = this.wantMic;
    if (this.wantMic && this.stream) this.startWatch();
    this.onChange();
  }

  /**
   * "Test microphone": shows the level for a few seconds and sends nothing to anyone.
   * update({ state: 'asking' | 'listening' | 'done' | 'error', level, heard, message })
   */
  async testMic(update) {
    if (this.test) return;
    const test = (this.test = { update, heard: false });
    update({ state: 'asking', level: 0, heard: false });
    const shared = this.wantMic && this.stream; // already on: listen to it, don't open a second one
    try {
      if (!shared) this.drop();
      test.stream = shared ? this.stream : await this.openInTap();
      test.own = !shared;
      if (this.test !== test) return test.own ? stopTracks(test.stream) : undefined;
      this.error = '';
      this.blocked = false;
      const source = this.context.createMediaStreamSource(test.stream);
      const meter = this.context.createAnalyser();
      const silent = this.context.createGain();
      silent.gain.value = 0;
      source.connect(meter).connect(silent).connect(this.context.destination);
      test.nodes = [source, meter, silent];
      const samples = new Float32Array(meter.fftSize);
      test.poll = setInterval(() => {
        meter.getFloatTimeDomainData(samples);
        const value = rms(samples);
        test.heard ||= value > SPEECH_LEVEL;
        update({ state: 'listening', level: levelByte(value), heard: test.heard });
      }, 60);
      test.end = setTimeout(() => this.endTest(), TEST_MS);
      this.onChange();
    } catch (err) {
      this.blocked = isBlocked(err);
      this.test = null;
      update({ state: 'error', level: 0, heard: false, message: micProblem(err) });
      this.onChange();
    }
  }

  endTest() {
    const test = this.test;
    if (!test) return;
    this.test = null;
    clearInterval(test.poll);
    clearTimeout(test.end);
    for (const node of test.nodes || []) node.disconnect();
    if (test.own) stopTracks(test.stream);
    test.update({ state: 'done', level: 0, heard: test.heard });
  }

  captured(samples) {
    if (!this.wantMic) return;
    const value = rms(samples);
    this.watch.sample(value, Date.now());
    if (value > 0 && this.running && (this.needsTap || !this.announced)) {
      this.needsTap = false;
      this.announced = true;
      this.onChange();
    }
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
    return this.tap();
  }

  /** Release the microphone (class ended or left). */
  release() {
    this.wantMic = false;
    this.error = '';
    this.blocked = false;
    this.needsTap = false;
    clearInterval(this.timer);
    this.timer = null;
    this.endTest();
    this.drop();
  }
}
