/*
 * Logging in at the game's own web address.
 *
 * What: signing up and logging in with a user name and a password, logging out, and who is logged in.
 * How: the server (server/accounts.js) checks the password and answers with a new key for this browser. The key
 *   is kept by net/cloud.js, `store.account` remembers the name, and the page is loaded again, so that everything
 *   starts as the new person. Signing up keeps the account id this browser had, with its worlds, links and
 *   friends. Logging in to an account from elsewhere adds the worlds that were here to it, as copies.
 *   The user name is also the name that other players see.
 * Exports: needsLogin, isLoggedIn, userName, askServer, signUp, logIn, logOut, checkLogin.
 * Careful: none of this exists on the Claude page or with `npm run dev`; there needsLogin() is always false. The
 *   password is only ever sent to the server, never kept.
 */
import { playerId } from '../core/identity.js';
import { isOwnAddress, useService } from '../core/service.js';
import { store, persist } from '../core/storage.js';
import { changeOwner, untie } from '../ui/world-file.js';
import { keepKey } from './cloud.js';
import { syncOwn } from './own-worlds.js';

const PROBLEMS = {
  wrong: 'That name and password don\u2019t go together. Check both and try again.',
  bad_name: 'A user name has 3 to 16 letters or numbers, without spaces.',
  bad_password: 'The password needs at least 8 characters.',
  name_taken: 'Somebody has that name already. Try another one.',
  has_account: 'You are logged in already. Load the page again.',
  too_many: 'That was too many tries. Wait ten minutes and try again.',
};
const UNREACHABLE = 'The game\u2019s server can\u2019t be reached right now. Try again in a minute.';
const problemText = (error) => PROBLEMS[error.message] || UNREACHABLE;

/** The server doesn't know this browser's key any more. */
let isForgotten = false;

export const isLoggedIn = () => isOwnAddress() && !!store.account && !isForgotten;
export const needsLogin = () => isOwnAddress() && !isLoggedIn();
/** The name of whoever is logged in, or was last. */
export const userName = () => store.account?.n || '';

export async function askServer(...question) {
  const worlds = await useService('worlds');
  if (!worlds) {
    throw new Error('unavailable');
  }
  return worlds.ask(...question);
}

/** Everything in this browser belongs to this account from now on. */
function moveIn({ key, account, name, player }, accountBefore) {
  const isSame = (store.account?.a ?? accountBefore) === account;
  const numberBefore = playerId();
  for (const world of store.worlds) {
    if (!isSame || (world.online && world.online.o !== account)) {
      untie(world);
    }
    if (player !== numberBefore) {
      changeOwner(world, numberBefore, player);
    }
  }
  if (store.account?.a !== account) {
    store.saved = {};
    store.gone = [];
  }
  Object.assign(store, { player, nick: name, account: { a: account, n: name } });
  keepKey(key);
  persist();
  location.reload();
}

/** Returns a problem as text. When it works the page is loaded again. */
async function goIn(what, name, ...rest) {
  try {
    const { a: accountBefore } = (await useService('worlds'))?.who() || {};
    const answer = await askServer(what, name, ...rest);
    const old = store.account;
    const isOther = what === 'logIn' ? old?.a !== answer.account : old?.n !== answer.name;
    if (old && isOther && store.worlds.length) {
      return `This computer still has worlds of ${old.n}. Log in as ${old.n} first, then log out.`;
    }
    moveIn(answer, accountBefore);
    return '';
  } catch (error) {
    return problemText(error);
  }
}

export const signUp = (name, password) => goIn('signUp', name, password, playerId());
export const logIn = (name, password) => goIn('logIn', name, password);

/**
 * Log out and take this person's worlds off this computer. Returns a problem as text when some of them are not
 * online yet; `anyway` logs out all the same.
 */
export async function logOut(anyway) {
  const missing = await syncOwn();
  if (missing.length && !anyway) {
    return `Not saved online yet: ${missing.join(', ')}. If you log out now, that is lost.`;
  }
  await askServer('logOut').catch(() => {});
  for (const key of Object.keys(store)) {
    if (key !== 'set') {
      delete store[key];
    }
  }
  store.worlds = [];
  keepKey(null);
  persist();
  location.reload();
  return '';
}

/** When the page starts: does the server agree about who is logged in? onChange() runs when it doesn't. */
export async function checkLogin(onChange) {
  const who = isOwnAddress() && (await useService('worlds'))?.who();
  if (!who) {
    return;
  }
  if (store.account && who.a !== store.account.a) {
    isForgotten = true;
    onChange();
  } else if (who.n && !store.account) {
    Object.assign(store, { account: who, nick: who.n });
    persist();
    onChange();
  }
}
