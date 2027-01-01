// Shared media state: what the whole class is listening to or watching. Pure.

export function parseTime(value) {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(String(value || ''));
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
}

/** -> { videoId, start } for a YouTube video link, otherwise null. */
export function parseYouTube(link) {
  let url;
  try { url = new URL(String(link).trim()); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1];
  }
  if (!/^[\w-]{11}$/.test(id || '')) return null;
  return { videoId: id, start: parseTime(url.searchParams.get('t') || url.searchParams.get('start')) };
}

/** A link to share: YouTube videos are embedded, other web pages shown as a card. */
export function sharedLink(link, title = '') {
  const yt = parseYouTube(link);
  if (yt) return { kind: 'youtube', videoId: yt.videoId, url: `https://www.youtube.com/watch?v=${yt.videoId}`, title, at: yt.start, nonce: 0 };
  let url;
  try { url = new URL(String(link).trim()); } catch { return null; }
  return /^https?:$/.test(url.protocol) ? { kind: 'link', url: url.href, title: title || url.hostname } : null;
}

export const position = (audio, now) => audio.position + (audio.playing ? Math.max(0, now - audio.updatedAt) / 1000 : 0);

/**
 * Apply a play / pause / seek / stop to the synchronised audio. `track` ({ src, title }) is
 * only given with "play"; it was resolved from the content, never taken from the client.
 */
export function audioCommand(audio, { op, at }, track, now) {
  if (op === 'stop') return null;
  const valid = Number.isFinite(at) && at >= 0;
  if (op === 'play') {
    const source = track || audio;
    if (!source) return audio;
    const resume = audio && audio.src === source.src ? position(audio, now) : 0;
    return { src: source.src, title: source.title, playing: true, position: valid ? at : resume, updatedAt: now };
  }
  if (!audio) return null;
  if (op === 'pause') return { ...audio, playing: false, position: valid ? at : position(audio, now), updatedAt: now };
  if (op === 'seek' && valid) return { ...audio, position: at, updatedAt: now };
  return audio;
}
