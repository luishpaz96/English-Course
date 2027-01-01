# Project context · Saturday English

Background for the developer. Facts come from the course PDFs (extracted to `course/text/`) and the builder CSS. Where the sources are silent, this document says so.

## 1. What the course is

"Saturday English" is a two-part English course taught one-to-one by a teacher, on Saturdays, in person or online.

| Course | Levels | Units | Structure |
|---|---|---|---|
| **Course 1** | A1, A2, B1, B2 | 48 (12 per level) | A1 and A2: one Saturday per unit. B1 and B2: two Saturdays per unit (Session A: grammar and vocabulary; Session B: skills). |
| **Advanced** | C1, C2 | 20 (10 per level) | Three Saturdays per unit, 120 min each: **A · Learn**, **B · Understand**, **C · Use** (`advbook__map`, `advguide__t-c1-01`). |

- Course 1 is quoted in its teacher guide as "48 unidades, 84 sábados" (`guia__t-welcome`).
- Every class is 120 minutes. The guide also gives 90-minute and 3-hour versions (`guia__t-structure`).

## 2. Who uses it

- **The teacher (host).** Writes in the guides as "tú" and is an English speaker who learned on his own. The guides explain grammar for him in plain words, including why a rule "sounds wrong" (`guia__t-grammar`, `guia__t-rules`).
- **The student, Valeria López.** She is the student in the course and the character in the Real life dialogues (for example `rl__a1-01.dsl`: "My name is Valeria López").
- **Modes.** In person, or online (each unit has an "online version" note) (`guia__t-modes`).

## 3. Recurring section types

| Section | What it is for | Where it appears |
|---|---|---|
| **Class prep** | Concepts the teacher needs before class: one-sentence summary, what to do before Saturday, grammar explained for him, how to teach it, concept-check questions, FAQ. | Top of each teacher unit |
| **Vocabulary** | Words and phrases with a gloss. Course 1 glosses are Spanish (A1–B1); Advanced glosses are English definitions. | Student book (Advanced); Course 1 vocabulary is summarised in the unit header |
| **Grammar / language boxes** | Rule explanations with examples, tables, "watch out" notes. | Advanced book; Course 1 teacher guide ("grammar for you") |
| **Exercises with answer keys** | Numbered "Language practice" exercises. Advanced gives the answers in the teacher guide. | Advanced book and teacher guide; Course 1 keys in the teacher guide |
| **Reading** | A text with comprehension questions. | Advanced book (`Session B`) |
| **Watch & Explain** | A video or film with before / while / explain tasks. The teacher checks the student's own explanation against a list of key points. | Advanced book; key points in the Advanced teacher guide |
| **Real life** | A model dialogue ("Notice" box with useful phrases) plus a role-play. The teacher has a **secret card** with a persona, twists (changes he introduces without warning) and a success checklist. | `rl__<id>.dsl` (Course 1); Advanced book and teacher guide |
| **Media list** | "Watch & listen" items. YouTube entries are **search queries only** ("Search on YouTube: …"); never real video URLs. | Advanced book (`media`); Course 1 `guia__t-media` |
| **Homework** | Checkbox list for the week. | Advanced book; Course 1 teacher guide |
| **Tips** | Common mistakes and advice. | Advanced book; teacher "Errors you will hear" |
| **Writing** | A task with a word range, a model answer for the teacher, and (Course 1) a correction code in `guia__t-correction`. | Advanced book and teacher guide |

Other teacher material: plans with minutes per block, "If she asks…" FAQs, discussion questions, conversation cards (`advguide__t-cards`), games (`guia__t-games`), and a calendar (`guia__t-calendar`).

## 4. Language policy

- **A1–A2:** the book explains in Spanish and practises in English. The teacher explains grammar in Spanish and gives everything else in simple English (`guia__t-welcome`).
- **B1:** all English, but vocabulary keeps a Spanish translation as a bridge. Spanish is allowed for at most 5 minutes per class to unblock a hard rule (`guia__t-welcome`).
- **B2 and above:** English only, with vocabulary defined in English. The Advanced book is in English throughout; its teacher guide switches to English at C1 (`advguide__t-c1-01`, "Switching gears at C1").

## 5. Tests

**Course 1** (`exams1__ex-instructions`, `guia__t-eval`):
- Eight tests: a progress test after Unit 6 and a final test after Unit 12, for each level (A1–B2).
- Each test is worth 100 points: **Vocabulary 15 · Grammar 25 · Reading 15 · Listening 15 · Writing 15 · Speaking 15**.
- Listening: the teacher reads the script aloud twice. Scripts are in the answer keys (`guia__k-*`).
- Speaking: a conversation with the teacher. From B1 the speaking part includes a Real-life-style role-play.
- Pass mark: 70 points.
- Exam-specific keys and scripts: `exams1__e-*` (tests) and `guia__k-*-p/f` (keys).

**Advanced** (`advtests__ex-instructions`):
- Four tests: C1 progress (after Unit 5), C1 final, C2 progress, C2 final.
- Each test is worth 100 points in **six parts**: Use of English 20 · Reading 20 · Listening 15 · Mediation 10 · Writing 20 · Speaking 15.
- Listening: the teacher reads a conversation or radio programme twice.
- Mediation: explaining a real Spanish text in English, not translating it.
- Pass mark: 70 points.
- **Note:** the Advanced test structure differs from Course 1. `docs/CONTENT_SCHEMA.md` §4 shows the Course 1 parts only.

## 6. Colours (from the builder CSS)

CSS custom properties are `--c` (main), `--c-soft`, `--c-dark`, `--c-mid`.

| Level | File | `--c` | `--c-dark` |
|---|---|---|---|
| Base (no level) | `course/builder/style.css` (`body` rule) | `#3b4a5a` | `#27313c` |
| A1 | `course/builder/style.css` `.lv-a1` | `#23935f` | `#17673f` |
| A2 | `course/builder/style.css` `.lv-a2` | `#1b7f96` | `#125b6c` |
| B1 | `course/builder/style.css` `.lv-b1` | `#df7418` | `#9c4e0b` |
| B2 | `course/builder/style.css` `.lv-b2` | `#7a3fa3` | `#552a73` |
| C1 | `course/builder/style_adv.css` `.lv-c1` | `#1d4ed8` | `#1e3a8a` |
| C2 | `course/builder/style_adv.css` `.lv-c2` | `#a3123a` | `#6e0c27` |

## 7. Where each kind of content lives

| Content | Source file pattern | Notes |
|---|---|---|
| Course 1 teacher guide (units, Class prep, plans, keys) | `course/text/units/guia__t-<level>-<nn>.txt` | Spanish for A1–A2, English from B1 |
| Course 1 Real life (dialogue + role-play) | `course/text/units/rl__<level>-<nn>.dsl` | Custom format; converted to `classroom/content/course1/<level>/<id>.reallife.json` |
| Course 1 unit-tail plans (B1–B2) | `course/text/units/tail__<level>-<nn>.dsl` | `@plan` blocks with minutes per activity. Not yet converted. |
| Course 1 answer keys | `course/text/units/guia__k-<level>-p.txt` (progress), `…-f.txt` (final), `guia__keys.txt` | Includes listening scripts and speaking guides |
| Course 1 tests | `course/text/units/exams1__e-<level>-p.txt` / `-f.txt` | |
| Course 1 full texts | `course/text/guia.txt`, `course/text/examenes.txt` | Complete PDF extraction |
| Advanced student's book (units) | `course/text/units/advbook__u-<c1 or c2>-<nn>.txt` | Sessions A, B, C; Real life; media; homework |
| Advanced teacher guide (units) | `course/text/units/advguide__t-<c1 or c2>-<nn>.txt` | Class prep, plans, secret cards, answer key, model answers |
| Advanced tests and keys | `course/text/units/advtests__e-<c1 or c2>-<p or f>.txt`, `advguide__k-<c1 or c2>-<p or f>.txt` | |
| Advanced general material | `advbook__welcome`, `advbook__methods`, `advbook__map`, `advbook__week`, `advbook__explain`, `advbook__lv-c*`, `advbook__sc-c*`, `advbook__app-*` | Level overviews, self-check, appendices (phrasal verbs, collocations, linkers, phone language, survival, writing) |
| Advanced general guides | `advguide__t-*` (activities, cards, coach, correction, eval, explain, glossary, howto, interview, modes, roleplay, rules, structure, time, tracker, twists) | Teacher methods, used across units |
| Course 1 general guides | `guia__t-*` (welcome, grammar, rules, reallife, media, games, tools, eval, correction, modes, and others) | Teacher methods |
| Full Advanced texts | `course/text/adv_book.txt`, `adv_guide.txt`, `adv_tests.txt` | |
| Book styles | `course/builder/style.css`, `style_adv.css` | Colour variables and layout |
| Builders | `course/builder/build.py`, `build_adv.py` | Generate the printed PDFs |

## 8. Content status (at the time of writing)

- **Real life (Course 1):** 48 of 48 converted to `classroom/content/course1/<level>/<id>.reallife.json` by `classroom/tools/content/convert_reallife.py`.
- **Advanced C1-01:** complete unit in `classroom/content/advanced/c1/c1-01.json`.
- **Not yet done:** other units, exam files, the catalogue (`index.json`), and audio.

## 9. Known gaps in the source

- The Course 1 student's book is not among the PDFs. The teacher guide has the answer keys but not the exercise prompts, so Course 1 exercises cannot be reconstructed from the text extracted so far.
- The C1-01 media list has a "web" item (Transport for London · Journey Planner) with no URL printed in the source. It is stored with `"url": null`.
