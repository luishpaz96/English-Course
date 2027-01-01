// Who may fetch recordings. Pure: no HTTP here.
import { randomBytes } from 'node:crypto';

export const newToken = () => randomBytes(18).toString('base64url');

export function cookies(header = '') {
  return Object.fromEntries(String(header).split(';').map((part) => part.trim().split('=')).filter((p) => p.length === 2));
}

/**
 * Class recordings are open on the local network, but need the class token while the
 * public link is on. Exam listening files are stricter: the teacher, or a student while
 * the teacher is playing that very file.
 */
export function mayFetchAudio({ file, token, room, online, isExam }) {
  const host = Boolean(room) && token.host === room.tokens.host;
  const member = host || (Boolean(room) && token.student === room.tokens.student);
  if (isExam) return host || (member && room.media.audio?.src === `/audio/${file}`);
  return !online || member;
}
