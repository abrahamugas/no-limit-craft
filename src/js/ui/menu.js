/*
 * The start menu.
 *
 * What: the five tabs shown before a world is entered: Worlds, New world, Join a friend, Invite friends,
 *   Settings.
 * How: showTab() switches tabs and redraws the one being shown. The world list comes from
 *   store.worlds (newest first). Picking a terrain on the New world tab regenerates the backdrop
 *   world behind the menu so the choice can be seen. The Join tab lists hosts found in the lobby
 *   and the worlds this player was invited to; being on it is what lets others invite you by name
 *   (net/invites.js). The Invite tab is in ui/invite-screen.js.
 * Exports: showTab, drawHosts, drawTerrainChoices, initMenu.
 * Careful: deleting a world needs two clicks ("Really delete?"). A new world record is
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
import { say } from './log.js';
import { drawInviteTab } from './invite-screen.js';
import { drawOpenWorlds } from './join-screen.js';
import { openWorldFile, saveToFile } from './world-file.js';
import { playWorld } from '../session.js';
import { buildSettings } from './settings.js';

const TABS = ['play', 'new', 'join', 'invite', 'set'];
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
function startWorld(world, text) {
  if (isShared(world)) {
    startOnlineWorld(world, text);
  } else {
    playWorld(world);
  }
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

function menuNote(text) {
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
  const details = `${TERRAINS[world.terrain]?.[0] || ''}, ${world.mode}`;
  return el(
    'div',
    { className: 'w' },
    el('button', { onclick: () => startWorld(world) }, world.name, el('small', { textContent: details })),
    el('button', {
      textContent: 'Save to file',
      'aria-label': `Save ${world.name} to a file`,
      onclick: async () => menuNote(await saveToFile(world)),
    }),
    deleteButton,
  );
}

function drawWorlds() {
  $('worlds').replaceChildren(...store.worlds.map(worldRow));
  if (!store.worlds.length) {
    $('worlds').append(
      el('p', {
        style: 'margin:0',
        textContent: 'You have no worlds yet. Quick play makes a creative one, or choose New world.',
      }),
    );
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

export function showTab(name) {
  document
    .querySelectorAll('[data-tab]')
    .forEach((button) => button.setAttribute('aria-pressed', button.dataset.tab === name));
  for (const tab of TABS) {
    $('t-' + tab).hidden = tab !== name;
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
  if (name === 'play') {
    drawWorlds();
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
  $('quick').onclick = () =>
    startWorld(store.worlds[0] || createWorldRecord('My world', 'isles', 'creative'));
  $('openfile').onclick = () =>
    openWorldFile((text) => {
      drawWorlds();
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
