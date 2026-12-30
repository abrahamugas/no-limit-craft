/*
 * Shared game state.
 *
 * What: the mutable objects that more than one module reads or changes.
 * How: ES module imports cannot be reassigned by the importer, so every value that changes lives as a
 *   field on one of these objects. Import the object and read or write its fields.
 *     G    the running game: settings, mode, rank, time of day, weather, undo stack, chests.
 *     P    the local player: position p, velocity v, view angles, health, suit, inventory, hotbar,
 *          and fx, a set of countdown timers in seconds (safe, red, pw, freeze, ...).
 *     W    the block world: voxels, edits since generation, seed, terrain, invented blocks.
 *     E    entities: creatures (mobs), the next creature id, projectiles (shots), teachers and your duel.
 *     S    view state: graphics mode, third person toggle, hand swing, the player's own body model.
 *     NET  the multiplayer link: who we are, host or client, the room, other players.
 *   The small query functions below answer questions that only need this state.
 *   pocketAt() gives the private dimension that a place is in (world/pockets.js).
 * Exports: DEFAULT_SETTINGS, G, P, W, E, S, NET, saveSettings, isNight, pocketAt, gravityScale, playerIsTarget.
 * Careful: this module must not import anything that imports it back at load time; it sits at the bottom
 *   of the import graph. Short field names (p, v, hp, ...) are shared with creatures and other players
 *   so that physics and "nearest" helpers work on all of them.
 */
import { WORLD_X, WORLD_Y, WORLD_Z, POCKET_X, POCKET_Z, POCKET_SIDE, POCKET_STEP } from './constants.js';
import { store, persist } from './storage.js';

export const DEFAULT_SETTINGS = {
  tickRoam: false, // the Tickler walks around and pranks creatures
  tickSafe: true, // the Tickler cannot be hurt
  mobsBite: true, // hostile creatures attack players
  nightMobs: true, // hostile creatures appear at night outside creative mode
  sound: true,
  sens: 1, // mouse look speed
  story: false, // realistic graphics instead of pixel graphics
  castles: true, // pink castles exist
  mine: [1, 1], // what the Sparkstone pickaxe mines at once, [wide, high], see player/mining-size.js
  contracts: 'ask', // teleport contracts, see CONTRACT_RULES in player/contracts.js
  renderScale: 1, // share of full resolution to draw, 0.2 to 1
};

export const G = {
  set: { ...DEFAULT_SETTINGS, ...store.set },
  mode: 'creative',
  role: 'headmaster',
  owner: true, // true for the person who created (or hosts) the world
  time: 0.3, // 0 to 1 around the clock; night is roughly 0.6 to 0.97
  rain: 0,
  g: 1, // gravity multiplier set by commands
  undo: [], // stack of [[voxelIndex, previousBlock], ...] lists
  roles: {}, // peer id -> rank name
  allow: {}, // peer id (or "owner") -> may a member use commands
  chests: {}, // voxelIndex -> [[itemKey, amount], ...], what everybody shares
  kept: {}, // voxelIndex -> { player number: [[itemKey, amount], ...] }, what only they see, see world/chests.js
  world: null, // the saved-world record being played
  on: false, // false while the start menu is showing
};

export const P = {
  p: new THREE.Vector3(48, 30, 48),
  v: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  hp: 20,
  armor: null,
  fly: false,
  canFly: false,
  fast: 1,
  jump: 1,
  big: 1,
  cool: 0, // seconds until the next hit is allowed
  inv: {}, // itemKey -> amount
  taken: {}, // stolen from you and not yet with the thief, see player/ice-steal.js
  bar: [], // nine hotbar slots of itemKeys
  sel: 0, // selected hotbar slot
  fx: {},
  powers: [], // owned powers, see player/abilities.js
  active: 0, // position of the power that Z, X and C use
  played: 0, // seconds played in this world
  wins: {}, // battles won against teachers, by class key, see player/duel.js
  form: null, // the shape taken with Mimic, see player/form.js
  domainBody: '', // the kind of your domain while you look like it, see player/domain-body.js
  passes: null, // which blocks don't stop you then, see player/domain-powers.js
  blend: '', // the block you look like while you keep still, see the same file
  sunk: null, // while you are in the ground, see the same file
  still: 0, // seconds without moving, counted while in another shape
  worn: null, // the living suit on you, see player/living-suit.js
  wearer: null, // whom you are on while you are a suit, see the same file
  rush: [], // seconds left of each boost for freezing somebody, see player/frost-rush.js
  fists: null, // { slot, sel } while a rocket is loaded, see player/rocket-fists.js
  moss: null, // the moss cage that holds you, and the two after it: player/corruption.js
  rot: 0, // seconds the moss has worked on you
  turned: null, // { id of your moss body, name of your master } while you are somebody's servant
  caught: 0, // id of the Frost Realm of somebody else that holds you, see player/snowcrown.js
  freed: 0, // id of the realm that has knocked you out already
  storm: null, // what the storm power lets you ride, see player/storm.js
  start: null, // the kind of place chosen as start: castle, camp or school
  effects: {}, // seconds left of each potion and curse, see player/effects.js
  vial: null, // a potion in your hand for somebody, see player/singularity.js
  back: null, // where you came from while you are in a private dimension, see player/pockets.js
  sheltered: 0, // id of the domain whose portal you have knocked at, see the same file
  marks: [], // spots of the Marked Teleporter, see player/singularity.js
};

export const W = {
  vox: new Uint16Array(WORLD_X * WORLD_Y * WORLD_Z),
  edits: new Map(), // voxelIndex -> blockId for everything changed since generation
  seed: 1,
  terrain: 'isles',
  sites: [], // schools, castles, camps, islands, ... in this world (world/sites.js)
  farSites: new Map(), // the same outside the middle of the world, by square of land
  rooms: [], // indoor spaces that are only drawn when you are near them (world/indoors.js)
  castles: true, // pink castles are generated
  dimension: 'home', // which dimension is loaded (data/dimensions.js)
  customs: [], // invented block descriptions, in id order
  moss: new Map(), // voxelIndex -> { o owner, b block before, t trap }, see world/moss.js
  locks: new Map(), // voxelIndex -> { o owner, n name } of private chests, see world/chests.js
  realms: [], // open Frost Realms and plant domains, see world/frost-realm.js
  pockets: [], // private dimensions by number, with holes, see world/pockets.js
  tornadoes: [], // see world/tornadoes.js
  lastTrap: 0, // highest trap number in use
  special: new Set(), // voxel indices of blocks that act on a timer (pie cannons)
};

export const E = {
  mobs: [],
  nextMobId: 1,
  shots: [],
  rockets: [], // flying rockets, see entities/rockets.js
  teachers: [], // one per class at the PowerSchool, see entities/teachers.js
  duel: null, // the battle with a teacher that is going on, see player/duel.js
};

export const S = {
  gfx: 0, // 0 pixel graphics, 1 storybook graphics
  third: false, // third person camera
  swing: 0, // hand swing animation, 1 down to 0
  handKey: '', // what the held-item model was last built for
  me: null, // the player's own body model (third person)
  clock: 0, // seconds of animation time
  target: null, // what the energy eye points at, see findTarget in player/eye.js
  danger: null, // what the eye warns about: { n, p }
  sight: false, // the player sees in the dark, see player/effects.js
};

export const NET = {
  me: 'me', // our peer id
  client: false, // true when playing in someone else's world
  hosting: false,
  code: '', // host: the name of our room without its "ww-"
  openToAll: false, // host: everybody on the page may come in, not only invited players
  out: new Set(), // peer ids that the owner removed (net/removing.js)
  called: [], // host: players invited just now, [[peer id, stamp]] (net/invites.js)
  room: null,
  lobby: null,
  queue: [], // outgoing messages, sent one at a time by net/sync.js
  hostId: null,
  joined: null, // client: what the host shows in the lobby (net/connection.js)
  others: new Map(), // peer id -> { id, name, a, g, p, to, yaw, w, mode, look, body, still, powers,
  //   on whose suit they are, steer what its keys say, wears the peer id of the suit on them, durability [hits left, seconds free],
  //   crown level of an active Snowcrown, rockets level of active Rocket Fists, fists loaded kind or -1,
  //   frost seconds left of being frozen from inside, storm level of an active storm power,
  //   riding see STORM_STATES in player/storm.js, plants level of an active plant power,
  //   ivy that freeze is poison, herbs is being healed, singular level of Singularity, effects under which they are,
  //   voice { turn, mic } while they talk or null }
  unsubscribe: [],
  claims: {}, // client: who has which power, from the host (player/claims.js)
  demons: [], // client: who is a Demon, from the host (player/demon.js)
  waiting: false, // client is waiting for the host's first "init" message
  retryTimer: undefined,
  seenMobIds: null,
};

export function saveSettings() {
  store.set = G.set;
  persist();
}

export const isNight = () => G.time > 0.6 && G.time < 0.97;

/** The private dimension around a place { x, z }, or null. */
export function pocketAt({ x, z }) {
  if (x < POCKET_X || z < POCKET_Z || z >= POCKET_Z + POCKET_SIDE) {
    return null;
  }
  const along = x - POCKET_X;
  const number = Math.floor(along / POCKET_STEP);
  return along - number * POCKET_STEP < POCKET_SIDE ? W.pockets[number] || null : null;
}

/** Gravity multiplier at a place: the command setting, lowered in the dream world. Private dimensions have their own. */
export function gravityScale(position = P.p) {
  const pocket = pocketAt(position);
  return pocket ? pocket.g : G.g * (W.terrain === 'dream' ? 0.45 : 1);
}

/** True when creatures may attack the local player. */
export const playerIsTarget = () =>
  G.on && (G.mode === 'survival' || G.mode === 'adventure') && P.hp > 0 && !P.turned;
