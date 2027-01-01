# Extraction notes (PDF text → unit JSON)

Rules that every extraction batch follows, in addition to `docs/CONTENT_SCHEMA.md`.
Good models to copy: `classroom/content/advanced/c1/c1-01.json` and `c1-06.json`.

## Sources

| What | File(s) in `course/text/units/` |
|---|---|
| Advanced unit (student page) | `advbook__u-c1-01.txt` … `advbook__u-c2-10.txt` |
| Advanced unit (teacher page: class prep, plans, notes, key, secret cards) | `advguide__t-c1-01.txt` … |
| Course 1 unit (student page: prompts, texts, tables) | `book1__u-a1-01.txt` … `book1__u-b2-12.txt` |
| Course 1 unit (teacher page: prep, plans, notes, key "Ejercicio 1: 1 am · 2 are…") | `guia__t-a1-01.txt` … |
| Course 1 Real life (already converted) | `classroom/content/course1/<level>/<id>.reallife.json` |
| Tests | `exams1__e-*`, `advtests__e-*`; keys in `guia__k-*`, `advguide__k-*` |

The text comes from `pdftotext -layout`, so two-column pages are interleaved side by side.
Read both columns carefully; never mix a sentence of the left column with the right one.
Drop page footers ("Saturday English · …", page numbers) and running headers.

## Conventions

1. **Vocabulary tables.** A row printed with two term/gloss pairs side by side becomes two items.
   When one gloss covers several terms, keep them in one item. A1 pronunciation column → `pron`.
2. **Answers.** Every auto-graded item has `answers`: an array of complete accepted answers.
   - Alternatives in the key (`A / B`) → separate array entries, each a full answer.
   - Optional words in the key, e.g. `(that)` → write both variants (with and without).
   - When a key line is cut short with `…`, complete it from the book prompt and include every
     variant (e.g. "He suggested trying…", "He suggested that we try…", "He suggested we try…").
   - Several gaps in one item → join with ` | ` in order.
3. **Multiple-choice cloze / choice.** A `choice` item has exactly one gap: when a sentence has two
   choices, either use kind `gap` with the options in brackets after the sentence and answers joined
   with ` | `, or give combined options ("work … am working"). Put the option texts without their letter ("A order" → "order")
   in `options`; `answers` holds the option text.
4. **Paragraphs.** Keep paragraph breaks in readings, models and long bodies as `\n\n`.
   Re-join words hyphenated at a line break. Remove layout spacing.
5. **Links.** `url` is either `null` or a full `https://…` address. A domain printed elsewhere
   on the page may be used as `https://www.<domain>/`. Never invent a deep link.
6. **Passages.** When an exercise refers to a short text or table printed with it, put that text in the
   exercise's `text` field (markdown), never in the title.
7. **Numbering.** Keep the book's exercise numbers and titles. Reading comprehension questions go
   in the reading section's `questions` (an exercise object with its own number).
8. **Open answers.** Items the teacher must judge (opinions, summaries, free sentences) use kind
   `open` with a `model` answer when the guide gives one. Deductions/transformations that have a key
   use kind `transform` with `answers`.
9. **Teacher-only content.** Class prep → `teacher.prep`; lesson plans → `teacher.plans`;
   notes, "Watch & Explain" expected points, common mistakes → `teacher.notes`;
   role-play secret cards → the roleplay's `secret`; writing models → `writing.model`.
10. **Never invent content.** If something is missing or unreadable, leave it out and list it in the
   report. Keep the book's wording (British spelling in the Advanced course).
11. **Check.** Run `python3 classroom/tools/content/check_content.py <files>` and fix every error and
    warning before reporting.

## Course 1 units (A1–B2)

Sources: `book1__u-<id>.txt` (student page) + `guia__t-<id>.txt` (teacher page). Output:
`classroom/content/course1/<level>/<id>.json` with `course` "course1", `level`, `id`, `number`, `title`,
`subtitle`, `goals` (EN ESTA UNIDAD VAS A… / IN THIS UNIT…), `language`, `vocabulary`, `realLife`,
`duration` "1 Saturday · 120 min". No `sessions`. Finished model: `course1/a1/a1-01.json`.

1. Keep the book's language. A1–A2 instructions and glosses are in Spanish; from B1 on mostly English.
   Never translate.
2. Gaps were drawn as lines and the text extraction lost them: a gap is a run of spaces (or nothing at
   the end of a line). Put `___` exactly where the key's answer goes; use the key to place every gap.
3. Two columns: items 1–4 are often on the left and 5–8 on the right of the same lines. Rebuild each
   item from its own column.
4. Word bank → `bank`. Matching (1c·2a…) → kind `match` (options = right-hand texts without the
   letter). True/False → kind `truefalse`, prompt without "T / F", the key's correction in `model`.
   "Write the contraction / number in words / plural / past form…" → kind `gap`, prompt "I am → ___".
5. Vocabulary: each heading is its own vocab section; split side-by-side rows; the pronunciation
   column goes in `pron`; re-join glosses broken over two lines.
6. Grammar → grammar sections (markdown, tables as markdown tables). Reading → reading section with its
   exercise in `questions`. Speaking → speaking section (markdown list).
7. Skip the two Real life sections (dialogue and role-play): they are in `<id>.reallife.json` and are
   inserted by `python3 classroom/tools/content/merge_reallife.py`.
8. Writing → writing section, `model` = the teacher page's example answer. Tips → tips section.
   Watch & Listen → media (`yt` with `query`, `song` with "Title — Artist", `web`). Homework → items.
9. Teacher page: the whole Class prep block (goal sentence, video for the teacher, checklist, grammar
   for the teacher, "Por qué suena raro", step-by-step teaching, board, check questions…) →
   `teacher.prep` as complete, well-structured markdown; lesson plan → `teacher.plans`; the rest →
   `teacher.notes`. The teacher's media list duplicates the student's: skip it.

## Tests (exam files)

Sources: Course 1 `exams1__e-<level>-p.txt` (progress test, after unit 6) and `-f.txt` (final test) with keys
in `guia__k-<level>-p/f.txt`; Advanced `advtests__e-c1-p/f.txt`, `advtests__e-c2-p/f.txt` with keys in
`advguide__k-c1-p/f.txt`, `advguide__k-c2-p/f.txt`. The first page of each book (`exams1__ex-instructions.txt`,
`advtests__ex-instructions.txt`) gives the timing of each test.

Output: `classroom/content/exams/<level>-progress.json` and `<level>-final.json`, shape as in
`docs/CONTENT_SCHEMA.md` §4: `id` ("a1-progress"), `course`, `level`, `title` in English ("A1 Progress Test",
"A1 Final Test"), `covers` ("Units 1–6" / "Units 1–12", Advanced: the units printed), `time` (from the
instructions page), `instructions` (the test's own intro, as printed), `parts` with `title` and `points` exactly
as printed (Course 1: Vocabulary 15 · Grammar 25 · Reading 15 · Listening 15 · Writing 15 · Speaking 15;
Advanced: Use of English 20 · Reading 20 · Listening 15 · Mediation 10 · Writing 20 · Speaking 15), and
`teacher.notes`.

1. Every exercise is an exercise object inside its part's `sections`, keyed from the key file, same rules as
   the units (gaps placed from the key, match, truefalse, choice, cloze with `[[n]]`, open with `model`).
   Give each exercise a `points` value when the paper prints one ("3 puntos c/u" → 3 per item).
2. Reading texts go in a `reading` section (body) before their questions inside the Reading part.
3. Listening: the key file's script goes in the part's `script`, one speaker turn per line as
   `Name: text` (use the names the script reveals, e.g. "Sofía:"; otherwise keep "A:" / "B:"). Leave out
   stage directions and instructions to the teacher ("Lee el diálogo dos veces…") — put those in
   `teacher.notes`. Numbers may stay as digits (the audio tool reads them correctly).
4. Writing and Mediation → `writing` sections: the task (and for Mediation the Spanish source text as a
   markdown blockquote) in `body`, the key's model answer in `model`. Marking criteria → `teacher.notes`.
5. Speaking → a `speaking` section with the student's tasks; the examiner's script, questions and marking
   criteria → `teacher.notes` (markdown, complete).
6. Run the checker on every file.
