// Decides who hears each audio frame (SPEC §6). Pure: no sockets.

export const FRAME_TYPE = 0x01;
export const SAMPLES = 320; // 20 ms of μ-law at 16 kHz
export const CLIENT_FRAME = 4 + SAMPLES;

/** May this participant be heard right now? */
export function maySend(room, sender) {
  return Boolean(sender?.online) && room.maySpeak(sender.id);
}

/** Ids of everyone who should receive a frame from this sender. */
export function recipients(room, senderId) {
  const sender = room.participants.get(senderId);
  if (!maySend(room, sender)) return [];
  const everywhere = sender.role === 'host' && sender.broadcasting;
  return [...room.participants.values()]
    .filter((p) => p.id !== senderId && p.online && (everywhere || p.space === sender.space))
    .map((p) => p.id);
}

/** [type, level, seq LE, payload] -> [type, level, seq LE, source shortId LE, payload] */
export function outgoing(frame, shortId) {
  const out = Buffer.alloc(frame.length + 2);
  frame.copy(out, 0, 0, 4);
  out.writeUInt16LE(shortId, 4);
  frame.copy(out, 6, 4);
  return out;
}

export function route(room, senderId, frame) {
  if (!room || frame.length !== CLIENT_FRAME || frame[0] !== FRAME_TYPE) return null;
  const to = recipients(room, senderId);
  if (!to.length) return null;
  return { to, data: outgoing(frame, room.participants.get(senderId).shortId) };
}

/** Token bucket: a microphone produces 50 frames a second, so anything far above that is dropped. */
export function createLimiter({ rate = 75, burst = 150, now = Date.now } = {}) {
  let tokens = burst;
  let last = now();
  return () => {
    const t = now();
    tokens = Math.min(burst, tokens + ((t - last) / 1000) * rate);
    last = t;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
