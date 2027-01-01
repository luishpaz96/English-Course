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

## Audio generation
```
python tools/tts/make_audio.py --models DIR            # dialogues, listening sections, exam scripts
python tools/tts/make_audio.py --dry-run               # cast and estimated length
```
Writes `content/audio/<id>/<section>.mp3` + `.cues.json`; exam parts are `part-N`. Unchanged sections are skipped,
so rerun it after editing content or `voices.json`. The server picks the files up without a restart
(reload the page). `--readings` also records reading texts.

## Milestone 3 (done)
* Server: `features.js` (captions, chat, media, pronunciation, tunnel, export), `media.js`, `pron-items.js`,
  `export.js`, `tunnel.js`.
* Client: `shared/speech.js`, `player.js`, `shared-media.js`, `captions.js`, `chat.js`, `pron-view.js`.
* Speech recognition needs Chrome, Edge or Safari and internet; the browser sends the audio to its vendor's
  service. Android phones may not allow recognition and the voice chat to use the microphone at once (untested).
* The online link downloads `cloudflared` into `bin/` the first time. Anyone with the link and the class code
  can join; lock the class once everyone is in.
* Transcripts: `data/transcripts/`. A CSV of the class is also written to `data/results/` when it ends.
* Recordings are served to anyone who knows their address, including exam listening files.

## Milestone 4 (done): Windows package, safety, polish
* `npm run package` (`tools/package/build.js`): esbuild bundle → Node SEA blob → injected with postject into
  the official `node-win-x64@22.24.0` binary from npm (signature removed), zipped with `public/` and `content/`.
  The build must run on Node 22.24.0. `-- --target linux` builds a testable twin:
  `node tools/package/smoke.js linux`. The Windows exe itself has never been run.
* Packaged app: files next to the executable; `data/` there or in `%APPDATA%\SaturdayEnglish`; busy ports
  move to the next free one.
* Recordings need the class token (cookie set on join) while the online link is on. Exam recordings are
  always limited to the teacher, and to students while the teacher is playing them.
* Exam parts get ids `part-N` unless the JSON gives one; recordings are `content/audio/<examId>/<partId>.mp3`.

## Release steps
1. Finish the content, then `npm test`.
2. `python tools/tts/make_audio.py --models DIR` (records what is new, including exam scripts).
3. `npm run package` — it warns about texts that still have no recording.

## Still open
* `start-*.bat/.command/.sh` launchers (the packaged exe replaces them on Windows).
* Code signing of the executable.

## Recorded audio: how numbers are read

`tools/tts/make_audio.py` rewrites prices, phone and reference numbers, times, room/platform/flight/bus numbers, years and titles into words before synthesis (`speakable()`). If a line is still read wrongly, add `"say": "..."` to that dialogue line: the voice reads it as written, and students still see `text`. Only sections whose spoken text changes are recorded again.

## Network

`server/net.js` ranks LAN addresses; the teacher's pick is stored in `data/settings.json`. The certificate in `data/certs` is remade when the set of addresses changes. Teacher-only WebSocket messages are listed in `MESSAGES` (server/ws.js).

## Whiteboard

The model is `public/shared/board-state.js` (used by the server and both apps), permissions and validation are in `server/board.js`, drawing in `board-draw.js`. Boards are saved per unit in `data/board/`, pictures in `data/board/images/`. Coordinates are fractions of a 16:10 page.
