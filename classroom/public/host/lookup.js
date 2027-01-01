// Finds the item behind a results cell (only available for the unit open in the lesson panel).
import { state } from './state.js';

export function findItem(ref, sectionId, n) {
  const content = state.content;
  if (!content || content.ref !== ref) return null;
  const sections = content.type === 'exam' ? content.parts.flatMap((p) => p.sections) : content.sections;
  const exercise = sections.map((s) => (s.type === 'exercise' ? s : s.questions)).find((e) => e?.id === sectionId);
  return exercise?.items.find((i) => i.n === n) || null;
}
