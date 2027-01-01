// Speech recognition (captions, pronunciation) and speech synthesis (model voice). SPEC §9.

const Recognition = () => window.SpeechRecognition || window.webkitSpeechRecognition;
export const recognitionSupported = () => Boolean(Recognition());
export const NOTICE = 'Captions need Chrome, Edge or Safari and an internet connection.';
export const PRON_NOTICE = 'Pronunciation scoring needs Chrome, Edge or Safari and an internet connection.';

let lang = 'en-US';
export const setSpeechCourse = (course) => { lang = course === 'advanced' ? 'en-GB' : 'en-US'; };
export const speechLang = () => lang;

export const canSay = () => 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

export function say(text, rate = 0.95) {
  if (!canSay()) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(text).replace(/[*_`↗↘]/g, ''));
  utterance.lang = lang;
  utterance.rate = rate;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === lang);
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
}

/** One recogniser per page: continuous captions, paused while a pronunciation attempt runs. */
export class Recognizer {
  constructor({ onCaption, onNotice }) {
    this.onCaption = onCaption;
    this.onNotice = onNotice || (() => {});
    this.wanted = false;
    this.current = null;
    this.busy = false;
    this.blocked = false;
    this.delay = 300;
    this.lastInterim = 0;
  }

  /** Keep captioning while `on` is true. */
  setActive(on) {
    if (on === this.wanted) return;
    this.wanted = on;
    clearTimeout(this.timer);
    if (on) {
      this.blocked = false;
      this.start();
    } else this.current?.stop(); // stop(), not abort(): the last words still arrive
  }

  start() {
    if (this.current || this.busy || this.blocked || !this.wanted || !recognitionSupported()) return;
    const rec = new (Recognition())();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      this.delay = 300;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) this.onCaption(result[0].transcript, true);
        else interim += result[0].transcript;
      }
      if (interim && Date.now() - this.lastInterim > 250) {
        this.lastInterim = Date.now();
        this.onCaption(interim, false);
      }
    };
    rec.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') this.blocked = true;
      else this.delay = Math.min(this.delay * 2, 15_000);
      this.onNotice(NOTICE);
    };
    // Browsers end a "continuous" session every so often; start again while still wanted.
    rec.onend = () => {
      if (this.current === rec) this.current = null;
      if (this.wanted) this.timer = setTimeout(() => this.start(), this.delay);
    };
    this.current = rec;
    try { rec.start(); } catch { this.current = null; }
  }

  /** Listen to one sentence -> the recogniser's alternatives (empty if nothing was heard). */
  async once() {
    if (!recognitionSupported()) throw new Error(PRON_NOTICE);
    if (this.busy) return [];
    this.busy = true;
    clearTimeout(this.timer);
    this.current?.abort();
    this.current = null;
    try {
      return await new Promise((resolve, reject) => {
        const rec = new (Recognition())();
        rec.lang = lang;
        rec.continuous = false;
        rec.interimResults = false;
        rec.maxAlternatives = 5;
        let heard = [];
        const limit = setTimeout(() => rec.stop(), 12_000);
        rec.onresult = (event) => { heard = [...event.results[0]].map((a) => a.transcript); };
        rec.onerror = (event) => {
          if (event.error !== 'no-speech' && event.error !== 'aborted') {
            reject(new Error(event.error === 'not-allowed' ? 'Allow the microphone in your browser settings.' : PRON_NOTICE));
          }
        };
        rec.onend = () => { clearTimeout(limit); resolve(heard); };
        rec.start();
      });
    } finally {
      this.busy = false;
      this.start();
    }
  }
}
