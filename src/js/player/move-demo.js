/*
 * A teacher shows a move.
 *
 * What: "Show me" on the teacher's screen: the teacher turns and does the move towards the free side of the room.
 * How: SHOWS says for each kind of move which pictures of entities/power-looks.js make it recognisable, as
 *   [picture, where, size, seconds], where `where` is "self", "ahead" or "hand". Only pictures: nobody gets hurt,
 *   nothing is built and no waiting time is used. Kinds without an entry get a ring.
 * Exports: showMove.
 */
import { P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { netSend } from '../net/link.js';
import { classColors } from '../data/classes.js';
import { showLook } from '../entities/power-looks.js';
import { burst, floatWord } from '../entities/particles.js';

const SHOWS = {
  breath: [['cone', 'hand', 8, 0.6]],
  patch: [['field', 'ahead', 4, 3]],
  rain: [['rain', 'ahead', 4, 3]],
  twister: [['swirl', 'ahead', 3.5, 2.5]],
  surf: [['wave', 'self', 10, 1]],
  spikes: [['spikes', 'self', 9, 1]],
  burst: [['ring', 'self', 6, 0.8]],
  chain: [['beam', 'hand', 8, 0.6]],
  toss: [['beam', 'hand', 8, 0.4]],
  energyball: [
    ['orbit', 'hand', 0.8, 2.5],
    ['ring', 'ahead', 2, 0.8],
  ],
  hands: [
    ['spikes', 'ahead', 4, 1.5],
    ['field', 'ahead', 4, 2],
  ],
  grab: [['pull', 'ahead', 2.2, 2]],
  cage: [
    ['ring', 'ahead', 3, 0.8],
    ['field', 'ahead', 2, 2],
  ],
  whirl: [['pull', 'ahead', 5, 2.5]],
  pull: [['pull', 'self', 7, 1]],
  hex: [
    ['ring', 'ahead', 4, 0.8],
    ['field', 'ahead', 4, 1],
  ],
  charm: [['dome', 'ahead', 4, 1.5]],
  repel: [['dome', 'self', 3.5, 2.5]],
  orbit: [['orbit', 'self', 3, 2.5]],
  slam: [['ring', 'self', 6, 0.8]],
  ram: [['cone', 'hand', 5, 0.6]],
  zip: [['beam', 'hand', 9, 0.4]],
  dash: [['orbit', 'self', 1, 0.8]],
  trail: [
    ['field', 'self', 1.8, 2],
    ['field', 'ahead', 1.8, 2],
  ],
  leap: [['ring', 'self', 3, 0.8]],
  soar: [['swirl', 'self', 2, 2]],
  surge: [['orbit', 'self', 1, 2.5]],
  mend: [['rain', 'self', 2, 1.5]],
  regen: [['field', 'self', 1.4, 3]],
  shield: [['dome', 'self', 1.7, 2.5]],
  bastion: [['dome', 'self', 4, 2.5]],
  bridge: [['spikes', 'self', 9, 1]],
  wall: [['spikes', 'ahead', 3, 1]],
  erupt: [['fountain', 'ahead', 5, 3]],
  storm: [
    ['swirl', 'self', 6, 3],
    ['rain', 'self', 7, 3],
  ],
  flood: [['swell', 'self', 9, 1.5]],
  quake: [
    ['ring', 'self', 9, 0.8],
    ['field', 'self', 7, 2],
  ],
  eclipse: [
    ['dome', 'self', 6, 3],
    ['swirl', 'self', 4, 3],
  ],
  overload: [['ray', 'hand', 11, 1.2]],
  meteor: [
    ['drop', 'ahead', 2.5, 1.2],
    ['field', 'ahead', 2, 1.4],
  ],
  stampede: [['wave', 'self', 12, 1.4]],
  bloom: [['cone', 'hand', 9, 0.8]],
  moss: [['field', 'ahead', 3, 3]],
  gloomdomain: [
    ['dome', 'self', 6, 3],
    ['spikes', 'self', 6, 3],
  ],
  corefrost: [
    ['beam', 'hand', 8, 0.5],
    ['orbit', 'ahead', 1.2, 2],
  ],
  realm: [
    ['dome', 'self', 6, 3],
    ['rain', 'self', 6, 3],
  ],
  stormtwist: [['swirl', 'ahead', 2.5, 3]],
  serpent: [['ray', 'hand', 9, 1]],
  dread: [
    ['ring', 'self', 7, 0.8],
    ['dome', 'self', 5, 1],
  ],
  stormeye: [['rain', 'self', 7, 3]],
  ivy: [
    ['beam', 'hand', 8, 0.5],
    ['orbit', 'ahead', 1.2, 2],
  ],
  medicine: [['swirl', 'self', 2, 2]],
  garden: [
    ['dome', 'self', 6, 3],
    ['spikes', 'self', 6, 3],
  ],
  crownfall: [['drop', 'ahead', 3, 1.2]],
  potions: [['fountain', 'ahead', 1.5, 2]],
  marks: [
    ['swirl', 'self', 1.4, 1.5],
    ['swirl', 'ahead', 1.4, 1.5],
  ],
  foresight: [['orbit', 'self', 1.6, 3]],
  demon: [
    ['dome', 'self', 2.5, 2.5],
    ['fountain', 'self', 3, 2],
  ],
  alchemake: [
    ['ring', 'ahead', 3, 0.8],
    ['fountain', 'ahead', 2, 2],
  ],
  groundfist: [['spikes', 'self', 9, 1]],
  mendcircle: [['field', 'self', 4, 3]],
  goldcircle: [
    ['ring', 'self', 9, 1],
    ['field', 'self', 8, 3],
  ],
};

export function showMove(teacher, move) {
  // Towards the side of the room that the player is not on, so that they see it from the side.
  const side = P.p.x > teacher.p.x ? -1 : 1;
  const v = [side, 0, -0.35];
  const colors = classColors(teacher.entry);
  const spots = { self: [0, 0], hand: [1, 1.2], ahead: [6, 0] };
  for (const [t, where, s, d] of SHOWS[move.kind] || [['ring', 'self', 3, 0.8]]) {
    const [out, up] = spots[where];
    const p = [teacher.p.x + v[0] * out, teacher.p.y + up, teacher.p.z + v[2] * out];
    const look = { t, p: p.map((value) => +value.toFixed(1)), v, s, d, c: colors };
    showLook(look);
    netSend({ k: 'look', ...look });
  }
  teacher.gesture = 1.4;
  floatWord(teacher.p, move.n);
  burst(teacher.p.clone().setY(teacher.p.y + 1.3), colors, 10, 3);
  tone(300, 0.35, 'triangle', 760);
}
