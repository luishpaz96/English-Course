// WebSocket client with exponential back-off reconnection (SPEC §14).

export class Connection {
  /** hello(): the greeting sent on every (re)connection, or null to stay quiet. */
  constructor({ hello, onMessage, onStatus, onAudio }) {
    this.onAudio = onAudio || (() => {});
    this.hello = hello;
    this.onMessage = onMessage;
    this.onStatus = onStatus || (() => {});
    this.delay = 500;
    this.stopped = false;
    this.open();
  }

  open() {
    if (this.stopped) return;
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.addEventListener('open', () => {
      this.delay = 500;
      this.onStatus(true);
      this.greet();
    });
    ws.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') return this.onAudio(event.data);
      const { t, ...payload } = JSON.parse(event.data);
      this.onMessage(t, payload);
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws || this.stopped) return;
      this.onStatus(false);
      this.timer = setTimeout(() => this.open(), this.delay);
      this.delay = Math.min(this.delay * 2, 8000);
    });
  }

  greet() {
    const msg = this.hello();
    if (msg) this.send('hello', msg);
  }

  send(t, payload = {}) {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ t, ...payload }));
    return true;
  }

  sendAudio(frame) {
    // Skip frames rather than queueing them when the network is slow.
    if (this.ws?.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 32 * 1024) this.ws.send(frame);
  }

  /** Drop the current socket and start again (used after being removed or a class ending). */
  restart() {
    clearTimeout(this.timer);
    const old = this.ws;
    this.ws = null;
    old?.close();
    this.stopped = false;
    this.open();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.ws?.close();
  }
}
