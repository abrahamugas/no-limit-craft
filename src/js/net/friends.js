/*
 * Friends, group chats and mail at the game's own web address.
 *
 * What: knows your friends and who of them is online, your group chats and your mail, and asks the server for changes.
 * How: startFriends() gets everything once (`social`). After that the server sends what changes by itself
 *   (server/friends.js says in which form), and everybody who called onSocial() is told. Lines of a group are only
 *   fetched when it is opened, and kept in `lines`. openedGroup() says which group is on the screen: what comes in
 *   there counts as read. News shows up in the corner of the screen while you play.
 * Exports: social, startFriends, onSocial, askSocial, newsCount, newIn, nameOf, linesOf, openedGroup, writeLine, sendMail,
 *   readMail.
 * Careful: only for somebody who is logged in; on the Claude page `social` stays null. Names and texts were typed by
 *   other players: only ever show them as text.
 */
import { G } from '../core/state.js';
import { useService } from '../core/service.js';
import { say, sayChat } from '../ui/log.js';
import { askServer, isLoggedIn } from './account.js';
import { loadSharing, shareWorld } from './sharing.js';

const PROBLEMS = {
  no_player: 'There is no player with that name. Check how it is written.',
  yourself: 'That is your own name.',
  friends_already: 'You are friends already.',
  you_blocked: 'You blocked this player. Unblock them first, at the bottom of this page.',
  full: 'You have as many friends as the game can hold.',
  not_friends: 'You are not friends any more.',
  no_group: 'You are not in this group any more.',
  too_many_groups: 'One of you is in 20 groups already. Leave one first.',
  group_full: 'A group holds at most 20 players.',
  mailbox_full: 'Their mailbox is full. They have to read their mail first.',
  no_world: 'This world is not online yet. Try again in a minute.',
  removed: 'You removed this player from that world. Let them back in first, under Invite friends.',
  world_full: 'This world has as many friends as it can hold.',
  too_many: 'That was a lot at once. Wait a few minutes and try again.',
};
const UNREACHABLE = 'The game\u2019s server can\u2019t be reached right now. Try again in a minute.';
const READ_MS = 2000;

/** { friends [{ a account, n name, on }], asks, sent, barred [{ a, n }], groups [{ id, n, o owner, m, new }], mail } */
export let social = null;
/** group id -> its lines [{ id, a, n, t text, at }] */
const lines = new Map();
const listeners = new Set();
/** The group on the screen, and whether it still is. */
let opened = null;
let isOnScreen = () => false;
let readTimer = 0;

const tellAll = () => listeners.forEach((listener) => listener());
/** listener() runs after every change. */
export const onSocial = (listener) => listeners.add(listener);

/** Ask for a change. Returns { result } or { problem } as text. */
export async function askSocial(...question) {
  try {
    return { result: await askServer('social', ...question) };
  } catch (error) {
    return { problem: PROBLEMS[error.message] || UNREACHABLE };
  }
}

const group = (id) => social?.groups.find((other) => other.id === id);
const isOpen = (id) => id === opened && isOnScreen();
export const newIn = ({ id, new: count }) => (isOpen(id) ? 0 : count);
const newMail = () => social.mail.filter(({ seen }) => !seen).length;
/** What waits in the mailbox, or in the groups. */
export const newsCount = (where) =>
  !social
    ? 0
    : where === 'groups'
      ? social.groups.reduce((sum, one) => sum + newIn(one), 0)
      : newMail() + social.asks.length;
export const nameOf = (account) => social?.friends.find(({ a }) => a === account)?.n || '';

// ---- what comes in ----

/** Tell somebody who is playing what is new since `before`. */
function announce(before) {
  if (!G.on || !before) {
    return;
  }
  const lastMail = before.mail[0]?.id || 0;
  social.mail
    .filter(({ id, seen }) => id > lastMail && !seen)
    .forEach(({ n, t, wn }) => {
      sayChat(`Mail from ${n}`, t.length > 120 ? t.slice(0, 120) + '\u2026' : t);
      if (wn) {
        say(`Open your mailbox to join ${n} in ${wn}.`);
      }
    });
  const known = new Set(before.asks.map(({ a }) => a));
  social.asks
    .filter(({ a }) => !known.has(a))
    .forEach(({ n }) => say(`${n} wants to be your friend. Open your mailbox to answer.`));
}

function changed(lists) {
  const before = social;
  if (!before) {
    return;
  }
  social = { ...before, ...lists };
  for (const id of lines.keys()) {
    if (!group(id)) {
      lines.delete(id);
    }
  }
  announce(before);
  tellAll();
}

function wentOnline(account, on) {
  if (social) {
    social.friends = social.friends.map((friend) => (friend.a === account ? { ...friend, on } : friend));
    tellAll();
  }
}

function lineCame(id, line) {
  const where = group(id);
  if (!where) {
    return;
  }
  lines.get(id)?.push(line);
  const isMine = line.a === social.me;
  const isSeen = isOpen(id);
  if (isSeen) {
    readSoon();
  } else if (!isMine) {
    where.new++;
  }
  if (G.on && !isMine && !isSeen) {
    sayChat(`${line.n} in ${where.n}`, line.t);
  }
  tellAll();
}

async function load() {
  const { result } = await askSocial('load');
  if (result) {
    const me = (await useService('worlds'))?.who().a;
    const before = social;
    social = { ...result, me };
    lines.clear();
    announce(before);
    if (opened !== null) {
      linesOf(opened);
    }
    tellAll();
  }
}

export async function startFriends() {
  const worlds = isLoggedIn() && (await useService('worlds'));
  if (worlds) {
    worlds.onNews('social', changed);
    worlds.onNews('online', wentOnline);
    worlds.onNews('line', lineCame);
    worlds.onAnew(load);
    await load();
  }
}

// ---- groups ----

/** The lines of a group that are here. Fetches them the first time, and tells everybody when they came. */
export function linesOf(id) {
  if (!lines.has(id)) {
    lines.set(id, []);
    askSocial('lines', id).then(({ result }) => {
      if (result) {
        lines.set(id, result);
        readSoon();
        tellAll();
      } else {
        lines.delete(id);
      }
    });
  }
  return lines.get(id);
}

/** Tell the server how far the group on the screen was read, at most every READ_MS. */
function readSoon() {
  readTimer ||= setTimeout(readNow, READ_MS);
}

function readNow() {
  clearTimeout(readTimer);
  readTimer = 0;
  const last = lines.get(opened)?.at(-1);
  if (last) {
    askSocial('readGroup', opened, last.id);
  }
}

/** This group is on the screen now, for as long as isShown() says so, or none (null). */
export function openedGroup(id, isShown = () => false) {
  if (id === null && opened === null) {
    return;
  }
  if (readTimer) {
    readNow();
  }
  opened = id;
  isOnScreen = isShown;
  const where = group(id);
  if (where) {
    where.new = 0;
    linesOf(id);
    readSoon();
  }
  tellAll();
}

export const writeLine = (id, text) => askSocial('write', id, text);

// ---- mail ----

/** Send mail. With a world it gets a Join button, and the friend may come into that world from now on. */
export async function sendMail(to, text, world) {
  if (!world) {
    return askSocial('sendMail', to, text);
  }
  // Opening a world that isn't being played puts it online, which must not disturb the one that is.
  const problem = world.online && !G.on ? '' : await shareWorld(world);
  if (problem) {
    return { problem };
  }
  const answer = await askSocial('sendMail', to, text, String(world.id));
  await loadSharing(world);
  return answer;
}

/** Everything in the mailbox has been seen. */
export function readMail() {
  if (social && newMail()) {
    askSocial('readMail', social.mail[0].id);
    social.mail = social.mail.map((mail) => ({ ...mail, seen: 1 }));
  }
}
