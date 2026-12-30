/*
 * Frost Realms, the C move of the Snowcrown power, and two H moves: the plant power's domain and Gloomroot's.
 *
 * What: for ten minutes a huge dome of cold stands around a spot, with a castle of ice inside. Everybody caught in
 *   it, except its maker and their guardians, can't leave, is slower and loses health the whole time.
 * How: W.realms lists the open ones: { id, kind, uid maker, p middle, r radius, left seconds,
 *   space the private space in it or null (world/private-space.js), immune who it leaves alone (world/immunity.js) }. The host also keeps
 *   `before` (what each castle block replaced), `queue` (blocks still to grow), `heart` (its position).
 *   Every change of the list is sent to friends as "realms" { r: rows }. The host deals with creatures in
 *   stepRealms(); every player's own game deals with that player (player/snowcrown.js); entities/realm-look.js
 *   draws the dome.
 *   A few steps from the middle stands a portal, realm.door (world/portal-ring.js), to the private dimension of its
 *   maker (player/pockets.js). Friends get the doors as "s" { [id, x, y, z, 1 when you walk through it along z] }.
 *   A realm ends when its time is up, its maker presses C again, is knocked out or leaves, or when anybody
 *   uses or breaks the glowing heart in the castle. The Gloom Domain has no heart and no end: only its maker can
 *   close it, or leave the world.
 *   Its cairn heals the maker as long as it stands: `heals` is true until CAIRN_BREAKS of its stones are broken. The
 *   host watches the stones (`cairn`), and friends get the ids of realms that heal in field c of "realms".
 * Exports: REALM_KINDS, REALM_SECONDS, REALM_SLOW, realmAt, realmOf, toggleRealm, endRealm, endRealmByHeart, stepRealms, clearBlocksIn,
 *   holdsSomebody, sendRealms, applyRealmRows, editsWithoutRealms.
 * Careful: the castle only fills empty cells, but its portal also takes the place of plain ground. Every cell is put back at the end. It is never saved:
 *   saveWorld() asks editsWithoutRealms(), so a world that is closed in between comes back without it.
 */
import { WORLD_BOTTOM } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { G, W, E, NET, pocketAt } from '../core/state.js';
import { tone } from '../core/audio.js';
import {
  BLOCKS,
  REALMICE,
  DEEPICE,
  REALMHEART,
  BERRYSNOW,
  SNOWLAMP,
  GARDENHEART,
  VINEWOOD,
  GLOOMROOT,
  GLOOMGLOW,
} from '../data/blocks.js';
import { playerId } from '../core/identity.js';
import { netSend, everyone, nickname, otherPlayers } from '../net/link.js';
import { stepGardenFight } from '../entities/garden-plants.js';
import { tellPlayer } from '../entities/guardians.js';
import { sendGolemsAway, stepGloomFight } from '../entities/gloom-golems.js';
import { gardenCells } from './garden-plan.js';
import { gloomCells } from './gloom-plan.js';
import { removeCreature } from '../entities/creatures.js';
import { burst } from '../entities/particles.js';
import { rot } from '../entities/servants.js';
import { voxelIndex, inWorld, isSolid, cellOf, getBlock, middleOf, readCell } from './voxels.js';
import { clearMossIn } from './moss.js';
import { openingCells, ringCells } from './portal-ring.js';
import { putBack } from './edits.js';
import { isIn, isSheltered, readSpaceRow, spaceRowOf } from './private-space.js';
import { immuneTo, noteVisitors, readImmune, useUp } from './immunity.js';

export const REALM_SECONDS = 600;
/** Share of their normal speed that is left to those who are caught. */
export const REALM_SLOW = 0.5;
/** 50 times the ground of the first realms, which had a radius of 22: 312 blocks from side to side. */
const REALM_RADIUS = 156;
/** For a realm without an end. Not Infinity, because that can't be sent. */
const FOREVER = 1e9;
/** Nothing of the castle is farther out than this. */
const CASTLE_REACH = 24;
const WALL = 13;
/** How far the pavilion with the heart is from the middle. */
const PAVILION = 7;
/** How far the portal is from the middle, and how far up or down it looks for the ground. */
const PORTAL_AWAY = 8;
const PORTAL_CLIMB = 10;
/** Share of a creature's full health that it loses per second. */
const CREATURE_DRAIN = 0.025;
/** So many stones have to be broken before the cairn of a Gloom Domain dies. Fewer if a hill has swallowed most of it. */
const CAIRN_BREAKS = 10;
const CAIRN_LOOK = 0.25;
const GROW_STEPS = 32;
const STEP_SECONDS = 0.1;
const FLAKES = ['#ffffff', '#cfe6e0', '#e0607f'];

/**
 * The kinds of realm. `n` is its name, `made` what its maker turns into with Q (player/domain-body.js), `home` where the heart is, `drains` whether it slows and wears down
 * everybody inside. In a garden the plants fight instead (entities/garden-plants.js), and in the Gloom Domain golems
 * as well (entities/gloom-golems.js). `sealed` means that there is no way out: no heart, no end, and whoever gets
 * away by other means is pulled back.
 */
export const REALM_KINDS = {
  frost: {
    n: 'Frost Realm',
    made: 'snow and ice',
    home: 'ice castle',
    key: 'C',
    drains: true,
    warning: 'The cold wears you down.',
    cells: () => castleCells(),
    foot: DEEPICE,
    heart: REALMHEART,
    flakes: FLAKES,
  },
  garden: {
    n: 'Plant Domain',
    made: 'leaves and petals',
    home: 'garden',
    key: 'H',
    drains: false,
    warning: 'Giant plants bite whoever stands still.',
    cells: () => gardenCells(PAVILION),
    foot: VINEWOOD,
    heart: GARDENHEART,
    flakes: ['#4c7a34', '#cf6f93', '#e0ab35'],
  },
  gloom: {
    n: 'Gloom Domain',
    made: 'dark and glowing Gloomroot',
    home: 'roots',
    key: 'H',
    r: REALM_RADIUS * 2,
    seconds: FOREVER,
    sealed: true,
    drains: true,
    warning: 'The moss drains you, and golems climb out of the ground.',
    cells: () => gloomCells(PAVILION),
    foot: GLOOMROOT,
    heart: 0,
    flakes: ['#7f8f35', '#a9b53c', '#ffb84a'],
  },
};
const KIND_KEYS = Object.keys(REALM_KINDS);
const radiusOf = (kind) => REALM_KINDS[kind].r || REALM_RADIUS;
const secondsOf = (kind) => REALM_KINDS[kind].seconds || REALM_SECONDS;

let nextId = 1;
let castle = null;

/** The castle as [x, y, z, block] around the middle: a giant crown of seven curved horns. Drawn once. */
function castleCells() {
  if (castle) {
    return castle;
  }
  const cells = new Map();
  const set = (x, y, z, block) => {
    const cell = [Math.round(x), Math.round(y), Math.round(z), block];
    cells.set(cell.slice(0, 3).join(), cell);
  };
  // The wall rises and falls like the rim of a crown and has four gates.
  for (let x = -WALL - 1; x <= WALL + 1; x++) {
    for (let z = -WALL - 1; z <= WALL + 1; z++) {
      const distance = Math.hypot(x, z);
      if (Math.abs(distance - WALL) > 0.62) {
        continue;
      }
      const gate = Math.min(Math.abs(x), Math.abs(z));
      const top = 5 + Math.round(2 * Math.cos(Math.atan2(x, z) * 7));
      for (let y = 0; y <= top; y++) {
        if (gate > 1 || y > 3) {
          set(x, y, z, y === 0 || y === top ? DEEPICE : y === 4 ? BERRYSNOW : REALMICE);
        }
      }
    }
  }
  // Seven horns lean out of the wall and curl back in above the courtyard.
  for (let horn = 0; horn < 7; horn++) {
    const angle = ((horn + 0.5) / 7) * Math.PI * 2;
    for (let y = 0; y <= 19; y++) {
      const t = y / 19;
      const out = WALL + 3.2 * Math.sin(t * Math.PI * 0.8) - 5.5 * t * t * t;
      const thick = 2.1 * (1 - t) + 0.35;
      for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
          if (Math.hypot(dx, dz) <= thick) {
            const core = Math.hypot(dx, dz) < thick - 1;
            set(
              Math.sin(angle) * out + dx,
              y,
              Math.cos(angle) * out + dz,
              core || y % 6 === 5 ? DEEPICE : REALMICE,
            );
          }
        }
      }
    }
    set(Math.sin(angle) * (WALL - 2.8), 19, Math.cos(angle) * (WALL - 2.8), SNOWLAMP);
  }
  // The pavilion with the heart of the realm.
  const middle = PAVILION;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      set(dx, 0, middle + dz, DEEPICE);
      const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
      for (let y = 1; corner && y < 6; y++) {
        set(dx, y, middle + dz, REALMICE);
      }
      for (let y = 0; y < 7; y++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) <= 2 - y / 2.6) {
          set(dx, 6 + y, middle + dz, y ? REALMICE : BERRYSNOW);
        }
      }
    }
  }
  set(0, 13, middle, SNOWLAMP);
  set(0, 1, middle, DEEPICE);
  castle = [...cells.values()];
  return castle;
}

/** The realm around a position, or null. Height counts too, so you can stand far below one. */
export const realmAt = (position) => W.realms.find((realm) => realm.p.distanceTo(position) < realm.r) || null;

export const realmOf = (uid) => W.realms.find((realm) => realm.uid === uid) || null;

const rowOf = (realm) => [
  realm.id,
  realm.uid,
  ...realm.p.toArray().map((value) => +value.toFixed(1)),
  realm.r,
  Math.round(realm.left),
  KIND_KEYS.indexOf(realm.kind),
];

export const sendRealms = (to) =>
  netSend({
    k: 'realms',
    ...(to ? { to } : {}),
    r: W.realms.map(rowOf),
    b: W.realms.filter(({ space }) => space).map(spaceRowOf),
    s: W.realms.map(({ id, door }) => [id, door.x, door.y, door.z, door.axis === 'z' ? 1 : 0]),
    c: W.realms.filter(({ heals }) => heals).map(({ id }) => id),
    i: W.realms.filter(({ immune }) => immune.length).map(({ id, immune }) => [id, ...immune]),
  });

/** The portal of the realm with this id, or null. */
function readDoor(rows, realmId) {
  const row = Array.isArray(rows) && rows.find((one) => Array.isArray(one) && one[0] === realmId);
  if (!row || row.length !== 5 || !row.every(Number.isInteger)) {
    return null;
  }
  return { x: row[1], y: row[2], z: row[3], axis: row[4] ? 'z' : 'x' };
}

/**
 * Client: the host's list, that of the private spaces in them, the ids of those with a living cairn, and the list of
 * their portals, and who is immune to which.
 */
export function applyRealmRows(rows, spaces, healing, doors, immune) {
  if (!Array.isArray(rows)) {
    return;
  }
  W.realms = rows
    .slice(0, 40)
    .filter((row) => Array.isArray(row) && row.length === 8 && row.every(Number.isFinite))
    .map(([id, uid, x, y, z, r, left, number]) => {
      const kind = KIND_KEYS[number] || 'frost';
      return {
        id,
        kind,
        uid,
        p: new THREE.Vector3(x, y, z),
        r: clamp(r, 1, radiusOf(kind)),
        left: clamp(left, 0, secondsOf(kind)),
        space: readSpaceRow(spaces, id),
        immune: readImmune(immune, id),
        door: readDoor(doors, id),
        heals: Array.isArray(healing) && healing.includes(id),
      };
    });
}

/** Would a full block here end up inside somebody? */
export function holdsSomebody(x, y, z, bodies) {
  return bodies.some(
    ({ p }) =>
      x + 1 > p.x - 0.6 &&
      x < p.x + 0.6 &&
      z + 1 > p.z - 0.6 &&
      z < p.z + 0.6 &&
      y + 1 > p.y &&
      y < p.y + 2.2,
  );
}

/** Where the portal stands: at the side its maker looks at, but never where the heart is. */
function doorNear(p, yaw) {
  const [lookX, lookZ] = [Math.sin(yaw || 0), Math.cos(yaw || 0)];
  const isBehind = lookZ < 0 && -lookZ > Math.abs(lookX);
  const [dx, dz] = isBehind ? [0, -PORTAL_AWAY] : [lookX < 0 ? -PORTAL_AWAY : PORTAL_AWAY, 0];
  const [x, z] = [Math.floor(p.x) + dx, Math.floor(p.z) + dz];
  let y = p.y;
  while (isSolid(x, y, z) && y < p.y + PORTAL_CLIMB) {
    y++;
  }
  while (!isSolid(x, y - 1, z) && y > p.y - PORTAL_CLIMB) {
    y--;
  }
  return { x, y: isSolid(x, y - 1, z) ? y : p.y, z, axis: dx ? 'x' : 'z' };
}

/** The portal may replace this: not what somebody would miss, even for a while. */
function isPlain(x, y, z) {
  const block = BLOCKS[getBlock(x, y, z)];
  return !block?.act && !block?.door && !W.moss.has(voxelIndex(x, y, z));
}

function openRealm(who, kind) {
  const { n, made, cells, foot, key, sealed, heart: heartBlock } = REALM_KINDS[kind];
  if (pocketAt(who.p)) {
    return `A ${n} can\u2019t be opened in a private dimension. There you rule everything already.`;
  }
  const p = new THREE.Vector3(
    Math.floor(who.p.x) + 0.5,
    Math.floor(who.p.y + 0.1),
    Math.floor(who.p.z) + 0.5,
  );
  if (W.realms.some((other) => other.p.distanceTo(p) < other.r + radiusOf(kind))) {
    return `Another realm is too close for your ${n}.`;
  }
  const bodies = [...everyone(), ...E.mobs.filter((creature) => creature.p.distanceTo(p) < CASTLE_REACH)];
  const wanted = new Map();
  const add = (x, y, z, block) => {
    if (inWorld(x, y, z) && y > WORLD_BOTTOM && !isSolid(x, y, z) && !holdsSomebody(x, y, z, bodies)) {
      wanted.set(voxelIndex(x, y, z), block);
      return true;
    }
    return false;
  };
  const cairn = [];
  for (const [dx, dy, dz, block, isCairn] of cells()) {
    const [x, y, z] = [Math.floor(p.x) + dx, p.y + dy, Math.floor(p.z) + dz];
    if (add(x, y, z, block) && isCairn) {
      cairn.push(voxelIndex(x, y, z));
    }
    // On a slope the lowest blocks grow down to the ground.
    for (let deeper = 1; dy === 0 && deeper < 12 && add(x, y - deeper, z, foot); deeper++);
  }
  // There is always a heart, even where the pavilion stands in a hill: it is the way out.
  const [heartX, heartZ] = [Math.floor(p.x), Math.floor(p.z) + PAVILION];
  let heartY = p.y + 2;
  while (heartY < p.y + 16 && isSolid(heartX, heartY, heartZ)) {
    heartY++;
  }
  const heart = heartBlock ? voxelIndex(heartX, heartY, heartZ) : -1;
  if (heartBlock && inWorld(heartX, heartY, heartZ) && !isSolid(heartX, heartY, heartZ)) {
    wanted.set(heart, heartBlock);
  }
  const door = doorNear(p, who.yaw);
  const portal = new Set();
  for (const [x, y, z, block] of [...ringCells(kind, door), ...openingCells(door)]) {
    if (!inWorld(x, y, z) || y <= WORLD_BOTTOM || !isPlain(x, y, z)) {
      continue;
    }
    const index = voxelIndex(x, y, z);
    portal.add(index);
    wanted.delete(index);
    if (block ? !holdsSomebody(x, y, z, bodies) : isSolid(x, y, z)) {
      wanted.set(index, block);
    }
  }
  const before = new Map();
  for (const [index, block] of wanted) {
    before.set(index, { was: readCell(index), edit: W.edits.get(index), block });
  }
  const queue = [...wanted].sort((a, b) => a[0] - b[0]);
  W.realms.push({
    id: nextId++,
    kind,
    uid: who.uid,
    p,
    r: radiusOf(kind),
    left: secondsOf(kind),
    before,
    queue,
    perStep: Math.ceil(queue.length / GROW_STEPS),
    timer: 0,
    heart,
    space: null,
    immune: immuneTo(who.uid),
    door,
    portal,
    cairn,
    cairnTimer: 0,
    heals: cairn.length > 0,
  });
  sendRealms();
  if (sealed) {
    return `Your ${n} is open, and nobody inside can get out. Press ${key} again to close it. Press Q in it to turn into ${made}. The swirling portal leads to your own dimension.`;
  }
  return `Your ${n} is open for ${REALM_SECONDS / 60} minutes. Press ${key} again to close it. Press Q in it to turn into ${made}. The swirling portal leads to your own dimension.`;
}

/** Host: take the blocks of the domain, grown or still to grow, and all moss out of what becomes its private space. */
export function clearBlocksIn(realm, space) {
  // The portal stays, because it leads to its maker's own dimension.
  const inside = [...realm.before].filter(
    ([index]) => !realm.portal.has(index) && isIn(space, middleOf(index)),
  );
  const waiting = new Set(realm.queue.map(([index]) => index));
  const cleared = inside.filter(([index, { block }]) => !waiting.has(index) && readCell(index) === block);
  putBack(cleared.map(([index, { was }]) => [index, was]));
  for (const [index, { was, edit }] of cleared) {
    if (edit === undefined && readCell(index) === was) {
      W.edits.delete(index);
    }
  }
  const gone = new Set(inside.map(([index]) => index));
  gone.forEach((index) => realm.before.delete(index));
  realm.queue = realm.queue.filter(([index]) => !gone.has(index));
  clearMossIn(space);
}

/** Host: put everything back. */
export function endRealm(realm) {
  W.realms = W.realms.filter((other) => other !== realm);
  const placed = new Set(realm.queue.map(([index]) => index));
  const edits = [];
  for (const [index, { was, block }] of realm.before) {
    // Leave alone what somebody else has put there in the meantime.
    if (!placed.has(index) && (readCell(index) === block || readCell(index) === 0)) {
      edits.push([index, was]);
    }
  }
  putBack(edits, 1);
  for (const [index, { was, edit }] of realm.before) {
    if (edit === undefined && readCell(index) === was) {
      W.edits.delete(index);
    }
  }
  sendGolemsAway(realm);
  for (const used of useUp(realm)) {
    const player = everyone().find(({ uid }) => uid === used);
    if (player) {
      tellPlayer(
        player.id,
        `That ${REALM_KINDS[realm.kind].n} is gone, and so is your immunity. The next one can catch you.`,
      );
    }
  }
  burst(realm.p, REALM_KINDS[realm.kind].flakes, 90, 10);
  tone(700, 1.1, 'triangle', 90);
  sendRealms();
}

/** Everything that belongs to the realm itself, also in a friend's game: its castle and its portal with the way through. */
export function cellsOfRealm({ kind, p, door }) {
  const [x, y, z] = [Math.floor(p.x), Math.floor(p.y + 0.1), Math.floor(p.z)];
  const grown = REALM_KINDS[kind].cells().map(([dx, dy, dz]) => [x + dx, y + dy, z + dz]);
  return door ? [...grown, ...ringCells(kind, door), ...openingCells(door)] : grown;
}

/** Host: `who` { uid, p } opens a realm of this kind, or closes the one they have. Returns the message to show them. */
export function toggleRealm(who, kind = 'frost') {
  const open = realmOf(who.uid);
  if (open) {
    endRealm(open);
    return `Your ${REALM_KINDS[open.kind].n} is gone, and everything is back as it was.`;
  }
  return openRealm(who, kind);
}

/** Host: somebody at `position` used the heart. */
export function endRealmByHeart(position) {
  const realm = realmAt(position);
  if (realm && REALM_KINDS[realm.kind].heart) {
    endRealm(realm);
  }
}

/** Hold, slow down and drain the creatures inside. */
function stepCaught(realm, dt) {
  const { drains, sealed } = REALM_KINDS[realm.kind];
  for (const creature of [...E.mobs]) {
    if (creature.owner === realm.uid || creature.gone) {
      continue;
    }
    const away = creature.p.clone().sub(realm.p);
    const distance = away.length();
    if (distance < realm.r) {
      creature.caught = realm.id;
    } else if (creature.caught !== realm.id || (!sealed && distance > realm.r + 20)) {
      continue;
    }
    if (isSheltered(creature.p)) {
      // Let into the private space, where the domain leaves it alone.
      continue;
    }
    if (drains) {
      creature.st.realm = 0.3;
    }
    if (distance > realm.r - 0.8) {
      // The wall of the dome: slide along it, but never through.
      const flat = away.clone().setY(0).normalize();
      const outward = creature.v.x * flat.x + creature.v.z * flat.z;
      if (outward > 0) {
        creature.v.addScaledVector(flat, -outward - 2);
      }
      if (distance > realm.r) {
        creature.p.addScaledVector(away.normalize(), realm.r - 0.4 - distance);
      }
      creature.gp = null;
    }
    if (realm.kind === 'gloom') {
      rot(creature, realm.uid, dt);
    }
    if (drains && !(creature.k === 'tickler' && G.set.tickSafe) && !creature.owner && !creature.gold) {
      creature.hp -= creature.t.hp * CREATURE_DRAIN * dt;
      if (creature.hp <= 0) {
        burst(creature.p, FLAKES, 30, 4);
        removeCreature(creature);
      }
    }
  }
}

function grow(realm, dt) {
  realm.timer -= dt;
  if (!realm.queue.length || realm.timer > 0) {
    return;
  }
  realm.timer = STEP_SECONDS;
  // Somebody may have walked or built there since the realm opened.
  const bodies = [
    ...everyone(),
    ...E.mobs.filter((creature) => creature.p.distanceTo(realm.p) < CASTLE_REACH),
  ];
  const later = [];
  const batch = realm.queue.splice(0, realm.perStep).filter(([index]) => {
    const [x, y, z] = cellOf(index);
    const free =
      !isSheltered(middleOf(index)) &&
      readCell(index) === realm.before.get(index).was &&
      !holdsSomebody(x, y, z, bodies);
    if (!free && index === realm.heart && readCell(index) === realm.before.get(index).was) {
      // Somebody stands in the way. Try again until they move.
      later.push([index, REALM_KINDS[realm.kind].heart]);
    } else if (!free) {
      realm.before.delete(index);
    }
    return free;
  });
  realm.queue.push(...later);
  // Its maker doesn't have to be the host, who may be shut out of the private space of somebody else.
  putBack(batch);
  tone(180 + (1 - realm.queue.length / (realm.perStep * GROW_STEPS)) * 500, 0.12, 'triangle', 700);
}

/** Host: does the cairn of a Gloom Domain still stand? When it dies, its light goes out for good. */
function stepCairn(realm, dt) {
  realm.cairnTimer -= dt;
  if (!realm.heals || realm.queue.length || realm.cairnTimer > 0) {
    return;
  }
  realm.cairnTimer = CAIRN_LOOK;
  // What never grew, or made way for a private space, isn't broken.
  const cells = realm.cairn.filter((index) => realm.before.has(index));
  const broken = cells.filter((index) => readCell(index) !== realm.before.get(index).block);
  if (cells.length && broken.length < Math.min(CAIRN_BREAKS, Math.ceil(cells.length / 3))) {
    return;
  }
  realm.heals = false;
  const lights = cells.filter((index) => readCell(index) === GLOOMGLOW);
  putBack(lights.map((index) => [index, GLOOMROOT]));
  // This is what has to be there when the domain ends and everything is put back.
  lights.forEach((index) => (realm.before.get(index).block = GLOOMROOT));
  if (cells.length) {
    burst(middleOf(cells[cells.length >> 1]), REALM_KINDS[realm.kind].flakes, 60, 6);
  }
  tone(300, 0.9, 'triangle', 60);
  sendRealms();
  const maker = everyone().find(({ uid }) => uid === realm.uid);
  if (maker) {
    tellPlayer(maker.id, 'Your cairn is broken. It doesn\u2019t heal you any more.');
  }
}

/** Every frame, for everybody. Friends only count the time; the host does the rest. */
export function stepRealms(dt) {
  if (!W.realms.length) {
    return;
  }
  for (const realm of W.realms) {
    realm.left -= dt;
  }
  if (NET.client) {
    return;
  }
  const players = everyone();
  const here = new Set(players.map((player) => player.uid));
  for (const realm of [...W.realms]) {
    grow(realm, dt);
    const heartGrown = realm.before.has(realm.heart) && !realm.queue.some(([index]) => index === realm.heart);
    const broken = heartGrown && readCell(realm.heart) !== REALM_KINDS[realm.kind].heart;
    if (realm.left <= 0 || broken || !here.has(realm.uid)) {
      endRealm(realm);
      continue;
    }
    noteVisitors(realm, players);
    stepCairn(realm, dt);
    stepCaught(realm, dt);
  }
  stepGloomFight(
    W.realms.filter(({ kind }) => kind === 'gloom'),
    dt,
  );
  stepGardenFight(
    W.realms.filter(({ kind }) => kind === 'garden'),
    dt,
    (uid) =>
      uid === playerId()
        ? nickname()
        : otherPlayers().find((friend) => friend.uid === uid)?.name || 'Somebody',
  );
}

/** The edits to save (W.edits, or a list of them), as if no castle were standing. */
export function editsWithoutRealms(list = W.edits) {
  const edits = new Map(list);
  for (const realm of W.realms) {
    for (const [index, { edit, block }] of realm.before || []) {
      if (edits.get(index) !== block) {
        continue;
      }
      if (edit === undefined) {
        edits.delete(index);
      } else {
        edits.set(index, edit);
      }
    }
  }
  return [...edits];
}
