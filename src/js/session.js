/*
 * Entering, saving and leaving a world.
 *
 * What: the life cycle of one play session.
 * How: playWorld(record) loads a saved world (or a brand new one) and calls beginPlaying(), which
 *   resets the game and player state from the record, clears the menu's creatures and shows the HUD.
 *   saveWorld() copies the live state back into the record and persists the store; it runs every 15
 *   seconds, when the tab is hidden and when the page closes. quitToMenu() saves, disconnects from
 *   friends and rebuilds the menu backdrop.
 *   travelTo() moves everybody to another dimension. Each dimension keeps its own edits, chests, creatures
 *   and position: home's are fields of the record itself, the others are in record.dims[key].
 *   Private dimensions (world/pockets.js) are loaded along with every dimension, and have a place of their own in the
 *   record. Whoever is in one when the world is saved starts next time where they came from.
 * Exports: beginPlaying, playWorld, arrive, travelTo, reloadCastles, resizeSchool,
 *   saveWorld, quitToMenu, startAutosave.
 * Careful: the saved record's field names and value shapes are the save format (see core/storage.js):
 *   edits as [[voxelIndex, blockId]], mobs as [[key, x, y, z, size, wild, trap, owner, born]], moss as in world/moss.js, drops as in entities/dropped-items.js, pos as [x, y, z]. Old saves may
 *   lack any field, so every read has a default. A client saves only its own powers and marked spots, under the world's id
 *   in store.visits, because the world belongs to the host. At most MAX_SAVED_CREATURES are saved, and all
 *   guardians.
 *   Guardians travel along with everybody (entities/guardians.js).
 *   beginPlaying() is also used when joining a friend, with a minimal { name, mode } record.
 */
import { $ } from './core/utils.js';
import { PRIVATE, RANK } from './core/constants.js';
import { store, persist } from './core/storage.js';
import { G, P, W, E, S, NET, pocketAt } from './core/state.js';
import { WEAPONS } from './data/weapons.js';
import { STARTER_ITEMS } from './data/recipes.js';
import { DIMENSIONS } from './data/dimensions.js';
import { loadWorld } from './world/loader.js';
import { spawnCreature, clearCreatures } from './entities/creatures.js';
import { clearLooks } from './entities/power-looks.js';
import { clearCrownfalls } from './entities/crownfall.js';
import { clearStormLooks } from './entities/storm-look.js';
import { clearBalls } from './entities/flying-balls.js';
import { clearRockets } from './entities/rockets.js';
import { clearShots } from './entities/projectiles.js';
import { stopSpawning } from './entities/spawn-queue.js';
import { spawnWildCreature, spawnResidents, spawnMenuCreatures } from './entities/population.js';
import { goToSpawn, unstickPlayer } from './player/status.js';
import { clearDropped, packDropped } from './entities/dropped-items.js';
import { clearItems } from './entities/lying-items.js';
import { isGoneItem, wearSuit } from './player/inventory.js';
import { inventoryToSave } from './player/ice-steal.js';
import { cleanPowers, dropForbiddenPowers } from './player/abilities.js';
import { startClaims } from './player/claims.js';
import { withoutTempBlocks } from './world/temp-blocks.js';
import { editsWithoutRealms } from './world/frost-realm.js';
import { forgetImmunity } from './world/immunity.js';
import { chooseSchool, growSchool, shrinkSchool } from './world/school-version.js';
import { SCHOOL_VERSION } from './world/sites.js';
import { isPocketCell, packPockets, pocketCreatures, splitPockets, withPockets } from './world/pockets.js';
import { packMoss, unpackMoss } from './world/moss.js';
import { packLocks, unpackLocks } from './world/chests.js';
import { splitChests } from './core/world-parts.js';
import { takeAlong, arriveWith } from './entities/guardians.js';
import { forgetServants } from './entities/servants.js';
import { clearPlants } from './player/plants.js';
import { clearAlchemy } from './player/alchemy.js';
import { forgetBroken } from './world/broken.js';
import { clearSprouts } from './entities/garden-plants.js';
import { forgetSelection } from './player/selecting.js';
import { forgetSnow } from './player/snow-building.js';
import { stopCasting } from './player/casting.js';
import { clearContracts } from './player/contracts.js';
import { clearGearMoves } from './player/gear-moves.js';
import { cleanMarks } from './player/singularity.js';
import { cleanWins, stopDuel } from './player/duel.js';
import { clearStorm } from './player/storm.js';
import { clearTornadoes } from './world/tornadoes.js';
import { clearDanger } from './player/eye.js';
import { stopChallenge } from './player/challenges.js';
import { lockPointer } from './player/input.js';
import { friendsAreHere, otherPlayers } from './net/link.js';
import { leaveWorld, welcomeGuests } from './net/connection.js';
import { endRun } from './net/away.js';
import { isLoggedIn } from './net/account.js';
import { noteChange } from './net/own-worlds.js';
import { loadDrops } from './net/chest-messages.js';
import { sendWorldTo } from './net/messages.js';
import { say } from './ui/log.js';
import { drawHud } from './ui/hud.js';
import { drawPowerHud } from './ui/power-hud.js';
import { offerStart } from './ui/start-picker.js';
import { closeModal } from './ui/modal.js';
import { showTab, MENU_SEED } from './ui/menu.js';
import { clearBossMoves } from './entities/boss-moves.js';

const AUTOSAVE_MS = 15000;
const STARTING_WILD_CREATURES = 14;
const MAX_SAVED_CREATURES = 3000;
const MAX_VISITS = 30;

/** The part of a world record that belongs to one dimension. */
function placeOf(world, dimension) {
  if (dimension === 'home') {
    return world;
  }
  world.dims = world.dims || {};
  world.dims[dimension] = world.dims[dimension] || {};
  return world.dims[dimension];
}

function useChests(place, pockets) {
  place.kept = place.kept || {};
  G.chests = { ...withPockets(place, pockets).chests };
  // The same object goes on, because things on their way to a friend may still be put back into it. So it also holds
  // what is in the private dimensions, and that may be out of date.
  Object.keys(place.kept)
    .filter(isPocketCell)
    .forEach((index) => delete place.kept[index]);
  G.kept = Object.assign(place.kept, pockets?.kept);
}

/** Clear everything that belongs to the place being left. */
function leavePlace() {
  clearCreatures();
  clearShots();
  clearRockets();
  clearBalls();
  P.fists = null;
  stopSpawning();
  stopChallenge();
  stopDuel();
  stopCasting();
  clearLooks();
  clearBossMoves();
  clearCrownfalls();
  clearStorm();
  clearTornadoes();
  clearStormLooks();
  clearAlchemy();
  forgetBroken();
  P.gold = null;
  forgetSnow();
  forgetSelection();
  clearItems();
  clearDropped();
  P.caught = 0;
  P.freed = 0;
  P.back = null;
  P.sheltered = 0;
  P.moss = null;
  P.rot = 0;
  P.fx.core = 0;
  clearPlants();
  clearGearMoves();
  clearSprouts();
  S.target = null;
  clearDanger();
  G.undo = [];
}

/** Reset game and player state from a world record and switch from the menu to the game. */
export function beginPlaying(world) {
  // In a friend's world this browser remembers only the player's own powers.
  const own = world.visit ? store.visits?.[world.visit] || {} : world;
  G.world = world;
  G.on = true;
  forgetImmunity();
  G.undo = [];
  G.time = world.time ?? 0.3;
  G.rain = 0;
  G.g = 1;
  G.mode = world.mode;
  useChests(placeOf(world, W.dimension), world.dims?.[PRIVATE]);
  if (!NET.client) {
    startClaims();
  }
  clearContracts();
  G.roles = {};
  G.allow = {};
  Object.assign(P, {
    hp: 20,
    armor: world.armor || null,
    fly: world.mode === 'spectator',
    canFly: false,
    fast: 1,
    jump: 1,
    inv: Object.fromEntries(Object.entries(world.inv || {}).filter(([key]) => !isGoneItem(key))),
    taken: {},
    bar:
      world.bar?.map((key) => (isGoneItem(key) ? null : key)) ||
      (world.mode === 'creative' ? [...STARTER_ITEMS] : []),
    sel: 0,
    fx: {},
    form: null,
    domainBody: '',
    passes: null,
    falls: false,
    blend: '',
    sunk: null,
    worn: null,
    wearer: null,
    storm: null,
    turned: null,
    still: 0,
    rush: [],
    powers: cleanPowers(own.powers),
    active: own.active || 0,
    played: +own.played || 0,
    wins: cleanWins(own.wins),
    start: own.start || null,
    effects: {},
    vial: null,
    marks: cleanMarks(own.marks),
  });
  S.third = false;
  forgetServants();
  leavePlace();
  const position = placeOf(world, W.dimension).pos;
  if (position) {
    P.p.fromArray(position);
    P.v.set(0, 0, 0);
    if (world.mode !== 'spectator') {
      unstickPlayer();
    }
  } else {
    goToSpawn();
  }
  wearSuit(P.armor);
  $('menu').hidden = true;
  $('hud').hidden = false;
  S.handKey = '';
  drawHud();
  drawPowerHud();
  if (dropForbiddenPowers()) {
    say('Gloomroot is only for the headmaster now, who can share it with one friend.');
  }
  if (own.start || position || !W.sites.length || W.dimension !== 'home') {
    lockPointer();
  } else {
    offerStart();
  }
}

function loadPlace(world, dimension) {
  const place = placeOf(world, dimension);
  const pockets = world.dims?.[PRIVATE];
  const saved = withPockets(place, pockets);
  loadWorld(world.seed, world.terrain, saved.edits, world.custom, {
    size: world.size,
    grown: true,
    dimension,
    // A friend who plays it while the owner is away needs the owner's land, not their own setting.
    castles: world.away ? world.castles !== false : G.set.castles,
    school: world.school,
    pockets: pockets?.pockets,
  });
  unpackMoss(saved.moss);
  unpackLocks(saved.locks);
  return place;
}

/** Everything that isn't a block: the creatures, and what was dropped. */
function populate(place) {
  const pockets = G.world.dims?.[PRIVATE];
  loadDrops(withPockets(place, pockets).drops);
  for (const row of withPockets(place, pockets).mobs || pocketCreatures(pockets)) {
    const [key, x, y, z, size, wild, trap, owner, born, gold] = row;
    const home = key === 'pinkcat' ? new THREE.Vector3(x, y, z) : null;
    spawnCreature(key, x, y, z, { s: size, wild, home, trap, owner, born, gold });
  }
  if (!place.mobs) {
    for (let i = 0; i < STARTING_WILD_CREATURES; i++) {
      spawnWildCreature(false, true);
    }
    spawnResidents();
  }
}

/** Start playing one of the player's own saved worlds, or a friend's who is away (net/away.js). */
export function playWorld(world) {
  G.owner = !world.away;
  G.role = Object.hasOwn(RANK, world.role ?? '') ? world.role : 'headmaster';
  if (!world.ranked) {
    // Creators used to start as operator and had to ask for headmaster.
    G.role = G.role === 'operator' ? 'headmaster' : G.role;
    world.ranked = 1;
  }
  for (const key in WEAPONS) {
    if (WEAPONS[key].custom) {
      delete WEAPONS[key];
    }
  }
  for (const key in world.weapons || {}) {
    WEAPONS[key] = world.weapons[key];
  }
  splitChests(world);
  const schoolNews = world.away ? '' : chooseSchool(world);
  const dimension = DIMENSIONS[world.where] ? world.where : 'home';
  const place = loadPlace(world, dimension);
  const isNew = !place.pos;
  beginPlaying(world);
  populate(place);
  if (schoolNews) {
    say(schoolNews);
  }
  if (isNew && !W.sites.length) {
    say('Press / or Enter to type a command, E for items, M for the menu.');
  }
  welcomeGuests(world);
}

/** Stand at the start of the place that was just loaded, keeping everything the player carries. */
export function arrive() {
  leavePlace();
  P.v.set(0, 0, 0);
  goToSpawn();
  drawHud();
  say(`Welcome to ${W.dimension === 'home' ? 'your world' : DIMENSIONS[W.dimension].n}.`);
}

/** Host or single player: take everybody to another dimension. Returns the message to show. */
export function travelTo(dimension) {
  const { n } = DIMENSIONS[dimension];
  if (W.dimension === dimension) {
    return `You are already in ${n}.`;
  }
  const guardians = takeAlong();
  saveWorld();
  const place = loadPlace(G.world, dimension);
  G.world.where = dimension;
  useChests(place, G.world.dims?.[PRIVATE]);
  arrive();
  populate(place);
  arriveWith(guardians, P.p);
  otherPlayers().forEach((player) => sendWorldTo(player.id));
  return DIMENSIONS[dimension].note || '';
}

/** The castle setting changed: build the world again with or without castles. */
export function reloadCastles() {
  if (!G.on || friendsAreHere() || W.dimension !== 'home' || !W.sites.length) {
    return;
  }
  reloadHome();
}

/** "make the powerschool bigger" and "smaller". Returns the message to show. */
export function resizeSchool(bigger) {
  if (W.dimension !== 'home' || !W.sites.length) {
    return 'There is no PowerSchool here.';
  }
  const version = G.world.school || 1;
  if (version === (bigger ? SCHOOL_VERSION : 1)) {
    return bigger ? 'The PowerSchool is big already.' : 'The PowerSchool is small already.';
  }
  if (friendsAreHere()) {
    return 'Friends are here. Wait until they have left, because the land is built again.';
  }
  reloadHome(bigger ? growSchool : shrinkSchool);
  return bigger
    ? 'The PowerSchool is big now, with a teacher for every class. Everything you placed is still there. To go back, say: make the powerschool smaller'
    : 'The PowerSchool is small again, just as it was.';
}

/** Build the land again and put everything back. `change` may alter the saved record first. */
function reloadHome(change) {
  saveWorld();
  change?.(G.world);
  const place = loadPlace(G.world, 'home');
  if (change) {
    useChests(place, G.world.dims?.[PRIVATE]);
    P.p.fromArray(place.pos);
  }
  leavePlace();
  place.mobs = place.mobs.filter(([key]) => key !== 'pinkcat');
  populate(place);
  if (W.castles) {
    spawnResidents();
  }
  unstickPlayer();
}

function saveVisit(world) {
  if (!world.visit) {
    return;
  }
  const entry = {
    powers: P.powers,
    active: P.active,
    played: P.played,
    wins: P.wins,
    start: P.start,
    marks: P.marks,
  };
  const others = Object.entries(store.visits || {}).filter(([id]) => id !== world.visit);
  store.visits = Object.fromEntries([...others, [world.visit, entry]].slice(-MAX_VISITS));
  persist();
}

export function saveWorld() {
  const world = G.world;
  if (!G.on || !world) {
    return;
  }
  if (NET.client) {
    saveVisit(world);
    return;
  }
  if (world.away) {
    // Goes on below, because the online copy is made from the record. The record is not in the store.
    saveVisit(world);
  } else {
    noteChange(world);
  }
  Object.assign(world, {
    mode: G.mode,
    role: G.role,
    time: G.time,
    custom: W.customs,
    weapons: Object.fromEntries(Object.entries(WEAPONS).filter(([, weapon]) => weapon.custom)),
    inv: inventoryToSave(),
    // A living weapon is no thing of theirs.
    bar:
      P.worn && !P.worn.suit && !P.worn.had ? P.bar.map((key) => (key === P.worn.key ? null : key)) : P.bar,
    armor: P.armor,
    powers: P.powers,
    active: P.active,
    played: Math.round(P.played),
    wins: P.wins,
    start: P.start,
    marks: P.marks,
    where: W.dimension,
  });
  const place = placeOf(world, W.dimension);
  const { land, pockets } = splitPockets({
    edits: editsWithoutRealms(withoutTempBlocks()),
    chests: G.chests,
    kept: G.kept,
    locks: packLocks(),
    moss: packMoss(),
    drops: packDropped(),
    mobs: [
      ...E.mobs.filter((creature) => !creature.life && !creature.owner).slice(0, MAX_SAVED_CREATURES),
      // Those of a Gloom Domain go with it, and the domain isn't saved. Shadow hands don't stay either. Players in a moss body are free next time.
      ...E.mobs.filter((creature) => creature.owner && !creature.life && !creature.domain && !creature.soul),
    ].map((creature) => [
      creature.was || creature.k,
      +creature.p.x.toFixed(1),
      +creature.p.y.toFixed(1),
      +creature.p.z.toFixed(1),
      creature.s,
      creature.wild,
      ...(creature.trap || creature.owner || creature.gold
        ? [creature.trap, creature.owner, creature.born]
        : []),
      ...(creature.gold ? [creature.gold] : []),
    ]),
  });
  const position = pocketAt(P.p) ? P.back?.p : P.p;
  Object.assign(place, land, {
    kept: G.kept,
    pos: position?.toArray().map((value) => +value.toFixed(2)) ?? place.pos,
  });
  if (W.pockets.some(Boolean)) {
    Object.assign(placeOf(world, PRIVATE), pockets, { pockets: packPockets() });
  }
  if (!persist() && !G.warned) {
    G.warned = 1;
    say(
      isLoggedIn()
        ? 'This browser has no room for this world, so it is only saved in your account. Stay online while you play.'
        : 'This browser couldn\u2019t save your world. It will be gone when you close the page.',
    );
  }
}

export function quitToMenu() {
  saveWorld();
  endRun();
  leaveWorld();
  G.on = false;
  G.owner = true;
  G.role = 'headmaster';
  closeModal();
  document.exitPointerLock?.();
  leavePlace();
  $('hud').hidden = true;
  $('menu').hidden = false;
  loadWorld(MENU_SEED, 'isles');
  spawnMenuCreatures();
  showTab('play');
}

export function startAutosave() {
  setInterval(saveWorld, AUTOSAVE_MS);
  document.addEventListener('visibilitychange', () => document.hidden && saveWorld());
  addEventListener('pagehide', saveWorld);
}
