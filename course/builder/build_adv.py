#!/usr/bin/env python3
"""Generador del curso avanzado "Saturday English · Advanced" (B2 -> C1 -> C2).

Reutiliza build.py y agrega bloques nuevos:
  @session A|B|C Título | subtítulo        -> banda de sesión (un sábado)
  @dialogue Título                          -> conversación modelo ("Nombre: texto", setting:, notice:)
  @phrases Título                           -> frases clave por etapa (## etapa / - frase)
  @roleplay Título                          -> situación real: situation:/you:/goal:/moves:/swap:
                                               (sólo en la guía: them:/twist:/check:)
  @task Título                              -> actividad práctica (intro:/pasos 1./deliver:)
  @explain[video|movie|series|doc] Título | búsqueda   -> Watch & Explain (info:/before:/while:/after:/lines:/key:)
"""
import re
import sys
import datetime
from pathlib import Path

import build as B

ROOT = B.ROOT
B.CONTENT = ROOT / 'content_adv'
B.LEVEL_CODES = ['c1', 'c2']
B.LV.update({'c1': 'C1', 'c2': 'C2'})
inl, md, esc = B.inl, B.md, B.esc

B.ICONS.update({'dialogue': '💬', 'phrases': '🧰', 'roleplay': '🎭', 'task': '🛠️', 'explain': '📺',
                'session': '📅'})
B.SEC.update({'vocab': 'Vocabulary', 'grammar': 'Grammar', 'pron': 'Pronunciation', 'reading': 'Reading',
              'writing': 'Writing', 'culture': 'Culture', 'media': 'Watch & listen',
              'dialogue': 'Real life · Model conversation', 'phrases': 'Useful language',
              'roleplay': 'Role-play · Your turn', 'task': 'Real-world task',
              'explain': 'Watch & Explain', 'exercise': 'Language practice',
              'speaking': 'Discussion', 'tips': 'Tips · Common mistakes & advice',
              'homework': 'Homework · This week'})
B.KIND.update({'movie': ('🎬 FILM', 'k-movie'), 'series': ('📺 SERIES', 'k-series'), 'song': ('🎵 SONG', 'k-song'),
               'book': ('📚 READ', 'k-book')})

MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
MONTHS_L = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
            'November', 'December']

# Etiquetas fijas de build.py (en español) -> inglés. Se aplican al HTML final y a los marcadores del PDF.
UI_HTML = [
    ('<div class="lp-h">Al terminar este nivel podrás…</div>',
     '<div class="lp-h">By the end of this level, you will be able to…</div>'),
    ('<p class="lead">Marca con honestidad. Lo que quede en “Necesito repasar” es lo que repasamos antes del examen '
     'final.</p>',
     '<p class="lead">Be honest! Anything you tick under “Need to review” is what we will go over before the final '
     'test.</p>'),
    ('<th>Unidad</th><th>Puedo…</th><th>¡Lo domino!</th><th>Más o menos</th><th>Necesito repasar</th>',
     '<th>Unit</th><th>I can…</th><th>Got it!</th><th>More or less</th><th>Need to review</th>'),
    ('<th>#</th><th>Unidad</th><th>Gramática</th><th>Sábados</th>',
     '<th>#</th><th>Unit</th><th>Language</th><th>Saturdays</th>'),
    ('class="key-h">Ejercicio ', 'class="key-h">Exercise '),
    (' · ejercicio ', ' · exercise '),
    ('<i>respuesta libre</i>', '<i>open answer</i>'),
    ('<i>libre</i>', '<i>open</i>'),
    ('Respuestas personales: revisa que use la estructura de la unidad.',
     'Personal answers: check that she uses the language from the unit.'),
    ('<b>Modelo:</b>', '<b>Model:</b>'),
    ('<div class="key-free">Respuesta libre.</div>', '<div class="key-free">Open answer.</div>'),
    ('Busca en YouTube: “', 'Search on YouTube: “'),
    ('Plan de clase (120 min)', 'Lesson plan (120 min)'),
    ('<p>Aquí tienes los guiones de <b>listening</b> (léelos en voz alta dos veces, a velocidad natural pero clara), '
     'las respuestas y lo que debes evaluar en writing y speaking. Usa las rúbricas de la sección “Evaluación”. '
     'Aprobado: <b>70/100</b>.</p>',
     '<p>Here you will find the <b>listening</b> scripts (read them aloud twice, at a natural but clear pace), the '
     'answers, and what to assess in writing and speaking. Use the rubrics in the section “Assessment: tests and '
     'rubrics”. Pass mark: <b>70/100</b>.</p>'),
    ('Guion para leer (2 veces)', 'Script — read it aloud twice'),
    ('Writing · respuesta modelo', 'Writing · model answer'),
    ('Speaking · tareas de la alumna', "Speaking · the student's tasks"),
    ('Guion del examinador y criterios', "Examiner's script & marking criteria"),
    (' · Tiempo: ', ' · Time: '),
    ('<span>Nombre: ', '<span>Name: '),
    ('<span>Fecha: ', '<span>Date: '),
    ('<span>Calificación: ', '<span>Score: '),
    ('🎧 Tu profesor va a leer el audio <b>dos veces</b>. Lee las preguntas antes de escuchar.',
     '🎧 Your teacher will read the recording <b>twice</b>. Read the questions before you listen.'),
    ('<h1>Índice</h1>', '<h1>Contents</h1>'),
    ('<h1>Contenido</h1>', '<h1>Contents</h1>'),
]
UI_TITLES = [('Nivel ', 'Level '), ('Autoevaluación ', 'Self-assessment '),
             ('Claves de los exámenes', 'Answer keys for the tests'), ('Clave · ', 'Key · ')]


def en(s, titles_only=False):
    if not titles_only:
        for a, b in UI_HTML:
            s = s.replace(a, b)
    for a, b in UI_TITLES:
        s = s.replace('>' + a, '>' + b) if not titles_only else (b + s[len(a):] if s.startswith(a) else s)
    return s


# ----------------------------------------------------------------- helpers
def kv_lines(lines, keys):
    """dict de listas para prefijos 'key:' + lista de líneas restantes (sin vacías)."""
    out = {k: [] for k in keys}
    rest = []
    pat = re.compile(r'^(%s):\s*(.*)$' % '|'.join(keys))
    for l in lines:
        s = l.strip()
        if not s:
            continue
        m = pat.match(s)
        if m:
            out[m.group(1)].append(m.group(2).strip())
        else:
            rest.append(s)
    return out, rest


def ul(items, cls=''):
    c = f' class="{cls}"' if cls else ''
    return f'<ul{c}>' + ''.join(f'<li>{inl(i)}</li>' for i in items) + '</ul>'


def ol(items, cls=''):
    c = f' class="{cls}"' if cls else ''
    return f'<ol{c}>' + ''.join(f'<li>{inl(i)}</li>' for i in items) + '</ol>'


def chips(text):
    return ''.join(f'<span>{inl(x.strip())}</span>' for x in text.split('·') if x.strip())


# ----------------------------------------------------------------- new blocks
SESSION_SUB = {'A': 'Learn', 'B': 'Understand', 'C': 'Use'}


def render_session(b):
    letter, _, rest = b['arg'].partition(' ')
    title, _, sub = rest.partition('|')
    return (f'<div class="session-band s-{esc(letter)}"><span class="sl">SESSION {esc(letter)}</span>'
            f'<span class="st">{inl(title.strip() or SESSION_SUB.get(letter, ""))}</span>'
            f'<span class="ss">{inl(sub.strip())}</span></div>')


SPEAKER = re.compile(r'^([A-ZÁÉÍÓÚÑ][\w\.\-\'áéíóúñ ]{0,24}):\s+(.*)$')


def render_dialogue(b):
    d, rest = kv_lines(b['lines'], ['setting', 'notice'])
    speakers, rows = [], []
    for s in rest:
        m = SPEAKER.match(s)
        if not m:
            rows.append(f'<div class="dlg-note">{inl(s)}</div>')
            continue
        name, text = m.group(1).strip(), m.group(2)
        if name not in speakers:
            speakers.append(name)
        side = 'l' if speakers.index(name) % 2 == 0 else 'r'
        rows.append(f'<div class="dlg-row {side}"><div class="dlg-b"><span class="dlg-n">{esc(name)}</span>'
                    f'{inl(text)}</div></div>')
    title = f'<div class="dlg-h">{inl(b["arg"])}</div>' if b['arg'] else ''
    setting = f'<div class="dlg-setting">{inl(" ".join(d["setting"]))}</div>' if d['setting'] else ''
    notice = (f'<div class="dlg-notice"><b>Notice:</b> {inl(" ".join(d["notice"]))}</div>'
              if d['notice'] else '')
    return f'<div class="dialogue">{title}{setting}{"".join(rows)}{notice}</div>'


def render_phrases(b):
    groups, cur = [], None
    for l in b['lines']:
        s = l.strip()
        if not s:
            continue
        if s.startswith('## '):
            cur = {'h': s[3:].strip(), 'items': []}
            groups.append(cur)
        else:
            if cur is None:
                cur = {'h': '', 'items': []}
                groups.append(cur)
            cur['items'].append(s[2:].strip() if s.startswith('- ') else s)
    cards = ''.join(f'<div class="ph-g"><h5>{inl(g["h"])}</h5>{ul(g["items"])}</div>' for g in groups)
    title = f'<div class="vocab-title">{inl(b["arg"])}</div>' if b['arg'] else ''
    return f'<div class="phrases">{title}<div class="ph-grid">{cards}</div></div>'


RP_KEYS = ['situation', 'you', 'goal', 'them', 'twist', 'check', 'moves', 'swap']


def render_roleplay_student(b):
    d, _ = kv_lines(b['lines'], RP_KEYS)
    sit = f'<div class="rp-sit">{inl(" ".join(d["situation"]))}</div>' if d['situation'] else ''
    you = f'<div class="rp-card"><div class="rp-lab">Your role</div>{inl(" ".join(d["you"]))}</div>'
    goals = (f'<div class="rp-card"><div class="rp-lab">Your goals</div>{ul(d["goal"])}</div>'
             if d['goal'] else '')
    secret = ('<div class="rp-secret">🔒 Your teacher has a secret card. Expect the unexpected — stay polite, '
              'but don\'t give up on your goals.</div>' if d['twist'] else '')
    moves = (f'<div class="moves-h">Try to use</div><div class="moves">{chips(" · ".join(d["moves"]))}</div>'
             if d['moves'] else '')
    swap = f'<div class="rp-swap">🔄 <b>Swap roles:</b> {inl(" ".join(d["swap"]))}</div>' if d['swap'] else ''
    return (f'<div class="roleplay"><div class="rp-top"><span class="rp-tag">ROLE-PLAY</span>'
            f'<span class="rp-title">{inl(b["arg"])}</span></div>{sit}<div class="rp-cols">{you}{goals}</div>'
            f'{secret}{moves}{swap}</div>')


def render_roleplay_teacher(b):
    d, _ = kv_lines(b['lines'], RP_KEYS)
    h = [f'<div class="tkey rp-t"><div class="tkey-h">🎭 {inl(b["arg"])}</div>']
    if d['them']:
        h.append(f'<p><b>Your role:</b> {inl(" ".join(d["them"]))}</p>')
    if d['twist']:
        h.append('<div class="tkey-sub">Secret twists — use them one at a time, without warning:</div>'
                 + ol(d['twist']))
    if d['check']:
        h.append('<div class="tkey-sub">Success checklist — she should…</div>' + ul(d['check']))
    h.append('</div>')
    return ''.join(h)


def render_task(b):
    d, rest = kv_lines(b['lines'], ['intro', 'deliver'])
    steps = [re.sub(r'^\d+\.\s*', '', s) for s in rest if re.match(r'^\d+\.\s', s)]
    intro = f'<p>{inl(" ".join(d["intro"]))}</p>' if d['intro'] else ''
    deliver = (f'<div class="deliver"><b>Deliverable:</b> {inl(" ".join(d["deliver"]))}</div>'
               if d['deliver'] else '')
    return f'<div class="task"><div class="box-h">{inl(b["arg"])}</div>{intro}{ol(steps) if steps else ""}{deliver}</div>'


XKIND = {'video': '▶ VIDEO', 'movie': '🎬 FILM', 'series': '📺 SERIES', 'doc': '🎥 DOCUMENTARY',
         'audio': '🎧 AUDIO'}
XP_KEYS = ['info', 'before', 'while', 'after', 'key', 'lines']


def parse_explain(b):
    title, _, query = b['arg'].partition('|')
    kind = b['variant'] or 'video'
    query = query.strip()
    if not query:
        query = re.sub(r'\(.*?\)', '', title).strip() + (' official trailer' if kind != 'video' else '')
    d, _ = kv_lines(b['lines'], XP_KEYS)
    return {'title': title.strip(), 'kind': kind, 'url': B.yt(query), 'd': d}


def render_explain_student(b):
    x = parse_explain(b)
    d = x['d']
    cols = ''
    if d['before'] or d['while']:
        cols = (f'<div class="xp-cols"><div><h5>Before you watch</h5>{ul(d["before"])}</div>'
                f'<div><h5>While you watch</h5>{ul(d["while"])}</div></div>')
    after = f'<div class="xp-after"><h5>Explain it in your own words</h5>{ol(d["after"])}</div>' if d['after'] else ''
    n = int(d['lines'][0]) if d['lines'] else 0
    lines = ('<div class="wlines">' + '<div class="wline"></div>' * n + '</div>') if n else ''
    return (f'<div class="explain"><div class="xp-top"><div class="xp-main"><div class="xp-kind">'
            f'{XKIND.get(x["kind"], "▶ VIDEO")} · WATCH & EXPLAIN</div><div class="xp-title">'
            f'<a href="{esc(x["url"])}">{inl(x["title"])}</a></div><div class="xp-info">{inl(" ".join(d["info"]))}'
            f'</div></div><div class="xp-qr">{B.qr_svg(x["url"])}</div></div>{cols}{after}{lines}</div>')


def render_explain_teacher(b):
    x = parse_explain(b)
    return (f'<div class="tkey"><div class="tkey-h">{XKIND.get(x["kind"], "▶ VIDEO")} · '
            f'<a href="{esc(x["url"])}">{inl(x["title"])}</a></div>'
            f'<div class="tkey-sub">Her explanation should include (in her own words, not copied phrases):</div>'
            f'{ul(x["d"]["key"])}</div>')


# ----------------------------------------------------------------- units
def render_unit_student(u, num):
    uid = f'u-{u["id"]}'
    h = [f'<section class="unit adv lv-{u["level"]}" id="{uid}">{B.mk(uid)}', B.unit_head(u, num, f'Unit {num}')]
    ex_n, prev = 0, None
    simple = {'tips': 'tips', 'homework': 'homework'}
    for b in u['blocks']:
        t = b['type']
        if t in ('plan', 'teacher'):
            continue
        if t == 'goals':
            _, items = B.intro_and_bullets(b['lines'])
            h.append('<div class="goals"><div class="goals-h">In this unit you will…</div>' + ul(items) + '</div>')
        elif t == 'session':
            h.append(render_session(b))
        elif t == 'vocab':
            if prev != 'vocab':
                h.append(B.sec_h('vocab'))
            h.append(B.render_vocab(b))
        elif t == 'grammar':
            if prev != 'grammar':
                h.append(B.sec_h('grammar'))
            h.append(B.render_grammar(b))
        elif t == 'note':
            h.append(B.render_grammar(b, 'note-box'))
        elif t == 'pron':
            h.append(B.sec_h('pron'))
            h.append(B.render_grammar(b, 'pron'))
        elif t == 'culture':
            h.append(B.sec_h('culture'))
            h.append(B.render_grammar(b, 'culture'))
        elif t == 'exercise':
            ex_n += 1
            if prev not in ('exercise', 'reading'):
                h.append(B.sec_h('exercise'))
            h.append(B.render_exercise_student(b, ex_n))
        elif t == 'reading':
            h.append(B.sec_h('reading'))
            h.append(B.render_reading(b))
        elif t == 'explain':
            if prev != 'explain':
                h.append(B.sec_h('explain'))
            h.append(render_explain_student(b))
        elif t == 'dialogue':
            h.append(B.sec_h('dialogue'))
            h.append(render_dialogue(b))
        elif t == 'phrases':
            if prev != 'phrases':
                h.append(B.sec_h('phrases'))
            h.append(render_phrases(b))
        elif t == 'roleplay':
            if prev != 'roleplay':
                h.append(B.sec_h('roleplay'))
            h.append(render_roleplay_student(b))
        elif t == 'task':
            h.append(B.sec_h('task'))
            h.append(render_task(b))
        elif t == 'speaking':
            h.append(B.sec_h('speaking'))
            h.append(B.render_speaking(b))
        elif t == 'writing':
            h.append(B.sec_h('writing'))
            h.append(B.render_writing_student(b))
        elif t in simple:
            h.append(B.sec_h(t))
            h.append(B.render_list_box(b, simple[t]))
        elif t == 'media':
            h.append(B.sec_h('media', 'More to watch, read & listen'))
            h.append(B.render_media_student(b))
        prev = t
    h.append('</section>')
    return '\n'.join(h)


def render_unit_teacher(u, num):
    uid = f't-{u["id"]}'
    m = u['meta']
    h = [f'<section class="unit tunit adv lv-{u["level"]}" id="{uid}">{B.mk(uid)}',
         B.unit_head(u, num, f"Unit {num} · Teacher's guide")]
    goals = []
    for b in u['blocks']:
        if b['type'] == 'goals':
            goals = B.intro_and_bullets(b['lines'])[1]
    h.append('<div class="tinfo">'
             f'<div><b>Language:</b> {inl(m.get("grammar", ""))}</div>'
             f'<div><b>Vocabulary:</b> {inl(m.get("vocab", ""))}</div>'
             f'<div><b>Real life:</b> {inl(m.get("situation", ""))}</div>'
             f'<div><b>Length:</b> 3 Saturdays × 120 min (A · Learn, B · Understand, C · Use)</div>'
             f'<div><b>Objectives:</b> {" · ".join(inl(g) for g in goals)}</div></div>')
    keys, ex_n, explains, rps, media_b, wmodels = [], 0, [], [], None, []
    for b in u['blocks']:
        t = b['type']
        if t == 'plan':
            h.append(B.render_plan(b))
        elif t == 'teacher':
            h.append(f'<div class="tnotes">{md(chr(10).join(b["lines"]))}</div>')
        elif t == 'exercise':
            ex_n += 1
            keys.append(B.render_key(b, ex_n))
        elif t == 'writing':
            w = B.parse_writing(b)
            if w['model']:
                wmodels.append(f'<div class="key wmodel"><div class="key-h">Writing · model answer · '
                               f'{inl(w["title"])}</div><div class="key-model">'
                               + '<br>'.join(inl(x) for x in w['model']) + '</div></div>')
        elif t == 'explain':
            explains.append(render_explain_teacher(b))
        elif t == 'roleplay':
            rps.append(render_roleplay_teacher(b))
        elif t == 'media':
            media_b = b
    if rps:
        h.append(f'<div class="tsec">{B.ICONS["roleplay"]} Role-plays: your secret cards</div>')
        h.append(''.join(rps))
    if explains:
        h.append(f'<div class="tsec">{B.ICONS["explain"]} Watch & Explain: what her explanation should include</div>')
        h.append(''.join(explains))
    if media_b:
        h.append(f'<div class="tsec">{B.ICONS["media"]} Extra material for this unit</div>')
        h.append(B.render_media_teacher(media_b))
    if keys:
        h.append(f'<div class="tsec">{B.ICONS["key"]} Answer key</div>')
        h.append(f'<div class="keys">{"".join(keys)}</div>')
    h.extend(wmodels)
    h.append('</section>')
    return '\n'.join(h)


def course_map(levels):
    out = []
    for lv in levels:
        rows = ''.join(
            f'<tr><td class="u">{i}</td><td class="t">{inl(u["meta"].get("title", ""))}'
            f'<div class="msub">{inl(u["meta"].get("theme", ""))}</div></td>'
            f'<td>{inl(u["meta"].get("grammar", ""))}</td><td>{inl(u["meta"].get("situation", ""))}</td></tr>'
            for i, u in enumerate(lv['units'], 1))
        out.append(f'<div class="map lv-{lv["code"]}"><div class="map-h"><span>{B.LV[lv["code"]]}</span> '
                   f'{inl(lv["meta"].get("title", ""))}</div><table><thead><tr><th>#</th><th>Unit & theme</th>'
                   f'<th>Language</th><th>Real life</th></tr></thead><tbody>{rows}</tbody></table></div>')
    return ''.join(out)


def calendar_html(levels):
    d = datetime.date(2028, 7, 8)          # el curso A1–B2 termina el 24 jun 2028
    skip = {datetime.date(2028, 12, 23), datetime.date(2028, 12, 30),
            datetime.date(2029, 12, 22), datetime.date(2029, 12, 29)}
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
        code = B.LV[lv['code']]
        half = len(lv['units']) // 2
        for i, u in enumerate(lv['units'], 1):
            s = int(u['meta'].get('sessions', '3'))
            for k in range(s):
                num, date = take()
                rows.append((num, date, lv['code'], f'U{i} {u["meta"].get("title", "")} · {"ABC"[k]}', ''))
            if i == half:
                num, date = take()
                rows.append((num, date, lv['code'], f'Review U1–{i} + {code} progress test', 'ex'))
        num, date = take()
        rows.append((num, date, lv['code'], f'{code} general review (self-assessment)', 'rv'))
        num, date = take()
        rows.append((num, date, lv['code'], f'{code} final test + celebration!', 'ex'))
    cells = ''.join(f'<div class="cal-row {c} lv-{lc}"><span class="n">{num}</span><span class="d">'
                    f'{dt.day} {MONTHS[dt.month - 1]} {str(dt.year)[2:]}</span><span class="l">{B.LV[lc]}</span>'
                    f'<span class="s">{inl(txt)}</span></div>' for num, dt, lc, txt, c in rows)
    return f'<div class="calendar">{cells}</div>', rows


COVERS = {
    'adv_student': ("Student's Book", 'C1 Advanced · C2 Proficiency',
                    'From B2 to C2 · challenging reading, real-life situations, role-plays, and talks and films '
                    'to explain in your own words'),
    'adv_teacher': ("Teacher's Guide", 'C1 Advanced · C2 Proficiency',
                    'From B2 to C2 · three Saturdays per unit · secret cards for the role-plays · '
                    'key points for every video · answer keys and test keys'),
    'adv_exams': ('Tests', 'C1 Advanced · C2 Proficiency', 'C1 and C2 progress and final tests, ready to print'),
}


def cover_html(kind):
    t, small, sub = COVERS[kind]
    owner = {'adv_student': 'This book belongs to:', 'adv_teacher': 'Teacher:', 'adv_exams': 'Student:'}[kind]
    body = (f'<div class="cover c-{kind}"><div class="cv-bubbles"><i></i><i></i><i></i><i></i></div>'
            f'<div class="cv-top"><div class="cv-kicker">English course · Saturdays · Advanced level</div>'
            f'<div class="cv-title">Saturday<br>English</div><div class="cv-adv">Advanced</div>'
            f'<div class="cv-book">{t}<span>{small}</span></div>'
            f'<div class="cv-sub">{sub}</div></div><div class="cv-levels"><span class="lv-b2 dim">B2</span>'
            f'<span class="arrow">➜</span><span class="lv-c1">C1</span><span class="arrow">➜</span>'
            f'<span class="lv-c2">C2</span></div><div class="cv-owner">{owner} <span></span></div></div>')
    return B.page_html(body, 'coverpage')


def page_html(body, kind):
    css = (ROOT / 'style.css').read_text(encoding='utf-8') + (ROOT / 'style_adv.css').read_text(encoding='utf-8')
    return (f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>{B.COURSE} · Advanced</title>'
            f'<style>{css}</style></head><body class="{kind} advanced">{en(body)}</body></html>')


def build_teacher(levels, exams, pages):
    """Igual que build.build_teacher, pero con fechas y títulos en inglés."""
    toc, parts = [], []
    cal, rows = calendar_html(levels)
    last = rows[-1][1] if rows else None
    end = f'{last.day} {MONTHS_L[last.month - 1]} {last.year}' if last else ''
    front = B.parse_sections(B.CONTENT / 'front_teacher.md')
    parts.append(B.render_sections(front, toc, {'CALENDAR': cal, 'COURSE_MAP': course_map(levels),
                                                'END_DATE': end, 'N_SESSIONS': str(len(rows))}))
    for lv in levels:
        toc.append({'id': f'tl-{lv["code"]}', 'title': f'Level {B.LV[lv["code"]]} · {lv["meta"].get("title", "")}',
                    'depth': 0, 'lv': lv['code']})
        parts.append(B.level_page_teacher(lv))
        for i, u in enumerate(lv['units'], 1):
            toc.append({'id': f't-{u["id"]}', 'title': f'Unit {i} · {u["meta"].get("title", "")}', 'depth': 1,
                        'lv': lv['code']})
            parts.append(render_unit_teacher(u, i))
    if exams:
        parts.append(B.render_exam_keys(exams, toc))
    app = B.CONTENT / 'appendix_teacher.md'
    if app.exists():
        parts.append(B.render_sections(B.parse_sections(app), toc, {}, 'fm appendix'))
    body = B.render_toc(toc, pages, 'Contents') + '\n'.join(parts)
    return page_html(body, 'teacher'), toc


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
        label = en(B.plain(e['title']), titles_only=True)
        if e['depth'] == 0:
            parent = w.add_outline_item(label, idx)
        else:
            w.add_outline_item(label, idx, parent=parent)
    w.set_page_label(0, nc - 1, prefix='Cover')
    w.set_page_label(nc, len(w.pages) - 1, style='/D', start=1)
    w.add_metadata({'/Title': f'{B.COURSE} Advanced — {title}', '/Author': B.COURSE,
                    '/Subject': 'Advanced English course B2–C2'})
    w.page_mode = '/UseOutlines'
    with open(out_pdf, 'wb') as f:
        w.write(f)


# monkeypatch: las funciones de build.py buscan estos nombres en su módulo
B.render_unit_student = render_unit_student
B.render_unit_teacher = render_unit_teacher
B.course_map = course_map
B.calendar_html = calendar_html
B.cover_html = cover_html
B.page_html = page_html
B.finalize = finalize
B.build_teacher = build_teacher


def main():
    from playwright.sync_api import sync_playwright
    only = sys.argv[1:] or ['student', 'teacher', 'exams']
    levels = [B.load_level(c) for c in B.LEVEL_CODES if list(B.CONTENT.glob(f'{c}_*.txt'))]
    exams = B.load_exams()
    print('Unidades:', {lv['code']: len(lv['units']) for lv in levels}, '· exámenes:', len(exams), flush=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        if 'student' in only:
            B.make_book(browser, 'adv_student', lambda pg: B.build_student(levels, pg),
                        '4_Advanced_Students_Book.pdf', "Advanced · Student's Book", "Student's Book")
        if 'teacher' in only:
            B.make_book(browser, 'adv_teacher', lambda pg: B.build_teacher(levels, exams, pg),
                        '5_Advanced_Teachers_Guide.pdf', "Advanced · Teacher's Guide", "Teacher's Guide")
        if 'exams' in only and exams:
            B.make_book(browser, 'adv_exams', lambda pg: B.build_exams(exams, pg), '6_Advanced_Tests.pdf',
                        'Advanced · Tests', 'Tests')
        browser.close()


if __name__ == '__main__':
    main()
