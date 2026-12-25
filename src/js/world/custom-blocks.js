/*
 * Invented blocks.
 *
 * What: adds a player-invented block to the catalogue, and removes them all when another world loads.
 * How: addCustomBlock() takes a description { n name, c colour, fx effects, glow, glass, ghost },
 *   cleans it, defines the next block id in the custom range, remembers the cleaned description in
 *   W.customs (which is what gets saved and sent to friends).
 * Exports: addCustomBlock, clearCustomBlocks.
 * Careful: descriptions arrive from saved files and from other players, so every field is validated
 *   here. Invented ids are handed out in order, so a world must re-add its customs in the saved order
 *   before its edits are applied (world/loader.js does this). Returns 0 when the catalogue is full.
 */
import { W } from '../core/state.js';
import { BLOCKS, FIRST_CUSTOM, LAST_CUSTOM, EFFECT_TEXT } from '../data/blocks.js';
import { forgetBlockTexture } from './textures.js';

export function addCustomBlock(description) {
  const id = FIRST_CUSTOM + W.customs.length;
  if (id > LAST_CUSTOM) {
    return 0;
  }
  const color = /^#[0-9a-f]{6}$/i.test(description.c) ? description.c : '#ff86b8';
  const effects = (Array.isArray(description.fx) ? description.fx : [])
    .filter((effect) => EFFECT_TEXT[effect])
    .slice(0, 6);
  const pattern = effects.includes('launch') ? 'up' : effects.length ? 'ring' : 'frame';
  BLOCKS[id] = {
    n: String(description.n).slice(0, 28),
    c: color,
    pat: pattern,
    fx: effects,
    glow: description.glow ? 1 : 0,
    alpha: description.glass ? 0.45 : undefined,
    soft: description.ghost ? 1 : 0,
    custom: 1,
  };
  W.customs.push({
    n: BLOCKS[id].n,
    c: color,
    fx: effects,
    glow: !!description.glow,
    glass: !!description.glass,
    ghost: !!description.ghost,
  });
  return id;
}

export function clearCustomBlocks() {
  for (let id = FIRST_CUSTOM; id <= LAST_CUSTOM; id++) {
    delete BLOCKS[id];
    forgetBlockTexture(id);
  }
  W.customs = [];
}
