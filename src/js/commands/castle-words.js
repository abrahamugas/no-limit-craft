/*
 * What somebody wants a build to be like, from their own words.
 *
 * What: "blue walls, a gold roof, 4 floors and a chest room on the second floor" becomes a wish that
 *   commands/castle-plan.js and commands/describe.js can draw.
 * How: the text is cut into pieces at commas, "and", "with" and so on. Every piece is searched for a number of floors,
 *   rooms (ROOMS), parts of the castle with a color or material (PARTS) and extras (EXTRAS). What a color without a part
 *   is about: the first one is the walls, the second one the roof. A piece nobody understands goes into `unknown`, so
 *   that the game can say so.
 *   Any other "... room" becomes a room of the kind 'other', with those words as its label.
 *   A wish is { scale, floors or 0, rooms: [{ kind, label, floor, color }], chests or 0, isPrivate for the chests, others false when only the named rooms
 *   are wanted, never: [kinds], colors: { wall, roof, ... } as words, moat, garden, tallTowers, filled, unknown }.
 *   `floor` counts from 0, 'top' or 'each'.
 *   joinWishes() puts what somebody typed first ("a red castle") and their description together.
 * Exports: MOST_FLOORS, ROOMS, castleWish, joinWishes.
 * Careful: chests always start empty, whatever the words say. `filled` only remembers that somebody asked for more.
 */
import { sizeFrom, stripSize } from './build-size.js';
import { hasMaterial } from './castle-materials.js';

export const MOST_FLOORS = 10;
const MOST_ROOMS = 40;

const NUMBERS = {
  one: 1,
  single: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  twenty: 20,
};
const NUMBER = `\\d+|${Object.keys(NUMBERS).join('|')}`;
const toNumber = (word) => NUMBERS[word] || +word;

const ROOM = '[- ]?(?:rooms?|halls?|chambers?)';
/** [kind, its name, words for it]. More exact words first, because each word is used once. */
export const ROOMS = [
  [
    'chest',
    'chest room',
    `(?:chests?|storage|treasure|treasury|loot|vault|store|item)${ROOM}|treasury|vaults?|storage|chests?`,
  ],
  ['throne', 'throne room', `(?:throne|king'?s?|queen'?s?|royal|great)${ROOM}|thrones?`],
  ['bed', 'bedroom', `bed ?rooms?|(?:sleeping|guest)${ROOM}|beds?`],
  ['library', 'library', `librar(?:y|ies)|(?:book|reading|study)${ROOM}|book ?shel(?:f|ves)|books?`],
  ['dining', 'dining room', `(?:dining|dinner|feast|banquet|eating|food)${ROOM}`],
  ['kitchen', 'kitchen', `kitchens?|(?:cooking)${ROOM}`],
  ['dungeon', 'dungeon', `dungeons?|prisons?|jails?|(?:prison|jail|cage)${ROOM}|cells?`],
  ['armory', 'armory', `armou?r(?:y|ies)|(?:weapons?|armou?r|sword|training|battle|fighting)${ROOM}`],
  ['bath', 'bathroom', `bath ?rooms?|baths?`],
  ['pool', 'pool room', `(?:swimming )?pools?(?:${ROOM})?|swimming${ROOM}`],
  ['party', 'party room', `(?:party|dance|dancing|disco|ball|music)${ROOM}|ball ?rooms?|discos?`],
  ['garden', 'garden room', `(?:garden|plant|flower|indoor garden)${ROOM}|green ?houses?`],
  ['workshop', 'workshop', `work ?shops?|(?:craft|crafting|building|work)${ROOM}`],
  ['trap', 'trap room', `(?:trap|prank|tickle)${ROOM}`],
  ['empty', 'empty room', `(?:empty|secret|spare|big|extra)${ROOM}`],
].map(([kind, name, words]) => ({ kind, name, words }));

const PARTS = {
  wall: 'walls?|outside',
  roof: 'roof(?:s|ing)?|rooves|peaks?|tops?',
  tower: 'towers?|turrets?|spires?',
  floor: 'floors?|ground',
  glass: 'windows?',
  carpet: 'carpets?|rugs?',
};

const ORDINALS = {
  ground: 0,
  bottom: 0,
  first: 0,
  '1st': 0,
  second: 1,
  '2nd': 1,
  third: 2,
  '3rd': 2,
  fourth: 3,
  '4th': 3,
  fifth: 4,
  '5th': 4,
  sixth: 5,
  '6th': 5,
  top: 'top',
  last: 'top',
  highest: 'top',
};
const ON_FLOOR = new RegExp(
  `\\b(?:(?:on|in|at) )?(?:the )?(?:(${Object.keys(ORDINALS).join('|')}) (?:floor|stor(?:e)?y|level)|(downstairs|upstairs)|(?:every|each|all(?: the)?) (?:floors?|stor(?:e)?y|stories|levels?))\\b`,
);
const FLOORS = new RegExp(`\\b(${NUMBER})[- ]?(?:floors?|stor(?:e)?ys?|stories|storied|levels?|layers?)\\b`);

const CUTS = /\s*(?:[,.;!&+]|\b(?:and|with|but|plus|also|has|have|having|then)\b)\s*/;
const FILLERS = new RegExp(
  `\\b(?:an?|the|it|its|it's|is|are|be|my|me|i|to|of|in|on|at|for|so|like|want|wants|would|should|can|could|you|please|some|lots?|many|more|very|really|super|made|make|build|create|give|put|add|place|imagine|dream|that|this|there|here|all|every|each|one|out|color(?:ed)?|colour(?:ed)?|castles?|forts?|fortress|palaces?|nice|cool|pretty|beautiful|normal|rooms?|inside|just|only|other|others|else|no|not|without|snow|plants?|ones?|where|store|keep|things?|stuff|look(?:s|ing)?|blocks?|igloos?|houses?|homes?|huts?|cabins?|pyramids?|${NUMBER})\\b`,
  'g',
);

/** Read one piece and take out what was understood. */
function readRooms(piece, wish, isUnwanted) {
  const place = piece.match(ON_FLOOR);
  let floor;
  if (place) {
    piece = piece.replace(ON_FLOOR, ' ');
    floor = place[1] ? ORDINALS[place[1]] : place[2] ? (place[2] === 'upstairs' ? 1 : 0) : 'each';
  }
  const found = [];
  for (const { kind, words } of ROOMS) {
    const pattern = new RegExp(`\\b(?:(${NUMBER}) (?:[a-z]+ )?)?(${words})(?![a-z])`);
    for (let match; (match = piece.match(pattern));) {
      piece = piece.replace(pattern, ' ');
      const count = match[1] ? toNumber(match[1]) : 1;
      if (isUnwanted) {
        wish.never.push(kind);
      } else if (kind === 'chest' && /^chests?$/.test(match[2])) {
        // "10 chests" says how many go into the chest room.
        wish.chests = match[1] ? Math.min(200, count) : wish.chests;
        wish.wantsChests = true;
      } else {
        for (let i = 0; i < Math.min(count, MOST_ROOMS); i++) {
          found.push({ kind, floor });
        }
      }
    }
  }
  // "a cat room": any other kind of room is made as well as the game can.
  const other = piece.match(
    /\b(?!no\b|the\b|an?\b|my\b|more\b|other\b|every\b|each\b|all\b|some\b|many\b|lots\b|of\b|\d)([a-z']+) rooms?\b/,
  );
  if (other && !isUnwanted && !NUMBERS[other[1]]) {
    const count = piece.match(new RegExp(`\\b(${NUMBER}) ${other[1]} rooms\\b`));
    piece = piece.replace(other[0], ' ');
    for (let i = 0; i < Math.min(count ? toNumber(count[1]) : 1, MOST_ROOMS); i++) {
      found.push({ kind: 'other', label: other[1], floor });
    }
  }
  if (place && !found.length) {
    // "a chest room, on the second floor"
    wish.rooms
      .filter((room) => room.floor === undefined)
      .slice(-1)
      .forEach((room) => (room.floor = floor));
  }
  wish.rooms.push(...found);
  return { rest: piece, found };
}

export function castleWish(text) {
  const wish = {
    scale: 0,
    floors: 0,
    rooms: [],
    chests: 0,
    isPrivate: false,
    others: true,
    never: [],
    colors: {},
    moat: '',
    garden: false,
    tallTowers: false,
    filled: false,
    unknown: [],
  };
  let words = text
    .toLowerCase()
    .replace(/[\u2019]/g, "'")
    .replace(/\s+/g, ' ');
  wish.filled =
    /\b(?:full|filled|stuff|loot|items?|things?)\b[^,.]*\b(?:chests?|it|them)\b|\bchests?\b[^,.]*\b(?:full|filled|stuff|loot)\b/.test(
      words,
    );
  if (
    /\b(?:private|locked|secret|own)\b[^,.]*\bchests?\b|\bchests?\b[^,.]*\b(?:private|locked)\b/.test(words)
  ) {
    wish.isPrivate = true;
    words = words.replace(/\b(?:private|locked|secret|own)\b/g, ' ').replace(/\s+/g, ' ');
  }
  words = words.replace(/\b(?:regular|normal|shared|public) (?=chests?\b)/g, '');
  wish.others = !/\b(?:only|just|nothing else|no other rooms?|(?:rest|others?) empty)\b/.test(words);
  // "not pink" is no wish for pink.
  words = words.replace(/\b(?:not|isn't|never)(?: an?)? [a-z]+\b/g, ' ');
  const plain = [];
  let lastMaterial = '';
  for (let piece of words.split(CUTS).filter(Boolean)) {
    const whole = piece.trim();
    const isUnwanted = /^(?:.*\b)?(?:no|without|don't)\b/.test(piece);
    const floors = piece.match(FLOORS);
    if (floors) {
      wish.floors = Math.min(MOST_FLOORS, Math.max(1, toNumber(floors[1])));
      piece = piece.replace(FLOORS, ' ');
    }
    const { rest, found } = readRooms(piece, wish, isUnwanted);
    let isKnown = !!floors || found.length > 0 || rest !== piece;
    piece = rest;

    const moat = piece.match(
      /\b(?:(lava|fire|slime|water) )?(?:moat|river)\b(?: (?:of|full of) (lava|water|slime))?/,
    );
    if (moat) {
      wish.moat = isUnwanted
        ? ''
        : /lava|fire/.test(moat[0])
          ? 'lava'
          : /slime/.test(moat[0])
            ? 'slime'
            : 'water';
      piece = piece.replace(moat[0], ' ');
      isKnown = true;
    }
    if (/\b(?:gardens?|trees?|flowers?|fountains?|court ?yards?)\b/.test(piece)) {
      wish.garden = !isUnwanted;
      piece = piece.replace(/\b(?:gardens?|trees?|flowers?|fountains?|court ?yards?)\b/g, ' ');
      isKnown = true;
    }
    const parts = Object.keys(PARTS).filter((part) => new RegExp(`\\b(?:${PARTS[part]})\\b`).test(piece));
    if (parts.includes('tower') && /\b(?:tall|high|giant|huge|big|long)(?:er)?\b/.test(piece)) {
      wish.tallTowers = true;
    }
    const noSize = stripSize(piece);
    const hasOne =
      !isUnwanted && hasMaterial(noSize.replace(new RegExp(`\\b(?:${PARTS.floor})\\b`, 'g'), ' '));
    if (hasOne) {
      lastMaterial = noSize;
    }
    if (parts.length) {
      isKnown = true;
      // "a gold roof and towers"
      if (lastMaterial) {
        parts.forEach((part) => (wish.colors[part] = lastMaterial));
      }
    } else if (hasOne && found.length) {
      found.forEach((room) => (room.color = noSize));
    } else if (hasOne && rest === whole) {
      plain.push(noSize);
      isKnown = true;
    } else if (hasOne && floors) {
      plain.push(noSize);
    }
    if (!parts.length && !found.length && sizeFrom(piece)) {
      wish.scale = Math.max(wish.scale, sizeFrom(piece));
      isKnown = true;
    }
    if (!isKnown && noSize.replace(FILLERS, ' ').replace(/[^a-z0-9]/g, '').length > 1) {
      wish.unknown.push(whole);
    }
  }
  if (plain[0] && !wish.colors.wall) {
    wish.colors.wall = plain.shift();
  }
  if (plain[0] && !wish.colors.roof) {
    wish.colors.roof = plain.shift();
  }
  return wish;
}

/** One wish out of two. Where they differ the second one counts. */
export const joinWishes = (first, second) => ({
  scale: second.scale || first.scale,
  floors: second.floors || first.floors,
  rooms: [...first.rooms, ...second.rooms],
  chests: second.chests || first.chests,
  wantsChests: first.wantsChests || second.wantsChests,
  isPrivate: first.isPrivate || second.isPrivate,
  others: first.others && second.others,
  never: [...first.never, ...second.never],
  colors: { ...first.colors, ...second.colors },
  moat: second.moat || first.moat,
  garden: first.garden || second.garden,
  tallTowers: first.tallTowers || second.tallTowers,
  filled: first.filled || second.filled,
  unknown: second.unknown,
});
