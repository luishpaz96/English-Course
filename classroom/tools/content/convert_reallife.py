#!/usr/bin/env python3
"""Convert course/text/units/rl__<id>.dsl (Real life dialogue + role-play) to
classroom/content/course1/<level>/<id>.reallife.json (CONTENT_SCHEMA.md §2).

Usage: python3 -I classroom/tools/content/convert_reallife.py [--src DIR] [--out DIR]
"""
import argparse
import glob
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
KEY_RE = re.compile(r"^(setting|notice|situation|you|goal|moves|swap|them|twist|check): ?(.*)$")
SPEAKER_RE = re.compile(r"^([A-Za-z][A-Za-z .'\-]*): (.*)$")
NOTE_RE = re.compile(r"^\((.*)\)$")


def parse_file(path):
    dialogue = None
    roleplay = None
    section = None  # "dialogue" | "roleplay"
    errors = []
    with open(path, encoding="utf-8") as fh:
        raw_lines = [ln.rstrip("\n") for ln in fh]

    for lineno, line in enumerate(raw_lines, 1):
        if not line.strip():
            continue
        if line.startswith("@dialogue"):
            m = re.match(r'^@dialogue\s+"(.*)"\s*$', line) or re.match(r"^@dialogue\s+(.*)$", line)
            dialogue = {"id": "dialogue-1", "type": "dialogue", "title": m.group(1).strip(),
                        "setting": "", "lines": [], "notice": "", "audio": None, "cues": None}
            section = "dialogue"
            continue
        if line.startswith("@roleplay"):
            m = re.match(r"^@roleplay\s+(.*)$", line)
            roleplay = {"id": "roleplay-1", "type": "roleplay", "title": m.group(1).strip(),
                        "situation": "", "you": "", "goals": [], "moves": [], "swap": "",
                        "secret": {"them": "", "twists": [], "check": []}}
            section = "roleplay"
            continue

        km = KEY_RE.match(line)
        if km:
            key, value = km.group(1), km.group(2).strip()
            if section == "dialogue":
                if key == "setting":
                    dialogue["setting"] = value
                elif key == "notice":
                    dialogue["notice"] = value
                else:
                    errors.append(f"{lineno}: key '{key}' not valid in dialogue")
            elif section == "roleplay":
                if key == "situation":
                    roleplay["situation"] = value
                elif key == "you":
                    roleplay["you"] = value
                elif key == "goal":
                    roleplay["goals"].append(value)
                elif key == "moves":
                    roleplay["moves"].extend(v.strip() for v in value.split(" · ") if v.strip())
                elif key == "swap":
                    roleplay["swap"] = value
                elif key == "them":
                    roleplay["secret"]["them"] = value
                elif key == "twist":
                    roleplay["secret"]["twists"].append(value)
                elif key == "check":
                    roleplay["secret"]["check"].append(value)
                else:
                    errors.append(f"{lineno}: key '{key}' not valid in roleplay")
            else:
                errors.append(f"{lineno}: key line before any @ header")
            continue

        if section == "dialogue":
            nm = NOTE_RE.match(line)
            if nm:
                dialogue["lines"].append({"note": nm.group(1)})
                continue
            sm = SPEAKER_RE.match(line)
            if sm:
                dialogue["lines"].append({"speaker": sm.group(1), "text": sm.group(2).strip()})
                continue
        errors.append(f"{lineno}: unparsed line: {line!r}")

    if dialogue is None:
        errors.append("no @dialogue block")
    if roleplay is None:
        errors.append("no @roleplay block")
    if dialogue is not None and not dialogue["lines"]:
        errors.append("dialogue has no lines")
    if roleplay is not None and not roleplay["goals"]:
        errors.append("roleplay has no goal")
    return dialogue, roleplay, errors


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=os.path.join(ROOT, "course", "text", "units"))
    ap.add_argument("--out", default=os.path.join(ROOT, "classroom", "content", "course1"))
    args = ap.parse_args()

    files = sorted(glob.glob(os.path.join(args.src, "rl__*.dsl")))
    if not files:
        print("no rl__*.dsl files found", file=sys.stderr)
        return 1
    failed = 0
    for path in files:
        uid = os.path.basename(path)[len("rl__"):-len(".dsl")]  # e.g. a1-01
        level = uid.split("-")[0]
        dialogue, roleplay, errors = parse_file(path)
        if errors:
            failed += 1
            for e in errors:
                print(f"{uid}: {e}", file=sys.stderr)
            continue
        doc = {"id": uid, "sections": [dialogue, roleplay]}
        outdir = os.path.join(args.out, level)
        os.makedirs(outdir, exist_ok=True)
        outpath = os.path.join(outdir, f"{uid}.reallife.json")
        with open(outpath, "w", encoding="utf-8") as fh:
            json.dump(doc, fh, ensure_ascii=False, indent=2)
            fh.write("\n")
        print(f"wrote {os.path.relpath(outpath, ROOT)}")
    print(f"{len(files) - failed} ok, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
