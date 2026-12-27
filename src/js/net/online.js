/*
 * The online store of the game page.
 *
 * What: saves worlds with invited players online, so that friends can come in while the owner is away.
 * How: core/service.js provides `db`, a store of small documents, and `user`, which
 *   gives every signed-in person a lasting id. A save is a "card" plus the pieces of the packed world:
 *     worlds/<owner id>/list/<world id>    the owner's save. Only the owner's account can write it.
 *     away/<friend id>/list/<world key>    what a friend made of it. Only that friend can write it.
 *     own/<account>/list/<world id>        a whole world of somebody with an account (net/own-worlds.js)
 *     runs/<world key>                     { p: peer id of the page that is running the world now }
 *   A world key is "<owner id>~<world id>". Cards hold { s name of the pieces, c how many, t when } and more
 *   fields that net/away.js explains. Pieces are written first and the card last, so a save that breaks off
 *   halfway changes nothing.
 * Exports: within, getOnline, accountIn, isAccount, keyOf, worldCard, awayCard, ownCard, readCard, writeSave, readSave, dropPieces, claimRun, holdsRun,
 *   releaseRun.
 * Careful: the page must declare `db` with the rules in docs/features/invites.md and `user`. The rules are what
 *   stops a friend from changing the owner's save, so never write to somebody else's part.
 */
import { NET } from '../core/state.js';
import { pack, unpack } from '../core/pack.js';
import { hasServices, useService } from '../core/service.js';

const WAIT_MS = 10000;
const MAX_PIECES = 200;

let online = null;

export function within(promise, ms = WAIT_MS) {
  let timer;
  const late = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('no answer')), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** { db, me } with me the person's lasting id, or null when nothing can be saved online from here. */
export async function getOnline() {
  if (online || !hasServices()) {
    return online;
  }
  try {
    const [db, user] = await within(Promise.all([useService('db'), useService('user')]));
    const me = db && user && (await within(user.id()));
    online = me ? { db, me } : null;
  } catch (error) {
    online = null;
  }
  return online;
}

/** This person's lasting id, or null. */
export const accountIn = async () => (await getOnline())?.me ?? null;

export const isAccount = (value) => typeof value === 'string' && /^[\w-]{1,80}$/.test(value);
export const keyOf = (owner, id) => `${owner}~${id}`;
export const worldCard = (owner, id) => online.db.doc(`worlds/${owner}/list/${id}`);
export const ownCard = (account, id) => online.db.doc(`own/${account}/list/${id}`);
export const awayCard = (friend, key) => online.db.doc(`away/${friend}/list/${key}`);

/** Read a document as it is in the store now. The page may first be given a copy it kept, which can be old. */
async function readNow(doc) {
  const until = Date.now() + WAIT_MS;
  while (Date.now() < until) {
    const found = await within(doc.get());
    if (!found.metadata?.fromCache) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error('no answer');
}

/** The fields of a card, or null when there is none. */
export async function readCard(card) {
  const found = await readNow(card);
  return found.exists ? found.data() : null;
}

const pieceOf = (card, save, number) => card.collection('pieces').doc(`${save.s}-${number}`);

/** Write the pieces of a save. Returns the fields that find them again. */
export async function writeSave(card, shared) {
  const pieces = await pack(shared);
  if (pieces.length > MAX_PIECES) {
    throw new Error('too big');
  }
  const save = { s: crypto.randomUUID().slice(0, 13), c: pieces.length, t: Date.now() };
  for (const [number, d] of pieces.entries()) {
    await within(pieceOf(card, save, number).set({ d }), 3 * WAIT_MS);
  }
  return save;
}

export async function readSave(card, save) {
  const count = Math.min(save.c, MAX_PIECES);
  const found = await within(
    Promise.all(Array.from({ length: count }, (_, number) => readNow(pieceOf(card, save, number)))),
    3 * WAIT_MS,
  );
  if (!count || found.some((piece) => !piece.exists)) {
    throw new Error('incomplete');
  }
  return unpack(found.map((piece) => piece.data().d));
}

export async function dropPieces(card, save) {
  for (let number = 0; number < Math.min(save?.c || 0, MAX_PIECES); number++) {
    await within(pieceOf(card, save, number).delete()).catch(() => {});
  }
}

// ---- one page at a time runs a world ----

const runOf = (key) => online.db.doc('runs/' + key);
const isHere = (peerId) => !!NET.lobby?.peers().some((peer) => peer.peer === peerId);

/** Try to be the page that runs this world. False while another page that is still open does. */
export async function claimRun(key, evenIfTaken = false) {
  const run = runOf(key);
  const grant = await within(run.acquire({ holder: NET.me, ttlMs: 2000 }));
  if (!grant.acquired) {
    return false;
  }
  const holder = (await readCard(run))?.p;
  if (holder && holder !== NET.me && isHere(holder) && !evenIfTaken) {
    return false;
  }
  await within(run.set({ p: NET.me }));
  return true;
}

export const holdsRun = async (key) => (await readCard(runOf(key)))?.p === NET.me;

export async function releaseRun(key) {
  if (await holdsRun(key)) {
    await within(runOf(key).set({ p: '' }));
  }
}
