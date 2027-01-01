// G.711 μ-law and the audio frame layout (SPEC §6).
export const RATE = 16000;
export const SAMPLES = 320;

const BIAS = 0x84;
const CLIP = 32635;

export function encodeSample(x) {
  let s = Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  const sign = s < 0 ? 0x80 : 0;
  s = Math.min(Math.abs(s), CLIP) + BIAS;
  let exponent = 7;
  for (let mask = 0x4000; !(s & mask) && exponent > 0; mask >>= 1) exponent -= 1;
  return ~(sign | (exponent << 4) | ((s >> (exponent + 3)) & 0x0f)) & 0xff;
}

export function decodeSample(byte) {
  const u = ~byte & 0xff;
  const exponent = (u >> 4) & 0x07;
  const magnitude = ((((u & 0x0f) << 3) + BIAS) << exponent) - BIAS;
  return (u & 0x80 ? -magnitude : magnitude) / 32768;
}

export function rms(samples) {
  let sum = 0;
  for (const x of samples) sum += x * x;
  return Math.sqrt(sum / samples.length);
}

/** 0–255, with a square-root curve so quiet speech still moves the indicator. */
export const levelByte = (value) => Math.min(255, Math.round(Math.sqrt(value) * 360));

/** client → server: [0x01, level, seq LE, μ-law payload] */
export function encodeFrame(samples, level, seq) {
  const out = new Uint8Array(4 + samples.length);
  out[0] = 0x01;
  out[1] = level;
  out[2] = seq & 0xff;
  out[3] = (seq >> 8) & 0xff;
  for (let i = 0; i < samples.length; i++) out[4 + i] = encodeSample(samples[i]);
  return out;
}

/** server → client: [0x01, level, seq LE, source shortId LE, μ-law payload] */
export function decodeFrame(buffer) {
  const data = new Uint8Array(buffer);
  if (data.length <= 6 || data[0] !== 0x01) return null;
  const samples = new Float32Array(data.length - 6);
  for (let i = 0; i < samples.length; i++) samples[i] = decodeSample(data[6 + i]);
  return { level: data[1], seq: data[2] | (data[3] << 8), source: data[4] | (data[5] << 8), samples };
}

/**
 * Voice activity detection: pass frames while someone is talking, plus 300 ms after.
 * Two frames before the onset are kept so the first syllable is not clipped.
 */
export function createVad({ threshold = 0.012, hangover = 15, preroll = 2 } = {}) {
  let left = 0;
  let before = [];
  /** minimum: a higher bar while other voices are coming out of this device's speaker. */
  return (samples, level, minimum = threshold) => {
    if (level > Math.max(threshold, minimum)) left = hangover + 1;
    if (left > 0) {
      left -= 1;
      const out = [...before, samples];
      before = [];
      return out;
    }
    before = preroll ? [...before, samples].slice(-preroll) : [];
    return [];
  };
}
