# Audio credits

The recordings in `classroom/content/audio/` are **synthetic speech**. No real person was recorded.

| | |
|---|---|
| Model | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad, Apache License 2.0 |
| Runtime | [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT License), int8 model |
| Encoder | FFmpeg (MP3, mono, 48 kbps) |
| Tool | `classroom/tools/tts/make_audio.py`, casting in `classroom/tools/tts/voices.json` |

## Voices

| Where | Female | Male |
|---|---|---|
| Course 1 (American English) | `af_bella`, `af_nicole`, `af_sarah` | `am_michael`, `am_fenrir`, `am_puck` |
| Advanced (British English) | `bf_emma`, `bf_isabella`, `bf_alice` | `bm_george`, `bm_fable`, `bm_lewis` |

Valeria is always `af_heart`. Narration uses `af_sarah` (Course 1) or `bf_emma` (Advanced).
The text of the recordings comes from the course books.

Vocabulary pronunciation (the speaker icons) uses the voice built into each student's browser.
