#!/usr/bin/env python3
"""Insert the Real life sections (dialogue + role-play) into Course 1 unit files.

For every classroom/content/course1/<level>/<id>.json that has a sibling <id>.reallife.json and no
dialogue/roleplay section of its own, the Real life sections are inserted in book order: after the
last "speaking" section, or before writing/tips/media/homework when there is no speaking section.

Usage: python3 classroom/tools/content/merge_reallife.py [unit files...]   (default: all of course1)
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'content' / 'course1'
AFTER_WRITING = ('writing', 'tips', 'media', 'homework')


def merge(unit_path: Path) -> str:
    rl_path = unit_path.with_name(unit_path.stem + '.reallife.json')
    if not rl_path.exists():
        return 'no reallife file'
    unit = json.loads(unit_path.read_text(encoding='utf-8'))
    rl = json.loads(rl_path.read_text(encoding='utf-8'))
    sections = unit.setdefault('sections', [])
    have = {s.get('type') for s in sections}
    extra = [s for s in rl.get('sections', []) if s.get('type') not in have]
    if not extra:
        return 'already has dialogue/role-play'
    ids = {s.get('id') for s in sections}
    for s in extra:
        base, n = s.get('id') or s['type'], 1
        while s.get('id') in ids or not s.get('id'):
            n += 1
            s['id'] = f'{base}-{n}'
        ids.add(s['id'])
    speaking = [i for i, s in enumerate(sections) if s.get('type') == 'speaking']
    if speaking:
        at = speaking[-1] + 1
    else:
        later = [i for i, s in enumerate(sections) if s.get('type') in AFTER_WRITING]
        at = later[0] if later else len(sections)
    sections[at:at] = extra
    unit_path.write_text(json.dumps(unit, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return f'inserted {len(extra)} section(s) at {at}'


def main():
    files = [Path(a) for a in sys.argv[1:]] or sorted(
        p for p in ROOT.glob('*/*.json') if not p.name.endswith('.reallife.json'))
    for f in files:
        print(f'{f.name}: {merge(f)}')


if __name__ == '__main__':
    main()
