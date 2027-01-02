/*
 * Links, public worlds and blocking at the game's own web address.
 *
 * What: the owner's settings of a shared world, and coming into somebody else's.
 * How: the server keeps the settings (server/rules.js) and answers every change with all of them:
 *     { pub 1 when in the public list, rank 0 visitor or 1 member and away (AWAY) for people from that list,
 *       links [{ code, r 1 member, b 1 builds while the owner is away }], guests, blocked [{ a account, n }] }.
 *   They are kept in the world record as `access`, with `guests` and `blocked` beside it, so that the rest of
 *   the game finds invited players where it always did. The server is right when the two differ.
 *     shareWorld()   puts a world online the first time, also while it is being played.
 *     goInto()       a friend: a link ({ code }) or a world from the list ({ key }). net/away.js does the rest.
 * Exports: AWAY, linkTo, loadSharing, shareWorld, changeSharing, isListed, publicWorlds, goInto, codeInAddress, watchGuests,
 *   forgetSharing.
 * Careful: none of this exists on the Claude page. Ask isOwnAddress() first.
 */
import { G, NET } from '../core/state.js';
import { store, persist } from '../core/storage.js';
import { isOwnAddress, useService } from '../core/service.js';
import { broadcastRoles } from '../ranks.js';
import { refreshInvites } from '../ui/invite-screen.js';
import { say } from '../ui/log.js';
import { changeGuests, comeIn, isRunning, newcomerRank, startOnline } from './away.js';
import { announceWorld, getLobby, hostWorld, joinNote } from './connection.js';
import { nickname } from './link.js';
import { accountIn, keyOf } from './online.js';

export const AWAY = { look: 0, closed: 1, usual: 2 };
const MAX_INVITES = 30;

const PROBLEMS = {
  no_link: 'This link doesn\u2019t work any more. Ask your friend for a new one.',
  no_world: 'You can\u2019t go into this world any more. Ask your friend for a new link.',
  blocked: 'The owner of this world has removed you.',
  full: 'This world has as many friends as it can hold.',
  too_many: 'That was too many tries. Wait ten minutes and try again.',
  quota_exceeded: 'There is no room online for more worlds. Delete one that you don\u2019t need.',
};
const UNREACHABLE = 'The game\u2019s server can\u2019t be reached right now. Try again in a minute.';
const problemText = (error) => PROBLEMS[error.message] || UNREACHABLE;

export const linkTo = (code) => `${location.origin}/${code}`;

async function ask(...question) {
  const worlds = await useService('worlds');
  if (!worlds) {
    throw new Error('unavailable');
  }
  return worlds.ask(...question);
}

function takeSettings(world, { guests, blocked, pub, rank, away, links }) {
  Object.assign(world, { guests, blocked, access: { pub, rank, away, links } });
  persist();
}

// ---- the owner ----

export const isListed = (world) => !!world.access?.pub;

/** Get the settings of a world that was shared before. Returns a problem as text, or nothing. */
export async function loadSharing(world) {
  try {
    takeSettings(world, await ask('settings', String(world.id), world.name, nickname()));
    return '';
  } catch (error) {
    return problemText(error);
  }
}

/** Put a world online, so that friends can come in. Returns a problem as text, or nothing. */
export async function shareWorld(world) {
  watchGuests();
  const problem = await loadSharing(world);
  if (problem) {
    return problem;
  }
  if (G.on && G.world === world) {
    await startOnline(world);
    if (!isRunning(world)) {
      return UNREACHABLE;
    }
    const result = await hostWorld(false);
    return result === true ? '' : result;
  }
  // Not being played: opening and closing it once saves it online.
  await changeGuests(world, () => {});
  return world.online ? '' : UNREACHABLE;
}

/** Change something: 'access', 'makeLink', 'dropLink', 'changeGuest', 'block' or 'unblock'. Returns { problem, code }. */
export async function changeSharing(world, what, ...rest) {
  let code = null;
  const change = async () => {
    const settings = await ask(what, String(world.id), ...rest);
    code = settings.code || null;
    takeSettings(world, settings);
  };
  try {
    if (what === 'block' && !(G.on && G.world === world)) {
      // Take in what they built first. The version from before is kept.
      await changeGuests(world, change);
    } else {
      await change();
    }
    if (G.on && G.world === world) {
      refreshRanks();
      await announceWorld();
    }
    return { problem: '', code };
  } catch (error) {
    return { problem: problemText(error), code };
  }
}

/** The ranks of friends who are here, after the owner chose something else. Operators stay operators. */
function refreshRanks() {
  if (!NET.hosting) {
    return;
  }
  for (const { id } of NET.others.values()) {
    if (G.roles[id] !== 'operator') {
      G.roles[id] = newcomerRank(id);
    }
  }
  broadcastRoles();
}

/** The server says who is invited whenever that changes, to whoever runs the world. */
export async function watchGuests() {
  if (isOwnAddress()) {
    (await useService('worlds'))?.onGuests(guestsChanged);
  }
}

function guestsChanged(key, guests) {
  if (G.on && isRunning(G.world, key) && JSON.stringify(G.world.guests) !== JSON.stringify(guests)) {
    G.world.guests = guests;
    persist();
    refreshRanks();
    refreshInvites();
  }
}

export const forgetSharing = (world) => ask('forget', String(world.id)).catch(() => {});

// ---- a friend ----

/** Everybody's public worlds: [{ id, o owner's account, n name, w owner, rank, on how many play there }]. */
export const publicWorlds = () => ask('list');

/** The code at the end of an invite link, or an empty text. */
export const codeInAddress = () => /^\/([a-z0-9]{8})$/.exec(location.pathname)?.[1] || '';

function remember({ id, n, w, o }) {
  const others = (store.invites || []).filter((invite) => !(invite.id === id && invite.o === o));
  store.invites = [...others, { id, n, w, o }].slice(-MAX_INVITES);
  persist();
}

function forgetInvite(key) {
  store.invites = (store.invites || []).filter((invite) => keyOf(invite.o, invite.id) !== key);
  persist();
}

/** wish is { code } from a link, { key }, or { key, mail: true } from a Join button in a mail. The Join tab has to be open. */
export async function goInto(wish) {
  joinNote('Opening the world\u2026');
  watchGuests();
  let invite;
  try {
    if (!(await getLobby())) {
      throw new Error('unavailable');
    }
    invite = await ask('enter', wish, nickname());
  } catch (error) {
    joinNote(problemText(error));
    if (wish.key && ['blocked', 'no_world'].includes(error.message)) {
      forgetInvite(wish.key);
    }
    return;
  }
  if (wish.code) {
    history.replaceState(null, '', '/');
  }
  const own =
    invite.o === (await accountIn()) && store.worlds.find((world) => String(world.id) === invite.id);
  if (own) {
    joinNote(
      `This is a link to your own world, ${own.name}. It works for your friends. To try it yourself, use another computer or a private window.`,
    );
    return;
  }
  if (wish.code || wish.mail) {
    remember(invite);
    say(`${invite.w} invited you to ${invite.n}.`);
  }
  await comeIn(invite);
}
