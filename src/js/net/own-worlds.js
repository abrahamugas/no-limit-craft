/*
 * The worlds of somebody with an account, on every computer.
 *
 * What: keeps each world of a logged-in player online, whole, with backpack, powers and position, and brings the
 *   newest version to whichever computer they play on.
 * How: every world has a card own/<account>/list/<world id> on the server that only its owner can read:
 *     { v version, s, c, t the save (net/online.js), n name, k terrain, m mode } or { v, x: 1 } when deleted.
 *   store.saved[world id] = { v the version this browser has, d 1 when played since, t when it was played last,
 *   h and o what it looked like then (whatWasMade() and whatIsShared()) }. The server takes a save only from who has the newest version, so:
 *     syncOwn()    whenever the start page shows: sends what is new here, fetches what is new there. A world
 *                  that was changed in both places is kept twice.
 *     getReady()   before playing: asks another computer that plays this world to stop, then the same for one world.
 *     the timer    while playing, every SAVE_MS.
 *   The browser may have no room for all worlds. Then storage.js leaves out those that are online exactly as they are
 *   here (isSafeOnline), and playing one fetches it. Opening a world never needs room in the browser.
 *   In the lobby, own is the world that a page is playing and take the one it wants; only pages of the same
 *   account look at them. The card "profile" has { p: { invites, visits, last } } from the store.
 *   Worlds with friends are also saved for them, as always (net/away.js). That stays the newest version of the land.
 * Exports: syncOwn, elsewhere, getReady, yieldOwn, noteChange, forgetOwn, startOwnTimer.
 * Careful: everything that sends or fetches runs one after the other (inTurn). Never replace the record of a world
 *   that is being played. If the server can't be reached, everything goes on in the browser and is sent later.
 */
import { G, NET } from '../core/state.js';
import { store, persist, persistAll, spareWorlds } from '../core/storage.js';
import { buildText, sharedPart } from '../core/world-parts.js';
import { quitToMenu, saveWorld } from '../session.js';
import { menuNote } from '../ui/menu.js';
import { untie } from '../ui/world-file.js';
import { askServer, isLoggedIn } from './account.js';
import { endRun } from './away.js';
import { getLobby } from './connection.js';
import { getOnline, keyOf, ownCard, readCard, readSave, writeSave } from './online.js';

const SAVE_MS = 30000;
/** Creatures and the time always change. A world where nothing else did is saved less often. */
const SAVE_ANYWAY_MS = 120000;
const HAND_OVER_MS = 8000;
const PROFILE = 'profile';
const MAX_NAME = 24;

let queue = Promise.resolve();
/** Cards of worlds that are online but not in this browser. */
let others = [];
let savedAt = 0;
/** The world the player is about to play, or played last. It is the last one to be left out of the browser. */
let wanted = '';
/** Not every world fits in this browser. Until one is deleted, don't download them just to keep them here. */
let isFull = false;
/** Worlds on their way to the server. */
const sending = new Set();
/** world id -> the version for which isSafeOnline() has compared everything */
const compared = new Map();

function inTurn(work) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const idOf = (world) => String(world.id);
const worldHere = (id) => store.worlds.find((world) => idOf(world) === id);

/** What this browser knows about the online copy of a world. */
function entryOf(id) {
  store.saved = store.saved || {};
  store.saved[id] = store.saved[id] || { v: 0, d: 1 };
  return store.saved[id];
}

function shortHash(value) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  const text = JSON.stringify(value) || '';
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** Changes when the player built, found or won something. */
const whatWasMade = (world) =>
  shortHash([
    buildText(sharedPart(world)),
    ...['name', 'inv', 'armor', 'powers', 'wins', 'marks', 'weapons'].map((field) => world[field]),
  ]);
const whatIsShared = (world) => shortHash([world.access, world.guests, world.blocked, world.online]);

const isPlayingOwn = () =>
  isLoggedIn() && G.on && !NET.client && !G.world.away && store.worlds.includes(G.world);

/** The account, or null when the server can't be reached or knows this browser as somebody else. */
async function myAccount() {
  const online = isLoggedIn() ? await getOnline() : null;
  return online?.me === store.account?.a ? (online?.me ?? null) : null;
}

/** session.js saved this world in the browser. */
export function noteChange(world) {
  if (isLoggedIn()) {
    entryOf(idOf(world)).d = 1;
  }
}

// ---- when the browser is full ----

/** Is the newest version online the same as the one here? Only then may the one here go. */
function isSafeOnline(world) {
  const id = idOf(world);
  const entry = store.saved?.[id];
  const shared = whatIsShared(world);
  if (!isLoggedIn() || !entry?.v || entry.d || sending.has(id) || entry.o !== shared) {
    return false;
  }
  const version = `${entry.v}/${shared}`;
  if (compared.get(id) !== version) {
    if (entry.h !== whatWasMade(world)) {
      return false;
    }
    compared.set(id, version);
  }
  return true;
}

const playedAt = (world) => (idOf(world) === wanted ? Infinity : store.saved[idOf(world)].t || 0);

spareWorlds((worlds) =>
  worlds
    .filter((world) => world !== G.world || !G.on)
    .filter(isSafeOnline)
    .sort((a, b) => playedAt(a) - playedAt(b) || a.id - b.id),
);

// ---- one world ----

async function send(me, world) {
  const entry = entryOf(idOf(world));
  const now = { h: whatWasMade(world), o: whatIsShared(world) };
  entry.d = 0;
  sending.add(idOf(world));
  try {
    const save = await writeSave(ownCard(me, idOf(world)), world);
    const card = { ...save, n: world.name, k: world.terrain, m: world.mode };
    entry.v = await askServer('saveOwn', idOf(world), card, entry.v);
    Object.assign(entry, now);
  } catch (error) {
    entry.d = 1;
    throw error;
  } finally {
    sending.delete(idOf(world));
    persist();
  }
}

/** Give a record other contents. It stays the same object, because the menu may be holding it. */
function refill(record, contents) {
  Object.keys(record).forEach((key) => delete record[key]);
  Object.assign(record, contents);
}

/**
 * Get the online version of a world. It can be played even if the browser has no room to keep it: it is online.
 * With onlyIfRoom nobody asked for it yet, so it throws when it doesn't fit next to the others.
 */
async function bring(me, card, onlyIfRoom = false) {
  const world = await readSave(ownCard(me, card.id), card);
  const here = worldHere(card.id);
  const worldsBefore = store.worlds;
  const entryBefore = store.saved?.[card.id];
  if (here) {
    refill(here, world);
  } else {
    store.worlds = [...worldsBefore, world].sort((a, b) => b.id - a.id);
  }
  store.saved = {
    ...store.saved,
    [card.id]: { v: card.v, d: 0, t: entryBefore?.t, h: whatWasMade(world), o: whatIsShared(world) },
  };
  if (!onlyIfRoom) {
    persist();
  } else if (!persistAll()) {
    store.worlds = worldsBefore;
    store.saved[card.id] = entryBefore;
    throw new Error('no_room');
  }
}

function drop(id) {
  store.worlds = store.worlds.filter((world) => idOf(world) !== id);
  delete store.saved?.[id];
  isFull = false;
  persist();
}

/** The version here becomes a world of its own. */
function keepAsCopy(world) {
  delete store.saved[idOf(world)];
  untie(world);
  world.id = Math.max(Date.now(), ...store.worlds.map((other) => (+other.id || 0) + 1));
  world.name = `${world.name.slice(0, MAX_NAME - 7)} (copy)`;
  persist();
}

/** Make a world here and its online version the same. Returns news for the player, or an empty text. */
async function settle(me, world, card) {
  const id = idOf(world);
  const entry = entryOf(id);
  const wasMadeHere = () => entry.d && entry.h !== whatWasMade(world);
  if (card?.x && !wasMadeHere()) {
    drop(id);
    return '';
  }
  if (card && !card.x && card.v > entry.v) {
    if (!wasMadeHere()) {
      await bring(me, card);
      return '';
    }
    const { name } = world;
    keepAsCopy(world);
    await send(me, world);
    await bring(me, card);
    return `${name} was changed on two computers. Both are here: the changes from this one are in \u201c${world.name}\u201d.`;
  }
  const isNew = entry.v !== (card?.v || 0);
  entry.v = card?.v || 0;
  if (isNew || !entry.v || entry.d || entry.o !== whatIsShared(world)) {
    await send(me, world);
  }
  return '';
}

// ---- everything ----

/** Invitations, what the player had in friends' worlds, and the world played last. */
async function syncProfile(card) {
  const theirs = card?.p || {};
  const invites = new Map(
    [...(theirs.invites || []), ...(store.invites || [])].map((invite) => [
      keyOf(invite.o, invite.id),
      invite,
    ]),
  );
  const visits = { ...theirs.visits };
  for (const [id, visit] of Object.entries(store.visits || {})) {
    if (!visits[id] || (+visit.played || 0) >= (+visits[id].played || 0)) {
      visits[id] = visit;
    }
  }
  const last = (theirs.last?.t || 0) > (store.last?.t || 0) ? theirs.last : store.last;
  const both = { invites: [...invites.values()], visits, last };
  Object.assign(store, both);
  persist();
  if (JSON.stringify(both) !== JSON.stringify(theirs)) {
    await askServer('saveOwn', PROFILE, { p: both }, card?.v || 0);
  }
}

async function syncAll() {
  const me = await myAccount();
  const names = () => store.worlds.filter((world) => entryOf(idOf(world)).d).map((world) => world.name);
  if (!me) {
    return names();
  }
  // The last save for friends changes the record too.
  await endRunIfOver();
  const cards = new Map((await askServer('ownWorlds')).map((card) => [card.id, card]));
  for (const id of [...(store.gone || [])]) {
    const card = cards.get(id);
    if (card && !card.x) {
      const v = await askServer('saveOwn', id, { x: 1 }, card.v);
      cards.set(id, { id, x: 1, v });
    }
    store.gone = store.gone.filter((other) => other !== id);
    persist();
  }
  const news = [];
  const missing = [];
  for (const world of [...store.worlds]) {
    if (G.on && G.world === world) {
      continue;
    }
    try {
      news.push(await settle(me, world, cards.get(idOf(world))));
    } catch (error) {
      missing.push(world.name);
      if (error.message === 'quota_exceeded') {
        news.push(`There is no room online for ${world.name}. It is only on this computer.`);
      }
    }
  }
  await syncProfile(cards.get(PROFILE)).catch(() => {});
  others = [...cards.values()].filter((card) => card.id !== PROFILE && !card.x);
  // Those saved last first: they are the most likely to be played.
  for (const card of elsewhere().sort((a, b) => (b.t || 0) - (a.t || 0))) {
    if (isFull) {
      break;
    }
    try {
      await bring(me, card, true);
    } catch (error) {
      // The list still shows it, and playing it fetches it.
      isFull = error.message === 'no_room';
    }
  }
  if (!G.on) {
    NET.lobby?.presence({ own: null });
    const text = news.filter(Boolean).join(' ');
    if (text) {
      menuNote(text);
    }
  }
  return missing;
}

const endRunIfOver = async () => {
  if (!G.on) {
    await endRun();
  }
};

/** Bring all worlds up to date. Returns the names of those that are not online. */
export const syncOwn = () =>
  isLoggedIn()
    ? inTurn(syncAll).catch(() =>
        store.worlds.filter((world) => entryOf(idOf(world)).d).map((world) => world.name),
      )
    : Promise.resolve([]);

/** Cards of worlds that are only online: [{ id, n name, k terrain, m mode }]. */
export const elsewhere = () => (isLoggedIn() ? others.filter((card) => !worldHere(card.id)) : []);

/**
 * Before playing one of the player's own worlds: get its newest version, from another computer if need be.
 * Returns { world, news }; world is missing when it is only online and can't be fetched.
 */
export function getReady(id) {
  return inTurn(async () => {
    wanted = id;
    let news = '';
    try {
      const me = await myAccount();
      const lobby = me && (await getLobby());
      if (!lobby) {
        return { world: worldHere(id), news };
      }
      await lobby.presence({ take: id });
      const newestCard = async () => {
        const card = await readCard(ownCard(me, id));
        return card && { ...card, id };
      };
      let card = await newestCard();
      const isElsewhere = () =>
        lobby.peers().some((peer) => peer.isMe && !peer.sameTab && peer.presence?.own === id);
      if (isElsewhere()) {
        for (const until = Date.now() + HAND_OVER_MS; isElsewhere() && Date.now() < until;) {
          await sleep(200);
        }
        card = await newestCard();
      }
      const world = worldHere(id);
      if (world) {
        news = await settle(me, world, card);
      } else if (card && !card.x) {
        await bring(me, card);
      }
    } catch (error) {
      // Not reachable: the version here will do, if there is one.
    }
    const world = worldHere(id);
    if (world) {
      store.last = { id, t: Date.now() };
      entryOf(id).t = store.last.t;
      persist();
    }
    NET.lobby?.presence({ take: null, own: world ? id : null });
    return { world, news };
  });
}

/** The same player opens this world on another computer or in another tab. */
export function yieldOwn() {
  if (!isPlayingOwn()) {
    return;
  }
  const id = idOf(G.world);
  const { name } = G.world;
  if (NET.lobby.peers().some((peer) => peer.isMe && !peer.sameTab && peer.presence?.take === id)) {
    quitToMenu();
    menuNote(`You opened ${name} somewhere else. It was saved here and goes on there.`);
  }
}

/** The player deleted a world in this browser. */
export function forgetOwn(id) {
  if (isLoggedIn()) {
    store.gone = [...(store.gone || []), id];
    delete store.saved?.[id];
    isFull = false;
    persist();
    syncOwn();
  }
}

async function saveNow() {
  if (!isPlayingOwn()) {
    return;
  }
  const { world } = G;
  saveWorld();
  if (store.saved[idOf(world)].h === whatWasMade(world) && Date.now() - savedAt < SAVE_ANYWAY_MS) {
    return;
  }
  try {
    await inTurn(async () => {
      const me = await myAccount();
      if (me && isPlayingOwn() && G.world === world) {
        await send(me, world);
        savedAt = Date.now();
      }
    });
  } catch (error) {
    if (error.message === 'changed' && G.on && G.world === world) {
      quitToMenu();
    }
  }
}

export function startOwnTimer() {
  setInterval(saveNow, SAVE_MS);
  document.addEventListener('visibilitychange', () => document.hidden && saveNow());
}
