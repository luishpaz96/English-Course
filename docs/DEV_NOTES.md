# Developer notes

## Run
```
cd classroom && npm install && npm start     # PORT, HTTPS_PORT, NO_OPEN=1, DATA_DIR, CONTENT_DIR
npm test                                     # unit tests + Playwright e2e (needs the playwright package)
```

## Milestone 1 (done)
* Server: `server/` — `room.js` is the pure state machine, `ws.js` does validation, permissions and broadcasting.
* Front end: `public/shared/` (renderers, grading, WebSocket client), `public/host/`, `public/student/`.
* Content is re-read when files change; a browser reload (or changing unit) shows the new version.

## Decisions beyond the spec
* Answers typed during a pushed exercise are sent as drafts (`final:false`): the teacher's grid updates live,
  the student sees marks only after submitting. A submitted exercise is locked; self-study can be retried.
* Exams: students see no marks until the teacher reveals the answers. Each exam writing section gets a text box;
  the teacher types the points for parts with nothing to auto-grade (writing, speaking). `close` counts half.
* Self-study is refused for the exercise the teacher is currently running.
* Extra messages: `createClass`, `setUnit`, `lock`, `end`, `open`/`lesson`, `score`, `results`.
* All content goes over the WebSocket; there is no HTTP content endpoint.

## Milestone 2 (done): voice and breakout rooms
* Client: `shared/audio-engine.js` + `capture-worklet.js`, `playback-worklet.js`, `codec.js` (μ-law, VAD, frames).
  Server: `audio-router.js` (pure). Frames from people who may not speak are dropped on the server.
* The microphone is requested the first time someone may speak, then kept (disabled) until they leave.
  Before that first permission the student's banner says the microphone is off.
* Slow connections: frames are skipped (client and server) instead of queued, so delay does not build up.
* Rooms keep their assignments after closing. Muting blocks a student until unmuted, given the floor,
  moved between rooms or open mic is toggled.
* `window.__SE_TEST__` (set by the e2e test only) disables voice detection and counts frames in `window.__seAudio`.
* Extra messages: `breakout`, `voiceBroadcast`, `speaking` (levels from rooms the teacher is not in).
* Windows: the first `npm start` triggers a firewall prompt; allow Node.js on private networks.

## For milestone 3
* Not built yet: captions, transcript, chat, pronunciation scoring (rooms only show the sentence list),
  synchronized media, YouTube share, tunnel, CSV export, launchers, `package` script, `tunnel.js`.
