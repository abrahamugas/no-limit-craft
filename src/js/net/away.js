/*
 * Playing in a world while its owner is away.
 *
 * What: keeps worlds with invited players online, lets friends open them without the owner, and brings what
 *   they built back into the owner's world.
 * How: whoever opens the world first "runs" it: their page is the host, as in any shared world. There are three
 *   standings: 2 the owner, 1 a friend who may build while the owner is away, 0 a friend who may only look
 *   around. The owner's save has a number v. A friend's save says which v it is made from (b) and how many
 *   saves it is further (k), so the newest one is the highest k with the newest v. Only saves by friends who
 *   may build count, and those of standing 0 are not written at all.
 *     openOwn()   the owner, before playing: asks whoever runs the world to stop, takes in what friends built
 *                 (core/world-parts.js) and keeps the version from before as a backup (up to 3).
 *     comeIn()    a friend: joins whoever runs the world, or opens the newest save and runs it.
 *     endRun()    everybody, on leaving: saves once more and lets the next page run it.
 *   Somebody with a higher standing shows { want: { k world key } } in the lobby; the page that runs the
 *   world then saves, goes to the menu and follows them in.
 *   Cards (net/online.js): worlds/... { n name, w owner's nickname, v, g guests, old backups [{ s, c, t, by }] }
 *   and away/... { b, k, n nickname }. The owner's record remembers online: { o account, v, old }.
 * Exports: standingOf, accountOf, newcomerRank, runInfo, isRunning, isShared, openOwn, endRun, comeIn, followRun, changeGuests,
 *   goBack, startOnline, forgetOnline, yieldIfAsked, saveOnline, startOnlineTimer.
 * Careful: standing comes from the account that the page service vouches for (`by`), never from what a player
 *   says. If the online store can't be reached, the owner plays the copy in their browser and nothing is saved
 *   online that time; the next opening merges both.
 */
import { $ } from '../core/utils.js';
import { G, NET } from '../core/state.js';
import { isOwnAddress } from '../core/service.js';
import { persist } from '../core/storage.js';
import { buildText, replaceShared, sharedPart, takeIn } from '../core/world-parts.js';
import { setOwnRole } from '../ranks.js';
import { playWorld, quitToMenu, saveWorld } from '../session.js';
import { say } from '../ui/log.js';
import { showTab } from '../ui/menu.js';
import { announceWorld, getLobby, joinNote, joinWorld } from './connection.js';
import { nickname } from './link.js';
import {
  awayCard,
  claimRun,
  dropPieces,
  getOnline,
  holdsRun,
  isAccount,
  keyOf,
  readCard,
  readSave,
  releaseRun,
  within,
  worldCard,
  writeSave,
} from './online.js';

const SAVE_MS = 20000;
const SAVE_ANYWAY_MS = 120000;
const HAND_OVER_MS = 15000;
const COME_IN_MS = 60000;
const BACKUPS = 3;

/** The world this page runs: { key, o, id, world, rank, v, step, save, old, sent, sentAt, busy, lost }. */
let run = null;
/** The last save of the world that was just left. */
let ending = Promise.resolve();
let comingIn = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const lobbyPeers = () => NET.lobby?.peers() || [];

// ---- who may do what ----

/** 2 the owner, 1 may build, 0 may look around, -1 not invited or (c) not without the owner. */
export function standingOf(account, owner, guests) {
  if (!isAccount(account)) {
    return -1;
  }
  if (account === owner) {
    return 2;
  }
  const guest = (Array.isArray(guests) ? guests : []).find((other) => other.a === account);
  return guest && !guest.c ? (guest.b ? 1 : 0) : -1;
}

/** The account behind an open page, or null. */
export const accountOf = (peerId) => lobbyPeers().find((peer) => peer.peer === peerId)?.by ?? null;

/** Host: the rank of somebody who comes in. */
export function newcomerRank(peerId) {
  const away = G.world?.away;
  const account = accountOf(peerId);
  if (away) {
    return standingOf(account, away.o, G.world.guests) < 1 ? 'visitor' : 'member';
  }
  // Only links and the public list make visitors (net/sharing.js).
  const guest = account && G.world?.guests?.find((other) => other.a === account);
  return guest?.r === 0 || (isOwnAddress() && !guest) ? 'visitor' : 'member';
}

/** Host: what the lobby is told about the world this page runs. */
export const runInfo = () => (run ? { k: run.key, a: run.o, ow: run.world.away?.w || nickname() } : {});

/** Is this page running this world, which others can come into? */
export const isRunning = (world, key = run?.key) => !!run && run.world === world && run.key === key;

// ---- taking over ----

/** Become the page that runs this world, asking the one that does to stop. */
async function takeOver(key) {
  const lobby = await getLobby();
  const until = Date.now() + HAND_OVER_MS;
  const running = () => lobbyPeers().some((peer) => !peer.sameTab && peer.presence?.h?.k === key);
  lobby?.presence({ want: { k: key } }).catch(() => {});
  try {
    while (Date.now() < until) {
      if (!running() && (await claimRun(key))) {
        return;
      }
      await sleep(500);
    }
    for (let attempt = 0; attempt < 8; attempt++) {
      if (await claimRun(key, true)) {
        return;
      }
      await sleep(500);
    }
    throw new Error('taken');
  } finally {
    lobby?.presence({ want: null }).catch(() => {});
  }
}

/** The newest save by a friend who may build, or null: { guest, card, shared }. */
async function newestByFriends(card, key) {
  const builders = card.g.filter((guest) => guest.b && isAccount(guest.a));
  const found = await Promise.all(
    builders.map(async (guest) => ({
      guest,
      at: awayCard(guest.a, key),
      card: await readCard(awayCard(guest.a, key)),
    })),
  );
  const fitting = found
    .filter((save) => save.card?.b === card.v && Number.isSafeInteger(save.card.k))
    .sort((a, b) => b.card.k - a.card.k || b.card.t - a.card.t);
  for (const save of fitting) {
    try {
      return { ...save, shared: await readSave(save.at, save.card) };
    } catch (error) {
      if (error.code || error.message === 'no answer') {
        throw error;
      }
      // Broken: the one before it will do.
    }
  }
  return null;
}

/** Owner: put a backup in front of the others and drop what is too old. */
async function keepBackup(at, shared, old, by) {
  const backup = { ...(await writeSave(at, shared)), by };
  const all = [backup, ...(old || [])];
  all.slice(BACKUPS).forEach((save) => dropPieces(at, save));
  return all.slice(0, BACKUPS);
}

/** Does this world have an online copy, or need one? */
export const isShared = (world) => !!(world.guests?.length || world.online || world.access);

/**
 * Owner: get a world ready to play or change. Returns a line of news for the player, or an empty text.
 * Worlds without invited players stay in the browser and need nothing.
 */
export async function openOwn(world) {
  await ending;
  run = null;
  if (!isShared(world)) {
    return '';
  }
  const online = await getOnline();
  const failed =
    'The online copy of this world can\u2019t be reached. You are playing the one on this computer, and friends\u2019 changes come in next time.';
  if (!online) {
    return world.online ? failed : '';
  }
  if (world.online && world.online.o !== online.me) {
    return 'This world is saved online with another account, so what friends built while you were away is not here.';
  }
  const key = keyOf(online.me, world.id);
  try {
    await takeOver(key);
    const at = worldCard(online.me, world.id);
    const card = await readCard(at);
    let news = '';
    let old = card?.old || [];
    const known = world.online?.v ?? -1;
    if (card) {
      const newest = await newestByFriends(card, key);
      let base = null;
      if (newest || card.v > known) {
        base = await readSave(at, card).catch((error) => {
          if (error.message === 'no answer' || error.code) {
            throw error;
          }
          return sharedPart(world);
        });
      }
      if (card.v > known) {
        // This browser missed the last save, for example after playing in another tab.
        replaceShared(world, base);
      }
      if (newest) {
        old = await keepBackup(at, sharedPart(world), old, newest.guest.n);
        await within(at.update({ old }));
        takeIn(world, base, newest.shared);
        news = `${newest.guest.n} built here while you were away. The version from before is under Invite friends on the start menu.`;
      }
    }
    const v = Math.max(card?.v ?? 0, known);
    world.online = { o: online.me, v, old };
    persist();
    run = newRun({ key, o: online.me, id: world.id, world, rank: 2, v, old, save: card });
    return news;
  } catch (error) {
    releaseRun(key).catch(() => {});
    return failed;
  }
}

const newRun = (fields) => ({
  step: 0,
  save: null,
  old: [],
  sent: '',
  sentAt: 0,
  busy: Promise.resolve(),
  lost: false,
  ...fields,
});

// ---- saving ----

async function writeRun(current, last) {
  const { world, rank } = current;
  if (rank < 1 || current.lost) {
    return;
  }
  const shared = sharedPart({ ...world, castles: rank === 2 ? G.set.castles !== false : world.castles });
  const text = buildText(shared);
  const wait = last ? 3000 : SAVE_ANYWAY_MS;
  if (text === current.sent && Date.now() - current.sentAt < wait) {
    return;
  }
  if (!(await holdsRun(current.key))) {
    loseRun(current, 'This world was opened somewhere else.');
    return;
  }
  const isOwner = rank === 2;
  const at = isOwner ? worldCard(current.o, current.id) : awayCard((await getOnline()).me, current.key);
  const save = await writeSave(at, shared);
  if (isOwner) {
    current.v++;
    // Written down first: if the page closes now, the next opening still sees which copy is newer.
    world.online = { o: current.o, v: current.v, old: current.old };
    persist();
    const card = { n: world.name, w: nickname(), v: current.v, g: world.guests || [], old: current.old };
    await within(at.set({ ...card, ...save }));
  } else {
    current.step++;
    await within(at.set({ b: current.v, k: current.step, n: nickname(), ...save }));
  }
  const before = current.save;
  Object.assign(current, { save, sent: text, sentAt: Date.now() });
  await dropPieces(at, before);
}

function queueSave(current, last) {
  current.busy = current.busy
    .then(() => writeRun(current, last))
    .then(
      () => {
        current.failed = false;
      },
      (error) => {
        if (!current.failed && G.on && G.world === current.world) {
          say(
            error.code === 'quota_exceeded'
              ? 'The online store is full, so friends can\u2019t get the newest version of this world.'
              : 'This world couldn\u2019t be saved online just now. Trying again soon.',
          );
        }
        current.failed = true;
      },
    );
  return current.busy;
}

const isPlayingRun = () => run && G.on && G.world === run.world && !NET.client;

/** Friend who runs the world: is it still allowed, and is it still the newest? */
async function checkOwner(current) {
  const card = await readCard(worldCard(current.o, current.id));
  const rank = card ? standingOf((await getOnline()).me, current.o, card.g) : -1;
  if (!isPlayingRun() || run !== current) {
    return;
  }
  if (rank < 0 || card.v !== current.v) {
    loseRun(current, rank < 0 ? 'The invitation was taken back.' : 'The owner opened this world.');
    return;
  }
  current.world.guests = card.g;
  if (rank !== current.rank) {
    current.rank = rank;
    setOwnRole(rank ? 'member' : 'visitor');
    say(rank ? 'You may build here now.' : 'You can only look around here now.');
  }
}

/** Save the world this page runs, when something changed. */
export async function saveOnline() {
  if (!isPlayingRun()) {
    return;
  }
  const current = run;
  if (current.world.away) {
    await checkOwner(current).catch(() => {});
  }
  if (run === current && isPlayingRun()) {
    saveWorld();
    await queueSave(current, false);
  }
}

function loseRun(current, text) {
  current.lost = true;
  if (run === current && isPlayingRun()) {
    const isGuest = !!current.world.away;
    quitToMenu();
    showTab(isGuest ? 'join' : 'play');
    say(text);
    joinNote(isGuest ? text : '');
  }
}

/** On leaving a world, after it was saved in the browser. */
export function endRun() {
  const current = run;
  run = null;
  if (current) {
    ending = queueSave(current, true)
      .then(() => current.lost || releaseRun(current.key))
      .catch(() => {});
  }
  return ending;
}

// ---- friends coming in ----

/** Somebody with a higher standing, or this person in another tab, wants the world this page runs. */
export function yieldIfAsked() {
  if (!isPlayingRun()) {
    return;
  }
  const { key, o, id, rank, world } = run;
  const asker = lobbyPeers().find((peer) => {
    const standing = standingOf(peer.by, o, world.guests);
    return (
      !peer.sameTab && peer.presence?.want?.k === key && (standing > rank || (standing === rank && peer.isMe))
    );
  });
  if (!asker) {
    return;
  }
  quitToMenu();
  if (asker.isMe) {
    say('You opened this world in another tab.');
    return;
  }
  followRun({ id, o, n: world.name, w: world.away?.w || nickname() }, 'Somebody who may build is coming in.');
}

/** Go back into a world that another page is about to run. */
export async function followRun(invite, text) {
  showTab('join');
  joinNote(text);
  if (await getOnline()) {
    await sleep(800 + Math.random() * 1500);
    await comeIn(invite, text);
  }
}

const isOnJoinTab = () => !$('menu').hidden && !$('t-join').hidden && !G.on && !NET.client;

/** Friend: go into a world, whether somebody is playing it or not. invite is { id, o, n, w }. */
export async function comeIn(invite, text) {
  if (comingIn || !isOnJoinTab()) {
    return;
  }
  comingIn = true;
  joinNote(text || `Opening ${invite.n}\u2026`);
  try {
    joinNote((await tryToComeIn(invite)) || '');
  } catch (error) {
    joinNote(`${invite.n} can\u2019t be opened right now. Try again in a minute.`);
  } finally {
    comingIn = false;
  }
}

/** Returns why it did not work, or nothing. */
async function tryToComeIn({ id, o, n, w }) {
  await ending;
  const online = await getOnline();
  if (!online || !(await getLobby())) {
    return `You can come into ${n} when ${w} is playing it.`;
  }
  const key = keyOf(o, id);
  const at = worldCard(o, id);
  const until = Date.now() + COME_IN_MS;
  while (Date.now() < until) {
    const card = await readCard(at);
    if (!isOnJoinTab()) {
      return '';
    }
    const rank = card ? standingOf(online.me, o, card.g) : -1;
    const isClosed = rank < 0 && !!card?.g.some((guest) => guest.a === online.me);
    const host = lobbyPeers().find((peer) => !peer.sameTab && peer.presence?.h?.k === key);
    const hostRank = host && card ? standingOf(host.by, o, card.g) : -1;
    if (rank < 0 && !(isClosed && hostRank === 2)) {
      return isClosed
        ? `${n} is closed while ${w} is away.`
        : `${w} has to be playing ${n}, or invite you again.`;
    }
    if (hostRank > 0 || (hostRank === 0 && rank === 0)) {
      joinWorld({ peer: host.peer, c: host.presence.h.c, h: host.presence.h });
      return '';
    }
    if (hostRank === 0) {
      await takeOver(key);
    }
    if (hostRank === 0 || (await claimRun(key))) {
      try {
        return await runAway({ id, o, key, at, rank, me: online.me });
      } catch (error) {
        releaseRun(key).catch(() => {});
        throw error;
      }
    }
    await sleep(700);
  }
  return `${n} is busy right now. Try again in a minute.`;
}

/** Friend: open the newest save and run it. This page holds the run already. */
async function runAway({ id, o, key, at, rank, me }) {
  // Read again: the last page may have saved just before it let go.
  const card = await readCard(at);
  if (!card || standingOf(me, o, card.g) !== rank) {
    await releaseRun(key);
    return 'Something changed. Try again.';
  }
  const shared = await readSave(at, card);
  const newest = await newestByFriends(card, key);
  const mine = rank ? await readCard(awayCard(me, key)) : null;
  const w = String(card.w).slice(0, 16);
  const world = { id, visit: String(id), away: { o, key, w }, guests: card.g };
  replaceShared(world, shared);
  if (newest) {
    takeIn(world, shared, newest.shared);
  }
  world.mode = ['survival', 'adventure'].includes(shared.mode) ? shared.mode : 'creative';
  world.role = rank ? 'member' : 'visitor';
  if (!isOnJoinTab()) {
    await releaseRun(key);
    return '';
  }
  run = newRun({ key, o, id, world, rank, v: card.v, step: newest?.card.k || 0, save: mine });
  playWorld(world);
  say(
    rank
      ? `${w} is away. You can build here, and it is saved.`
      : `${w} is away. You can look around and open doors, but not build.`,
  );
  yieldIfAsked();
  return '';
}

// ---- the owner's list ----

/** Owner: change who is invited. Builds by friends are taken in first, so that nothing they made gets lost. */
export async function changeGuests(world, change) {
  if (run?.world === world && isPlayingRun()) {
    await change();
    persist();
    await announceWorld();
    run.sent = '';
    await queueSave(run, false);
    return '';
  }
  const news = (world.online || world.access) && !G.on ? await openOwn(world) : '';
  try {
    await change();
    persist();
    await announceWorld();
  } finally {
    if (run?.world === world && !G.on) {
      run.sent = '';
      await endRun();
    }
  }
  return news;
}

/** Owner, playing: the first invitation puts the world online. */
export async function startOnline(world) {
  if (!run && !world.online && G.world === world) {
    await openOwn(world);
    await announceWorld();
    await saveOnline();
  }
}

/** Owner, on the start menu: go back to a backup. The version of now becomes a backup itself. */
export async function goBack(world, backup) {
  const news = await openOwn(world);
  if (run?.world !== world) {
    return news;
  }
  const at = worldCard(run.o, run.id);
  try {
    const shared = await readSave(at, backup);
    run.old = await keepBackup(at, sharedPart(world), run.old, '');
    replaceShared(world, shared);
    persist();
    return 'Done. The world is as it was before.';
  } catch (error) {
    return 'That version can\u2019t be reached right now. Nothing was changed.';
  } finally {
    await endRun();
  }
}

/** Owner: take a world offline for good, when it is deleted. */
export async function forgetOnline(world) {
  if (!world.online) {
    return;
  }
  const online = await getOnline();
  if (online?.me === world.online.o) {
    const at = worldCard(online.me, world.id);
    const card = await readCard(at);
    await within(at.delete());
    for (const save of [card, ...(card?.old || [])]) {
      await dropPieces(at, save);
    }
  }
}

export function startOnlineTimer() {
  setInterval(() => {
    yieldIfAsked();
    saveOnline();
  }, SAVE_MS);
  document.addEventListener('visibilitychange', () => document.hidden && saveOnline());
}
