export const state = {
  index: { courses: [], exams: [] },
  room: null,
  participants: [],
  content: null,
  activity: null,
  urls: [],
  boardOpen: false,
  boardWriter: null,
  boardFloor: true, // "To the board" also gives the floor
  openBoard: () => {},
  addresses: [],
  results: {},
  sheetId: null,
  tab: 'notes',
  online: false,
  serverSkew: 0,
  breakouts: null,
  session: null,
  talk: false,
  transcript: [],
  tunnel: { state: 'off', url: '', message: '' },
  ptt: false,
  broadcasting: false,
  setBroadcast: () => {},
  send: () => {},
};

export const students = () => state.participants.filter((p) => p.role === 'student');
