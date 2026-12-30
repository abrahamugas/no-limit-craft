/*
 * A best try at building something the game has no design for.
 *
 * What: "build a car" or "build a shop" when nobody designed a car or a shop, and "build a zorp" when nobody knows what
 *   that is. Nothing is ever spelled out instead: only "words" at the end writes words (commands/sky-writing.js).
 * How: three steps, the first that fits:
 *     1. drawingFor()  a few simple drawings of its own: car, plane, rocket, table, bed, sword, lamp, star, arch, animal,
 *                      and a statue of any creature in the game
 *     2. closest()     the text with a known thing in place of the unknown word: a shop becomes a house, and "castel" is
 *                      "castle". The usual build commands do the rest, so it gets rooms and everything else.
 *     3. sculpture()   a made-up creature. The same word always gives the same one.
 *   A design is { name, cells, isWild } as in commands/snow-designs.js, of ordinary blocks. isWild marks a sculpture.
 * Exports: closest, bestTry, hasDrawing, wildNote.
 * Careful: designs are original to this game. A word in KIN has to become a word that commands/builder.js knows.
 */
import {
  BLACK,
  BLUE,
  GLASS,
  GOLD,
  GREEN,
  LAMP,
  ORANGE,
  PINK,
  PLANK,
  PURPLE,
  RED,
  STONE,
  WHITE,
  YELLOW,
} from '../data/blocks.js';
import { lettersOff } from '../world/sparkstone.js';
import { stripSize } from './build-size.js';
import { findBlock, findCreatureKey } from './parse.js';
import { finishDesign, makePen, plainStatue, resizeDesign } from './snow-designs.js';

/** What the game builds for words that it has no design for. */
const KIN = [
  [
    'house',
    'shops?|stores?|supermarket|schools?|hospital|hotel|restaurant|cafe|bakery|barn|shed|garage|church|temple|museum|library|bank|office|buildings?|cottage|villa|mansion|farm|station|bungalow|clubhouse',
  ],
  ['castle', 'kingdom|citadel|stronghold|fortress'],
  ['tower', 'skyscrapers?|lighthouse|apartments?|flats'],
  ['ship', 'yacht|raft|canoe|submarine|ferry'],
  ['dungeon', 'prison|jail'],
  ['statue', 'robot|man|woman|king|queen|hero|knight|soldier|doll|ninja|girl|boy|guy|people'],
  ['pyramid', 'tent|teepee|tipi'],
  ['wall', 'fence|barrier'],
  ['stairs', 'ladder|steps'],
  ['tree', 'forest|bush|palm|woods'],
  ['ball', 'sun|basketball|football|bubble|orb|marble'],
  ['box', 'crate|container|boxes'],
  ['cube', 'dice|cubes'],
].map(([known, words]) => [known, new RegExp(`\\b(${words})\\b`)]);

/** Words worth correcting when they are nearly right. */
const KNOWN =
  'castle palace house cabin dungeon rainbow pyramid volcano mountain island flower heart bridge stairs tower statue igloo sphere planet rocket fountain throne'.split(
    ' ',
  );

/** 1 when one letter is wrong, 2 in longer words. Short words are too much alike. */
const isNearly = (word, known) =>
  word[0] === known[0] && word.length > 4 && lettersOff(word, known) <= (known.length > 5 ? 2 : 1);

/** { text, said, instead } with a known thing in place of the unknown one, or null. `isTypo` when it was only misspelled. */
export function closest(text) {
  for (const [instead, pattern] of KIN) {
    const said = text.match(pattern)?.[1];
    if (said) {
      return { text: text.replace(pattern, instead), said, instead };
    }
  }
  for (const said of text.match(/[a-z]+/g) || []) {
    const instead = KNOWN.find((known) => isNearly(said, known));
    if (instead && instead !== said) {
      return { text: text.replace(said, instead), said, instead, isTypo: true };
    }
  }
  return null;
}

function car({ box, set }, color) {
  box(-3, 1, -6, 3, 3, 6, color);
  box(-3, 4, -2, 3, 5, 4, GLASS);
  box(-2, 2, -1, 2, 5, 3, 0);
  box(-3, 6, -2, 3, 6, 4, color);
  for (const x of [-3, 3]) {
    for (const z of [-4, 4]) {
      box(x, 0, z - 1, x, 2, z + 1, BLACK);
      set(x, 1, z, WHITE);
    }
    set(x - Math.sign(x), 2, -7, LAMP);
    set(x - Math.sign(x), 2, 7, RED);
  }
}

function plane({ box, set }, color) {
  box(-1, 2, -9, 1, 4, 9, color);
  box(-1, 4, -8, 1, 4, -6, GLASS);
  box(-10, 3, -2, 10, 3, 2, color);
  box(-4, 4, 8, 4, 4, 9, color);
  box(0, 5, 7, 0, 8, 9, RED);
  for (const x of [-7, 7]) {
    box(x, 2, -3, x, 2, 0, STONE);
  }
  for (const [x, z] of [
    [0, -6],
    [-2, 3],
    [2, 3],
  ]) {
    box(x, 0, z, x, 1, z, BLACK);
  }
  set(0, 3, -10, LAMP);
}

function rocket({ set, box }, color) {
  for (let y = 2; y < 24; y++) {
    const radius = y < 17 ? 3 : (24 - y) * 0.45;
    for (let x = -3; x <= 3; x++) {
      for (let z = -3; z <= 3; z++) {
        if (Math.hypot(x, z) <= radius + 0.3) {
          set(x, y, z, y >= 17 || y % 6 === 2 ? RED : color);
        }
      }
    }
  }
  for (const [x, z] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    for (let i = 0; i < 3; i++) {
      box(x * (4 + i), 0, z * (4 + i), x * (4 + i), 6 - i * 2, z * (4 + i), RED);
    }
  }
  box(-1, 1, -1, 1, 1, 1, LAMP);
  box(-1, 12, -3, 1, 14, -3, GLASS);
}

function table({ box }, color) {
  box(-4, 4, -3, 4, 4, 3, color);
  for (const x of [-4, 4]) {
    for (const z of [-3, 3]) {
      box(x, 0, z, x, 3, z, color);
    }
  }
}

function bed({ box }, color) {
  box(-3, 0, -5, 3, 1, 5, PLANK);
  box(-3, 2, -5, 3, 2, 5, color);
  box(-2, 3, 3, 2, 3, 4, WHITE);
  box(-3, 2, 6, 3, 5, 6, PLANK);
}

function sword({ box, set }, color) {
  box(-1, 0, 0, 1, 0, 0, GOLD);
  box(0, 1, 0, 0, 4, 0, PLANK);
  box(-4, 5, 0, 4, 5, 0, GOLD);
  box(-1, 6, 0, 1, 19, 0, color);
  set(0, 20, 0, color);
}

function lamp({ box }, color) {
  box(-1, 0, -1, 1, 0, 1, color);
  box(0, 1, 0, 0, 8, 0, color);
  box(-1, 9, -1, 1, 11, 1, LAMP);
  box(-2, 12, -2, 2, 12, 2, color);
}

function star({ set }, color) {
  for (let x = -9; x <= 9; x++) {
    for (let y = -9; y <= 9; y++) {
      const turn = ((Math.atan2(x, y) / Math.PI) * 2.5 + 5) % 1;
      if (Math.hypot(x, y) <= 4 + 5.5 * (Math.abs(turn - 0.5) * 2) ** 1.6) {
        set(x, y + 8, 0, color);
      }
    }
  }
}

function arch({ box }, color) {
  for (const x of [-4, 4]) {
    box(x - 1, 0, -1, x + 1, 9, 1, color);
  }
  box(-5, 8, -1, 5, 10, 1, color);
  box(-1, 11, -1, 1, 11, 1, GOLD);
}

function animal({ box, set }, color) {
  box(-2, 4, -4, 2, 8, 5, color);
  for (const x of [-2, 2]) {
    for (const z of [-3, 4]) {
      box(x, 0, z, x, 3, z, color);
    }
    set(x, 11, -6, color);
  }
  box(-2, 7, -8, 2, 10, -5, color);
  for (const x of [-1, 1]) {
    set(x, 9, -9, BLACK);
  }
  set(0, 8, -9, PINK);
  box(0, 7, 6, 0, 9, 6, color);
}

const DRAWINGS = [
  ['A car', /\b(cars?|trucks?|van|taxi|bus|trains?|tractor|jeep|limo|vehicle)\b/, car, RED],
  ['A plane', /\b((air)?planes?|jets?|aeroplane|helicopter|glider)\b/, plane, WHITE],
  ['A rocket', /\b(rockets?|space ?ships?|missile|shuttle|ufo)\b/, rocket, WHITE],
  ['A table', /\b(tables?|desk)\b/, table, PLANK],
  ['A bed', /\bbeds?\b/, bed, BLUE],
  ['A sword', /\b(swords?|dagger|knife|blade)\b/, sword, STONE],
  ['A lamp post', /\b(lamps?|lantern|street ?light|torch|light ?post)\b/, lamp, BLACK],
  ['A star', /\bstars?\b/, star, YELLOW],
  ['An arch', /\b(arch|gate|portal|gateway|doorway)\b/, arch, STONE],
  ['An animal', /\b(animal|pet|horse|elephant|lion|tiger|giraffe|pony|deer|beast)\b/, animal, ORANGE],
];

const COLORS = [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, PINK, WHITE];

/** Somebody with a body, legs, eyes, and perhaps horns, wings and a tail, all chosen by the letters of the word. */
function sculpture({ ball, box, set }, word, wanted) {
  let dice = [...word].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 65521, 7);
  const roll = (count) => {
    dice = (dice * 75 + 74) % 65537;
    return dice % count;
  };
  const first = roll(COLORS.length);
  const main = wanted || COLORS[first];
  const other = COLORS[(first + 1 + roll(COLORS.length - 1)) % COLORS.length];
  const body = 3 + roll(3);
  const legs = 2 + roll(3);
  const middle = legs + body;
  for (const x of [-2, 2]) {
    for (const z of roll(2) ? [0] : [-2, 2]) {
      box(x, 0, z, x, middle, z, other);
    }
  }
  ball(0, middle, 0, body, main);
  const head = 2 + roll(2);
  const top = middle + body + head;
  ball(0, top, 0, head, main);
  for (const x of roll(3) ? [-1, 1] : [0]) {
    set(x, top + 1, -head - 1, LAMP);
  }
  box(-1, top - 1, -head - 1, 1, top - 1, -head - 1, BLACK);
  const horns = roll(4);
  const wings = roll(3);
  for (const side of [-1, 1]) {
    for (let i = 0; i < horns; i++) {
      set(side * (1 + Math.floor(i / 2)), top + head + 1 + i, 0, other);
    }
    for (let i = 0; i < wings * 2; i++) {
      box(side * (body + 1 + i), middle + i, 0, side * (body + 1 + i), middle + 2 + i, 1, other);
    }
  }
  for (let i = 0; i < roll(5); i++) {
    set(0, middle + Math.floor(i / 2), body + 1 + i, other);
  }
}

const FILLERS =
  /\b(please|build|make|create|imagine|dream|write|put|place|add|give|i|want|me|my|a|an|the|some|of|up|here|there)\b/g;

/** What the words are about: "build me a big zorp" is "zorp". */
const thingIn = (text) =>
  stripSize(text)
    .replace(FILLERS, ' ')
    .replace(/[^a-z0-9' -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** A drawing or a sculpture for the words, `scale` times as big as normal. Null without any words. */
export function bestTry(text, scale = 1) {
  const creature = findCreatureKey(text);
  if (creature) {
    return { ...plainStatue(creature, scale), isWild: false };
  }
  const pen = makePen();
  const color = findBlock(text);
  const [name, , draw, usual] = DRAWINGS.find(([, pattern]) => pattern.test(text)) || [];
  const thing = thingIn(text);
  if (draw) {
    // "lamp" is also the name of a block.
    draw(pen, color && color !== LAMP ? color : usual);
  } else if (thing) {
    sculpture(pen, thing, color);
  } else {
    return null;
  }
  const design = finishDesign({ name: name || `A \u201c${thing}\u201d`, cells: pen.cells.values() });
  return { ...resizeDesign(design, scale), isWild: !draw };
}

/** Is there a simple drawing or a statue for it? */
export const hasDrawing = (text) =>
  !!findCreatureKey(text) || DRAWINGS.some(([, pattern]) => pattern.test(text));

/** What to say with a sculpture. */
export function wildNote(text) {
  const thing = thingIn(text);
  return `I don\u2019t know what \u201c${thing}\u201d is, so this is my best try. To write it in blocks, put \u201cwords\u201d at the end: build ${thing} words`;
}
