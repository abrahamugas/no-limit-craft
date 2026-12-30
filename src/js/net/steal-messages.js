/*
 * The ice of a Frost Realm steals from another player: the rules, and how a thing changes hands safely.
 *
 * What: "steal sam's sword", typed by the owner of a realm. Never from a headmaster in creative mode, only from somebody who
 *   is inside that realm, one thing per order, with WAIT seconds in between.
 * How: the host decides and keeps a list of deals. Every player's things are in their own browser, so:
 *     thief to host    steal  { p victim, t what }
 *     host to victim   rob    { i deal, n thief's name, t what, w ice or moss }
 *     victim to host   robbed { i, l loot or null }     it is out of their things now, and waits in P.taken
 *     host to thief    loot   { i, n victim's name, l } they put it with their things
 *     thief to host    got    { i }
 *     host to victim   gone   { i }                     it is really gone
 *   When the thief leaves first, the host sends the victim "unrob" and the thing is put back.
 *   "robbed" and "loot" are sent again every RESEND_MS until they are answered, and each side remembers the
 *   deals it has seen, so a message that arrives twice or not at all neither copies nor loses anything.
 *   The host's own game takes part through the same messages, without the network.
 * Exports: startSteal, handleStealAnswer, handleStealOrder, stepSteals, forgetSteals, forgetWaits.
 * Careful: a deal only ever goes asked, taken, done, or to void from the first two. Don't add a way back.
 *   Things a friend carries are not saved when they leave a world, so whoever leaves has nothing left to copy.
 */
import { G, P, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { burst } from '../entities/particles.js';
import { orderPlaceOf } from '../world/order-place.js';
import {
  findLoot,
  forgetTaken,
  readLoot,
  returnTaken,
  stowLoot,
  takeLoot,
  unstowLoot,
} from '../player/ice-steal.js';
import { matterOf } from '../player/ice-actions.js';
import { isSafeHeadmaster } from '../ranks.js';
import { saveWorld } from '../session.js';
import { say } from '../ui/log.js';
import { netSend, nickname } from './link.js';

const WAIT = 10;
const RESEND_MS = 2000;
const ANSWER_MS = 10000;
const GONE_MS = 5000;
const REMEMBER_MS = 600000;
const FLAKES = ['#ffffff', '#cfe6e0', '#a9cfc9'];

/** Host: deal id -> { thief, uid, victim, victimName, words, state, loot, since, sentAt, missing }. */
const deals = new Map();
/** Host: player id of a thief -> when they may steal again. */
const waits = new Map();
/** Thief: deal id -> the loot that came with it. */
const stowed = new Map();
/** Victim: deals that were already answered. */
const answered = new Set();
let lastResend = 0;
let counter = 0;

const now = () => performance.now();
const amountOf = ({ n, name }) => (n > 1 ? `${n} ${name}` : name);

function toPlayer(id, message) {
  if (id === NET.me) {
    handleStealOrder(message);
  } else {
    netSend({ ...message, to: id });
  }
}

function toHost(message) {
  if (NET.client) {
    netSend(message);
  } else {
    handleStealAnswer(NET.me, message);
  }
}

const tellThief = (deal, text) => {
  if (deal.thief === NET.me) {
    say(text);
  } else {
    netSend({ k: 'tell', to: deal.thief, t: text });
  }
};

// ---- the host ----

/** Host: `who` { id, uid, p } orders the ice to steal. Returns the message to show them. */
export function startSteal(who, name, victimId, words) {
  const realm = orderPlaceOf(who.uid, who.p);
  const { word } = matterOf(realm?.kind);
  const inside = (p) => !!realm?.has(p);
  if (!inside(who.p)) {
    return `The ${word} only steals inside your own ${word === 'moss' ? 'Gloom Domain or Gloom Dimension' : 'Frost Realm or Frost Dimension'}.`;
  }
  const local = victimId === NET.me;
  const victim = local ? { name: nickname(), p: P.p, mode: G.mode } : NET.others.get(victimId);
  if (!victim || victimId === who.id || victim.mode === 'spectator' || !inside(victim.p)) {
    return 'They are not in your realm.';
  }
  if (realm.spares(local ? playerId() : victim.uid)) {
    return `${victim.name} is immune to your domain.`;
  }
  if (isSafeHeadmaster(victimId)) {
    return `The ${word} never steals from the headmaster in creative mode.`;
  }
  const left = Math.ceil(((waits.get(who.uid) || 0) - now()) / 1000);
  if (left > 0) {
    return `The ${word} can steal again in ${left} second${left === 1 ? '' : 's'}.`;
  }
  waits.set(who.uid, now() + WAIT * 1000);
  const id = `${Date.now().toString(36)}-${++counter}`;
  const deal = { thief: who.id, uid: who.uid, victim: victimId, victimName: victim.name, words, word };
  deals.set(id, { ...deal, state: 'asked', since: now(), sentAt: 0, missing: 0 });
  toPlayer(victimId, { k: 'rob', i: id, n: name, t: words, w: word });
  return '';
}

function failed(deal, text) {
  deal.state = 'void';
  waits.delete(deal.uid);
  tellThief(deal, text);
}

function sendLoot(id, deal) {
  deal.sentAt = now();
  toPlayer(deal.thief, { k: 'loot', i: id, n: deal.victimName, l: deal.loot, w: deal.word });
}

function handleRobbed(from, message) {
  const deal = deals.get(message.i);
  if (deal && deal.victim !== from) {
    return;
  }
  if (deal?.state === 'asked') {
    if (!message.l) {
      failed(
        deal,
        `The ${deal.word} looked through ${deal.victimName}\u2019s things but didn\u2019t find that.`,
      );
      return;
    }
    deal.loot = readLoot(message.l);
    if (deal.loot) {
      deal.state = 'taken';
      sendLoot(message.i, deal);
      return;
    }
    failed(deal, `The ${deal.word} couldn\u2019t carry that.`);
  }
  if (!message.l || deal?.state === 'taken') {
    return;
  }
  toPlayer(from, { k: deal?.state === 'done' ? 'gone' : 'unrob', i: message.i });
}

function handleGot(from, message) {
  const deal = deals.get(message.i);
  if (deal?.thief !== from) {
    return;
  }
  if (deal.state === 'taken') {
    deal.state = 'done';
    toPlayer(deal.victim, { k: 'gone', i: message.i });
    if (deal.victim === NET.me || deal.thief === NET.me) {
      saveWorld();
    }
  } else if (deal.state === 'void') {
    // They were away so long that it went back.
    toPlayer(from, { k: 'unloot', i: message.i });
  }
}

/** Host: "robbed" and "got", from anybody: a visitor can be stolen from too. Returns whether it was one. */
export function handleStealAnswer(from, message) {
  if (message.k !== 'robbed' && message.k !== 'got') {
    return false;
  }
  if (!NET.client && typeof message.i === 'string') {
    (message.k === 'got' ? handleGot : handleRobbed)(from, message);
  }
  return true;
}

function stepDeal(id, deal, time) {
  if (deal.state === 'asked' && time - deal.since > ANSWER_MS) {
    failed(deal, `The ${deal.word} got nothing from ${deal.victimName}.`);
  }
  if (deal.state === 'taken') {
    const here = deal.thief === NET.me || NET.others.has(deal.thief);
    deal.missing = here ? 0 : deal.missing || time;
    if (!here && time - deal.missing > GONE_MS) {
      deal.state = 'void';
      toPlayer(deal.victim, { k: 'unrob', i: id });
    } else if (here && time - deal.sentAt > RESEND_MS) {
      sendLoot(id, deal);
    }
  }
  if ((deal.state === 'done' || deal.state === 'void') && time - deal.since > REMEMBER_MS) {
    deals.delete(id);
  }
}

/** A few times a second: send again what was not answered, and give back what nobody can receive. */
export function stepSteals(time = now()) {
  if (!NET.client) {
    deals.forEach((deal, id) => stepDeal(id, deal, time));
  }
  if (time - lastResend > RESEND_MS) {
    lastResend = time;
    for (const [id, loot] of Object.entries(P.taken)) {
      toHost({ k: 'robbed', i: id, l: loot });
    }
  }
}

/** For tests: the ice may steal again at once. */
export const forgetWaits = () => waits.clear();

/** After leaving a room: nothing is on its way any more. */
export function forgetSteals() {
  deals.clear();
  waits.clear();
  stowed.clear();
  answered.clear();
  Object.keys(P.taken).forEach(returnTaken);
}

// ---- the victim and the thief ----

const wordOf = (w) => (w === 'moss' ? 'moss' : 'ice');

function beRobbed({ i, n, t, w }) {
  if (answered.has(i)) {
    return;
  }
  answered.add(i);
  const thief = String(n || 'Somebody').slice(0, 16);
  const key = isSafeHeadmaster(NET.me) ? null : findLoot(String(t ?? '').slice(0, 60));
  const loot = key ? takeLoot(i, key) : null;
  toHost({ k: 'robbed', i, l: loot });
  if (loot) {
    burst(P.p, FLAKES, 24, 3);
    tone(700, 0.4, 'triangle', 180);
    say(`${thief}\u2019s ${wordOf(w)} stole this from you: ${amountOf(loot)}.`);
  }
}

function receiveLoot({ i, n, l, w }) {
  if (!stowed.has(i)) {
    const loot = readLoot(l);
    if (!loot) {
      return;
    }
    stowed.set(i, loot);
    stowLoot(loot);
    tone(420, 0.4, 'triangle', 840);
    say(`The ${wordOf(w)} stole this from ${String(n).slice(0, 16)} for you: ${amountOf(loot)}.`);
  }
  toHost({ k: 'got', i });
}

/** What the host tells this player. messages.js has checked that it comes from the host. */
export function handleStealOrder(message) {
  if (typeof message.i !== 'string') {
    return;
  }
  if (message.k === 'rob') {
    beRobbed(message);
  } else if (message.k === 'loot') {
    receiveLoot(message);
  } else if (message.k === 'gone') {
    forgetTaken(message.i);
  } else if (message.k === 'unrob') {
    const loot = returnTaken(message.i);
    if (loot) {
      say(`You have this back, because the thief left: ${amountOf(loot)}.`);
    }
  } else if (message.k === 'unloot' && stowed.has(message.i)) {
    const loot = stowed.get(message.i);
    stowed.delete(message.i);
    unstowLoot(loot);
    say(`This went back to its owner: ${amountOf(loot)}.`);
  }
}
