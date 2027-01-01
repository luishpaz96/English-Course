// The decisions behind the microphone, kept free of browser objects so they can be tested.

/** Browsers built into other apps often refuse the microphone or speech features. */
export function inAppBrowser(ua) {
  if (/FBAN|FBAV|Instagram|Line\/|WhatsApp|TikTok|musical_ly/i.test(ua)) return true;
  // An iOS web view inside an app: WebKit without "Safari" (Chrome and Firefox on iOS do say it).
  return /iPhone|iPad|iPod/.test(ua) && /AppleWebKit/.test(ua) && !/Safari\//.test(ua);
}

export const SAFARI_ADVICE = 'On iPhone, open this link in Safari for the microphone and captions.';
export const BRAVE_ADVICE = 'Brave blocks speech recognition and may block the microphone. Use Safari (iPhone) or Chrome (Android).';

/**
 * Which browser to use instead, or null. Brave can't be told apart by its user agent
 * (it says Safari or Chrome), hence the separate flag for navigator.brave.
 */
export function browserAdvice(ua, { brave = false, hasMedia = true } = {}) {
  if (brave) return BRAVE_ADVICE;
  if (!/iPhone|iPad|iPod/.test(ua)) return null;
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) || !/Safari\//.test(ua);
  return otherBrowser || !hasMedia ? SAFARI_ADVICE : null;
}

export function blockedHelp(ua) {
  if (/iPhone|iPad|iPod/.test(ua)) return 'iPhone: tap “aA” next to the address → Website Settings → Microphone → Allow (or Settings → Safari → Microphone).';
  if (/Android/.test(ua)) return 'Android: tap the icon left of the address → Permissions → Microphone → Allow.';
  return 'Click the icon next to the address, allow the microphone, then reload the page.';
}

const FIRST_SOUND_MS = 1500;
const SILENCE_MS = 2000;

/**
 * A working microphone never delivers exact zeros for long.
 * check() says 'wait', 'ok', 'restart' (once: reopen the capture) or 'tap' (only the student can fix it).
 */
export function createMicWatch() {
  let since = 0; // start, or the last sample that was not zero
  let heard = false;
  let restarted = false;
  return {
    get heard() { return heard; },
    /** fresh: the student tapped, so one automatic restart is allowed again. */
    start(now, { fresh = true } = {}) {
      since = now;
      heard = false;
      if (fresh) restarted = false;
    },
    sample(value, now) {
      if (value > 0) { since = now; heard = true; }
    },
    check(now) {
      const quiet = now - since;
      if (!heard) {
        if (quiet <= FIRST_SOUND_MS) return 'wait';
        return 'tap';
      }
      if (quiet <= SILENCE_MS) return 'ok';
      if (restarted) return 'tap';
      restarted = true;
      return 'restart';
    },
  };
}

/** The line under the hand button. */
export function micStatus({ mutedByTeacher, may, selfMuted, blocked, error, pending, needsTap, live, handRaised }) {
  if (mutedByTeacher) return 'Muted by your teacher';
  if (blocked) return 'Blocked';
  if (may && !selfMuted) {
    if (error) return 'Microphone off';
    if (pending) return 'Waiting for permission…';
    if (needsTap) return 'Tap to turn on';
    return live ? 'Microphone on' : 'Turning on…';
  }
  if (may) return 'Microphone off';
  return handRaised ? 'Hand raised' : 'Listening';
}
