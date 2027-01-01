#!/usr/bin/env python3
"""Quality check for classroom/content JSON files (see docs/CONTENT_SCHEMA.md).

Usage: python3 classroom/tools/content/check_content.py [files or folders…]
Prints one line per problem and a summary; exit code 1 if there are errors.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'content'
SECTION_TYPES = {'vocab', 'grammar', 'pron', 'tips', 'speaking', 'culture', 'explain', 'text', 'exercise',
                 'reading', 'listening', 'dialogue', 'roleplay', 'writing', 'media', 'homework'}
KINDS = {'gap', 'choice', 'match', 'truefalse', 'order', 'transform', 'cloze', 'open'}
AUTO = KINDS - {'open'}
ARTEFACTS = [(re.compile(r'Saturday English ·'), 'page footer left in text'),
             (re.compile(r'QQ[a-z0-9-]+QQ'), 'page marker left in text'),
             (re.compile(r' {6,}'), 'long run of spaces (unconverted gap or column)'),
             (re.compile(r'\w-\n\w'), 'hyphenated line break')]

errors, warnings = [], []


def err(f, msg): errors.append(f'{f}: {msg}')
def warn(f, msg): warnings.append(f'{f}: {msg}')


def scan_text(f, where, value):
    if isinstance(value, str):
        for rx, what in ARTEFACTS:
            if rx.search(value):
                warn(f, f'{where}: {what}: {value[:70]!r}')
    elif isinstance(value, list):
        for i, v in enumerate(value):
            scan_text(f, f'{where}[{i}]', v)
    elif isinstance(value, dict):
        for k, v in value.items():
            scan_text(f, f'{where}.{k}', v)


def check_exercise(f, s, where):
    kind = s.get('kind')
    if kind not in KINDS:
        err(f, f'{where}: unknown exercise kind {kind!r}')
        return 0
    items = s.get('items') or []
    if not items:
        err(f, f'{where}: exercise without items')
    n_ans = 0
    for it in items:
        w = f'{where} item {it.get("n")}'
        if 'n' not in it:
            err(f, f'{w}: missing n')
        ans = it.get('answers') or []
        if ans:
            n_ans += 1
        elif kind in AUTO and s.get('grading', 'auto') == 'auto' and not it.get('model'):
            warn(f, f'{w}: auto-graded item without answers')
        if kind == 'gap' and '___' not in (it.get('prompt') or '') and not s.get('text'):
            warn(f, f'{w}: gap item without ___ in prompt')
        if kind in ('choice', 'match') and not it.get('options'):
            err(f, f'{w}: {kind} item without options')
        if kind in ('choice', 'match', 'truefalse') and any('|' in a for a in ans):
            err(f, f'{w}: a {kind} item takes one answer; use kind gap for several gaps')
        if kind in ('choice', 'match') and ans and it.get('options') and not any(
                a.strip().lower() in [o.strip().lower() for o in it['options']] for a in ans):
            err(f, f'{w}: no answer matches an option')
        if kind == 'truefalse' and ans and ans[0] not in ('T', 'F'):
            err(f, f'{w}: truefalse answer must be T or F, got {ans[0]!r}')
    if kind == 'cloze' and '[[' not in (s.get('text') or ''):
        err(f, f'{where}: cloze without [[n]] markers in text')
    return n_ans


def check_sections(f, sections, where='sections'):
    ids, counts = set(), {}
    for i, s in enumerate(sections):
        t = s.get('type')
        sid = s.get('id')
        w = f'{where}[{i}] {sid}'
        if t not in SECTION_TYPES:
            err(f, f'{w}: unknown type {t!r}')
            continue
        if not sid:
            err(f, f'{w}: missing id')
        elif sid in ids:
            err(f, f'{w}: duplicate id')
        ids.add(sid)
        counts[t] = counts.get(t, 0) + 1
        if t == 'exercise':
            check_exercise(f, s, w)
        elif t == 'vocab' and not s.get('items'):
            err(f, f'{w}: vocab without items')
        elif t == 'dialogue' and not s.get('lines'):
            err(f, f'{w}: dialogue without lines')
        elif t == 'roleplay' and not s.get('secret'):
            warn(f, f'{w}: roleplay without secret card')
        elif t in ('reading', 'listening') and s.get('questions'):
            check_exercise(f, s['questions'], w + ' questions')
        elif t == 'media':
            for j, it in enumerate(s.get('items') or []):
                url = it.get('url')
                if url is not None and not str(url).startswith(('https://', 'http://')):
                    err(f, f'{w} item {j + 1}: url must be null or start with https:// (got {url!r})')
    return counts


def check_file(p):
    f = str(p.relative_to(ROOT.parent)) if ROOT.parent in p.parents else str(p)
    try:
        data = json.loads(p.read_text(encoding='utf-8'))
    except Exception as e:  # noqa: BLE001
        err(f, f'invalid JSON: {e}')
        return
    scan_text(f, 'root', data)
    if not isinstance(data, dict):
        err(f, 'top level must be an object')
        return
    if 'parts' in data:                       # exam
        for k in ('id', 'level', 'title'):
            if not data.get(k):
                err(f, f'missing {k}')
        for j, part in enumerate(data['parts']):
            check_sections(f, part.get('sections') or [], f'parts[{j}]')
        return
    if not data.get('id'):
        err(f, 'missing id')
    if p.name.endswith('.reallife.json'):
        check_sections(f, data.get('sections') or [])
        return
    for k in ('course', 'level', 'number', 'title', 'sections'):
        if k not in data:
            err(f, f'missing {k}')
    counts = check_sections(f, data.get('sections') or [])
    if data.get('course') == 'advanced':
        for t in ('vocab', 'exercise', 'reading', 'dialogue', 'roleplay'):
            if not counts.get(t):
                warn(f, f'no {t} section')
        if not (data.get('teacher') or {}).get('prep'):
            warn(f, 'teacher.prep missing')


def main():
    targets = [Path(a) for a in sys.argv[1:]] or [ROOT]
    files = []
    for t in targets:
        files += sorted(t.rglob('*.json')) if t.is_dir() else [t]
    files = [x for x in files if x.name != 'index.json' and '_sample' not in x.parts and 'audio' not in x.parts]
    for p in files:
        check_file(p.resolve())
    for e in errors:
        print('ERROR  ', e)
    for w in warnings:
        print('warning', w)
    print(f'{len(files)} files · {len(errors)} errors · {len(warnings)} warnings')
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
