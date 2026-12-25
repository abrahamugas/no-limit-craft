/*
 * Sparkstone: the very rare rock that the Sparkstone pickaxe comes out of.
 *
 * What: one in a thousand blocks of rock in Emberdeep, the lava dimension, hides Sparkstone. You only see
 *   it once you break that block: it stays there glowing, and taking it gives you the pickaxe.
 *   The story: when lightning strikes a lava lake, the splinter cools from the outside in and the
 *   lightning never finds its way out. A Cairnroot is only stones that roots hold on to, and that shock is
 *   the one thing that makes roots let go.
 * How: hidesSparkstone() works it out from the world's seed and the place of the block, so everybody in a
 *   world digs in the same rock, and breaking and reloading doesn't change anybody's luck.
 *   player/tools.js asks before it breaks a block by hand, and calls takeSparkstone() for the glowing one.
 *   What the pickaxe does to a Cairnroot is in hurtCreature() (entities/creatures.js).
 * Exports: SPARKSTONE_ODDS, SPARK_PICK, hidesSparkstone, showSparkstone, takeSparkstone.
 * Careful: only rock that has never been changed counts, so building walls and breaking them is no way to
 *   find it. Nothing else may give the pickaxe away: `found` in data/weapons.js keeps it out of the Items
 *   screen, chests and commands.
 */
import { WORLD_X, WORLD_Z } from '../core/constants.js';
import { W } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, SPARKSTONE } from '../data/blocks.js';
import { gainItem } from '../player/inventory.js';
import { burst } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { setBlocks } from './edits.js';
import { hash2 } from './noise.js';

export const SPARKSTONE_ODDS = 1 / 1000;
export const SPARK_PICK = 'w:sparkpick';
const SPARKS = ['#9df3ff', '#ffffff', '#ffb35c'];

const middleOf = (index) =>
  new THREE.Vector3(
    (index % WORLD_X) + 0.5,
    Math.floor(index / WORLD_X / WORLD_Z) + 0.5,
    (Math.floor(index / WORLD_X) % WORLD_Z) + 0.5,
  );

export function hidesSparkstone(index) {
  const block = BLOCKS[W.vox[index]];
  if (W.dimension !== 'emberdeep' || !block || block.liquid || block.soft || block.box || block.act) {
    return false;
  }
  const x = index % WORLD_X;
  const z = Math.floor(index / WORLD_X) % WORLD_Z;
  const y = Math.floor(index / WORLD_X / WORLD_Z);
  return !W.edits.has(index) && hash2(x, z, 7919 * (y + 1)) < SPARKSTONE_ODDS;
}

/** The rock around it breaks away and it lies open. */
export function showSparkstone(index) {
  setBlocks([[index, SPARKSTONE]]);
  burst(middleOf(index), SPARKS, 60, 6);
  tone(520, 0.9, 'triangle', 1560);
  say('You found Sparkstone! Only one in a thousand rocks hides it. Break it to take the pickaxe out.');
}

export function takeSparkstone(index) {
  setBlocks([[index, 0]]);
  burst(middleOf(index), SPARKS, 60, 6);
  tone(660, 0.8, 'triangle', 1980);
  gainItem(SPARK_PICK, 1);
  say('You have the Sparkstone pickaxe, the only thing that can break a Cairnroot. Five hits each.');
}
