#!/usr/bin/env python3
"""Generador del curso "Saturday English" (A1 -> B2).

Lee el contenido de content/*.txt|*.md y produce 3 PDFs:
  out/1_Libro_de_la_alumna.pdf, out/2_Guia_del_profesor.pdf, out/3_Examenes.pdf

Formato de contenido (resumen):
  @unit A1-01            -> nueva unidad (metadatos "clave: valor" debajo)
  @goals / @vocab / @grammar / @pron / @exercise[variante] / @reading / @speaking
  @writing / @tips / @media / @homework / @plan / @teacher
  En ejercicios: "1. texto con ___ => respuesta"
"""
import re
import sys
import html
import datetime
import urllib.parse
from pathlib import Path

import markdown as mdlib
from reportlab.graphics.barcode.qrencoder import QRCode, QRErrorCorrectLevel

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / 'content'
BUILD = ROOT / 'build'
OUT = ROOT / 'out'
BUILD.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)

COURSE = 'Saturday English'
LEVEL_CODES = ['a1', 'a2', 'b1', 'b2']
LV = {'a1': 'A1', 'a2': 'A2', 'b1': 'B1', 'b2': 'B2'}
BLANK = ''
esc = html.escape

# ----------------------------------------------------------------- helpers
_md = mdlib.Markdown(extensions=['tables', 'sane_lists', 'attr_list', 'md_in_html'])


def md(text):
    _md.reset()
    out = _md.convert(text.replace('___', BLANK))
    return out.replace(BLANK, '<span class="blank"></span>')


def inl(t):
    """Formato en línea ligero: **negrita**, *cursiva*, `code`, [t](url), ___"""
    t = esc(t, quote=False)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    t = re.sub(r'(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])', r'<i>\1</i>', t)
    t = re.sub(r'`(.+?)`', r'<code>\1</code>', t)
    t = re.sub(r'\[([^\]]+)\]\((https?://[^)\s]+)\)', r'<a href="\2">\1</a>', t)
    t = t.replace('___', '<span class="blank"></span>')
    return t


def plain(t):
    t = re.sub(r'[*`]', '', t)
    return re.sub(r'<[^>]+>', '', t)


def yt(query):
    return 'https://www.youtube.com/results?search_query=' + urllib.parse.quote_plus(query)


_qr_cache = {}


def qr_svg(data):
    if data in _qr_cache:
        return _qr_cache[data]
    q = QRCode(None, QRErrorCorrectLevel.L)
    q.addData(data)
    q.make()
    n = q.getModuleCount()
    b = 2
    size = n + 2 * b
    d = []
    for r in range(n):
        c = 0
        while c < n:
            if q.isDark(r, c):
                s = c
                while c < n and q.isDark(r, c):
                    c += 1
                d.append(f'M{s + b} {r + b}h{c - s}v1h{s - c}z')
            else:
                c += 1
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" '
           f'shape-rendering="crispEdges"><rect width="{size}" height="{size}" fill="#fff"/>'
           f'<path d="{"".join(d)}" fill="#111"/></svg>')
    _qr_cache[data] = svg
    return svg


# ----------------------------------------------------------------- parsing
DIRECTIVE = re.compile(r'^@(\w+)(?:\[([\w,-]+)\])?[ \t]*(.*)$')


def parse_blocks(text):
    blocks, cur = [], None
    for raw in text.splitlines():
        if raw.startswith('%%'):
            continue
        m = DIRECTIVE.match(raw)
        if m:
            cur = {'type': m.group(1), 'variant': m.group(2) or '', 'arg': m.group(3).strip(), 'lines': []}
            blocks.append(cur)
        elif cur is not None:
            cur['lines'].append(raw.rstrip())
    for b in blocks:
        while b['lines'] and not b['lines'][-1].strip():
            b['lines'].pop()
        while b['lines'] and not b['lines'][0].strip():
            b['lines'].pop(0)
    return blocks


def parse_meta(lines):
    meta = {}
    for l in lines:
        if ':' in l:
            k, v = l.split(':', 1)
            meta[k.strip()] = v.strip()
    return meta


def intro_and_bullets(lines):
    intro, items = [], []
    for l in lines:
        s = l.strip()
        if s.startswith('- '):
            items.append(s[2:].strip())
        elif s and items:
            items[-1] += ' ' + s
        elif s:
            intro.append(s)
    return ' '.join(intro), items


def load_level(code):
    files = sorted(CONTENT.glob(f'{code}_*.txt'))
    text = '\n'.join(p.read_text(encoding='utf-8') for p in files)
    level = {'code': code, 'units': [], 'meta': {}, 'can_do': [], 'teacher': '', 'intro': ''}
    unit = None
    for b in parse_blocks(text):
        t = b['type']
        if t == 'level':
            level['meta'] = parse_meta(b['lines'])
        elif t == 'levelintro':
            level['intro'] = '\n'.join(b['lines'])
        elif t == 'levelcando':
            level['can_do'] = intro_and_bullets(b['lines'])[1]
        elif t == 'levelteacher':
            level['teacher'] = '\n'.join(b['lines'])
        elif t == 'unit':
            unit = {'id': b['arg'].lower(), 'meta': parse_meta(b['lines']), 'blocks': [], 'level': code}
            level['units'].append(unit)
        elif unit is not None:
            unit['blocks'].append(b)
    return level


def parse_exercise(b):
    ex = {'instr': b['arg'], 'variant': b['variant'], 'bank': None, 'pre': [], 'items': [],
          'options': [], 'lines': 0, 'model': [], 'note': []}
    for l in b['lines']:
        s = l.strip()
        if not s:
            continue
        if s.startswith('bank:'):
            ex['bank'] = s[5:].strip()
        elif s.startswith('lines:'):
            ex['lines'] = int(s[6:].strip())
        elif s.startswith('model:'):
            ex['model'].append(s[6:].strip())
        elif s.startswith('note:'):
            ex['note'].append(s[5:].strip())
        elif re.match(r'^\d+\.\s', s):
            num, rest = s.split('.', 1)
            q, sep, a = rest.partition('=>')
            ex['items'].append({'n': num, 'q': q.strip(), 'a': a.strip() if sep else ''})
        elif re.match(r'^[a-l]\)\s', s):
            ex['options'].append(s)
        else:
            ex['pre'].append(s)
    return ex


def parse_writing(b):
    w = {'title': b['arg'], 'prompt': [], 'lines': 7, 'model': []}
    for l in b['lines']:
        s = l.strip()
        if s.startswith('lines:'):
            w['lines'] = int(s[6:].strip())
        elif s.startswith('model:'):
            w['model'].append(s[6:].strip())
        else:
            w['prompt'].append(l)
    return w


def parse_sections(path):
    """Archivos de texto largo: @section Título | id"""
    secs = []
    for b in parse_blocks(Path(path).read_text(encoding='utf-8')):
        if b['type'] == 'section':
            title, _, sid = b['arg'].partition('|')
            secs.append({'title': title.strip(), 'id': sid.strip(), 'body': '\n'.join(b['lines'])})
    return secs


def load_exams():
    text = '\n'.join(p.read_text(encoding='utf-8') for p in sorted(CONTENT.glob('exams_*.txt')))
    exams, ex, part = [], None, None
    for b in parse_blocks(text):
        if b['type'] == 'exam':
            ex = {'id': b['arg'].lower(), 'meta': parse_meta(b['lines']), 'parts': []}
            exams.append(ex)
            part = None
        elif b['type'] == 'part':
            title, _, pts = b['arg'].partition('|')
            part = {'title': title.strip(), 'points': pts.strip(), 'blocks': [], 'intro': '\n'.join(b['lines'])}
            ex['parts'].append(part)
        elif part is not None:
            part['blocks'].append(b)
    return exams


# ----------------------------------------------------------------- render: shared
ICONS = {'goals': '🎯', 'vocab': '📖', 'grammar': '🧩', 'pron': '🔊', 'exercise': '✏️', 'reading': '📰',
         'speaking': '🗣️', 'writing': '✍️', 'tips': '💡', 'media': '🎬', 'homework': '🏠',
         'plan': '🗓️', 'teacher': '🧑‍🏫', 'key': '✅', 'culture': '🌎', 'script': '🎧'}
SEC = {'vocab': 'Vocabulary · Vocabulario', 'grammar': 'Grammar · Gramática',
       'pron': 'Pronunciation · Pronunciación', 'exercise': 'Practice · Práctica',
       'reading': 'Reading · Lectura', 'speaking': 'Speaking · ¡A hablar!', 'writing': 'Writing · Escritura',
       'tips': 'Tips · Consejos y errores típicos', 'media': 'Watch & Listen · Para ver y escuchar',
       'homework': 'Homework · Tarea de la semana', 'culture': 'Culture · Cultura'}


def sec_h(kind, title=None):
    return (f'<div class="sec-h"><span class="ico">{ICONS.get(kind, "•")}</span>'
            f'<span>{esc(title or SEC[kind])}</span></div>')


def mk(i):
    return f'<span class="mk">QQ{i}QQ</span>'


def render_vocab(b):
    rows = [[c.strip() for c in l.split('|')] for l in b['lines'] if l.strip()]
    ncols = max(len(r) for r in rows)

    def table(rs):
        out = ['<table>']
        for r in rs:
            r = r + [''] * (ncols - len(r))
            tds = f'<td class="en">{inl(r[0])}</td><td class="es">{inl(r[1])}</td>'
            if ncols >= 3:
                tds += f'<td class="pr">{inl(r[2])}</td>'
            out.append(f'<tr>{tds}</tr>')
        out.append('</table>')
        return ''.join(out)

    title = f'<div class="vocab-title">{inl(b["arg"])}</div>' if b['arg'] else ''
    if len(rows) > 6 and b['variant'] != 'wide':
        half = (len(rows) + 1) // 2
        body = f'<div class="vocab-cols"><div>{table(rows[:half])}</div><div>{table(rows[half:])}</div></div>'
    else:
        body = table(rows)
    return f'<div class="vocab{" v3" if ncols >= 3 else ""}">{title}{body}</div>'


def render_grammar(b, cls='grammar'):
    title = f'<h4>{inl(b["arg"])}</h4>' if b['arg'] else ''
    return f'<div class="{cls}">{title}{md(chr(10).join(b["lines"]))}</div>'


def render_exercise_student(b, n):
    ex = parse_exercise(b)
    v = ex['variant']
    h = [f'<div class="exercise"><div class="ex-head"><span class="ex-num">{n}</span>'
         f'<span class="ex-instr">{inl(ex["instr"])}</span></div>']
    if ex['bank']:
        chips = ''.join(f'<span>{inl(w.strip())}</span>' for w in ex['bank'].split('·'))
        h.append(f'<div class="bank">{chips}</div>')
    if ex['pre']:
        h.append(f'<div class="ex-pre">{md(chr(10).join(ex["pre"]))}</div>')
    if v == 'match':
        left = ''.join(f'<li>{inl(i["q"])} <span class="blank short"></span></li>' for i in ex['items'])
        right = ''.join(f'<li>{inl(o)}</li>' for o in ex['options'])
        h.append(f'<div class="match"><ol class="items">{left}</ol><ul class="opts">{right}</ul></div>')
    elif ex['items']:
        lis = []
        for i in ex['items']:
            q = inl(i['q'])
            has_blank = '___' in i['q']
            if v == 'tf':
                q += ' <span class="tf">T / F</span>'
            elif v == 'write':
                q += '<div class="wline"></div>'
            elif v in ('choice', 'say'):
                pass
            elif not has_blank:
                q += ' <span class="blank wide"></span>'
            lis.append(f'<li value="{i["n"]}">{q}</li>')
        short = all(len(i['q']) <= 34 for i in ex['items']) and len(ex['items']) >= 6 and v != 'write'
        h.append(f'<ol class="items{" two" if short else ""}">{"".join(lis)}</ol>')
    if ex['lines']:
        h.append('<div class="wlines">' + '<div class="wline"></div>' * ex['lines'] + '</div>')
    h.append('</div>')
    return ''.join(h)


def render_key(b, n, label=None):
    ex = parse_exercise(b)
    lab = label or f'Ejercicio {n}'
    items = ex['items']
    body = ''
    if items and any(i['a'] for i in items):
        maxlen = max(len(i['a']) for i in items)
        cols = 'c3' if maxlen <= 16 else ('c2' if maxlen <= 40 else 'c1')
        lis = ''.join(f'<li value="{i["n"]}">{inl(i["a"]) if i["a"] else "<i>respuesta libre</i>"}</li>' for i in items)
        body += f'<ol class="key-list {cols}">{lis}</ol>'
    elif items:
        body += '<div class="key-free">Respuestas personales: revisa que use la estructura de la unidad.</div>'
    if ex['model']:
        body += '<div class="key-model"><b>Modelo:</b> ' + '<br>'.join(inl(m) for m in ex['model']) + '</div>'
    if ex['note']:
        body += '<div class="key-note">' + '<br>'.join(inl(m) for m in ex['note']) + '</div>'
    if not body:
        body = '<div class="key-free">Respuesta libre.</div>'
    return f'<div class="key"><div class="key-h">{esc(lab)}</div>{body}</div>'


def render_reading(b):
    title = f'<h4>{inl(b["arg"])}</h4>' if b['arg'] else ''
    return f'<div class="reading">{title}{md(chr(10).join(b["lines"]))}</div>'


def render_speaking(b):
    intro, items = intro_and_bullets(b['lines'])
    title = f'<div class="box-h">{inl(b["arg"])}</div>' if b['arg'] else ''
    intro_h = f'<p>{inl(intro)}</p>' if intro else ''
    lis = ''.join(f'<li>{inl(i)}</li>' for i in items)
    return f'<div class="speaking">{title}{intro_h}<ul>{lis}</ul></div>'


def render_writing_student(b):
    w = parse_writing(b)
    lines = '<div class="wline"></div>' * w['lines']
    return (f'<div class="writing"><div class="box-h">{inl(w["title"])}</div>'
            f'{md(chr(10).join(w["prompt"]))}<div class="wlines">{lines}</div></div>')


def render_list_box(b, cls):
    intro, items = intro_and_bullets(b['lines'])
    intro_h = f'<p>{inl(intro)}</p>' if intro else ''
    return f'<div class="{cls}">{intro_h}<ul>{"".join(f"<li>{inl(i)}</li>" for i in items)}</ul></div>'


KIND = {'yt': ('▶ VIDEO', 'k-yt'), 'movie': ('🎬 PELÍCULA', 'k-movie'), 'series': ('📺 SERIE', 'k-series'),
        'song': ('🎵 CANCIÓN', 'k-song'), 'web': ('🌐 WEB / APP', 'k-web'), 'book': ('📚 LECTURA', 'k-book')}


def media_items(b):
    out = []
    for l in b['lines']:
        s = l.strip()
        if not s:
            continue
        p = [x.strip() for x in s.split('|')]
        k = p[0]
        if k == 'yt':
            out.append({'k': k, 'title': f'Busca en YouTube: “{p[1]}”', 'url': yt(p[1]),
                        'desc': p[2] if len(p) > 2 else '', 'qr': True})
        elif k == 'web':
            out.append({'k': k, 'title': p[1], 'url': p[2], 'desc': p[3] if len(p) > 3 else '', 'qr': True})
        elif k == 'song':
            out.append({'k': k, 'title': p[1], 'url': yt(p[1].replace('—', ' ') + ' lyrics'),
                        'desc': p[2] if len(p) > 2 else '', 'qr': True})
        elif k in ('movie', 'series'):
            out.append({'k': k, 'title': p[1], 'url': yt(re.sub(r'\(.*?\)', '', p[1]) + ' official trailer'),
                        'desc': p[2] if len(p) > 2 else '', 'qr': False})
        else:
            out.append({'k': k if k in KIND else 'book', 'title': p[1], 'url': None,
                        'desc': p[2] if len(p) > 2 else '', 'qr': False})
    return out


def render_media_student(b):
    cards = []
    for it in media_items(b):
        label, cls = KIND[it['k']]
        t = inl(it['title'])
        if it['url']:
            t = f'<a href="{esc(it["url"])}">{t}</a>'
        qr = f'<div class="mqr">{qr_svg(it["url"])}</div>' if it['qr'] and it['url'] else ''
        cards.append(f'<div class="mcard {cls}"><div class="mtext"><div class="mkind">{label}</div>'
                     f'<div class="mtitle">{t}</div><div class="mdesc">{inl(it["desc"])}</div></div>{qr}</div>')
    return f'<div class="media-grid">{"".join(cards)}</div>'


def render_media_teacher(b):
    lis = []
    for it in media_items(b):
        label, _ = KIND[it['k']]
        t = inl(it['title'])
        if it['url']:
            t = f'<a href="{esc(it["url"])}">{t}</a>'
        lis.append(f'<li><span class="tk">{label}</span> {t} — {inl(it["desc"])}</li>')
    return f'<ul class="tmedia">{"".join(lis)}</ul>'


def fmt_min(m):
    return f'{m // 60}:{m % 60:02d}'


def render_plan(b):
    rows, t = [], 0
    for l in b['lines']:
        p = [x.strip() for x in l.split('|')]
        if len(p) < 3 or not p[0].isdigit():
            continue
        mins = int(p[0])
        start, t = t, t + mins
        rows.append(f'<tr><td class="time">{fmt_min(start)}–{fmt_min(t)}<span>{mins} min</span></td>'
                    f'<td class="act">{inl(p[1])}</td><td>{inl("|".join(p[2:]))}</td></tr>')
    title = b['arg'] or 'Plan de clase (120 min)'
    return (f'<div class="plan"><div class="plan-h">{ICONS["plan"]} {inl(title)}</div>'
            f'<table>{"".join(rows)}</table></div>')


def unit_head(u, num, kicker):
    m = u['meta']
    return (f'<div class="unit-head"><div class="unit-badge"><span class="lvl">{LV[u["level"]]}</span>'
            f'<span class="num">{num}</span></div><div class="unit-titles"><div class="kicker">{kicker}</div>'
            f'<h2>{inl(m.get("title", ""))}</h2><div class="sub">{inl(m.get("subtitle", ""))}</div></div></div>')


# ----------------------------------------------------------------- student book
def render_unit_student(u, num):
    uid = f'u-{u["id"]}'
    h = [f'<section class="unit lv-{u["level"]}" id="{uid}">{mk(uid)}', unit_head(u, num, f'Unit {num}')]
    ex_n = 0
    prev = None
    for b in u['blocks']:
        t = b['type']
        if t in ('plan', 'teacher'):
            continue
        if t == 'goals':
            _, items = intro_and_bullets(b['lines'])
            h.append('<div class="goals"><div class="goals-h">En esta unidad vas a…</div><ul>' +
                     ''.join(f'<li>{inl(i)}</li>' for i in items) + '</ul></div>')
        elif t == 'vocab':
            if prev != 'vocab':
                h.append(sec_h('vocab'))
            h.append(render_vocab(b))
        elif t == 'grammar':
            if prev != 'grammar':
                h.append(sec_h('grammar'))
            h.append(render_grammar(b))
        elif t == 'note':
            h.append(render_grammar(b, 'note-box'))
        elif t == 'pron':
            h.append(render_grammar(b, 'pron'))
        elif t == 'culture':
            h.append(sec_h('culture'))
            h.append(render_grammar(b, 'culture'))
        elif t == 'exercise':
            ex_n += 1
            if prev not in ('exercise', 'reading'):
                h.append(sec_h('exercise'))
            h.append(render_exercise_student(b, ex_n))
        elif t == 'reading':
            h.append(sec_h('reading'))
            h.append(render_reading(b))
        elif t == 'speaking':
            h.append(sec_h('speaking'))
            h.append(render_speaking(b))
        elif t == 'writing':
            h.append(sec_h('writing'))
            h.append(render_writing_student(b))
        elif t == 'tips':
            h.append(sec_h('tips'))
            h.append(render_list_box(b, 'tips'))
        elif t == 'media':
            h.append(sec_h('media'))
            h.append(render_media_student(b))
        elif t == 'homework':
            h.append(sec_h('homework'))
            h.append(render_list_box(b, 'homework'))
        prev = t
    h.append('</section>')
    return '\n'.join(h)


def level_page_student(lv):
    m = lv['meta']
    lid = f'lv-{lv["code"]}'
    cando = ''.join(f'<li>{inl(c)}</li>' for c in lv['can_do'])
    return (f'<section class="level-page lv-{lv["code"]}" id="{lid}">{mk(lid)}<div class="lp-top">'
            f'<div class="lp-code">{LV[lv["code"]]}</div><div class="lp-title">{inl(m.get("title", ""))}</div>'
            f'<div class="lp-intro">{md(lv["intro"])}</div></div><div class="lp-bottom">'
            f'<div class="lp-h">Al terminar este nivel podrás…</div><ul>{cando}</ul></div></section>')


def selfcheck_page(lv):
    sid = f'sc-{lv["code"]}'
    rows = []
    for i, u in enumerate(lv['units'], 1):
        goals = []
        for b in u['blocks']:
            if b['type'] == 'goals':
                goals = intro_and_bullets(b['lines'])[1]
        for g in goals:
            rows.append(f'<tr><td class="u">{i}</td><td>{inl(g)}</td><td class="c">☐</td><td class="c">☐</td>'
                        f'<td class="c">☐</td></tr>')
    return (f'<section class="selfcheck lv-{lv["code"]}" id="{sid}">{mk(sid)}<h1>Autoevaluación {LV[lv["code"]]}'
            f'</h1><p class="lead">Marca con honestidad. Lo que quede en “Necesito repasar” es lo que repasamos '
            f'antes del examen final.</p><table class="sc-table"><thead><tr><th>Unidad</th><th>Puedo…</th>'
            f'<th>¡Lo domino!</th><th>Más o menos</th><th>Necesito repasar</th></tr></thead><tbody>'
            f'{"".join(rows)}</tbody></table></section>')


def course_map(levels):
    out = []
    for lv in levels:
        rows = ''.join(f'<tr><td class="u">{i}</td><td class="t">{inl(u["meta"].get("title", ""))}</td>'
                       f'<td>{inl(u["meta"].get("grammar", ""))}</td><td>{inl(u["meta"].get("vocab", ""))}</td></tr>'
                       for i, u in enumerate(lv['units'], 1))
        out.append(f'<div class="map lv-{lv["code"]}"><div class="map-h"><span>{LV[lv["code"]]}</span> '
                   f'{inl(lv["meta"].get("title", ""))}</div><table><thead><tr><th>#</th><th>Unidad</th>'
                   f'<th>Gramática</th><th>Vocabulario y temas</th></tr></thead><tbody>{rows}</tbody></table></div>')
    return ''.join(out)


def render_sections(secs, toc, replacements, cls='fm'):
    out = []
    for s in secs:
        sid = s['id'] or re.sub(r'[^a-z0-9]+', '-', plain(s['title']).lower()).strip('-')
        toc.append({'id': sid, 'title': s['title'], 'depth': 0})
        body = md(s['body'])
        for key, val in replacements.items():
            body = body.replace(f'<p>[[{key}]]</p>', val).replace(f'[[{key}]]', val)
        out.append(f'<section class="{cls}" id="{sid}">{mk(sid)}<h1>{inl(s["title"])}</h1>{body}</section>')
    return '\n'.join(out)


def render_toc(entries, pages, title='Índice'):
    rows = []
    for e in entries:
        p = pages.get(e['id'], '00')
        lv = f' lv-{e["lv"]}' if e.get('lv') else ''
        rows.append(f'<a class="toc-row d{e["depth"]}{lv}" href="#{e["id"]}"><span class="t">{inl(e["title"])}'
                    f'</span><span class="dots"></span><span class="p">{p}</span></a>')
    return f'<section class="toc"><h1>{title}</h1><div class="toc-body">{"".join(rows)}</div></section>'


def build_student(levels, pages):
    toc = []
    parts = []
    front = parse_sections(CONTENT / 'front_student.md')
    parts.append(render_sections(front, toc, {'COURSE_MAP': course_map(levels)}))
    for lv in levels:
        toc.append({'id': f'lv-{lv["code"]}', 'title': f'Nivel {LV[lv["code"]]} · {lv["meta"].get("title", "")}',
                    'depth': 0, 'lv': lv['code']})
        parts.append(level_page_student(lv))
        for i, u in enumerate(lv['units'], 1):
            toc.append({'id': f'u-{u["id"]}', 'title': f'Unit {i} · {u["meta"].get("title", "")}', 'depth': 1,
                        'lv': lv['code']})
            parts.append(render_unit_student(u, i))
        toc.append({'id': f'sc-{lv["code"]}', 'title': f'Autoevaluación {LV[lv["code"]]}', 'depth': 1,
                    'lv': lv['code']})
        parts.append(selfcheck_page(lv))
    app = CONTENT / 'appendix_student.md'
    if app.exists():
        parts.append(render_sections(parse_sections(app), toc, {}, 'fm appendix'))
    body = render_toc(toc, pages) + '\n'.join(parts)
    return page_html(body, 'student'), toc


# ----------------------------------------------------------------- teacher guide
def render_unit_teacher(u, num):
    uid = f't-{u["id"]}'
    m = u['meta']
    h = [f'<section class="unit tunit lv-{u["level"]}" id="{uid}">{mk(uid)}',
         unit_head(u, num, f'Unit {num} · Guía del profesor')]
    goals = []
    for b in u['blocks']:
        if b['type'] == 'goals':
            goals = intro_and_bullets(b['lines'])[1]
    s = int(m.get('sessions', '1'))
    h.append('<div class="tinfo">'
             f'<div><b>Gramática:</b> {inl(m.get("grammar", ""))}</div>'
             f'<div><b>Vocabulario:</b> {inl(m.get("vocab", ""))}</div>'
             f'<div><b>Duración:</b> {s} sábado{"s" if s > 1 else ""} de 120 min</div>'
             f'<div><b>Objetivos:</b> {" · ".join(inl(g) for g in goals)}</div></div>')
    keys, ex_n, media_b = [], 0, None
    for b in u['blocks']:
        t = b['type']
        if t == 'plan':
            h.append(render_plan(b))
        elif t == 'teacher':
            h.append(f'<div class="tnotes">{md(chr(10).join(b["lines"]))}</div>')
        elif t == 'exercise':
            ex_n += 1
            keys.append(render_key(b, ex_n))
        elif t == 'writing':
            w = parse_writing(b)
            if w['model']:
                keys.append('<div class="key"><div class="key-h">Writing · ejemplo de respuesta</div>'
                            '<div class="key-model">' + '<br>'.join(inl(x) for x in w['model']) + '</div></div>')
        elif t == 'media':
            media_b = b
    if media_b:
        h.append(f'<div class="tsec">{ICONS["media"]} Material audiovisual de la unidad</div>')
        h.append(render_media_teacher(media_b))
    if keys:
        h.append(f'<div class="tsec">{ICONS["key"]} Respuestas (Answer key)</div>')
        h.append(f'<div class="keys">{"".join(keys)}</div>')
    h.append('</section>')
    return '\n'.join(h)


def level_page_teacher(lv):
    lid = f'tl-{lv["code"]}'
    rows = ''.join(f'<tr><td class="u">{i}</td><td class="t">{inl(u["meta"].get("title", ""))}</td>'
                   f'<td>{inl(u["meta"].get("grammar", ""))}</td><td class="c">{u["meta"].get("sessions", "1")}</td></tr>'
                   for i, u in enumerate(lv['units'], 1))
    return (f'<section class="tlevel lv-{lv["code"]}" id="{lid}">{mk(lid)}<div class="tl-banner">'
            f'<span class="lp-code">{LV[lv["code"]]}</span><span class="lp-title">{inl(lv["meta"].get("title", ""))}'
            f'</span></div>{md(lv["teacher"])}<table class="tl-table"><thead><tr><th>#</th><th>Unidad</th>'
            f'<th>Gramática</th><th>Sábados</th></tr></thead><tbody>{rows}</tbody></table></section>')


MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']


def calendar_html(levels):
    d = datetime.date(2026, 11, 7)
    skip = {datetime.date(2026, 12, 26), datetime.date(2027, 1, 2)}
    rows, n = [], 0

    def take():
        nonlocal d, n
        while d in skip:
            d += datetime.timedelta(days=7)
        cur = d
        d += datetime.timedelta(days=7)
        n += 1
        return n, cur

    for lv in levels:
        code = LV[lv['code']]
        half = len(lv['units']) // 2
        for i, u in enumerate(lv['units'], 1):
            s = int(u['meta'].get('sessions', '1'))
            for k in range(s):
                num, date = take()
                part = f' · sesión {"AB"[k]}' if s > 1 else ''
                rows.append((num, date, lv['code'], f'U{i} {u["meta"].get("title", "")}{part}', ''))
            if i == half:
                num, date = take()
                rows.append((num, date, lv['code'], f'Repaso U1–{i} + Examen parcial {code}', 'ex'))
        num, date = take()
        rows.append((num, date, lv['code'], f'Repaso general {code} (autoevaluación)', 'rv'))
        num, date = take()
        rows.append((num, date, lv['code'], f'Examen final {code} + ¡celebración!', 'ex'))
    cells = ''.join(f'<div class="cal-row {c} lv-{lc}"><span class="n">{num}</span><span class="d">'
                    f'{dt.day} {MESES[dt.month - 1]} {str(dt.year)[2:]}</span><span class="l">{LV[lc]}</span>'
                    f'<span class="s">{inl(txt)}</span></div>' for num, dt, lc, txt, c in rows)
    return f'<div class="calendar">{cells}</div>', rows


def render_exam_keys(exams, toc):
    out = []
    toc.append({'id': 'keys', 'title': 'Claves de los exámenes', 'depth': 0})
    out.append(f'<section class="fm" id="keys">{mk("keys")}<h1>Claves de los exámenes</h1>'
               '<p>Aquí tienes los guiones de <b>listening</b> (léelos en voz alta dos veces, a velocidad natural '
               'pero clara), las respuestas y lo que debes evaluar en writing y speaking. Usa las rúbricas de la '
               'sección “Evaluación”. Aprobado: <b>70/100</b>.</p></section>')
    for ex in exams:
        eid = f'k-{ex["id"]}'
        lvc = ex['id'][:2]
        m = ex['meta']
        toc.append({'id': eid, 'title': f'Clave · {m.get("title", "")}', 'depth': 1, 'lv': lvc})
        h = [f'<section class="ekey lv-{lvc}" id="{eid}">{mk(eid)}<div class="ek-h"><span>{LV[lvc]}</span>'
             f'{inl(m.get("title", ""))} <small>{inl(m.get("covers", ""))}</small></div>']
        for p in ex['parts']:
            h.append(f'<div class="ek-part">{inl(p["title"])} <small>/{p["points"]}</small></div>')
            n = 0
            for b in p['blocks']:
                if b['type'] == 'script':
                    h.append(f'<div class="script"><div class="box-h">{ICONS["script"]} Guion para leer '
                             f'(2 veces)</div>{md(chr(10).join(b["lines"]))}</div>')
                elif b['type'] == 'exercise':
                    n += 1
                    h.append(render_key(b, n, f'{p["title"]} · ejercicio {n}' if n > 1 or True else None))
                elif b['type'] == 'writing':
                    w = parse_writing(b)
                    if w['model']:
                        h.append('<div class="key"><div class="key-h">Writing · respuesta modelo</div>'
                                 '<div class="key-model">' + '<br>'.join(inl(x) for x in w['model']) + '</div></div>')
                elif b['type'] == 'speaking':
                    intro, items = intro_and_bullets(b['lines'])
                    h.append('<div class="key"><div class="key-h">Speaking · guion del examinador</div>'
                             + (f'<p>{inl(intro)}</p>' if intro else '')
                             + '<ul>' + ''.join(f'<li>{inl(i)}</li>' for i in items) + '</ul></div>')
                elif b['type'] == 'tnote':
                    h.append(f'<div class="key-note">{md(chr(10).join(b["lines"]))}</div>')
        h.append('</section>')
        out.append('\n'.join(h))
    return '\n'.join(out)


def build_teacher(levels, exams, pages):
    toc = []
    parts = []
    cal, _ = calendar_html(levels)
    front = parse_sections(CONTENT / 'front_teacher.md')
    parts.append(render_sections(front, toc, {'CALENDAR': cal, 'COURSE_MAP': course_map(levels)}))
    for lv in levels:
        toc.append({'id': f'tl-{lv["code"]}', 'title': f'Nivel {LV[lv["code"]]} · {lv["meta"].get("title", "")}',
                    'depth': 0, 'lv': lv['code']})
        parts.append(level_page_teacher(lv))
        for i, u in enumerate(lv['units'], 1):
            toc.append({'id': f't-{u["id"]}', 'title': f'Unit {i} · {u["meta"].get("title", "")}', 'depth': 1,
                        'lv': lv['code']})
            parts.append(render_unit_teacher(u, i))
    if exams:
        parts.append(render_exam_keys(exams, toc))
    app = CONTENT / 'appendix_teacher.md'
    if app.exists():
        parts.append(render_sections(parse_sections(app), toc, {}, 'fm appendix'))
    body = render_toc(toc, pages) + '\n'.join(parts)
    return page_html(body, 'teacher'), toc


# ----------------------------------------------------------------- exams booklet
def render_exam_student(ex):
    eid = f'e-{ex["id"]}'
    lvc = ex['id'][:2]
    m = ex['meta']
    h = [f'<section class="exam lv-{lvc}" id="{eid}">{mk(eid)}<div class="ex-top"><div class="ex-badge">'
         f'{LV[lvc]}</div><div class="ex-titles"><h2>{inl(m.get("title", ""))}</h2><div>{inl(m.get("covers", ""))}'
         f' · Tiempo: {inl(m.get("time", ""))}</div></div></div><div class="ex-fields"><span>Nombre: '
         f'<i></i></span><span>Fecha: <i></i></span><span>Calificación: <i></i> / 100</span></div>']
    if m.get('instructions'):
        h.append(f'<p class="ex-instructions">{inl(m["instructions"])}</p>')
    for p in ex['parts']:
        h.append(f'<div class="ex-part"><span>{inl(p["title"])}</span><span class="pts">____ / {p["points"]}'
                 f'</span></div>')
        if p['intro']:
            h.append(f'<div class="ex-pre">{md(p["intro"])}</div>')
        n = 0
        for b in p['blocks']:
            t = b['type']
            if t == 'script':
                h.append('<div class="listen-note">🎧 Tu profesor va a leer el audio <b>dos veces</b>. Lee las '
                         'preguntas antes de escuchar.</div>')
            elif t == 'exercise':
                n += 1
                h.append(render_exercise_student(b, n))
            elif t in ('passage', 'reading'):
                h.append(render_reading(b))
            elif t == 'writing':
                h.append(render_writing_student(b))
            elif t == 'speaking':
                h.append(render_speaking(b))
        h.append('')
    h.append('</section>')
    return '\n'.join(h)


def build_exams(exams, pages):
    toc = []
    parts = []
    front = parse_sections(CONTENT / 'front_exams.md') if (CONTENT / 'front_exams.md').exists() else []
    parts.append(render_sections(front, toc, {}))
    for ex in exams:
        toc.append({'id': f'e-{ex["id"]}', 'title': ex['meta'].get('title', ''), 'depth': 0, 'lv': ex['id'][:2]})
        parts.append(render_exam_student(ex))
    body = render_toc(toc, pages, 'Contenido') + '\n'.join(parts)
    return page_html(body, 'exams'), toc


# ----------------------------------------------------------------- html shell & covers
def page_html(body, kind):
    css = (ROOT / 'style.css').read_text(encoding='utf-8')
    return (f'<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>{COURSE}</title>'
            f'<style>{css}</style></head><body class="{kind}">{body}</body></html>')


COVERS = {
    'student': ('Libro de la alumna', "Student's Book", 'De cero a B2 · vocabulario, gramática, ejercicios, '
                'lecturas y material para ver y escuchar'),
    'teacher': ('Guía del profesor', "Teacher's Guide", 'Estructura de clases presenciales y en línea · planes '
                'sábado a sábado · respuestas · claves de exámenes'),
    'exams': ('Exámenes', 'Tests', 'Exámenes parciales y finales A1 · A2 · B1 · B2 para imprimir'),
}


def cover_html(kind):
    t, en, sub = COVERS[kind]
    owner = ('<div class="cv-owner">Este libro es de: <span></span></div>' if kind == 'student' else
             '<div class="cv-owner">Profesor: <span></span></div>' if kind == 'teacher' else
             '<div class="cv-owner">Alumna: <span></span></div>')
    body = (f'<div class="cover c-{kind}"><div class="cv-bubbles"><i></i><i></i><i></i><i></i></div>'
            f'<div class="cv-top"><div class="cv-kicker">Curso de inglés · Sábados</div>'
            f'<div class="cv-title">Saturday<br>English</div><div class="cv-book">{t}<span>{en}</span></div>'
            f'<div class="cv-sub">{sub}</div></div><div class="cv-levels"><span class="lv-a1">A1</span>'
            f'<span class="lv-a2">A2</span><span class="lv-b1">B1</span><span class="lv-b2">B2</span></div>'
            f'{owner}</div>')
    return page_html(body, 'coverpage')


FOOTER = ('<div style="width:100%;font-family:Inter,sans-serif;font-size:7.5pt;color:#8a929c;'
          'padding:0 0.62in;display:flex;justify-content:space-between;align-items:center;">'
          '<span>Saturday English · {text}</span><span class="pageNumber" style="font-weight:600;color:#4a5562">'
          '</span></div>')


# ----------------------------------------------------------------- pdf pipeline
def render_pdf(browser, html_str, name, footer=None, cover=False):
    hp = BUILD / f'{name}.html'
    hp.write_text(html_str, encoding='utf-8')
    pp = BUILD / f'{name}.pdf'
    page = browser.new_page()
    page.goto(hp.as_uri(), wait_until='load')
    page.evaluate('document.fonts.ready.then(() => true)')
    if cover:
        page.pdf(path=str(pp), format='Letter', print_background=True,
                 margin={'top': '0', 'right': '0', 'bottom': '0', 'left': '0'})
    else:
        page.pdf(path=str(pp), format='Letter', print_background=True, display_header_footer=True,
                 header_template='<span></span>', footer_template=FOOTER.replace('{text}', footer),
                 margin={'top': '0.55in', 'right': '0.62in', 'bottom': '0.72in', 'left': '0.62in'})
    page.close()
    return pp


def find_markers(pdf_path):
    from pypdf import PdfReader
    r = PdfReader(str(pdf_path))
    found = {}
    for i, pg in enumerate(r.pages):
        t = (pg.extract_text() or '').replace('\n', '').replace(' ', '')
        for m_ in re.finditer(r'QQ([a-z0-9-]+)QQ', t):
            found.setdefault(m_.group(1), i + 1)
    return found, len(r.pages)


def finalize(cover_pdf, body_pdf, out_pdf, toc, pages, title):
    from pypdf import PdfWriter
    w = PdfWriter()
    w.append(str(cover_pdf))
    nc = len(w.pages)
    w.append(str(body_pdf))
    parent = None
    for e in toc:
        p = pages.get(e['id'])
        if not p:
            continue
        idx = nc + p - 1
        if e['depth'] == 0:
            parent = w.add_outline_item(plain(e['title']), idx)
        else:
            w.add_outline_item(plain(e['title']), idx, parent=parent)
    w.set_page_label(0, nc - 1, prefix='Portada')
    w.set_page_label(nc, len(w.pages) - 1, style='/D', start=1)
    w.add_metadata({'/Title': f'{COURSE} — {title}', '/Author': COURSE, '/Subject': 'Curso de inglés A1–B2'})
    w.page_mode = '/UseOutlines'
    with open(out_pdf, 'wb') as f:
        w.write(f)


def make_book(browser, kind, builder, out_name, footer, title):
    html1, toc = builder({})
    p1 = render_pdf(browser, html1, f'{kind}_pass1', footer)
    pages, _ = find_markers(p1)
    html2, toc = builder(pages)
    p2 = render_pdf(browser, html2, f'{kind}_body', footer)
    pages2, n = find_markers(p2)
    missing = [e['id'] for e in toc if e['id'] not in pages2]
    if pages2 != pages:
        print(f'  aviso: paginación cambió entre pasadas en {kind}; re-render')
        html3, toc = builder(pages2)
        p2 = render_pdf(browser, html3, f'{kind}_body', footer)
        pages2, n = find_markers(p2)
    cov = render_pdf(browser, cover_html(kind), f'{kind}_cover', cover=True)
    finalize(cov, p2, OUT / out_name, toc, pages2, title)
    print(f'  {out_name}: {n + 1} páginas' + (f' · sin marcador: {missing}' if missing else ''))


def main():
    from playwright.sync_api import sync_playwright
    only = sys.argv[1:] or ['student', 'teacher', 'exams']
    levels = [load_level(c) for c in LEVEL_CODES if list(CONTENT.glob(f'{c}_*.txt'))]
    exams = load_exams()
    print('Unidades:', {lv['code']: len(lv['units']) for lv in levels}, '· exámenes:', len(exams))
    with sync_playwright() as p:
        browser = p.chromium.launch()
        if 'student' in only:
            make_book(browser, 'student', lambda pg: build_student(levels, pg), '1_Libro_de_la_alumna.pdf',
                      'Libro de la alumna', 'Libro de la alumna')
        if 'teacher' in only:
            make_book(browser, 'teacher', lambda pg: build_teacher(levels, exams, pg), '2_Guia_del_profesor.pdf',
                      'Guía del profesor', 'Guía del profesor')
        if 'exams' in only and exams:
            make_book(browser, 'exams', lambda pg: build_exams(exams, pg), '3_Examenes.pdf', 'Exámenes',
                      'Exámenes')
        browser.close()


if __name__ == '__main__':
    main()
