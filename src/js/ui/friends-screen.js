/*
 * The Friends page and the page of one group chat.
 *
 * What: add a friend by user name, answer requests, see who is online, remove or block somebody, make a group, and
 *   write in it.
 * How: a page is { element, draw }. Boxes to type in are built once, and draw() only fills the lists around them, so
 *   that news from a friend never wipes out what is being typed. ui/mailbox.js shows pages, calls draw() after
 *   every change and gives them go(page, about) to open another one.
 * Exports: friendsPage, groupPage, nameLine, pressing.
 * Careful: names and lines were typed by other players: only ever set them as text. Blocking, removing and leaving need
 *   two clicks.
 */
import { el } from '../core/utils.js';
import { askSocial, linesOf, newIn, social, writeLine } from '../net/friends.js';

const button = (textContent, onclick, more = {}) =>
  el('button', { type: 'button', textContent, onclick, ...more });

/** A button that asks the server for something and shows in `note` what went wrong. */
export const pressing = (text, note, question, more) =>
  button(
    text,
    async ({ currentTarget }) => {
      currentTarget.disabled = true;
      const { problem } = await askSocial(...question);
      currentTarget.disabled = false;
      note.textContent = problem || '';
    },
    more,
  );

/** The same, for what can't be undone: the first click only asks. */
function sureButton(text, sureText, note, question, done) {
  const sure = button(text, async () => {
    if (!sure.dataset.sure) {
      sure.dataset.sure = 1;
      sure.textContent = sureText;
      return;
    }
    sure.disabled = true;
    const { problem } = await askSocial(...question);
    note.textContent = problem || '';
    sure.disabled = false;
    if (!problem) {
      done?.();
    }
  });
  return sure;
}

/** A dot and a name, with online or offline in words too, for whoever can't tell the colors apart. */
export const nameLine = ({ n, on }, extra = on ? 'Online' : 'Offline') =>
  el(
    'span',
    { className: 'person' + (on ? ' on' : '') },
    el('i', { 'aria-hidden': 'true' }),
    el('b', { textContent: n }),
    el('small', { textContent: extra }),
  );

const row = (...content) => el('div', { className: 'friend' }, ...content);
const heading = (textContent) => el('h3', { textContent });
const noteLine = () => el('p', { role: 'status', className: 'note' });
/** Online first, then by name. */
const inOrder = (friends) => [...friends].sort((a, b) => b.on - a.on || a.n.localeCompare(b.n));

/** Boxes to tick friends in. draw(friends) keeps the ticks of those who stay. */
function friendPicker() {
  const element = el('div', { className: 'picks' });
  const chosen = new Set();
  return {
    element,
    chosen: () => [...chosen],
    clear: () => chosen.clear(),
    draw(friends) {
      [...chosen].filter((a) => !friends.some((friend) => friend.a === a)).forEach((a) => chosen.delete(a));
      element.replaceChildren(
        ...inOrder(friends).map((friend) =>
          el(
            'label',
            { className: 'tick' },
            el('input', {
              type: 'checkbox',
              checked: chosen.has(friend.a),
              onchange: ({ target }) => (target.checked ? chosen.add(friend.a) : chosen.delete(friend.a)),
            }),
            nameLine(friend),
          ),
        ),
      );
    },
  };
}

export function friendsPage(go) {
  const note = noteLine();
  const name = el('input', {
    ...{ name: 'friend', maxLength: 16, required: true, placeholder: 'Their user name', autocomplete: 'off' },
    ...{ autocapitalize: 'none', spellcheck: false, 'aria-label': 'User name of your friend' },
  });
  const send = el('button', { className: 'go', textContent: 'Add friend' });
  const addForm = el(
    'form',
    {
      className: 'oneline',
      async onsubmit(event) {
        event.preventDefault();
        send.disabled = true;
        const { result, problem } = await askSocial('add', name.value);
        send.disabled = false;
        note.textContent =
          problem ||
          (result.isFriend
            ? `You and ${result.name} are friends now.`
            : `Asked ${result.name}. You are friends as soon as they say yes.`);
        if (!problem) {
          name.value = '';
        }
      },
    },
    name,
    send,
  );
  const people = el('div', { className: 'list' });
  const groups = el('div', { className: 'list' });
  const rest = el('div', { className: 'list' });

  const picker = friendPicker();
  const groupName = el('input', {
    name: 'group',
    maxLength: 24,
    placeholder: 'Name of the group',
    'aria-label': 'Name of the group',
  });
  const groupNote = noteLine();
  const groupForm = el(
    'form',
    {
      className: 'form',
      hidden: true,
      onchange: () => (groupNote.textContent = ''),
      async onsubmit(event) {
        event.preventDefault();
        if (!picker.chosen().length) {
          groupNote.textContent = 'Tick at least one friend.';
          return;
        }
        const { result, problem } = await askSocial('makeGroup', groupName.value, picker.chosen());
        groupNote.textContent = problem || '';
        if (!problem) {
          go('group', result);
        }
      },
    },
    groupName,
    picker.element,
    el('button', { className: 'go', textContent: 'Make group' }),
  );
  const newGroup = button('New group chat', () => {
    groupForm.hidden = !groupForm.hidden;
    newGroup.setAttribute('aria-expanded', !groupForm.hidden);
  });
  newGroup.setAttribute('aria-expanded', false);

  /** The friend whose Remove and Block are showing. */
  let openFriend = '';

  function friendRow(friend) {
    const more = el(
      'div',
      { className: 'row more', hidden: openFriend !== friend.a },
      sureButton('Remove friend', 'Really remove?', note, ['remove', friend.a]),
      sureButton('Block', 'Really block?', note, ['block', friend.a]),
    );
    const dots = button(
      '\u2026',
      () => {
        more.hidden = !more.hidden;
        openFriend = more.hidden ? '' : friend.a;
        dots.setAttribute('aria-expanded', !more.hidden);
      },
      { 'aria-label': `More for ${friend.n}`, 'aria-expanded': !more.hidden },
    );
    return row(
      nameLine(friend),
      button('Mail', () => go('mail', friend.a), { 'aria-label': `Mail to ${friend.n}` }),
      dots,
      more,
    );
  }

  function draw() {
    const { friends, asks, sent, barred, groups: chats } = social;
    people.replaceChildren(
      ...(asks.length ? [heading('Want to be your friend')] : []),
      ...asks.map(({ a, n }) =>
        row(
          el('b', { textContent: n }),
          pressing('Accept', note, ['accept', a], { className: 'go', 'aria-label': `Accept ${n}` }),
          pressing('No', note, ['remove', a], { 'aria-label': `Say no to ${n}` }),
          sureButton('Block', 'Really block?', note, ['block', a]),
        ),
      ),
      heading('Your friends'),
      ...inOrder(friends).map(friendRow),
      ...(friends.length
        ? []
        : [el('p', { textContent: 'Nobody yet. Type the user name of a friend above.' })]),
      ...sent.map(({ a, n }) =>
        row(
          nameLine({ n }, 'Hasn\u2019t answered yet'),
          pressing('Take back', note, ['remove', a], { 'aria-label': `Take back asking ${n}` }),
        ),
      ),
    );
    groups.replaceChildren(
      heading('Group chats'),
      ...chats.map((chat) => {
        const count = newIn(chat);
        return el(
          'button',
          { type: 'button', className: 'chat', onclick: () => go('group', chat.id) },
          el('b', { textContent: chat.n }),
          ...(count
            ? [el('span', { className: 'count', textContent: count, 'aria-label': `${count} new` })]
            : []),
          el('small', { textContent: chat.m.map(({ n }) => n).join(', ') }),
        );
      }),
    );
    newGroup.hidden = !friends.length;
    if (!friends.length) {
      groupForm.hidden = true;
      groups.append(el('p', { textContent: 'Add a friend first, then you can make a group.' }));
    }
    picker.draw(friends);
    rest.replaceChildren(
      ...(barred.length ? [heading('Blocked')] : []),
      ...barred.map(({ a, n }) =>
        row(
          el('b', { textContent: n }),
          pressing('Unblock', note, ['unblock', a], { 'aria-label': `Unblock ${n}` }),
        ),
      ),
    );
  }

  return {
    element: el(
      'div',
      { className: 'social' },
      addForm,
      note,
      people,
      groups,
      newGroup,
      groupForm,
      groupNote,
      rest,
    ),
    draw,
  };
}

const timeOf = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function groupPage(go, id) {
  const find = () => social.groups.find((chat) => chat.id === id);
  const note = noteLine();
  const title = el('h3');
  const talk = el('div', { className: 'talk', role: 'log', tabIndex: 0, 'aria-label': 'Messages' });
  const text = el('input', {
    name: 'line',
    maxLength: 200,
    placeholder: 'Write to the group',
    'aria-label': 'Message',
    autocomplete: 'off',
  });
  const form = el(
    'form',
    {
      className: 'oneline',
      async onsubmit(event) {
        event.preventDefault();
        const words = text.value.trim();
        if (!words) {
          return;
        }
        text.value = '';
        const { problem } = await writeLine(id, words);
        note.textContent = problem || '';
        if (problem && !text.value) {
          text.value = words;
        }
      },
    },
    text,
    el('button', { className: 'go', textContent: 'Send' }),
  );
  const members = el('div', { className: 'list' });
  const picker = friendPicker();
  const add = button('Add to group', async () => {
    const { problem } = picker.chosen().length
      ? await askSocial('addToGroup', id, picker.chosen())
      : { problem: 'Tick at least one friend.' };
    note.textContent = problem || '';
    if (!problem) {
      picker.clear();
    }
  });
  const adding = el(
    'div',
    { className: 'list' },
    el('h3', { textContent: 'Add friends' }),
    picker.element,
    add,
  );
  let shownLines = '';

  function drawLines() {
    const lines = linesOf(id);
    const key = JSON.stringify(lines);
    if (key === shownLines && talk.childElementCount) {
      return;
    }
    shownLines = key;
    const isAtEnd = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 40;
    talk.replaceChildren(
      ...lines.map(({ a, n, t, at }) =>
        el(
          'p',
          { className: a === social.me ? 'mine' : '' },
          el('b', { textContent: n }),
          el('small', { textContent: timeOf(at) }),
          el('span', { textContent: t }),
        ),
      ),
      ...(lines.length
        ? []
        : [el('p', { className: 'none', textContent: 'Nobody has written anything yet.' })]),
    );
    if (isAtEnd) {
      talk.scrollTop = talk.scrollHeight;
    }
  }

  function draw() {
    const chat = find();
    if (!chat) {
      go('friends');
      return;
    }
    title.textContent = chat.n;
    drawLines();
    const isOwner = chat.o === social.me;
    const online = new Map(social.friends.map(({ a, on }) => [a, on]));
    members.replaceChildren(
      heading('In this group'),
      ...chat.m.map(({ a, n }) => {
        const isMe = a === social.me;
        // Only of your own friends may you know whether they are online.
        const label = isMe ? 'You' : online.has(a) ? undefined : 'Not your friend';
        return row(
          nameLine({ n, on: isMe || online.get(a) }, label),
          ...(isOwner && !isMe
            ? [sureButton('Take out', 'Really take out?', note, ['leaveGroup', id, a])]
            : []),
        );
      }),
      sureButton('Leave group', 'Really leave?', note, ['leaveGroup', id], () => go('friends')),
    );
    const others = social.friends.filter(({ a }) => !chat.m.some((member) => member.a === a));
    adding.hidden = !isOwner || !others.length;
    picker.draw(others);
  }

  return {
    element: el(
      'div',
      { className: 'social' },
      el(
        'div',
        { className: 'row' },
        button('All friends', () => go('friends')),
        title,
      ),
      talk,
      form,
      note,
      members,
      adding,
    ),
    draw,
    group: id,
    start: () => {
      talk.scrollTop = talk.scrollHeight;
      text.focus();
    },
  };
}
