/*
 * Using a chest together: how things get from a player into a chest and back.
 *
 * What: opening, putting in, taking out and breaking, also when two players do it at once or messages get lost.
 * How: the host has what is in the chests (world/chests.js), and every player's things are in their own browser:
 *     player to host   chest     { i index }                  show me this chest
 *     host to player   chestis   { i, b 1 if private, s shared loot, m their own loot }   again after every change
 *     player to host   chestput  { n deal, i, l loot }        it is out of their things already
 *     player to host   chesttake { n deal, i, w s or m, l [key, amount] }
 *     host to player   chestdid  { n }                        it is in the chest
 *     host to player   chestno   { n, t why }                 it didn't work, whatever they put in goes back to them
 *     host to player   chestgive { n, l [loot] }              put this with your things
 *     player to host   chestgot  { n }
 *     host to player   chestnote { t }                        something to read
 *     host to newcomer locks     { e [[index, player number, name]] }   whose the private chests are
 *   Loot is { key, n amount, [d] an invented weapon }, see readLoot() in player/ice-steal.js.
 *   What was not answered is sent again every RESEND_MS, and both sides remember the deals they have seen, so a message
 *   that comes twice or not at all neither copies nor loses anything. The host's own game skips the network.
 * Exports: CHEST_REQUESTS, askChest, inHand, putHand, takeOut, handleChestRequest, handleChestAnswer, noteChests, sendLocksTo,
 *   nameOf, stepChests, forgetChests.
 * Careful: what a friend carries is not saved when they leave. A thing that they took but never got is kept for them
 *   in the world, and shows in the next chest they open.
 */
import { G, P, W, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { playerId } from '../core/identity.js';
import { SPARKSTONE, SPARKORE, STORAGE, isChest } from '../data/blocks.js';
import { isFreeSuit } from '../data/suits.js';
import { WEAPONS, isFree } from '../data/weapons.js';
import {
  WAITING,
  emptyChest,
  keepFor,
  lockChest,
  putInChest,
  takeFromChest,
  viewChest,
} from '../world/chests.js';
import { mayReach } from '../world/private-space.js';
import { isCell, middleOf, readCell } from '../world/voxels.js';
import { gainItem, isGoneItem, isInfinite, itemName, wearSuit } from '../player/inventory.js';
import { readLoot, stowLoot } from '../player/ice-steal.js';
import { drawHud } from '../ui/hud.js';
import { drawChest, shownChest } from '../ui/chest.js';
import { say } from '../ui/log.js';
import { netSend, nickname, otherPlayers } from './link.js';

export const CHEST_REQUESTS = ['chest', 'chestput', 'chesttake', 'chestgot'];
const RESEND_MS = 2000;
/** Further than a player reaches, because the host sees friends a little late. */
const REACH = 14;
const MOST_REMEMBERED = 3000;
const MOST_AMOUNT = 9999;
const LOCKS_PER_MESSAGE = 150;
/** Things that are counted in creative mode as well. */
const COUNTED_BLOCKS = ['b:' + SPARKSTONE, 'b:' + SPARKORE];

/** Player: deal, or "open", -> { message, sentAt, loot that is on its way into a chest }. */
const asked = new Map();
/** Player: deals whose things have come. */
const received = new Set();
/** Host: what became of a friend's deal: "peer deal" -> the answer. */
const answers = new Map();
/** Host: things on their way to a friend: "peer deal" -> { to, uid, message, rows, kept, sentAt }. */
const gifts = new Map();
/** Host: peer id -> the chest they opened last. */
const viewers = new Map();
let counter = 0;

const now = () => performance.now();
const newDeal = () =>
  `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}-${++counter}`;

export const nameOf = (uid) =>
  uid === playerId() ? nickname() : otherPlayers().find((friend) => friend.uid === uid)?.name || 'Somebody';

const lootOf = ([key, n]) => ({
  key,
  n,
  ...(key[0] === 'w' && WEAPONS[key.slice(2)]?.custom ? { d: { ...WEAPONS[key.slice(2)] } } : {}),
});
/** Loot from another browser, checked. An invented weapon becomes known here. */
function readChestLoot(value) {
  const loot = readLoot(value || {}, MOST_AMOUNT);
  if (loot?.d) {
    WEAPONS[loot.key.slice(2)] ||= loot.d;
  }
  return loot;
}
const readRows = (list) =>
  (Array.isArray(list) ? list : [])
    .map(readChestLoot)
    .filter(Boolean)
    .map(({ key, n }) => [key, n]);
const isRow = (row) => Array.isArray(row) && typeof row[0] === 'string' && !isGoneItem(row[0]);

function toPlayer(id, message) {
  if (id === NET.me) {
    handleChestAnswer(message);
  } else {
    netSend({ ...message, to: id });
  }
}

function toHost(message) {
  if (NET.client) {
    netSend(message);
  } else {
    handleChestRequest(NET.me, message);
  }
}

// ---- the host ----

const playerOf = (id) =>
  id === NET.me
    ? { id, uid: playerId(), isOwner: G.owner, p: P.p }
    : { ...(({ uid, p }) => ({ uid, p }))(NET.others.get(id) || {}), id, isOwner: false };

/** Why this player can't use a chest here, or an empty text. */
function refusal(who, index) {
  if (!isCell(index) || !isChest(readCell(index))) {
    return 'That chest is gone.';
  }
  if (!who.uid || who.p.distanceTo(middleOf(index)) > REACH || !mayReach(who.uid, middleOf(index))) {
    return 'You are too far from that chest.';
  }
  return '';
}

function sendView(who, index) {
  const { isPrivate, shared, mine } = viewChest(who, index);
  const pack = (rows) => rows.filter(isRow).map(lootOf);
  toPlayer(who.id, { k: 'chestis', i: index, b: isPrivate ? 1 : 0, s: pack(shared), m: pack(mine) });
}

/** Everybody who has this chest open sees what changed. */
function refresh(index) {
  for (const [id, shown] of viewers) {
    if (id !== NET.me && !NET.others.has(id)) {
      viewers.delete(id);
    } else if (shown === index && !refusal(playerOf(id), index)) {
      sendView(playerOf(id), index);
    }
  }
}

/** Hand rows over. For a friend they count as on their way until "chestgot". */
function give(who, deal, rows) {
  const message = { k: 'chestgive', n: deal, l: rows.filter(isRow).map(lootOf) };
  if (who.id !== NET.me) {
    const gift = { to: who.id, uid: who.uid, message, rows, kept: G.kept, sentAt: now() };
    gifts.set(`${who.id} ${deal}`, gift);
  }
  toPlayer(who.id, message);
}

function answer(who, deal, message) {
  answers.set(`${who.id} ${deal}`, message);
  if (answers.size > MOST_REMEMBERED) {
    answers.delete(answers.keys().next().value);
  }
  if (message) {
    toPlayer(who.id, message);
  }
}

function put(who, { n, i, l }) {
  const loot = readChestLoot(l);
  let why = refusal(who, i) || (loot ? '' : 'The chest can\u2019t hold that.');
  if (!why && !putInChest(who, i, loot.key, loot.n)) {
    why = 'The chest is full.';
  }
  answer(who, n, why ? { k: 'chestno', n, t: why } : { k: 'chestdid', n });
}

function take(who, { n, i, w, l }) {
  const why = refusal(who, i);
  if (!why && isRow(l) && takeFromChest(who, i, w === 'm', l[0], l[1])) {
    answer(who, n, null);
    give(who, n, [[l[0], l[1]]]);
  } else {
    answer(who, n, { k: 'chestno', n, t: why || 'Somebody else was faster.' });
  }
}

/** Host: one of CHEST_REQUESTS, from anybody who is at least a member. */
export function handleChestRequest(from, message) {
  const { k, n, i } = message;
  const who = playerOf(from);
  if (k === 'chest') {
    const why = refusal(who, i);
    if (why) {
      toPlayer(from, { k: 'chestno', n: 'open', t: why });
    } else {
      viewers.set(from, i);
      sendView(who, i);
    }
    return;
  }
  if (typeof n !== 'string' || n.length > 60) {
    return;
  }
  const deal = `${from} ${n}`;
  if (k === 'chestgot') {
    gifts.delete(deal);
    return;
  }
  if (answers.has(deal)) {
    // They didn't hear the answer. Things on their way go out again.
    const again = answers.get(deal) || gifts.get(deal)?.message;
    if (again) {
      toPlayer(from, again);
    }
    return;
  }
  (k === 'chestput' ? put : take)(who, message);
  refresh(i);
}

/**
 * Blocks changed: `changes` is [[index, block before, block now], ...] and `by` { id, uid } who did it, by hand if
 * `isBroken`. Everybody notes whose the private chests are; the host sees to what was inside.
 */
export function noteChests(changes, by, isBroken) {
  for (const [index, before, block] of changes) {
    if (!isChest(before) && !isChest(block)) {
      continue;
    }
    lockChest(index, block, by.uid, nameOf(by.uid));
    if (NET.client || !isChest(before)) {
      continue;
    }
    const breaker = isBroken && !block ? { ...playerOf(by.id), uid: by.uid } : null;
    const { loot, others } = emptyChest(index, breaker, before === STORAGE ? by.uid : 0);
    if (loot.length) {
      give(breaker, newDeal(), loot);
    }
    for (const id of [NET.me, ...NET.others.keys()]) {
      const { uid, isOwner } = playerOf(id);
      if (others.includes(uid) || (isOwner && others.includes(0))) {
        const t = 'A chest with your things in it is gone. They are in the next chest you open.';
        toPlayer(id, { k: 'chestnote', t });
      }
    }
  }
}

/** Host: a newcomer needs to know whose the private chests are. */
export function sendLocksTo(peerId) {
  const rows = [...W.locks].map(([index, { o, n }]) => [index, o, n]);
  for (let start = 0; start < rows.length; start += LOCKS_PER_MESSAGE) {
    netSend({ k: 'locks', to: peerId, e: rows.slice(start, start + LOCKS_PER_MESSAGE) });
  }
}

// ---- the player ----

function ask(deal, message, loot) {
  asked.set(deal, { message, loot, sentAt: now() });
  toHost(message);
}

/** Show what is in this chest. ui/chest.js draws it when the answer comes. */
export const askChest = (index) => ask('open', { k: 'chest', i: index });

export const takeOut = (index, fromMine, key, amount) => {
  const n = newDeal();
  ask(n, { k: 'chesttake', n, i: index, w: fromMine ? 'm' : 's', l: [key, amount] });
};

/** What is in the hand and can go into a chest: { key, n, free 1 if it doesn't get less }, or null. */
export function inHand() {
  const key = P.bar[P.sel];
  if (!key || key === P.worn?.key || !itemName(key)) {
    return null;
  }
  const isCounted =
    COUNTED_BLOCKS.includes(key) ||
    (key[0] === 'w' && !isFree(key.slice(2))) ||
    (key[0] === 'a' && !isFreeSuit(key.slice(2)));
  if (isInfinite() && !isCounted) {
    return { key, n: 1, free: 1 };
  }
  const n = Math.min(P.inv[key] || 0, MOST_AMOUNT);
  // The bar can hold a weapon or suit that is not in the bag, from before the mode was changed.
  return n ? { key, n } : isCounted || !'wa'.includes(key[0]) ? null : { key, n: 1 };
}

export function putHand(index) {
  const hand = inHand();
  if (!hand) {
    return;
  }
  const { key, n: amount, free } = hand;
  if (!free) {
    P.inv[key] = (P.inv[key] || amount) - amount;
    if (P.inv[key] <= 0) {
      delete P.inv[key];
      P.bar = P.bar.map((held) => (held === key ? null : held));
      if (key === 'a:' + P.armor) {
        wearSuit(null);
      }
    }
    drawHud();
  }
  const n = newDeal();
  ask(n, { k: 'chestput', n, i: index, l: lootOf([key, amount]) }, free ? null : { key, n: amount });
}

function receive({ n, l }) {
  if (!received.has(n)) {
    received.add(n);
    const wasAsked = asked.delete(n);
    for (const [key, amount] of readRows(l)) {
      if (wasAsked) {
        gainItem(key, amount);
      } else {
        // Out of a chest they broke: what is in the hand stays there.
        stowLoot({ key, n: amount });
      }
    }
    if (!wasAsked) {
      say('You have what was in the chest.');
    }
  }
  toHost({ k: 'chestgot', n });
}

/** From the host, or in the host's own game. messages.js has checked who sent it. */
export function handleChestAnswer(message) {
  const { k, n } = message;
  if (k === 'chestis' && shownChest() === message.i) {
    asked.delete('open');
    drawChest(message.i, !!message.b, readRows(message.s), readRows(message.m));
  } else if (k === 'chestgive' && typeof n === 'string') {
    receive(message);
  } else if (k === 'chestdid') {
    asked.delete(n);
  } else if (k === 'chestno' && asked.has(n)) {
    const { loot, message: request } = asked.get(n);
    asked.delete(n);
    if (loot) {
      stowLoot(loot);
    }
    tone(200, 0.15, 'triangle', 140);
    say(String(message.t).slice(0, 100));
    if (n !== 'open' && shownChest() === request.i) {
      askChest(request.i);
    } else if (shownChest() >= 0) {
      drawChest(-1, false, [], []);
    }
  } else if (k === 'chestnote') {
    say(String(message.t).slice(0, 100));
  } else if (k === 'locks' && Array.isArray(message.e)) {
    for (const row of message.e.slice(0, 400)) {
      if (Array.isArray(row) && isCell(row[0]) && Number.isSafeInteger(row[1])) {
        W.locks.set(row[0], { o: row[1], n: String(row[2] ?? '').slice(0, 16) });
      }
    }
  }
}

/** Twice a second: send again what was not answered, and keep for later what nobody can receive. */
export function stepChests(time = now()) {
  if (asked.has('open') && shownChest() < 0) {
    asked.delete('open');
  }
  for (const entry of asked.values()) {
    if (time - entry.sentAt > RESEND_MS) {
      entry.sentAt = time;
      toHost(entry.message);
    }
  }
  for (const [deal, gift] of gifts) {
    if (!NET.others.has(gift.to)) {
      gifts.delete(deal);
      keepFor(gift.uid, WAITING, gift.rows, gift.kept);
    } else if (time - gift.sentAt > RESEND_MS) {
      gift.sentAt = time;
      toPlayer(gift.to, gift.message);
    }
  }
}

/** After leaving a room. */
export function forgetChests() {
  for (const { loot } of asked.values()) {
    if (loot) {
      stowLoot(loot);
    }
  }
  [asked, received, answers, gifts, viewers].forEach((list) => list.clear());
}
