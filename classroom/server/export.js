// CSV export of a class (SPEC §13).
import { examTotals, tally } from './grading.js';

const HEADERS = ['Class', 'Date', 'Student', 'Activity', 'Item', 'Answer', 'Status', 'Score'];

export function csvCell(value) {
  let s = String(value ?? '');
  // Spreadsheet programs run cells that start like a formula.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows for every answer, pronunciation attempt and exam score. Starts with a BOM so Excel reads UTF-8. */
export function resultsCsv(room, date) {
  const name = (id) => room.participants.get(id)?.name ?? room.formerNames.get(id) ?? id;
  const rows = [HEADERS];
  for (const sheet of Object.values(room.results)) {
    for (const [studentId, sections] of Object.entries(sheet.students)) {
      const add = (item, answer, status, score) => rows.push([room.code, date, name(studentId), sheet.title, item, answer, status, score]);
      if (sheet.kind === 'pronunciation') {
        for (const item of sheet.items) {
          const r = sections[item.itemId];
          if (r) add(item.text, r.heard, `last ${r.last}`, r.best);
        }
        continue;
      }
      for (const column of sheet.columns) {
        const r = sections[column.sectionId]?.items[column.n];
        if (r) add(`${column.sectionId} ${column.n}`, [r.given].flat().join(' | '), r.status, '');
      }
      const records = sheet.columns.map((c) => sections[c.sectionId]?.items[c.n]);
      if (sheet.kind !== 'exam') add('Total', '', '', `${tally(records).correct}/${sheet.columns.length}`);
    }
    if (sheet.kind === 'exam') {
      const ids = new Set([...Object.keys(sheet.students), ...Object.keys(sheet.scores)]);
      for (const studentId of ids) {
        const totals = examTotals(sheet, studentId);
        totals.parts.forEach((points, p) => rows.push([room.code, date, name(studentId), sheet.title, `Part: ${sheet.parts[p].title}`, '', '', `${points}/${sheet.parts[p].points}`]));
        rows.push([room.code, date, name(studentId), sheet.title, 'Exam total', '', '', `${totals.total}/${totals.max}`]);
      }
    }
  }
  return `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
