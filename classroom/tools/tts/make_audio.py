#!/usr/bin/env python3
"""Generate the course audio with Kokoro TTS.

    python tools/tts/make_audio.py --models DIR                 # every dialogue, listening and exam script
    python tools/tts/make_audio.py --models DIR --units a1-01,c1
    python tools/tts/make_audio.py --dry-run                    # cast and estimated length, no synthesis

Output: content/audio/<unitId>/<sectionId>.mp3 + <sectionId>.cues.json
Sections whose text, voices and speed have not changed are skipped (content/audio/manifest.json),
so the run can be stopped and started again at any time.

Needs: kokoro-onnx, soundfile, numpy, and ffmpeg on PATH.
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
FORMAT = 1  # change to force every file to be rebuilt

LINE_GAP = 0.3
SPEAKER_GAP = 0.5
ELLIPSIS_GAP = 0.4
SPEEDS = {"A1": 0.9, "A2": 0.9, "B1": 0.95, "B2": 0.95, "C1": 1.0, "C2": 1.0}
KINDS = ("dialogue", "listening", "exam", "reading")
DEFAULT_KINDS = ("dialogue", "listening", "exam")


def load_voices(path=HERE / "voices.json"):
    return json.loads(Path(path).read_text(encoding="utf-8"))


# ---------------------------------------------------------------- text

def clean_text(text):
    """Remove Markdown and stage directions such as "(laughs)"."""
    t = str(text or "")
    t = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", t)  # links
    t = re.sub(r"\([^()]*\)|\[[^\[\]]*\]", " ", t)
    t = re.sub(r"[*_`#>|~]+", "", t)
    t = re.sub(r"\s+", " ", t).strip()
    return re.sub(r" ([.,!?;:])", r"\1", t)


def split_pauses(text):
    """"Well… I suppose" -> ["Well", "I suppose"]: a short silence goes between the pieces."""
    pieces = [p.strip(" ,;:—–-") for p in re.split(r"…|\.\.\.", text)]
    return [p for p in pieces if re.search(r"\w", p)]


SPEAKER_LINE = re.compile(r"^\**\s*((?:[A-Z][\w.'’-]*)(?: [A-Z0-9][\w.'’-]*){0,2})\s*\**\s*:\**\s+(.+)$")
NOT_SPEAKERS = {"note", "script", "part", "text", "listening", "question", "answer", "track", "example", "instructions"}


def parse_script(body):
    """A listening script -> [(speaker or "Narrator", text)]. "Ana: Hi" starts a speaker turn."""
    turns = []
    for raw in str(body or "").split("\n"):
        line = re.sub(r"^\s*(?:[-*+]\s+|\d+[.)]\s+|>\s*)", "", raw).strip()
        if not line or line.startswith("#") or re.fullmatch(r"[-=_*|: ]+", line):
            continue
        m = SPEAKER_LINE.match(line)
        if m and m.group(1).lower() not in NOT_SPEAKERS:
            turns.append((m.group(1), m.group(2)))
        else:
            turns.append(("Narrator", line))
    return turns


# ---------------------------------------------------------------- numbers as they are said

ONES = ("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen "
        "sixteen seventeen eighteen nineteen").split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()
MONEY = {"$": ("dollar", "dollars", "cent", "cents"), "£": ("pound", "pounds", "penny", "pence"),
         "€": ("euro", "euros", "cent", "cents")}
TITLES = {"Mr": "Mister", "Mrs": "Missus", "Ms": "Miz", "Dr": "Doctor"}
NUMBERED = "room|gate|platform|flight|seat|extension|terminal|line|track|apartment|flat|bus|number"


def words(n, accent="a"):
    """245 -> "two hundred forty-five" (British: "two hundred and forty-five")."""
    joiner = " and " if accent == "b" else " "
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (f"-{ONES[n % 10]}" if n % 10 else "")
    if n < 1000:
        return f"{ONES[n // 100]} hundred" + (joiner + words(n % 100, accent) if n % 100 else "")
    for size, name in ((10**9, "billion"), (10**6, "million"), (1000, "thousand")):
        if n >= size:
            rest = n % size
            link = joiner if rest < 100 else " "
            return f"{words(n // size, accent)} {name}" + (link + words(rest, accent) if rest else "")


def digits(text):
    return " ".join("oh" if d == "0" else ONES[int(d)] for d in text)


def pairs(number):
    """Room, gate and flight numbers: 214 -> "two fourteen", 305 -> "three oh five", 2490 -> "twenty-four ninety"."""
    head, tail = int(number[:-2]), int(number[-2:])
    if number.startswith("0"):
        return digits(number)
    if not tail:
        return f"{words(head)} hundred"
    return f"{words(head)} {'oh ' if tail < 10 else ''}{words(tail)}"


def year(n, accent):
    if 2000 <= n < 2010:
        return words(n, accent)
    head, tail = n // 100, n % 100
    if not tail:
        return f"{words(head)} hundred"
    return f"{words(head)} {'oh ' if tail < 10 else ''}{words(tail)}"


def _money(m, accent):
    one, many, small_one, small_many = MONEY[m["sign"]]
    whole = int(m["whole"].replace(",", ""))
    if m["scale"]:  # "$2.5 million"
        amount = words(whole, accent) + (" point " + digits(m["part"]) if m["part"] else "")
        return f"{amount} {m['scale']} {many}"
    said = f"{words(whole, accent)} {one if whole == 1 else many}"
    part = int(m["part"].ljust(2, "0")) if m["part"] else 0
    if part:
        cents = f"{words(part, accent)} {small_one if part == 1 else small_many}"
        said = f"{said} and {cents}" if whole else cents
    return said


def _phone(m):
    groups = re.split(r"[ .-]", m[0])
    return ", ".join(digits(g) for g in groups) if sum(map(len, groups)) >= 7 else m[0]


def _code(m):
    """Reference numbers such as "NS-20931" or "F-238-K9": letters and digits one at a time."""
    said = []
    for group in m[0].split("-"):
        said.append(" ".join(ONES[int(c)] if c.isdigit() and c != "0" else "oh" if c == "0" else c for c in group))
    return ", ".join(said)


def _clock(m):
    hour, minute = int(m[1]), int(m[2])
    if hour > 23 or minute > 59:
        return m[0]
    if not minute:
        return f"{words(hour)} o'clock"
    return f"{words(hour)} {'oh ' if minute < 10 else ''}{words(minute)}"


def _meridiem(m):
    # The last dot of "p.m." may also end the sentence.
    end = m.string[m.end():]
    stop = "." if m[2] and re.match(r"\s*$|\s+[A-Z]", end) else ""
    return f"{m[1].upper()} M{stop}"


def _numbered(m):
    code = " ".join(m["code"].strip()) + " " if m["code"] else ""
    return f"{m['word']}{m['gap']}{code}{pairs(m['number'])}"


def speakable(text, accent="a"):
    """Rewrite what the voice model reads wrongly: prices, phone numbers, times, room numbers, years, titles."""
    t = re.sub(r"\b(Mrs|Mr|Ms|Dr)\.(?=\s+[A-Z])", lambda m: TITLES[m[1]], text)
    t = re.sub(r"(?P<sign>[$£€])\s?(?P<whole>\d{1,3}(?:,\d{3})+|\d+)(?:\.(?P<part>\d{1,2})(?!\d))?"
               r"(?:\s(?P<scale>thousand|million|billion)\b)?", lambda m: _money(m, accent), t)
    # "1,500 pesos": a thousands separator means a quantity, never a year.
    t = re.sub(r"\b\d{1,3}(?:,\d{3})+\b", lambda m: words(int(m[0].replace(",", "")), accent), t)
    t = re.sub(r"\b[A-Z]{1,4}-\d{3,}(?:-[A-Z0-9]+)*\b", _code, t)
    t = re.sub(r"\b911\b", "nine one one", t)
    t = re.sub(r"(?<![\w.,-])\d{2,}(?:[ .-]\d{2,})+(?![\w%])", _phone, t)
    t = re.sub(r"\b(\d{1,2}):(\d{2})\b", _clock, t)
    t = re.sub(r"\b([ap])\.\s?m(\.)?(?!\w)", _meridiem, t, flags=re.IGNORECASE)
    t = re.sub(rf"\b(?P<word>(?i:{NUMBERED}))(?P<gap>\s+)(?P<code>[A-Z]{{1,3}}\s?)?(?P<number>\d{{3,4}})\b(?![.:,]\d)",
               _numbered, t)
    # A flight code on its own: "BA 2490".
    t = re.sub(r"\b(?!(?:AD|BC|TV|OK|AM|PM|IN|ON|AT)\b)([A-Z]{2})\s?(\d{3,4})\b",
               lambda m: f"{' '.join(m[1])} {pairs(m[2])}", t)
    t = re.sub(r"(?<![\w$£€.,-])(1[1-9]\d\d|20\d\d)(?![\w%]|[.,]\d)", lambda m: year(int(m[1]), accent), t)
    t = re.sub(r"(?<![\w.])(\d+)\.(\d+)(?![\w.]\d|\w)", lambda m: f"{words(int(m[1]), accent)} point {digits(m[2]).replace('oh', 'zero')}", t)
    return t


# ---------------------------------------------------------------- casting

def digest(text):
    return int(hashlib.sha256(text.encode("utf-8")).hexdigest()[:12], 16)


def gender_of(name, voices):
    words = re.findall(r"[a-z]+", name.lower())
    for word in words:
        if word in voices["female"]:
            return "female"
        if word in voices["male"]:
            return "male"
    return "female" if digest(name.lower()) % 2 else "male"


def cast_voices(speakers, course, voices):
    """speaker -> voice. Stable across units; two speakers of one text never share a voice."""
    accent = "b" if course == "advanced" else "a"
    cast, used = {}, set()
    names = list(dict.fromkeys(speakers))
    for name in names:
        fixed = voices["voices"].get(name)
        if not fixed and name == "Narrator":
            fixed = voices["narrator"][accent]
        if fixed:
            cast[name] = fixed
            used.add(fixed)
    for name in sorted(n for n in names if n not in cast):
        pool = voices["pools"][accent][gender_of(name, voices)]
        start = digest(name.lower()) % len(pool)
        order = pool[start:] + pool[:start]
        other = voices["pools"][accent]["male"] + voices["pools"][accent]["female"]
        voice = next((v for v in order + other if v not in used), order[0])
        cast[name] = voice
        used.add(voice)
    return cast


# ---------------------------------------------------------------- content

def read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError) as err:
        print(f"warning: skipping {path}: {err}", file=sys.stderr)
        return None


def load_units(content):
    """Yield (unitId, course, level, sections), merged like the classroom server does."""
    found = {}
    for course in ("course1", "advanced"):
        for path in sorted((content / course).glob("*/*.json")):
            m = re.fullmatch(r"([a-z]\d-\d+)(\.reallife)?\.json", path.name)
            if m:
                found.setdefault((course, m.group(1)), {})["reallife" if m.group(2) else "unit"] = path
    for (course, unit_id), files in sorted(found.items()):
        unit = read_json(files["unit"]) if "unit" in files else None
        reallife = read_json(files["reallife"]) if "reallife" in files else None
        sections = list((unit or {}).get("sections") or [])
        present = {s.get("type") for s in sections}
        sections += [s for s in (reallife or {}).get("sections") or [] if s.get("type") not in present]
        yield unit_id, course, unit_id[:2].upper(), sections


def segments_for(section, accent="a"):
    """[(line index, speaker, text to say)] for a dialogue, listening or reading section."""
    kind = section.get("type")
    if kind == "dialogue":
        raw = [(i, line.get("speaker"), line.get("text")) for i, line in enumerate(section.get("lines") or [])
               if line.get("speaker") and line.get("text")]
    elif kind == "listening":
        raw = [(i, who, text) for i, (who, text) in enumerate(parse_script(section.get("body")))]
    else:  # reading: one cue per paragraph
        paragraphs = [p for p in re.split(r"\n\s*\n", str(section.get("body") or "")) if p.strip()]
        raw = [(i, "Narrator", p) for i, p in enumerate(paragraphs) if not p.lstrip().startswith("|")]
    # A dialogue line may carry "say": exactly what the voice should read.
    override = {i: line["say"].strip() for i, line in enumerate(section.get("lines") or [])
                if kind == "dialogue" and str(line.get("say") or "").strip()}
    out = []
    for i, who, text in raw:
        said = override.get(i) or speakable(clean_text(text), accent)
        if split_pauses(said):
            out.append((i, who, said))
    return out


def collect_jobs(content, voices, kinds=DEFAULT_KINDS, units=None):
    wanted = [u.strip().lower() for u in units or [] if u.strip()]
    selected = lambda ident: not wanted or any(ident == w or ident.startswith(w + "-") for w in wanted)
    jobs = []

    def add(unit_id, section_id, kind, course, level, segments):
        if not segments:
            return
        cast = cast_voices([who for _, who, _ in segments], course, voices)
        speed = SPEEDS.get(level, 1.0)
        jobs.append({
            "unit": unit_id, "section": section_id, "kind": kind, "speed": speed,
            "lines": [{"line": i, "speaker": who, "text": text, "voice": cast[who]} for i, who, text in segments],
        })

    for unit_id, course, level, sections in load_units(content):
        if not selected(unit_id):
            continue
        for n, section in enumerate(sections):
            kind = section.get("type")
            # Sections that already point to a recording are left alone.
            if kind in ("dialogue", "listening", "reading") and kind in kinds and not section.get("audio"):
                segments = segments_for(section, "b" if course == "advanced" else "a")
                add(unit_id, section.get("id") or f"{kind}-{n + 1}", kind, course, level, segments)
    if "exam" in kinds:
        for path in sorted((content / "exams").glob("*.json")):
            exam = read_json(path)
            if not exam or not selected(path.stem):
                continue
            level = exam.get("level") or path.stem[:2].upper()
            course = exam.get("course") or ("advanced" if level.startswith("C") else "course1")
            for n, part in enumerate(exam.get("parts") or []):
                if part.get("script") and not part.get("audio"):
                    segments = segments_for({"type": "listening", "body": part["script"]},
                                            "b" if course == "advanced" else "a")
                    part_id = part.get("id") if re.fullmatch(r"[\w-]+", str(part.get("id") or "")) else f"part-{n + 1}"
                    add(path.stem, part_id, "exam", course, level, segments)
    return jobs


# ---------------------------------------------------------------- synthesis

def job_hash(job):
    payload = [FORMAT, job["speed"], [[x["line"], x["text"], x["voice"]] for x in job["lines"]]]
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False).encode("utf-8")).hexdigest()


def estimate_seconds(job):
    words = sum(len(x["text"].split()) for x in job["lines"])
    return words / (2.6 * job["speed"]) + SPEAKER_GAP * max(0, len(job["lines"]) - 1)


class KokoroEngine:
    def __init__(self, models):
        from kokoro_onnx import Kokoro
        models = Path(models)
        model = next((models / n for n in ("kokoro-v1.0.int8.onnx", "kokoro-v1.0.fp16.onnx", "kokoro-v1.0.onnx")
                      if (models / n).exists()), None)
        bank = models / "voices-v1.0.bin"
        if not model or not bank.exists():
            sys.exit(f"Model files not found in {models}. Use --models DIR (kokoro-v1.0*.onnx and voices-v1.0.bin).")
        self.kokoro = Kokoro(str(model), str(bank))

    def create(self, text, voice, speed):
        lang = "en-gb" if voice.startswith("b") else "en-us"
        return self.kokoro.create(text, voice=voice, speed=speed, lang=lang)  # (samples, rate)


def render(job, engine):
    """-> (samples, rate, cues)"""
    import numpy as np
    chunks, cues, position, rate, previous = [], [], 0, None, None

    def silence(seconds):
        nonlocal position
        n = int(round(seconds * rate))
        chunks.append(np.zeros(n, dtype=np.float32))
        position += n

    for entry in job["lines"]:
        start = None
        for k, piece in enumerate(split_pauses(entry["text"])):
            samples, sr = engine.create(piece, entry["voice"], job["speed"])
            if rate is None:
                rate = sr
            if k:
                silence(ELLIPSIS_GAP)
            elif previous is not None:
                silence(LINE_GAP if previous == entry["speaker"] else SPEAKER_GAP)
            if start is None:
                start = position
            chunks.append(np.asarray(samples, dtype=np.float32))
            position += len(samples)
        previous = entry["speaker"]
        cues.append({"line": entry["line"], "start": round(start / rate, 3), "end": round(position / rate, 3)})
    return np.concatenate(chunks), rate, cues


def encode_mp3(samples, rate, target):
    import soundfile as sf
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "audio.wav"
        sf.write(str(wav), samples, rate, subtype="PCM_16")
        partial = target.with_name(target.stem + ".part.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", "48k", str(partial)],
                       check=True)
        os.replace(partial, target)


def write_json(path, data):
    partial = path.with_name(path.name + ".part")
    partial.write_text(json.dumps(data, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    os.replace(partial, path)


def generate(jobs, out, engine_factory, limit=None, encode=encode_mp3, log=print):
    """Synthesise what is new or changed. Returns (made, skipped, failed)."""
    manifest_path = out / "manifest.json"
    manifest = (read_json(manifest_path) if manifest_path.exists() else None) or {}
    todo, skipped = [], 0
    for job in jobs:
        key = f"{job['unit']}/{job['section']}"
        files = (out / f"{key}.mp3", out / f"{key}.cues.json")
        if manifest.get(key) == job_hash(job) and all(f.exists() for f in files):
            skipped += 1
        else:
            todo.append((key, job, files))
    if limit is not None:
        todo = todo[:limit]
    log(f"{len(jobs)} sections: {skipped} up to date, {len(todo)} to generate")

    engine, made, failed = None, 0, 0
    started = time.time()
    total = sum(estimate_seconds(job) for _, job, _ in todo)
    done = 0.0
    for number, (key, job, (mp3, cues_file)) in enumerate(todo, 1):
        engine = engine or engine_factory()
        try:
            samples, rate, cues = render(job, engine)
            mp3.parent.mkdir(parents=True, exist_ok=True)
            encode(samples, rate, mp3)
            write_json(cues_file, cues)
        except Exception as err:  # one bad section must not stop an hours-long run
            failed += 1
            log(f"[{number}/{len(todo)}] {key} FAILED: {err}")
            continue
        manifest[key] = job_hash(job)
        write_json(manifest_path, manifest)
        made += 1
        done += estimate_seconds(job)
        elapsed = time.time() - started
        left = elapsed / done * (total - done) if done else 0
        log(f"[{number}/{len(todo)}] {key}: {len(samples) / rate:.1f} s of audio "
            f"(elapsed {elapsed / 60:.1f} min, about {left / 60:.0f} min left)")
    return made, skipped, failed


def main(argv=None):
    parser = argparse.ArgumentParser(description="Generate course audio with Kokoro TTS.")
    parser.add_argument("--models", default=os.environ.get("KOKORO_MODELS", str(HERE / "models")),
                        help="folder with kokoro-v1.0*.onnx and voices-v1.0.bin")
    parser.add_argument("--content", default=str(ROOT / "content"))
    parser.add_argument("--out", help="default: <content>/audio")
    parser.add_argument("--units", help="comma-separated unit/exam ids or level prefixes, e.g. a1-01,c1")
    parser.add_argument("--only", help="comma-separated: " + ",".join(KINDS))
    parser.add_argument("--readings", action="store_true", help="also record reading texts")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--limit", type=int, help="generate at most N sections")
    args = parser.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(line_buffering=True, errors="replace")

    kinds = [k.strip() for k in args.only.split(",")] if args.only else list(DEFAULT_KINDS)
    if args.readings:
        kinds.append("reading")
    if unknown := [k for k in kinds if k not in KINDS]:
        parser.error(f"unknown kind: {', '.join(unknown)}")

    content = Path(args.content)
    jobs = collect_jobs(content, load_voices(), kinds, args.units.split(",") if args.units else None)

    if args.dry_run:
        for job in jobs[: args.limit]:
            cast = sorted({(x["speaker"], x["voice"]) for x in job["lines"]})
            print(f"{job['unit']}/{job['section']}: {len(job['lines'])} lines, speed {job['speed']}, "
                  f"~{estimate_seconds(job):.0f} s, " + ", ".join(f"{s}={v}" for s, v in cast))
        seconds = sum(estimate_seconds(j) for j in jobs[: args.limit])
        print(f"{len(jobs[: args.limit])} sections, {sum(len(j['lines']) for j in jobs[: args.limit])} lines, "
              f"about {seconds / 60:.0f} minutes of audio")
        return 0

    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg was not found on PATH.")
    out = Path(args.out) if args.out else content / "audio"
    out.mkdir(parents=True, exist_ok=True)
    made, skipped, failed = generate(jobs, out, lambda: KokoroEngine(args.models), args.limit)
    print(f"Done: {made} generated, {skipped} up to date, {failed} failed.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
