/*
 * The "Invite friends" form at the game's own web address.
 *
 * What: whether a world is private or public, its invite links, everybody who came in, and who was removed.
 * How: shareForm(options) builds the form once and draw() fills it again after every change. All changes go
 *   through net/sharing.js, which answers with the new settings in world.access, world.guests and
 *   world.blocked. Email invite is a mailto: link, so it opens the player's own mail app and the game never
 *   sees an address.
 * Exports: shareForm, blockedRows.
 * Careful: names come from other browsers: only ever set them as text. ui/invite-screen.js has the form for
 *   the Claude page, and puts this one in its place here.
 */
import { el } from '../core/utils.js';
import { AWAY, changeSharing, linkTo, loadSharing, shareWorld } from '../net/sharing.js';
import { letBackIn } from '../net/removing.js';
import { nickname } from '../net/link.js';

const MAY = [
  ['look', 'Look around', { r: 0, b: 0 }],
  ['build', 'Build while I play', { r: 1, b: 0 }],
  ['always', 'Build, also while I\u2019m away', { r: 1, b: 1 }],
];
const mayOf = ({ r, b }) => (r ? (b ? 'always' : 'build') : 'look');
const mayText = (entry) => MAY.find(([key]) => key === mayOf(entry))[1];

function choice(label, options, value, onPick) {
  const select = el(
    'select',
    { onchange: () => onPick(select.value) },
    ...options.map(([key, text]) => el('option', { value: key, textContent: text })),
  );
  select.value = value;
  return el('label', {}, label, select);
}

function mailTo(world, code) {
  const subject = `Come and play in my world, ${world.name}`;
  const body = `Hi!\n\nCome and play No Limit Craft with me in ${world.name}. Open this link in your browser. There is nothing to install:\n\n${linkTo(code)}\n\n${nickname()}`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    return false; // The browser doesn't allow it, or not without another click.
  }
};

/** Players the owner removed, each with a button that lets them come back. Used on the Claude page too. */
export function blockedRows(world, wrap) {
  const blocked = world?.blocked || [];
  return blocked.length
    ? [
        el('p', { textContent: 'Removed. They can\u2019t come back:' }),
        ...blocked.map((player) =>
          el(
            'div',
            { className: 'pl' },
            el('b', { textContent: player.n, style: 'flex:1' }),
            el('button', {
              type: 'button',
              textContent: 'Let back in',
              onclick: () => wrap(() => letBackIn(world, player)),
            }),
          ),
        ),
      ]
    : [];
}

/**
 * chosenWorld() is the world the form is about, or undefined when there is none yet; worldToShare() makes one
 * if needed. backups(world, report) gives the rows of earlier versions, if they belong here.
 */
export function shareForm({ chosenWorld, worldToShare, picker = '', backups = () => [] }) {
  const note = el('p', { role: 'status', id: 'invsay' });
  const body = el('div', { className: 'form' });
  const form = el('div', { className: 'form invite', id: 'share' }, picker, note, body);
  let loaded = null;
  let may = 'build';

  /** Do something that takes a moment. work() returns a problem as text, or nothing. */
  async function wrap(work, done = '') {
    form.inert = true;
    note.textContent = 'One moment\u2026';
    const problem = await work();
    form.inert = false;
    note.textContent = problem || done;
    draw();
  }
  const change = (what, ...rest) =>
    wrap(async () => (await changeSharing(chosenWorld(), what, ...rest)).problem);

  async function makeLink() {
    const [, , rights] = MAY.find(([key]) => key === may);
    let code = '';
    await wrap(async () => {
      const world = worldToShare();
      const problem = await shareWorld(world);
      if (problem) {
        return problem;
      }
      loaded = world;
      const answer = await changeSharing(world, 'makeLink', rights);
      code = answer.code;
      return answer.problem;
    });
    if (code) {
      const copied = await copyText(linkTo(code));
      note.textContent = copied
        ? 'Your link is copied. Paste it into a message to your friends, or press Email invite.'
        : 'Your link is ready. Press Copy link, or Email invite.';
      // On a small screen the link would otherwise be out of sight.
      note.scrollIntoView({ block: 'start' });
    }
  }

  function linkRow(world, link) {
    const address = el('input', {
      readOnly: true,
      value: linkTo(link.code),
      'aria-label': 'Invite link',
      onfocus: () => address.select(),
    });
    const copy = el('button', {
      type: 'button',
      textContent: 'Copy link',
      async onclick() {
        address.select();
        const done = (await copyText(address.value)) || document.execCommand('copy');
        copy.textContent = done ? 'Copied' : 'Press Ctrl+C';
      },
    });
    const off = el('button', {
      type: 'button',
      textContent: 'Turn off',
      onclick() {
        if (off.dataset.sure) {
          change('dropLink', link.code);
        } else {
          off.dataset.sure = 1;
          off.textContent = 'Really turn off?';
        }
      },
    });
    return el(
      'div',
      { className: 'pl link' },
      address,
      el('small', { textContent: mayText(link) }),
      copy,
      el('a', { className: 'button', href: mailTo(world, link.code), textContent: 'Email invite' }),
      off,
    );
  }

  function guestRow(guest) {
    const select = el(
      'select',
      {
        'aria-label': `What ${guest.n} may do`,
        onchange: () => change('changeGuest', guest.a, MAY.find(([key]) => key === select.value)[2]),
      },
      ...MAY.map(([key, text]) => el('option', { value: key, textContent: text })),
    );
    select.value = mayOf(guest);
    const remove = el('button', {
      type: 'button',
      textContent: 'Remove',
      'aria-label': `Remove ${guest.n}`,
      onclick() {
        if (remove.dataset.sure) {
          change('block', guest.a);
        } else {
          remove.dataset.sure = 1;
          remove.textContent = 'Really remove?';
        }
      },
    });
    return el(
      'div',
      { className: 'pl' },
      el('b', { textContent: guest.n + (guest.p ? ' (from the list)' : ''), style: 'flex:1' }),
      select,
      remove,
    );
  }

  function accessPart(access) {
    const set = (fields) =>
      wrap(async () => {
        const world = worldToShare();
        const problem = world.online ? '' : await shareWorld(world);
        loaded = world;
        const { pub, rank, away } = { ...world.access, ...fields };
        return problem || (await changeSharing(world, 'access', { pub, rank, away })).problem;
      });
    const open = access?.pub ? 'public' : 'private';
    return [
      choice(
        'Who can come in',
        [
          ['private', 'Private: only people with a link'],
          ['public', 'Public: everybody can find it in the list'],
        ],
        open,
        (value) => set({ pub: value === 'public' ? 1 : 0 }),
      ),
      ...(access?.pub
        ? [
            choice(
              'People from the list',
              [
                [0, 'Look around as visitors'],
                [1, 'Build as members'],
              ],
              access.rank,
              (value) => set({ rank: +value }),
            ),
            choice(
              'While I\u2019m away, people from the list',
              [
                [AWAY.look, 'Can only look around'],
                [AWAY.closed, 'Can\u2019t come in'],
                [AWAY.usual, 'Can do the same as when I play'],
              ],
              access.away,
              (value) => set({ away: +value }),
            ),
          ]
        : []),
    ];
  }

  function draw() {
    const world = chosenWorld();
    const access = world?.access;
    const guests = world?.guests || [];
    body.replaceChildren(
      ...(access?.links.length
        ? [
            ...[...access.links].reverse().map((link) => linkRow(world, link)),
            el('p', {
              textContent:
                'Whoever has a link can come in until you turn it off. If Email invite opens nothing, copy the link into an email.',
            }),
          ]
        : []),
      choice(
        'Friends with a new link can',
        MAY.map(([key, text]) => [key, text]),
        may,
        (value) => {
          may = value;
        },
      ),
      el('button', {
        type: 'button',
        className: 'go',
        textContent: access?.links.length ? 'Make another link' : 'Make invite link',
        onclick: makeLink,
      }),
      ...accessPart(access),
      ...(guests.length
        ? [
            el('p', { textContent: 'They came in before and can come back:' }),
            ...guests.slice(0, 60).map(guestRow),
          ]
        : []),
      ...blockedRows(world, wrap),
      ...backups(world, (text) => {
        note.textContent = text;
      }),
    );
  }

  form.refresh = () => {
    // Do not take away what somebody is choosing or copying right now.
    if (!form.inert && !form.contains(document.activeElement)) {
      draw();
    }
  };
  /** Another world was chosen, or the form was just opened. */
  form.load = async () => {
    const world = chosenWorld();
    note.textContent = '';
    draw();
    if (world?.access && world !== loaded) {
      loaded = world;
      await wrap(() => loadSharing(world));
    }
  };
  form.load();
  return form;
}
