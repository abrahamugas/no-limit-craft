/*
 * The start menu.
 *
 * What:  the start page with the player's worlds, and the pages it leads to: New world, Join a friend, Invite
 *   friends, Friends, Mailbox (ui/mailbox.js) and Settings. At the game's own web address somebody without an account sees the login page first
 *   (ui/account-screen.js), except friends who came by link.
 * How: showTab() switches pages and redraws the one being shown; 'play' is the start page, and every other page has
 *   a Back button to it. The world list comes from store.worlds (newest first), and for somebody who is logged in
 *   also from the worlds that are only online (net/own-worlds.js). The big button plays the last one again.
 *   Picking a terrain on the New world page regenerates the backdrop
 *   world behind the menu so the choice can be seen. The Join page lists hosts found in the lobby
 *   and the worlds this player was invited to; being on it is what lets others invite you by name
 *   (net/invites.js). The Invite page is in ui/invite-screen.js.
 * Exports: showTab, menuNote, drawHosts, drawTerrainChoices, initMenu.
 * Careful: deleting a world needs two clicks ("Really delete?"), after opening its row with the "..." button. A new world record is
 *   { id, name, terrain, mode, seed, size } and gains the rest of its fields on first save. The nickname
 *   is saved in the store and sent to friends, cut to 16 characters.
 */
import { $, el, rnd } from '../core/utils.js';
import { BIG_WORLD } from '../core/constants.js';
import { store, persist } from '../core/storage.js';
import { hasServices, isOwnAddress } from '../core/service.js';
import { NET } from '../core/state.js';
import { TERRAINS } from '../data/terrains.js';
import { loadWorld } from '../world/loader.js';
import { SCHOOL_VERSION } from '../world/sites.js';
import { clearCreatures } from '../entities/creatures.js';
import { spawnMenuCreatures } from '../entities/population.js';
import { getLobby, joinNote, joinWorld } from '../net/connection.js';
import { announceWaiting, answerCall, myInvites, openWorlds } from '../net/invites.js';
import { comeIn, forgetOnline, isShared, openOwn, saveOnline } from '../net/away.js';
import { forgetSharing, watchGuests } from '../net/sharing.js';
import { isAccount, keyOf } from '../net/online.js';
import { isLoggedIn, needsLogin } from '../net/account.js';
import { elsewhere, forgetOwn, getReady, syncOwn } from '../net/own-worlds.js';
import { drawLogin, drawWho } from './account-screen.js';
import { say } from './log.js';
import { drawInviteTab } from './invite-screen.js';
import { drawOpenWorlds } from './join-screen.js';
import { drawNumbers, leaveSocial, showSocial } from './mailbox.js';
import { openWorldFile, saveToFile } from './world-file.js';
import { playWorld } from '../session.js';
import { buildSettings } from './settings.js';

/** Every page and its heading. The first two have none. */
const TABS = {
  play: '',
  login: '',
  new: 'New world',
  join: 'Join a friend',
  invite: 'Invite friends',
  friends: 'Friends',
  mail: 'Mailbox',
  set: 'Settings',
};
/** Seed of the backdrop world shown behind the menu. */
export const MENU_SEED = 7;

let chosenTerrain = 'isles';

function createWorldRecord(name, terrain, mode) {
  const world = {
    id: Date.now(),
    name,
    terrain,
    mode,
    seed: Math.floor(Math.random() * 1e9),
    size: BIG_WORLD,
    school: SCHOOL_VERSION,
  };
  store.worlds.unshift(world);
  persist();
  return world;
}

/** Play a world of this player. One with invited players first gets what they built in the meantime. */
async function startWorld(world, text) {
  if (isLoggedIn()) {
    const ready = await fetchNewest(String(world.id));
    if (!ready) {
      return;
    }
    ({ world } = ready);
    text = [text, ready.news].filter(Boolean).join(' ');
  } else {
    store.last = { id: String(world.id), t: Date.now() };
  }
  if (isShared(world)) {
    startOnlineWorld(world, text);
  } else {
    playWorld(world);
    if (text) {
      say(text);
    }
  }
}

/** The world as it was left on any computer: { world, news }, or null when it can't be fetched. */
async function fetchNewest(id) {
  $('menu').inert = true;
  menuNote('Getting your world\u2026');
  const { world, news } = await getReady(id);
  $('menu').inert = false;
  menuNote(world ? '' : news || 'This world can\u2019t be fetched right now. Try again in a minute.');
  return world ? { world, news } : null;
}

async function startOnlineWorld(world, text) {
  $('menu').inert = true;
  menuNote(world.online ? 'Getting your world\u2026' : '');
  const news = await openOwn(world).catch(() => '');
  $('menu').inert = false;
  menuNote('');
  playWorld(world);
  [text, news].filter(Boolean).forEach((line) => say(line));
  saveOnline();
}

/** Show a line at the top of the menu. An empty text hides it. */
export function menuNote(text) {
  $('menusay').textContent = text;
  $('menusay').hidden = !text;
}

function worldRow(world) {
  const deleteButton = el('button', {
    textContent: 'Delete',
    onclick() {
      if (deleteButton.dataset.s) {
        store.worlds = store.worlds.filter((other) => other !== world);
        persist();
        forgetOwn(String(world.id));
        drawWorlds();
        if (isOwnAddress() && isShared(world)) {
          forgetSharing(world);
        } else {
          forgetOnline(world).catch(() => {});
        }
      } else {
        deleteButton.dataset.s = 1;
        deleteButton.textContent = 'Really delete?';
      }
    },
  });
  const more = el(
    'div',
    { className: 'row more', hidden: true },
    el('button', {
      textContent: 'Save to file',
      'aria-label': `Save ${world.name} to a file`,
      onclick: async () => menuNote(await saveToFile(world)),
    }),
    deleteButton,
  );
  const moreButton = el('button', {
    className: 'dots',
    textContent: '\u2026',
    'aria-label': `More for ${world.name}`,
    'aria-expanded': false,
    onclick() {
      more.hidden = !more.hidden;
      moreButton.setAttribute('aria-expanded', !more.hidden);
    },
  });
  return el(
    'div',
    { className: 'w' },
    playButton(world.name, detailsOf(world.terrain, world.mode), () => startWorld(world)),
    moreButton,
    more,
  );
}

const detailsOf = (terrain, mode) => `${TERRAINS[terrain]?.[0] || ''}, ${mode}`;
const playButton = (name, details, onclick) =>
  el('button', { onclick }, name, el('small', { textContent: details }));

/** A world that is only online so far. Playing it fetches it. */
const onlineRow = ({ id, n, k, m }) =>
  el(
    'div',
    { className: 'w' },
    playButton(String(n), detailsOf(k, m), () => startWorld({ id })),
  );

/** What the big button plays: the world played last, or else the newest. */
const nextWorld = () =>
  store.worlds.find((world) => String(world.id) === store.last?.id) || store.worlds[0] || elsewhere()[0];

function drawWorlds() {
  const rows = [...store.worlds.map(worldRow), ...elsewhere().map(onlineRow)];
  $('worlds').replaceChildren(...(rows.length ? [el('h2', { textContent: 'Your worlds' }), ...rows] : []));
  const next = nextWorld();
  $('quick').replaceChildren(
    'Play',
    el('small', { textContent: next ? next.name || next.n : 'Makes your first world' }),
  );
}

/** Send and fetch what is new, then show the list again unless somebody is using it. */
async function refreshWorlds() {
  if (!isLoggedIn()) {
    return;
  }
  const listed = () =>
    JSON.stringify([store.worlds.map(({ id, name }) => [id, name]), elsewhere(), store.last]);
  const before = listed();
  await syncOwn();
  if (listed() !== before && !$('t-play').hidden && !$('menu').hidden) {
    drawWorlds();
  }
}

export function drawTerrainChoices() {
  $('terr').replaceChildren(
    ...Object.entries(TERRAINS).map(([key, [title]]) =>
      el('button', {
        textContent: title,
        'aria-pressed': key === chosenTerrain,
        onclick() {
          chosenTerrain = key;
          drawTerrainChoices();
          loadWorld(MENU_SEED, key);
          clearCreatures();
          spawnMenuCreatures();
        },
      }),
    ),
  );
  $('terrnote').textContent = TERRAINS[chosenTerrain][1];
}

/** Friends can go into worlds that are saved online without their owner. */
const isOnlineInvite = (invite) => isAccount(invite.o);

function hostButton({ peer, h: host }) {
  return el('button', {
    className: 'go',
    textContent: `Join ${String(host.w).slice(0, 16)} in ${String(host.n).slice(0, 24)}`,
    onclick(event) {
      event.target.disabled = true;
      event.target.textContent = 'Joining\u2026';
      if (isAccount(host.a) && host.k === keyOf(host.a, host.id) && host.o !== 1) {
        comeIn({
          id: host.id,
          o: host.a,
          n: String(host.n).slice(0, 24),
          w: String(host.ow).slice(0, 16),
        });
      } else {
        joinWorld({ peer, c: host.c, h: host });
      }
    },
  });
}

/** Fill the Join tab with the open worlds found in the lobby, or explain why there are none. */
export async function drawHosts() {
  const list = $('hosts');
  const note = (text) => list.replaceChildren(el('p', { textContent: text }));
  if (!hasServices()) {
    note('Joining friends works on the game\u2019s shared page.');
    return;
  }
  if (!NET.lobby) {
    note('Looking for open worlds\u2026');
    if (!(await getLobby())) {
      note('Friends can\u2019t connect in this view. You need to be signed in and invited to this page.');
      return;
    }
  }
  if ($('t-join').hidden || $('menu').hidden) {
    return;
  }
  if (NET.client) {
    note('Joining\u2026');
    return;
  }
  if (isOwnAddress()) {
    drawOpenWorlds();
    return;
  }
  const worlds = openWorlds();
  const { offline } = myInvites(worlds);
  const call = answerCall(worlds);
  if (call) {
    note(`${String(call.h.w).slice(0, 16)} invited you. Joining\u2026`);
    joinWorld({ peer: call.peer, c: call.h.c, h: call.h });
    return;
  }
  list.replaceChildren(
    ...worlds.map(hostButton),
    ...offline.filter(isOnlineInvite).map((invite) =>
      el('button', {
        className: 'go',
        textContent: `Go to ${invite.n} while ${invite.w} is away`,
        onclick: () => comeIn(invite),
      }),
    ),
    ...offline
      .filter((invite) => !isOnlineInvite(invite))
      .map((invite) =>
        el('p', {
          textContent: `You are invited to ${invite.n}. You can come in when ${invite.w} is playing it.`,
        }),
      ),
    el('p', {
      textContent: 'To be invited, stay on this screen and tell your friend the name you typed above.',
    }),
  );
}

export function showTab(wanted) {
  // Friends who came by link may use the Join page without an account.
  const name = needsLogin() && wanted !== 'join' ? 'login' : wanted;
  for (const tab of Object.keys(TABS)) {
    $('t-' + tab).hidden = tab !== name;
  }
  $('crumb').hidden = !TABS[name];
  $('tabname').textContent = TABS[name];
  $('nickrow').hidden = isLoggedIn();
  menuNote('');
  if (name === 'login') {
    drawLogin();
  }
  if (name === 'set') {
    document.querySelector('.sets').replaceChildren(...buildSettings());
  }
  joinNote('');
  if (name === 'join') {
    getLobby().then(() => announceWaiting(!$('t-join').hidden && !$('menu').hidden && !NET.client));
    drawHosts();
  } else {
    announceWaiting(false);
  }
  $('t-invite').replaceChildren();
  if (name === 'invite') {
    drawInviteTab(
      (world, text) => {
        // The pause screen has the same form, and ids may exist only once.
        $('t-invite').replaceChildren();
        startWorld(world, text);
      },
      () => createWorldRecord('My world', 'isles', 'creative'),
    );
  }
  if (name === 'friends' || name === 'mail') {
    const box = $('t-' + name);
    showSocial(box, name, undefined, (page) => {
      $('tabname').textContent = TABS[page] || TABS.friends;
    });
  } else {
    leaveSocial();
  }
  drawNumbers();
  if (name === 'play') {
    drawWorlds();
    drawWho();
    refreshWorlds();
  }
}

export function initMenu() {
  if (store.invites?.length || store.worlds.some((world) => world.online)) {
    watchGuests();
    // The lobby needs a moment to say who is here.
    getLobby();
  }
  document.querySelectorAll('[data-tab]').forEach((button) => {
    button.onclick = () => showTab(button.dataset.tab);
  });
  $('create').onclick = () =>
    startWorld(createWorldRecord($('wname').value.trim() || 'My world', chosenTerrain, $('wmode').value));
  $('quick').onclick = () => startWorld(nextWorld() || createWorldRecord('My world', 'isles', 'creative'));
  $('openfile').onclick = () =>
    openWorldFile((text, isAdded) => {
      if (isAdded) {
        showTab('play');
      }
      menuNote(text);
    });
  $('nick').value = store.nick || 'Player ' + Math.floor(rnd(10, 99));
  $('nick').oninput = () => {
    store.nick = $('nick').value.trim().slice(0, 16);
    announceWaiting(!$('t-join').hidden && !NET.client);
  };
  $('nick').onchange = () => {
    store.nick = $('nick').value.trim().slice(0, 16);
    persist();
  };
}
