/*
 * Who lives in the world.
 *
 * What: scatters wild creatures around the player, keeps big worlds populated while exploring, moves the
 *   pink cats into the castles, and stages the creatures on the start menu.
 * How: spawnWildCreature() picks a random spot on dry land near the player and a random creature of the
 *   requested temper. keepPopulated() runs every few seconds: it adds a wild creature when few are
 *   around and removes wild ones that everybody has left far behind. spawnResidents() gives each
 *   castle its cats when a world is first created. Castles in the land around the middle get theirs when
 *   somebody comes near, and lose them again like other wild creatures (settleFarCastles).
 * Exports: spawnWildCreature, keepPopulated, spawnResidents, spawnMenuCreatures.
 * Careful: some creatures never spawn wild (NEVER_WILD), and Drakelets never spawn as night monsters.
 *   A failed attempt (water, or no ground) spawns nothing; callers simply try again later. Creatures
 *   that a player spawned are not `wild` and are never removed.
 */
import { SMALL_WORLD, WORLD_X } from '../core/constants.js';
import { rnd, pick } from '../core/utils.js';
import { P, W, E, pocketAt } from '../core/state.js';
import { BLOCKS } from '../data/blocks.js';
import { CREATURES } from '../data/creatures.js';
import { getBlock, groundY, inMiddle, onLand } from '../world/voxels.js';
import { schoolSite, siteEdge } from '../world/sites.js';
import { spawnCreature, removeCreatures } from './creatures.js';

/** Nor do those of the private dimensions, which come from entities/natives.js. */
const NEVER_WILD = [
  'tickler',
  'golem',
  'robot',
  'pinkcat',
  'dummy',
  'cairnroot',
  'mossbody',
  'shadowhand',
  'snapling',
];
const WILD_NEARBY = 14;
const NEARBY = 70;
const FORGOTTEN = 130;
const CATS_PER_CASTLE = 9;
const CASTLE_NEAR = 100;

/** hostile: pick a night monster instead of a peaceful or neutral animal. anywhere: use a wider ring. */
export function spawnWildCreature(hostile, anywhere) {
  if (pocketAt(P.p)) {
    // The private dimensions have their own creatures (entities/natives.js).
    return;
  }
  const angle = rnd(0, 7);
  const distance = anywhere ? rnd(8, 40) : rnd(14, 26);
  const [x, z] = onLand(P.p.x + Math.cos(angle) * distance, P.p.z + Math.sin(angle) * distance, 3);
  const school = schoolSite();
  const y = groundY(x, z);
  if (
    (school && siteEdge(school, x, z) < 1) ||
    y < 1 ||
    // Somebody deep down or high up would never meet it.
    Math.abs(y - P.p.y) > NEARBY ||
    BLOCKS[getBlock(Math.floor(x), y - 1, Math.floor(z))]?.liquid
  ) {
    return;
  }
  const candidates = Object.keys(CREATURES).filter((key) => {
    if (NEVER_WILD.includes(key) || CREATURES[key].native) {
      return false;
    }
    const temper = CREATURES[key].hos;
    return hostile ? temper && temper !== 3 && key !== 'dragon' : !temper || temper === 3;
  });
  spawnCreature(pick(candidates), x, y + 0.1, z, { wild: 1 });
}

/** Big worlds only: creatures appear where you go and vanish where nobody is. */
export function keepPopulated(players) {
  // The oldest worlds have a small middle that was always quiet.
  if (WORLD_X <= SMALL_WORLD[0] && players.every(({ p }) => inMiddle(p.x, p.z))) {
    return;
  }
  const lost = E.mobs.filter(
    (creature) => creature.wild && players.every((player) => player.p.distanceTo(creature.p) > FORGOTTEN),
  );
  if (lost.length) {
    removeCreatures(lost);
  }
  settleFarCastles(players);
  const near = E.mobs.filter((creature) => creature.p.distanceTo(P.p) < NEARBY).length;
  if (near < WILD_NEARBY) {
    spawnWildCreature(false, true);
  }
}

function spawnCats(site, more) {
  for (let i = 0; i < CATS_PER_CASTLE; i++) {
    const angle = (i / CATS_PER_CASTLE) * Math.PI * 2;
    const x = site.x + Math.cos(angle) * 8;
    const z = site.z + Math.sin(angle) * 8;
    const home = new THREE.Vector3(x, site.y + 1, z);
    spawnCreature('pinkcat', x, site.y + 1.1, z, { home, ...more });
  }
}

/** site.lived says that its cats have been there since somebody came. They don't come back while you stay. */
function settleFarCastles(players) {
  if (!W.castles) {
    return;
  }
  for (const site of W.farSites.values()) {
    if (site.type !== 'castle') {
      continue;
    }
    const away = Math.min(...players.map(({ p }) => Math.hypot(p.x - site.x, p.y - site.y, p.z - site.z)));
    if (away > FORGOTTEN + site.r) {
      site.lived = false;
    } else if (away < CASTLE_NEAR && !site.lived) {
      site.lived = true;
      // After loading a save they may be there already.
      const isHere = ({ k, p }) => k === 'pinkcat' && Math.hypot(p.x - site.x, p.z - site.z) < site.r;
      if (!E.mobs.some(isHere)) {
        spawnCats(site, { wild: 1 });
      }
    }
  }
}

/** Pink cats for every castle, unless castles are switched off. */
export function spawnResidents() {
  for (const site of W.sites) {
    if (site.type === 'castle' && W.castles) {
      spawnCats(site);
    }
  }
}

const MENU_CAST = [
  ['zombie', 50, 52],
  ['cow', 46, 54],
  ['dragon', 44, 46],
  ['slime', 54, 46],
  ['tickler', 48, 48],
  ['fox', 42, 50],
];

export function spawnMenuCreatures() {
  for (const [key, x, z] of MENU_CAST) {
    spawnCreature(key, x, Math.max(1, groundY(x, z)) + 1, z);
  }
}
