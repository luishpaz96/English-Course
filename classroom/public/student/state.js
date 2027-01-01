// Student-side session state.
export const state = {
  you: null,
  participants: [],
  index: { courses: [], exams: [] },
  content: null, // the class unit
  lesson: null, // the unit open in the Library
  activity: null,
  openMic: false,
  captionsOn: false,
  chatOn: true,
  recognizer: null,
  pron: new Map(), // "activityId|itemId" -> { last, best, heard, words }
  pronTitles: new Map(),
  breakouts: null,
  breakoutActivity: null,
  selfMuted: false,
  couldSpeak: false,
  micReported: false,
  online: false,
  tab: 'now',
  clockSkew: 0,
  results: new Map(), // "activityId|sectionId" -> graded view
  answers: new Map(), // "activityId|sectionId" -> { n: value }
  send: () => {},
  render: () => {},
};

export const key = (activityId, sectionId) => `${activityId}|${sectionId}`;

export function answersFor(activityId, sectionId) {
  const k = key(activityId, sectionId);
  if (!state.answers.has(k)) state.answers.set(k, {});
  return state.answers.get(k);
}

/** Store what the server says about one of my submissions (and restore the inputs). */
export function applyResult(result) {
  const k = key(result.activityId, result.sectionId);
  state.results.set(k, result);
  const answers = answersFor(result.activityId, result.sectionId);
  for (const [n, item] of Object.entries(result.items)) answers[n] ??= item.given;
}

export function resetSession() {
  state.results.clear();
  state.answers.clear();
  state.pron.clear();
  state.captionsOn = false;
  state.content = state.lesson = state.activity = null;
  state.participants = [];
  state.breakouts = state.breakoutActivity = null;
  state.couldSpeak = state.micReported = state.selfMuted = false;
  state.tab = 'now';
}
