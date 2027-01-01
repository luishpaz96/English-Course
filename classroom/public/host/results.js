// Live results grid (student × item) with overrides, reveal and exam scores.
import { h, fill } from '../shared/dom.js';
import { findItem } from './lookup.js';
import { MARKS } from '../shared/exercise.js';
import { tally, examTotals, scoredByTeacher } from '../shared/grading.js';
import { state, students } from './state.js';

const dialog = h('dialog', { 'aria-label': 'Edit result' });

function openDialog(...children) {
  if (!dialog.isConnected) document.body.append(dialog);
  fill(dialog, children, h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => dialog.close() }, 'Close')));
  dialog.showModal();
}

const recordOf = (sheet, studentId, sectionId) => sheet.students[studentId]?.[sectionId];

function editCell(sheet, student, column, label) {
  const record = recordOf(sheet, student.id, column.sectionId);
  const item = record?.items[column.n];
  const source = findItem(sheet.ref, column.sectionId, column.n);
  const given = item ? [item.given].flat().join(', ') : '';
  openDialog(
    h('h3', {}, `${student.name} · item ${label}`),
    source?.prompt ? h('p', {}, source.prompt) : null,
    h('p', {}, 'Wrote: ', h('strong', {}, given || '—')),
    source?.answers?.length ? h('p', {}, 'Key: ', h('strong', {}, source.answers.join(' · '))) : null,
    h('p', { class: 'muted' }, 'Mark it as:'),
    h('div', { class: 'actions' }, Object.entries(MARKS).map(([status, [symbol]]) => h('button', {
      type: 'button', class: 'btn', 'aria-pressed': String(item?.status === status),
      onclick: () => {
        state.send('override', { studentId: student.id, activityId: sheet.activityId, sectionId: column.sectionId, n: column.n, status });
        dialog.close();
      },
    }, `${symbol} ${status}`))));
}

function editScore(sheet, student, part, info) {
  const input = h('input', { type: 'text', inputmode: 'decimal', value: sheet.scores[student.id]?.[part] ?? '', 'aria-label': 'Points' });
  openDialog(
    h('h3', {}, `${student.name} · ${info.title}`),
    h('p', {}, `Points (0–${info.points})`), input,
    h('div', { class: 'actions' }, h('button', {
      type: 'button', class: 'btn primary',
      onclick: () => {
        const points = Number(input.value.replace(',', '.'));
        if (input.value.trim() === '' || !(points >= 0 && points <= info.points)) return input.focus();
        state.send('score', { studentId: student.id, activityId: sheet.activityId, part, points });
        dialog.close();
      },
    }, 'Save')));
}

function grid(sheet) {
  const exam = sheet.kind === 'exam' ? sheet.parts : null;
  const sections = [...new Set(sheet.columns.map((c) => c.sectionId))];
  const labels = sheet.columns.map((c) => (sections.length > 1 ? `${sections.indexOf(c.sectionId) + 1}.${c.n}` : String(c.n)));
  // Writing and speaking parts have nothing to auto-grade: the teacher types the points.
  const manual = exam ? exam.map((p, i) => ({ ...p, index: i })).filter((p) => scoredByTeacher(sheet, p.index)) : [];
  const rows = students().filter((s) => sheet.kind !== 'self' || sheet.students[s.id]);

  return h('div', { class: 'scroll' }, h('table', { class: 'grid' },
    h('thead', {}, h('tr', {},
      h('th', { class: 'student' }, 'Student'),
      labels.map((l) => h('th', { scope: 'col' }, l)),
      manual.map((p) => h('th', { scope: 'col' }, p.title)),
      h('th', {}, exam ? 'Score' : 'Right'))),
    h('tbody', {}, rows.map((student) => {
      const records = [];
      const cells = sheet.columns.map((column, i) => {
        const record = recordOf(sheet, student.id, column.sectionId);
        const item = record?.items[column.n];
        records.push(item);
        const status = item?.status;
        const [symbol, text] = status ? MARKS[status] : ['·', 'No answer yet'];
        return h('td', {}, h('button', {
          type: 'button', class: `cell ${status || ''}${status && !record.final && !item.overridden ? ' draft' : ''}`,
          title: `${text}${item ? `: ${[item.given].flat().join(', ')}` : ''}`,
          'aria-label': `${student.name}, item ${labels[i]}: ${text}`,
          dataset: { status: status || 'none' },
          onclick: () => editCell(sheet, student, column, labels[i]),
        }, symbol));
      });
      let total;
      if (exam) {
        const t = examTotals(sheet, student.id);
        total = `${t.total} / ${t.max}`;
      } else total = `${tally(records).correct}/${sheet.columns.length}`;
      return h('tr', { dataset: { student: student.name } },
        h('th', { class: 'student', scope: 'row' }, student.name),
        cells,
        manual.map((p) => h('td', {}, h('button', {
          type: 'button', class: 'cell pending', 'aria-label': `${student.name}, ${p.title} points`,
          onclick: () => editScore(sheet, student, p.index, p),
        }, String(sheet.scores[student.id]?.[p.index] ?? '+')))),
        h('td', {}, total));
    }))));
}

const band = (score) => (score >= 80 ? 'correct' : score >= 50 ? 'close' : 'wrong');

/** Pronunciation: student × sentence, showing each best score. */
function pronGrid(sheet) {
  return h('div', { class: 'scroll' }, h('table', { class: 'grid' },
    h('thead', {}, h('tr', {}, h('th', { class: 'student' }, 'Student'),
      sheet.items.map((item, i) => h('th', { scope: 'col', title: item.text }, String(i + 1))), h('th', {}, 'Average'))),
    h('tbody', {}, students().map((student) => {
      const mine = sheet.students[student.id] || {};
      const done = sheet.items.map((i) => mine[i.itemId]?.best).filter((x) => x !== undefined);
      return h('tr', { dataset: { student: student.name } },
        h('th', { class: 'student', scope: 'row' }, student.name),
        sheet.items.map((item, i) => {
          const r = mine[item.itemId];
          return h('td', {}, h('button', {
            type: 'button', class: `cell ${r ? band(r.best) : ''}`, disabled: !r,
            'aria-label': `${student.name}, sentence ${i + 1}: ${r ? r.best : 'not tried'}`,
            onclick: () => openDialog(
              h('h3', {}, `${student.name} · sentence ${i + 1}`),
              h('p', {}, item.text),
              h('p', {}, `Best ${r.best} · last ${r.last} · ${r.attempts} attempts`),
              h('p', {}, 'Heard: ', h('strong', {}, r.heard || '—'))),
          }, r ? String(r.best) : '·'));
        }),
        h('td', {}, done.length ? String(Math.round(done.reduce((a, b) => a + b, 0) / done.length)) : '—'));
    }))));
}

export function resultsPanel(rerender) {
  const sheets = Object.values(state.results);
  if (!sheets.length) return h('p', { class: 'muted' }, 'Start an exercise to see answers arrive here.');
  const sheet = state.results[state.sheetId] || sheets.at(-1);
  const picker = h('select', {
    'aria-label': 'Activity', onchange: (e) => { state.sheetId = e.target.value; rerender(); },
  }, sheets.map((s, i) => h('option', { value: s.activityId }, `${i + 1}. ${s.title}`)));
  picker.value = sheet.activityId;
  const live = state.activity?.id === sheet.activityId ? state.activity : null;
  const hasScript = live?.section?.type === 'listening' || live?.exam?.parts.some((p) => p.script);
  return h('div', { class: 'card', id: 'results' },
    picker,
    live ? h('div', { class: 'actions' },
      h('button', {
        type: 'button', class: 'btn primary small', disabled: live.revealed.answers,
        onclick: () => state.send('reveal', { activityId: live.id, what: 'answers' }),
      }, live.revealed.answers ? 'Answers revealed ✔' : 'Reveal answers'),
      hasScript ? h('button', {
        type: 'button', class: 'btn small', disabled: live.revealed.script,
        onclick: () => state.send('reveal', { activityId: live.id, what: 'script' }),
      }, 'Reveal script') : null) : null,
    sheet.kind === 'pronunciation' ? pronGrid(sheet) : grid(sheet),
    h('p', { class: 'muted' }, sheet.kind === 'pronunciation'
      ? 'Best score per sentence (0–100). Click a score to see what was heard.'
      : '✔ correct · ≈ close · ✘ wrong · … waiting for you. Dashed = not submitted yet. Click a cell to change it.'),
    h('button', { type: 'button', class: 'btn small', onclick: () => state.send('export', {}) }, '⬇ Download CSV (whole class)'));
}
