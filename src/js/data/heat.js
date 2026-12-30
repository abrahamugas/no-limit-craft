/*
 * What gives off heat.
 *
 * What: the lightning serpent of the storm power finds its victims by heat. This says who is warm.
 * How: isWarmKind(key) is for creatures, isWarmForm(key) for the shape somebody took with Mimic (data/forms.js).
 *   Animals and people are warm. Stone, ice, bones, straw, machines and ghosts are not. A block is only warm
 *   when it burns, and a weapon never is. Somebody without a shape is warm.
 * Exports: isWarmKind, isWarmForm.
 */
import { BLOCKS, LAVA } from './blocks.js';
import { readForm } from './forms.js';

const COLD_CREATURES = [
  'skeleton',
  'ghost',
  'golem',
  'robot',
  'stoneling',
  'frostimp',
  'jelly',
  'slime',
  'bogblob',
  'dummy',
  'cairnroot',
  'mossbody',
  'shadowhand',
  'snapling',
  // Of the private dimensions: snow, ice, plants and an empty suit of armor.
  ...['rimeling', 'shardling', 'frostcoil', 'rimewalker', 'frostknight', 'frostmaw'],
  ...['mosskin', 'rootling', 'capling', 'sporecaster', 'hollowbark', 'gloomtyrant', 'gloommaw'],
  ...['petalkin', 'thornspitter', 'bramblehound', 'burrball', 'thornknight', 'thorntyrant'],
];
const BURNING = /\b(lava|magma|fire|campfire|torch|ember)\b/i;

export const isWarmKind = (key) => !COLD_CREATURES.includes(key);

export function isWarmForm(formKey) {
  const form = readForm(formKey);
  if (!form) {
    return true;
  }
  if (form.kind === 'm') {
    return isWarmKind(form.id);
  }
  if (form.kind === 'b') {
    return form.id === LAVA || BURNING.test(BLOCKS[form.id].n);
  }
  return form.kind !== 'w';
}
