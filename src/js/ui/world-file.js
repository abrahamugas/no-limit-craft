/*
 * Worlds as files.
 *
 * What: "Save to file" puts one world with everything in it into a file; "Open a world file" adds it to the
 *   worlds in this browser. That is a backup, and the way to another computer or web address.
 * How: the file is JSON: { game: FILE_MARK, version, player, world }. `world` is the whole saved record
 *   (core/storage.js) without what ties it to an online copy (NOT_IN_FILE). `player` is the number of the browser
 *   that saved it (core/identity.js). Moss, golems and power claims carry that number, so opening the file
 *   writes this browser's number in its place, and the owner stays the owner of their things.
 *   The Claude page can only save through its `downloads` service.
 * Exports: saveToFile, openWorldFile, changeOwner, untie.
 * Careful: a file may come from anybody. readWorld() refuses what is not a world and gives it a new id, so that
 *   it never replaces one that is here. Fields that are added to the world record are in the file by themselves;
 *   if they hold player numbers, add them to changeOwner().
 */
import { el } from '../core/utils.js';
import { MODES } from '../core/constants.js';
import { playerId } from '../core/identity.js';
import { isOwnAddress, useService } from '../core/service.js';
import { store, persist } from '../core/storage.js';
import { TERRAINS } from '../data/terrains.js';
import { isLoggedIn } from '../net/account.js';

const FILE_MARK = 'no-limit-craft world';
const VERSION = 1;
const MAX_FILE = 120e6;
const NOT_IN_FILE = ['guests', 'online', 'access', 'blocked', 'away', 'visit'];

/** Save a world. Returns the message to show. */
export async function saveToFile(world) {
  const kept = Object.fromEntries(Object.entries(world).filter(([key]) => !NOT_IN_FILE.includes(key)));
  const text = JSON.stringify({ game: FILE_MARK, version: VERSION, player: playerId(), world: kept });
  const safeName = world.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'world';
  const filename = `${safeName} - No Limit Craft.json`;
  if (!isOwnAddress() && window.claude?.use) {
    const downloads = await useService('downloads');
    if (!downloads) {
      return 'Files can\u2019t be saved from this view. Open the game page in a browser, signed in.';
    }
    try {
      await downloads.save({ filename, data: text });
      return 'Saved. Keep the file somewhere safe.';
    } catch (error) {
      return error.code === 'declined' ? '' : 'The file couldn\u2019t be saved here. Try it in a browser.';
    }
  }
  const link = el('a', {
    href: URL.createObjectURL(new Blob([text], { type: 'application/json' })),
    download: filename,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return 'Saved. The file is with your downloads.';
}

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/** Make a world one that was never online or shared. */
export function untie(world) {
  NOT_IN_FILE.forEach((key) => delete world[key]);
}

/** Everything that belonged to player `from` belongs to player `to`. */
export function changeOwner(world, from, to) {
  const swap = (id) => (id === from ? to : id);
  for (const claim of Object.values(world.claims || {})) {
    claim.u = swap(claim.u);
  }
  if (world.revoked?.[from]) {
    world.revoked[to] = world.revoked[from];
    delete world.revoked[from];
  }
  if (Array.isArray(world.gloom)) {
    world.gloom = world.gloom.map(swap);
  }
  for (const place of [world, ...Object.values(world.dims || {})]) {
    if (Array.isArray(place.moss?.o)) {
      place.moss.o = place.moss.o.map(swap);
    }
    for (const pocket of Array.isArray(place.pockets) ? place.pockets : []) {
      pocket[1] = swap(pocket[1]);
    }
    for (const lock of Object.values(place.locks || {})) {
      lock[0] = swap(lock[0]);
    }
    for (const players of Object.values(place.kept || {})) {
      if (players[from] && from !== to) {
        players[to] = [...(players[to] || []), ...players[from]];
        delete players[from];
      }
    }
    for (const creature of Array.isArray(place.mobs) ? place.mobs : []) {
      if (creature[7]) {
        creature[7] = swap(creature[7]);
      }
    }
  }
}

/** The world in the text of a file, ready for store.worlds. Throws when it is none. */
function readWorld(text) {
  const { game, version, player, world } = JSON.parse(text);
  const isWorld =
    game === FILE_MARK &&
    isObject(world) &&
    Object.hasOwn(TERRAINS, world.terrain) &&
    MODES.includes(world.mode) &&
    Number.isFinite(world.seed) &&
    ['dims', 'chests', 'kept', 'locks', 'claims', 'revoked', 'weapons'].every((key) =>
      isObject(world[key] ?? {}),
    ) &&
    Object.values(world.dims || {}).every(isObject) &&
    ['edits', 'mobs', 'custom'].every((key) => Array.isArray(world[key] ?? []));
  if (!isWorld) {
    throw new Error('not a world');
  }
  if (version > VERSION) {
    throw new Error('newer');
  }
  untie(world);
  world.id = Math.max(Date.now(), ...store.worlds.map((other) => (+other.id || 0) + 1));
  world.name = String(world.name ?? '').slice(0, 24) || 'My world';
  changeOwner(world, player, playerId());
  return world;
}

/** Let the player pick a file and add its world. onDone(message, isAdded) runs afterwards. */
export function openWorldFile(onDone) {
  const input = el('input', {
    type: 'file',
    accept: '.json,application/json',
    async onchange() {
      const [file] = input.files;
      if (!file) {
        return;
      }
      if (file.size > MAX_FILE) {
        onDone('This file is too big to be a world.');
        return;
      }
      let world;
      try {
        world = readWorld(await file.text());
      } catch (error) {
        onDone(
          error.message === 'newer'
            ? 'This file comes from a newer version of the game. Reload the page and try again.'
            : 'This is not a world file from No Limit Craft.',
        );
        return;
      }
      store.worlds.unshift(world);
      // Somebody who is logged in gets it saved in the account, even when the browser is full.
      if (persist() || isLoggedIn()) {
        onDone(`${world.name} is here now.`, true);
      } else {
        store.worlds.shift();
        persist();
        onDone(
          'This browser has no room for this world. Save another one to a file, delete it, and try again.',
        );
      }
    },
  });
  input.click();
}
