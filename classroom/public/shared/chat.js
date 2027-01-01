// Class chat, room chat and private messages to the teacher (the same view in both apps).
import { h, fill } from './dom.js';

/**
 * @param opts { send(t, payload), isHost, me(), people(), rooms(), onUnread(count), visible() }
 */
export function createChat({ send, isHost, me, people, rooms, onUnread = () => {}, visible }) {
  let messages = [];
  let unread = 0;
  let enabled = true;

  const list = h('ol', { class: 'messages', 'aria-live': 'polite' });
  const input = h('input', { type: 'text', maxlength: 500, placeholder: 'Write a message…', 'aria-label': 'Message' });
  const to = h('select', { 'aria-label': 'Send to' });
  const submit = h('button', { type: 'submit', class: 'btn primary' }, 'Send');
  const off = h('p', { class: 'muted', hidden: true }, 'Your teacher has turned the chat off.');
  const toggle = isHost ? h('button', { type: 'button', class: 'btn small', onclick: () => send('chatToggle', { on: !enabled }) }) : null;
  const form = h('form', {
    class: 'chatform',
    onsubmit: (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      send('chat', { text: input.value, to: to.value || null });
      input.value = '';
    },
  }, to, input, submit);
  const el = h('div', { class: 'card chatbox' }, toggle, list, off, form);

  const nameOf = (id) => (id === 'host' ? 'Teacher' : people().find((p) => p.id === id)?.name || 'a student');
  const label = (m) => {
    if (m.scope === 'private') return m.from === me() ? `to ${nameOf(m.toId)} only` : 'private';
    return m.scope === 'class' ? '' : rooms().find((r) => r.id === m.scope)?.name || 'room';
  };

  function draw() {
    fill(list, messages.length ? messages.map((m) => h('li', { class: `${m.from === me() ? 'mine' : ''} ${m.scope === 'private' ? 'private' : ''}` },
      h('strong', {}, m.name),
      label(m) ? h('span', { class: 'tag' }, label(m)) : null,
      h('span', { class: 'text' }, m.text),
      isHost ? h('button', { type: 'button', class: 'btn small', 'aria-label': `Delete message from ${m.name}`, onclick: () => send('chatDelete', { id: m.id }) }, '✕') : null))
      : h('li', { class: 'muted' }, 'No messages yet.'));
    list.scrollTop = list.scrollHeight;
  }

  let signature = '';
  /** Refresh the "send to" choices and the on/off state. */
  function update(chatOn) {
    enabled = chatOn;
    const space = people().find((p) => p.id === me())?.space || 'main';
    const room = rooms().find((r) => r.id === space);
    const options = isHost
      ? [['class', 'Everyone'], ...(room ? [['', `${room.name} (your room)`]] : []),
        ...people().filter((p) => p.role === 'student').map((p) => [p.id, `${p.name} (private)`])]
      : [['', room ? `${room.name}` : 'Everyone'], ['host', 'Teacher only']];
    const next = JSON.stringify(options);
    if (next !== signature) {
      signature = next;
      const chosen = to.value;
      fill(to, options.map(([value, text]) => h('option', { value }, text)));
      if (options.some(([value]) => value === chosen)) to.value = chosen;
    }
    if (toggle) {
      toggle.textContent = chatOn ? 'Students can chat: ON' : 'Students can chat: OFF';
      toggle.setAttribute('aria-pressed', String(chatOn));
    } else {
      off.hidden = chatOn;
      input.disabled = submit.disabled = !chatOn;
    }
  }

  const seen = () => { unread = 0; onUnread(0); };
  draw();

  return {
    el,
    update,
    seen() { seen(); list.scrollTop = list.scrollHeight; },
    add(message) {
      if (messages.some((m) => m.id === message.id)) return;
      messages.push(message);
      draw();
      if (visible()) seen();
      else if (message.from !== me()) onUnread(++unread);
    },
    remove(id) { messages = messages.filter((m) => m.id !== id); draw(); },
    reset(history) { messages = [...history]; seen(); draw(); },
  };
}
