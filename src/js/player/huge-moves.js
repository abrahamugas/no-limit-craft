/*
 * The huge moves on H.
 *
 * What: one function per kind of huge move, which opens when a power reaches the top level.
 * How: the same as player/move-kinds.js: each gets the cast from player/casting.js and returns nothing, or
 *   a message when there was nothing to do.
 * Exports: HUGE_KINDS.
 * Careful: they change nothing for good either. Blocks they raise go away again, and where building isn't
 *   allowed the same move happens without them. Only those of Shadow and Energy hurt players, whom
 *   they find with cast.near() (player/smite.js).
 */
import { rnd } from '../core/utils.js';
import { P } from '../core/state.js';
import { camera } from '../core/renderer.js';
import { canBuild } from '../ranks.js';
import { isSolid } from '../world/voxels.js';
import { raiseBlocks } from '../world/temp-blocks.js';
import { say } from '../ui/log.js';
import { heal } from './body.js';
import { creaturesNear, keepGoing, spotAhead } from './casting.js';
import { appearBeside, columnCells, rollWave, standingY } from './move-kinds.js';

const solidAt = ({ x, y, z }) => isSolid(Math.floor(x), Math.floor(y), Math.floor(z));

/** Columns of blocks at random places around the player. */
function raiseColumns(block, reach, count, tallest, seconds) {
  if (!canBuild()) {
    return;
  }
  const cells = [];
  for (let i = 0; i < count; i++) {
    const angle = rnd(0, Math.PI * 2);
    const out = rnd(4, reach);
    const x = Math.floor(P.p.x + Math.cos(angle) * out);
    const z = Math.floor(P.p.z + Math.sin(angle) * out);
    cells.push(...columnCells(x, standingY(x, z, P.p.y), z, Math.ceil(rnd(1, tallest))));
  }
  raiseBlocks(cells, block, seconds);
}

export const HUGE_KINDS = {
  /** A cone of blocks grows where you look and throws out fire (or whatever the power is made of). */
  erupt({ move, hit, look, reach, time }) {
    const spot = spotAhead(34);
    const wide = 5;
    hit(creaturesNear(spot, wide + 1), { fx: 'launch', from: spot });
    if (canBuild()) {
      const cells = [];
      for (let y = 0; y < 6; y++) {
        const radius = wide - y * 0.75;
        for (let dx = -wide; dx <= wide; dx++) {
          for (let dz = -wide; dz <= wide; dz++) {
            const out = Math.hypot(dx, dz);
            // Hollow, so that there is enough for a tall one.
            if (out <= radius && out > radius - 1.5) {
              cells.push([spot.x + dx, spot.y + y, spot.z + dz]);
            }
          }
        }
      }
      raiseBlocks(cells, move.block, time + 2);
    }
    const top = spot.clone();
    top.y += canBuild() ? 6 : 0;
    look('fountain', top, { s: reach, d: time });
    look('field', spot, { s: reach * 0.8, d: time });
    keepGoing(time, 0.8, () => hit(creaturesNear(spot, reach), { from: spot }));
  },
  storm({ hit, look, reach, time }) {
    look('swirl', P.p, { s: reach * 0.8, d: time, follow: true });
    look('rain', P.p, { s: reach, d: time, follow: true });
    P.fx.safe = Math.max(P.fx.safe || 0, time);
    keepGoing(time, 0.8, () => hit(creaturesNear(P.p, reach)));
  },
  glacier({ move, hit, look, reach }) {
    look('ring', P.p, { s: reach, d: 1 });
    raiseColumns(move.block, reach * 0.8, 26, 6, 9);
    keepGoing(6, 2.2, (count) => {
      look('field', P.p, { s: reach * 0.7, d: 2 });
      hit(creaturesNear(P.p, reach), count ? { dmg: 1 } : {});
    });
  },
  flood({ hit, look, reach }) {
    const start = P.p.clone();
    P.fx.safe = Math.max(P.fx.safe || 0, 2);
    keepGoing(1.7, 0.8, (count) => {
      look('swell', start, { s: reach, d: 1.7 });
      for (let i = 0; i < 6; i++) {
        const angle = ((i + (count % 2) * 0.5) / 6) * Math.PI * 2;
        const flat = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        rollWave({ hit, look: () => {}, reach, flat }, start.clone(), 6);
      }
    });
  },
  quake({ move, hit, look, reach, time }) {
    raiseColumns(move.block, reach * 0.8, 30, 5, time + 3);
    keepGoing(time, 0.9, () => {
      look('ring', P.p, { s: reach, d: 0.7 });
      hit(creaturesNear(P.p, reach));
    });
  },
  eclipse({ hit, look, reach, time, near }) {
    look('dome', P.p, { s: reach * 0.7, d: time, follow: true });
    look('swirl', P.p, { s: 5, d: time, follow: true });
    P.fx.cloak = Math.max(P.fx.cloak || 0, time);
    keepGoing(time, 1.2, () => hit(near(P.p, reach)));
  },
  overload({ hit, look, reach, time, near }) {
    keepGoing(time, 0.25, () => {
      const ahead = camera.getWorldDirection(new THREE.Vector3());
      const from = P.p.clone();
      from.y += 1.3;
      // Draw it only as far as the first block, or most of it would be under the ground.
      let length = 4;
      while (length < reach && !solidAt(from.clone().addScaledVector(ahead, length))) {
        length++;
      }
      look('ray', from.clone().addScaledVector(ahead, 2.2), { v: ahead, s: length - 2, d: 0.4 });
      hit(
        near(from, reach).filter((creature) => {
          const way = creature.p.clone().sub(from);
          way.y += 0.6 * creature.t.s * creature.s;
          const along = way.dot(ahead);
          return (
            along > 0 && way.addScaledVector(ahead, -along).length() < 1.8 + creature.t.s * creature.s * 0.4
          );
        }),
      );
    });
  },
  meteor({ hit, look, reach }) {
    const spot = spotAhead(40);
    const fall = 1.3;
    look('field', spot, { s: 2, d: fall });
    look('drop', spot, { s: 3, d: fall });
    keepGoing(fall, 9, () => {}, {
      end() {
        look('ring', spot, { s: reach, d: 0.9 });
        look('fountain', spot, { s: reach * 0.7, d: 1.4 });
        hit(creaturesNear(spot, reach), { from: spot });
      },
    });
  },
  blitz({ hit, look, reach }) {
    const start = P.p.clone();
    if (!creaturesNear(start, reach).length) {
      return 'There is no creature close enough.';
    }
    const struck = new Set();
    P.fx.safe = Math.max(P.fx.safe || 0, 3);
    keepGoing(
      2.4,
      0.23,
      (count, entry) => {
        const creature = creaturesNear(start, reach).find((other) => !struck.has(other));
        if (!creature || struck.size >= 10) {
          entry.left = 0;
          return;
        }
        struck.add(creature);
        const from = P.p.clone();
        appearBeside(creature);
        const way = P.p.clone().sub(from);
        if (way.lengthSq() > 0.1) {
          look('beam', from.setY(from.y + 1), { v: way.clone().normalize(), s: way.length(), d: 0.4 });
        }
        hit([creature]);
      },
      {
        end() {
          P.p.copy(start);
          P.v.set(0, 0, 0);
          look('ring', P.p, { s: 3 });
        },
      },
    );
  },
  stampede({ hit, look, reach, flat }) {
    const start = P.p.clone();
    keepGoing(1.9, 0.6, () => rollWave({ hit, look, reach, flat }, start.clone(), 7));
  },
  bastion({ move, hit, look, reach, time }) {
    hit(creaturesNear(P.p, reach));
    P.fx.safe = Math.max(P.fx.safe || 0, time * 0.6);
    if (canBuild()) {
      const cells = [];
      const wide = 5;
      const [x, y, z] = [P.p.x, P.p.y + 0.1, P.p.z].map(Math.floor);
      for (let dx = -wide; dx <= wide; dx++) {
        for (let dz = -wide; dz <= wide; dz++) {
          const ring = Math.max(Math.abs(dx), Math.abs(dz)) === wide;
          const corner = Math.abs(dx) === wide && Math.abs(dz) === wide;
          const door = Math.min(Math.abs(dx), Math.abs(dz)) === 0;
          if (ring) {
            const tall = corner ? 6 : (dx + dz) % 2 ? 4 : 3;
            cells.push(...columnCells(x + dx, y, z + dz, tall).slice(door ? 2 : 0));
          }
        }
      }
      raiseBlocks(cells, move.block, time);
    }
    look('dome', P.p, { s: 4.5, d: time });
    keepGoing(time, 0.5, () => heal(0.8));
  },
  rally({ hit, look, reach, time }) {
    const friends = creaturesNear(P.p, reach);
    if (!friends.length) {
      return 'There is no creature close enough.';
    }
    look('ring', P.p, { s: reach, d: 0.9 });
    look('dome', P.p, { s: reach * 0.5, d: 1.5 });
    hit(friends);
    say(`${friends.length} creatures fight for you for ${Math.round(time)} seconds.`);
  },
  /** Mimic's own: everything nearby becomes a harmless rabbit for a while. */
  bunnies({ hit, look, reach }) {
    const changed = creaturesNear(P.p, reach);
    if (!changed.length) {
      return 'There is no creature close enough.';
    }
    look('ring', P.p, { s: reach, d: 0.9 });
    hit(changed);
  },
};
