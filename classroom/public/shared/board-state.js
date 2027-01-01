// The whiteboard model, shared by the server and both apps. Coordinates are fractions of the
// board (0–1 across and down), so every screen size shows the same picture.

export const LIMITS = { pages: 40, items: 3000, points: 5000, totalPoints: 250_000 };

export const newPage = (id) => ({ id, items: [], redo: {}, cleared: null, exercise: null });

export const newBoard = () => ({ pages: [newPage('p1')], page: 0, nextPage: 2, shown: false, writer: null });

export const currentPage = (board) => board.pages[board.page];

const pageOf = (board, id) => board.pages.find((p) => p.id === id);
const countPoints = (board) => board.pages.reduce((n, p) => n + p.items.reduce((m, i) => m + (i.points?.length || 0), 0), 0);

/** Apply an already validated change by `actor`. Returns false when it does not apply. */
export function applyOp(board, op, actor) {
  if (op.type === 'page') {
    if (!board.pages[op.index]) return false;
    board.page = op.index;
    return true;
  }
  if (op.type === 'addPage') {
    if (board.pages.length >= LIMITS.pages) return false;
    board.pages.splice(board.page + 1, 0, newPage(`p${board.nextPage++}`));
    board.page += 1;
    return true;
  }
  const page = pageOf(board, op.pageId);
  if (!page) return false;
  const mine = (id) => page.items.find((i) => i.id === id && (i.by === actor || actor === 'host'));
  switch (op.type) {
    case 'add': {
      const size = op.item.points?.length || 0;
      if (page.items.length >= LIMITS.items || page.items.some((i) => i.id === op.item.id)) return false;
      if (size && countPoints(board) + size > LIMITS.totalPoints) return false;
      page.items.push({ ...op.item, by: actor });
      (page.redo ??= {})[actor] = []; // screens receive pages without their history
      page.cleared = null;
      return true;
    }
    case 'points': {
      const item = mine(op.id);
      if (!item?.points || item.points.length + op.points.length > LIMITS.points) return false;
      item.points.push(...op.points);
      return true;
    }
    case 'shape': {
      const item = mine(op.id);
      if (!item?.b) return false;
      item.b = op.b;
      return true;
    }
    case 'move': {
      const item = mine(op.id);
      if (item?.kind !== 'image') return false;
      Object.assign(item, { x: op.x, y: op.y, w: op.w, h: op.h });
      return true;
    }
    case 'remove': {
      const item = mine(op.id);
      if (!item) return false;
      page.items.splice(page.items.indexOf(item), 1);
      ((page.redo ??= {})[actor] ??= []).push(item);
      return true;
    }
    // The teacher undoes whatever came last; a student only their own work.
    case 'undo': {
      if (actor === 'host' && !page.items.length && page.cleared) {
        page.items = page.cleared;
        page.cleared = null;
        return true;
      }
      const index = page.items.findLastIndex((i) => actor === 'host' || i.by === actor);
      if (index < 0) return false;
      ((page.redo ??= {})[actor] ??= []).push(...page.items.splice(index, 1));
      return true;
    }
    case 'redo': {
      const item = page.redo?.[actor]?.pop();
      if (!item) return false;
      page.items.push(item);
      return true;
    }
    case 'clear':
      if (!page.items.length) return false;
      page.cleared = page.items;
      page.items = [];
      page.redo = {};
      return true;
    case 'answer':
      if (!page.exercise || !page.exercise.items.some((i) => i.n === op.n)) return false;
      page.exercise.answers[op.n] = op.value;
      delete page.exercise.marks[op.n];
      return true;
    default:
      return false;
  }
}

/** What is sent to a screen: everything except the undo history. */
export const boardView = (board) => ({ ...board, pages: board.pages.map(({ redo, cleared, ...p }) => p) });

/** Split an exercise so that each board page stays readable. */
export function exercisePages(exercise) {
  const perPage = exercise.items.some((i) => i.options?.length) ? 4 : 6;
  const pages = [];
  for (let i = 0; i < exercise.items.length; i += perPage) pages.push(exercise.items.slice(i, i + perPage));
  return pages;
}
