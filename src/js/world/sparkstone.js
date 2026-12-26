/*
 * Sparkstone: the very rare rock that the Sparkstone pickaxe comes out of.
 *
 * What: one in 220,000 trillion blocks of rock in Emberdeep, the lava dimension, hides Sparkstone. That is
 *   the owner's choice: nobody will ever dig one up. The headmaster's Cairnroots always can (JOBS.spark in
 *   entities/guardians.js) and bring it as a block. Breaking a Sparkstone block gives the pickaxe.
 *   The story: when lightning strikes a lava lake, the splinter cools from the outside in and the
 *   lightning never finds its way out. A Cairnroot is only stones that roots hold on to, and that shock is
 *   the one thing that makes roots let go.
 * How: hidesSparkstone() works it out from the world's seed and the place of the block, so everybody in a
 *   world digs in the same rock, and breaking and reloading doesn't change anybody's luck. One number from
 *   hash2() has only 32 bits, far too coarse for odds like these, so two have to be lucky at once.
 *   player/tools.js asks before it breaks a block by hand, and calls takeSparkstone() for the glowing one.
 *   What the pickaxe does to a Cairnroot is in hurtCreature() (entities/creatures.js).
 * Exports: SPARK_PICK, spellSparkstone, wantsSparkstone, luckySparkstones, SPARK_PLACE, sparkReport,
 *   hidesSparkstone, showSparkstone, takeSparkstone.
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

/** 1 in 440 million, and at the same time 1 in 500 million: together 1 in 220,000 trillion. */
const ODDS = [1 / 440e6, 1 / 500e6];
/** How many letters have to be changed, added or left out to turn one word into the other. */
function lettersOff(word, other) {
  let row = [...Array(other.length + 1).keys()];
  for (let i = 1; i <= word.length; i++) {
    const next = [i];
    for (let j = 1; j <= other.length; j++) {
      const same = word[i - 1] === other[j - 1] ? 0 : 1;
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + same);
    }
    row = next;
  }
  return row[other.length];
}

/** Two letters off is only fine when it starts like it, so that dark stone stays dark stone. */
function soundsLikeIt(word) {
  const off = lettersOff(word.replace(/s$/, ''), 'sparkstone');
  return off < 2 || (off === 2 && /^(sp|park)/.test(word));
}

/**
 * The sentence with every way to write Sparkstone, right or nearly right, in one spelling: "park stone",
 * "sparks tones", "spark-stome" all become "sparkstone". Without this, "stone" would be read as Slate.
 */
export function spellSparkstone(text) {
  const words = text.toLowerCase().split(/[\s-]+/);
  const result = [];
  for (let i = 0; i < words.length; i++) {
    const length = [3, 2, 1].find((n) => {
      const some = words.slice(i, i + n);
      // Don't swallow the word before it: "a park stone".
      return (
        some.length === n &&
        some[0].length > (n > 1 ? 2 : 0) &&
        soundsLikeIt(some.join('').replace(/\W/g, ''))
      );
    });
    result.push(length ? 'sparkstone' : words[i]);
    i += (length || 1) - 1;
  }
  return result.join(' ');
}

/** Does a sentence ask for Sparkstone? */
export const wantsSparkstone = (text) => spellSparkstone(text).includes('sparkstone');
export const SPARK_PICK = 'w:sparkpick';
const SPARKS = ['#9df3ff', '#ffffff', '#ffb35c'];

const middleOf = (index) =>
  new THREE.Vector3(
    (index % WORLD_X) + 0.5,
    Math.floor(index / WORLD_X / WORLD_Z) + 0.5,
    (Math.floor(index / WORLD_X) % WORLD_Z) + 0.5,
  );

const isLucky = (roll) => ODDS.every((odds, turn) => roll(turn) < odds);

/** How many of this many rocks hold Sparkstone, for guardians that search with everybody's luck. */
export function luckySparkstones(rocks) {
  let found = 0;
  for (let i = 0; i < rocks; i++) {
    found += isLucky(Math.random) ? 1 : 0;
  }
  return found;
}

/** Asked for in another dimension. */
export const SPARK_PLACE =
  'Sparkstone is only in Emberdeep, the lava dimension. Say: travel to emberdeep. Your Cairnroots come along.';

/** What guardians say when they stop looking. */
export const sparkReport = ({ known, got, searched }) =>
  known || got
    ? `Your Cairnroots brought you ${got} Sparkstone. Held in your hand it beats anything in one hit. Put one down and break it for the pickaxe, which breaks Cairnroots too.`
    : `Your Cairnroots looked through ${searched.toLocaleString('en-US')} rocks and found no Sparkstone. The chance is 1 in 220,000 trillion for each.`;

export function hidesSparkstone(index) {
  const block = BLOCKS[W.vox[index]];
  if (W.dimension !== 'emberdeep' || !block || block.liquid || block.soft || block.box || block.act) {
    return false;
  }
  const x = index % WORLD_X;
  const z = Math.floor(index / WORLD_X) % WORLD_Z;
  const y = Math.floor(index / WORLD_X / WORLD_Z);
  return !W.edits.has(index) && isLucky((turn) => hash2(x, z, 7919 * (y + 1) + turn * 104729));
}

/** The rock around it breaks away and it lies open. */
export function showSparkstone(index) {
  setBlocks([[index, SPARKSTONE]]);
  burst(middleOf(index), SPARKS, 60, 6);
  tone(520, 0.9, 'triangle', 1560);
  say('You found Sparkstone! Only one in 220,000 trillion rocks hides it. Break it to take the pickaxe out.');
}

export function takeSparkstone(index) {
  setBlocks([[index, 0]]);
  burst(middleOf(index), SPARKS, 60, 6);
  tone(660, 0.8, 'triangle', 1980);
  gainItem(SPARK_PICK, 1);
  say('You have the Sparkstone pickaxe, the only thing that can break a Cairnroot. Five hits each.');
}
