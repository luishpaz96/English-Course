// Microphone → 16 kHz mono, posted to the page in 20 ms frames (320 samples).
const TARGET = 16000;
const FRAME = 320;

class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / TARGET; // input samples per output sample
    this.frame = new Float32Array(FRAME);
    this.filled = 0;
    this.sum = 0;
    this.weight = 0;
    this.need = this.ratio;
  }

  emit(value) {
    this.frame[this.filled++] = value;
    if (this.filled < FRAME) return;
    this.port.postMessage(this.frame, [this.frame.buffer]);
    this.frame = new Float32Array(FRAME);
    this.filled = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    // Each output sample is the average of the input it covers (a simple anti-alias filter).
    for (const x of channel) {
      let available = 1;
      while (available > 1e-9) {
        const take = Math.min(available, this.need);
        this.sum += x * take;
        this.weight += take;
        this.need -= take;
        available -= take;
        if (this.need <= 1e-9) {
          this.emit(this.sum / this.weight);
          this.sum = 0;
          this.weight = 0;
          this.need = this.ratio;
        }
      }
    }
    return true;
  }
}

registerProcessor('se-capture', Capture);
