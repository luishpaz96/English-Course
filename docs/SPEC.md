# Saturday English · Live Classroom — technical specification

A local-first virtual classroom for the *Saturday English* course (A1–C2). The **teacher runs the host
app on their own computer**; it is a server. **Students join from a browser** (phone, tablet or laptop)
on the same Wi-Fi, or from anywhere through an optional secure tunnel. **The entire UI is in English.**

Content (units, exercises, dialogues, exams) comes from `classroom/content/**.json`, described in
`docs/CONTENT_SCHEMA.md`.

---

## 1. Stack and layout

* **Node.js ≥ 20, ES modules, pure-JS dependencies only** (no native addons, so it can be packaged
  as a single executable later). Allowed deps: `express`, `ws`, `selfsigned`, `qrcode`, `marked`.
  Anything else: ask the coordinator first.
* **Front end: vanilla JS (ES modules) + CSS, no build step, no CDN** — everything is served by the
  host so it works on a LAN without internet (except YouTube and the browser speech service).

```
classroom/
  package.json            # scripts: start, test, content:index, package
  server/
    index.js              # entry: HTTP :3000 + HTTPS :3443 + WebSocket /ws, prints URLs, opens the host UI
    config.js             # ports, paths, env overrides (PORT, HTTPS_PORT, NO_OPEN=1)
    certs.js              # self-signed certificate in data/certs (generated on first run, reused after)
    hostkey.js            # random host key in data/host-key.txt
    net.js                # LAN IPv4 detection (prefer 192.168.*, 10.*, 172.16–31.*)
    content.js            # loads index + units/exams; strips host-only fields for students
    room.js               # the class session state machine (participants, hands, floor, breakouts…)
    ws.js                 # WebSocket handling, message validation, broadcasting
    audio-router.js       # binary audio frame routing
    grading.js            # re-exports public/shared/grading.js for the server
    storage.js            # results + transcripts persisted in data/
    tunnel.js             # optional Cloudflare quick tunnel (cloudflared)
  public/
    index.html            # student entry (join screen) — what a phone sees at https://<ip>:3443/
    student/              # student app
    host/                 # host app (http://localhost:3000/host?key=…)
    shared/               # modules used by both: ws-client, audio-engine, worklets, speech, grading,
                          # markdown render helpers, section renderers, ui helpers, styles
    vendor/               # copied from node_modules at `npm install` (postinstall) e.g. marked.esm.js
  content/                # JSON content (read-only for the app)
  media/audio/            # generated audio files (mp3) referenced by content JSON
  tools/tts/              # audio generation (Python, Kokoro TTS) — milestone 4
  test/                   # node --test unit tests + Playwright e2e tests
  data/                   # runtime data (gitignored)
```

## 2. Connecting

* `npm start` (or the launchers) starts:
  * **HTTP on port 3000** — used by the teacher on the same computer. `localhost` is a secure context,
    so the host's microphone works.
  * **HTTPS on port 3443** with a self-signed certificate — used by students on the LAN (browsers only
    allow the microphone on secure origins). Students accept the certificate warning once.
  * The console prints the host URL and the student URLs; the host URL opens automatically in the
    default browser (`NO_OPEN=1` disables it).
* **Host authentication**: a random key is created once in `data/host-key.txt`. The host UI is
  `/host?key=<key>`; the key is kept in `sessionStorage` and sent in the WebSocket `hello`. Without the key
  nobody can become host (important when the tunnel makes the server public).
* **Student URL**: `https://<lan-ip>:3443/?code=<room code>`. The host UI shows it as text and as a **QR
  code** (generated server-side with `qrcode`, served as SVG from `/api/qr?text=…`).
* **Online mode (tunnel)**: host button *Go online*. `tunnel.js` runs `cloudflared tunnel --url
  http://localhost:3000 --no-autoupdate`, finds the binary on PATH or in `bin/`, and if missing downloads
  the right release asset from `https://github.com/cloudflare/cloudflared/releases/latest/download/`
  (`cloudflared-windows-amd64.exe`, `cloudflared-darwin-amd64.tgz` / `-arm64.tgz`,
  `cloudflared-linux-amd64` / `-arm64`). It parses the `https://….trycloudflare.com` URL from the
  process output, pushes it to the host UI (text + QR) and kills the process on *Go offline* or on exit.
  Online students use that HTTPS URL (valid certificate, no warning).

## 3. The class session

One class session (room) at a time.

* **Create**: the host picks course → level → unit (or an exam) and clicks *Start class*. The server
  creates the room with a **4-digit code**. The host can change the unit later, **lock** the room and
  **end** the class.
* **Join**: the student types a name (remembered in `localStorage`) and the code (pre-filled from the
  URL). Names are unique in the room. A `clientId` in `localStorage` lets a student refresh or reconnect
  and keep their state (hand, scores, breakout room).
* **Participant state**: `id`, `shortId` (uint16 used in audio frames), `name`, `role`
  (`host`/`student`), `online`, `micOn`, `handRaised` + `handTime`, `hasFloor`, `space`
  (`main` or a breakout id), `speaking` (level), `captionsSupported`, `lastSeen`.
* **Kick**: the host can remove a student (they see "You were removed from the class").

## 4. WebSocket protocol

One socket per client at `/ws`. **Text frames = JSON** `{ "t": "<type>", …payload }`.
**Binary frames = audio** (§6). Every JSON message from a client is validated (type, payload shape,
permissions); invalid ones are ignored.

Client → server (main ones)

| t | who | payload |
|---|---|---|
| `hello` | all | `{ role, name?, code?, clientId, hostKey? }` |
| `hand` | student | `{ up: bool }` |
| `floor` | host | `{ id, give: bool }` |
| `mode` | host | `{ openMic: bool }` — open discussion: every student in *main* may speak |
| `mute` | host | `{ id }` — forces a student's mic off |
| `mic` | all | `{ on: bool }` — report own mic state |
| `activity` | host | `{ activity }` — push an activity to students (see §7) |
| `answer` | student | `{ activityId, sectionId, answers: { n: value } , final: bool }` |
| `override` | host | `{ studentId, activityId, sectionId, n, status }` |
| `reveal` | host | `{ activityId, what: "answers" \| "script" }` |
| `captions` | host | `{ on: bool }` |
| `caption` | speaker | `{ text, final: bool }` |
| `pron` | student | `{ activityId, itemId, transcript, alternatives, score, words }` |
| `breakout` | host | `{ op: "create"\|"assign"\|"open"\|"close"\|"join"\|"leave"\|"timer"\|"broadcast", … }` |
| `media` | host | `{ op: "play"\|"pause"\|"seek"\|"stop", kind: "audio"\|"youtube", src, at }` |
| `chat` | all | `{ text, to?: "host" }` |
| `ping` | all | `{ ts }` → server answers `pong` |

Server → clients

| t | payload |
|---|---|
| `welcome` | `{ you, room, participants, content (stripped for students), activity, captionsOn, openMic, breakouts, serverTime }` |
| `state` / `participant` | incremental updates (join/leave, hand, floor, mic, space, speaking) |
| `activity` | the pushed activity (stripped for students) |
| `graded` | to the student: per-item results; to the host: a `results` update |
| `caption` | `{ from, name, text, final, space }` |
| `breakout` | rooms, assignments, timer, broadcast message |
| `media` | sync commands |
| `chat`, `toast`, `kicked`, `ended`, `error` | |

## 5. Raise hand and floor

* Students have a big **✋ Raise hand** button. Raised hands appear in the host's **queue** (ordered by
  time, showing how long they have waited). The host clicks **Give floor** / **Take floor**. Lowering a
  hand or getting the floor removes it from the queue.
* In **raise-hand mode** (default) a student in the main room can only be heard while holding the floor.
  The server enforces it by dropping their audio frames. In **open-mic mode** (toggle) all students in
  main may speak.
* The host is always audible in the space they are in. The host has a **Talk** toggle and push-to-talk
  (hold **Space**).
* Students see a clear banner: *"You have the floor — your microphone is on"*.

## 6. Voice chat (server-relayed audio)

Audio is relayed by the host server over the same WebSocket. This works identically on the LAN and
through the tunnel (no NAT traversal, no TURN), and lets the server enforce the floor and breakout rooms.

* **Capture** (`shared/capture-worklet.js`): `getUserMedia({ audio: { echoCancellation: true,
  noiseSuppression: true, autoGainControl: true } })` → AudioWorklet → resample to **16 kHz mono** →
  **20 ms frames (320 samples)** → **μ-law (G.711) 8-bit** encoding → 320-byte payload. RMS level per
  frame. **VAD**: only send frames when level > threshold, with a 300 ms hangover; never send while the
  mic is off or while the client has no permission to speak.
* **Frame format** client → server: `[0]=0x01 type, [1]=level 0–255, [2..3]=seq uint16 LE, [4..]=payload`.
  Server → client: `[0]=0x01, [1]=level, [2..3]=seq, [4..5]=source shortId uint16 LE, [6..]=payload`.
* **Routing** (`audio-router.js`): forward a frame to every *other* participant in the same space,
  only if the sender may speak there (host: always; student in main: floor or open-mic; student in a
  breakout: always unless muted). Broadcast from the host reaches every space.
* **Playback** (`shared/playback-worklet.js`): one jitter buffer per source (start after 3 frames,
  drop oldest when > 10 frames, silence on underrun), μ-law decode, resample 16 kHz → context rate, mix
  all sources, master volume.
* **Speaking indicators**: the level byte drives the talking animation next to each name (both apps).
* Recommend headphones in the UI (echo).

## 7. Activities pushed by the host

An *activity* is what the host puts on every student's screen: `{ id, kind, unitId, sectionId, … }`.

* `section` — show one section of the unit (vocab, grammar, reading, dialogue, role-play card, media,
  homework…). Dialogue/reading with `audio` show a player.
* `exercise` — an exercise section in answer mode. Students answer; the **server grades** on submit
  (per item or at the end), using `shared/grading.js`. The host sees a **live results grid**
  (student × item: ✔ correct, ≈ close, ✘ wrong, … pending) and can override any cell and *Reveal
  answers*.
* `exam` — a whole test (exam file): parts in tabs, timer optional; auto-graded parts scored; writing and
  speaking scored by the host (0–points).
* `pronunciation` — a list of target sentences (from the unit's dialogue lines, vocab terms or typed by
  the host). See §9.
* `media` — synchronized audio (play/pause/seek from the host; every client plays the same mp3 from
  the server) or a **YouTube video** shared by the host (paste a link → embedded player on all
  students, host-controlled). Unit media items of kind `yt` are shown as *Search on YouTube* buttons.
* `blank` — clears the students' screen ("Look at the teacher").

Students also have a **Library** tab to browse the current unit (and the rest of the course) and do
exercises on their own (self-study, still graded by the server and saved to their results).

## 8. Breakout rooms

* The host creates rooms (Room 1, Room 2…), assigns students (at least one per room), optionally
  attaches an activity (usually the unit's role-play card or a pronunciation list) and sets a timer.
* **Open rooms**: students move to their room's space: they hear only their room (and the host if
  the host joins it). Students not assigned stay in *main*.
* The host can **Join** any room (the host's voice and ears move there), **Return to main**, send a
  **broadcast** (text toast to every room; optional voice broadcast while holding a button) and
  **Close rooms** (everyone back to main).
* **One student only**: the host creates a room with that student and joins it — a 1-to-1 practice.
* A countdown is shown to everybody in rooms; at 0 the host gets a prompt to close them.

## 9. Speech recognition: captions and pronunciation

Uses the browser **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`, `lang: "en-US"`).
Chrome and Edge (desktop and Android) and Safari support it; Firefox does not. Recognition runs **on the
device of the person speaking**, on their own microphone, and only text goes over the network.

* `shared/speech.js`: feature detection, `continuous` + `interimResults`, auto-restart on `end` while
  active, back-off on errors, stop. Report `captionsSupported` in `hello`.
* **Live captions**: the host toggles *Captions ON/OFF* for the room. While ON, every participant who is
  currently allowed to speak runs recognition and sends `caption` messages (interim + final). The server
  relays them to everyone in the same space (and always to the host). Clients show a subtitle bar at
  the bottom: speaker name + text, last two lines, fading after ~6 s. The host keeps a **transcript**
  (final captions, with time and name) and can download it as `.txt`.
* **Pronunciation practice** (`pronunciation` activity): for each target sentence the student can
  *Listen* (the item's audio file if present, otherwise `speechSynthesis` with an en-US voice) and
  *Speak* (single-shot recognition with `maxAlternatives: 5`). `shared/grading.js#scorePronunciation
  (target, alternatives)` picks the best alternative, aligns words (normalised, contractions and numbers
  handled), marks each target word ✔ / ✘ / missing and gives a **0–100 score**. Students see the
  coloured words and can retry; results go to the host (per student × sentence, best and last score,
  what was heard).
* If the browser has no speech recognition, say so politely ("Captions and pronunciation scoring need
  Chrome or Edge") and keep everything else working.

## 10. Grading (`public/shared/grading.js`, used by browser **and** server)

* `normalize(s)`: lowercase, trim, collapse spaces, curly quotes → straight, strip surrounding
  punctuation, treat `…` and `...` alike.
* Contractions are equivalent for comparison (`I'm`=`I am`, `don't`=`do not`, `can't`=`cannot`=`can not`,
  `won't`=`will not`, `it's`=`it is`, `'re`=` are`, `'ve`=` have`, `'ll`=` will`, `'d`→ would/had both
  accepted, `isn't`=`is not`, etc.).
* Answers: `"a / b"` = alternatives for one gap; `"x | y"` = one value per gap in order.
* Result per item: `correct` (normalised match), `close` (one small typo: Damerau–Levenshtein distance ≤ 1
  for answers ≥ 4 letters, or similarity ≥ 0.9 for long answers), `wrong`, `pending`
  (`grading: "teacher"` or `open`).
* `transform` items: correct if they match a key answer after normalisation; `close` if similarity ≥ 0.8;
  otherwise `pending` for the teacher (never marked wrong automatically).
* Unit tests cover all of the above.

## 11. Host UI (desktop, English)

Three columns, responsive:

* **Left — Class**: room code, join URLs + QR (LAN / online), participants (online dot, mic, speaking
  animation, hand, floor, space, score), per-student menu (give floor, mute, move to room, kick),
  **Raised hands queue**.
* **Centre — Lesson**: unit picker, the unit sections in book order as cards. Each card has
  **Push to students** (and *Start exercise*, *Pronunciation practice from this dialogue*, *Play audio
  for everyone*). Exams open the same way.
* **Right — Teaching panel** (tabs): **Teacher notes** (the unit's class prep, plans and notes from
  `teacher`, role-play secret cards next to role-plays), **Live results**, **Captions** (toggle +
  transcript), **Breakout rooms**, **Chat**.
* Top bar: *Talk* toggle + level meter, captions switch, open-mic switch, *Go online*, *End class*.

## 12. Student UI (mobile-first, English)

* Join screen → waiting screen ("Waiting for your teacher…").
* **Now** tab: the activity pushed by the host, full screen.
* **Library** tab: the unit(s) for self-study.
* **Results** tab: their scores in this class.
* Bottom bar: ✋ **Raise hand**, mic state (and *You have the floor* banner), volume, captions bar,
  connection status. Breakout banner: *"You're in Room 2 with Ana · 04:32 left"*.

## 13. Persistence

`data/results/<YYYY-MM-DD>-<unit>.json`: per student, every graded item and pronunciation score;
`data/transcripts/…txt`; `data/students.json`: names and last results. The host can export a CSV of the
class results.

## 14. Quality bar

* Works in the latest Chrome, Edge, Safari (macOS/iOS) and Android Chrome; keyboard accessible;
  readable on a phone.
* No uncaught errors in the console; reconnects automatically (exponential back-off) and resyncs.
* `npm test` runs unit tests (grading, room state machine, audio router, content stripping) and a
  Playwright end-to-end test (Chromium with `--use-fake-ui-for-media-stream
  --use-fake-device-for-media-stream`): host creates a room, two students join, raise hand → give floor
  → audio frames reach the others, breakout rooms route audio correctly, an exercise is pushed,
  answered and graded, captions toggle propagates. Chromium and the `playwright` package are
  pre-installed in this environment (`require('playwright')` works; do not run `playwright install`).

## 15. Milestones

1. **Core**: server (HTTP/HTTPS/WS, certs, host key, room, join/reconnect, content loading +
   stripping), host + student UIs with the lesson viewer, activity push, exercises with server grading
   and live results, raise-hand queue, floor control (UI + state), tests.
2. **Voice**: capture/playback worklets, μ-law, VAD, routing, speaking indicators, floor enforcement,
   breakout rooms (+ host join, timer, broadcast), tests with fake devices.
3. **Speech & media**: captions, transcript, pronunciation practice, synchronized audio, YouTube
   share, chat, tunnel, results export, launchers (`start-windows.bat`, `start-mac.command`,
   `start-linux.sh`).
4. **Audio content & packaging**: Kokoro TTS generation tool (`tools/tts`), wire audio into the UI,
   single-file executables, docs.
