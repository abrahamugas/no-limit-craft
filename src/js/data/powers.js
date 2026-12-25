/*
 * Power catalogue.
 *
 * What: the special abilities a player can own, and everything needed to use and show them.
 * How: POWERS holds powers with three moves (keys Z, X and C). A move is
 *     { n name, kind, wait seconds between uses, ...numbers }, and its kind says what happens:
 *     bolt    flies forwards: dmg, fx effect, speed
 *     ring    hits everything around you: dmg, fx effect, reach in blocks, heal health back per hit
 *     dash    rushes forwards, blink teleports forwards, soar flies for `time` seconds,
 *     shield  nothing hurts for `time` seconds, mend gives health back, cloak hides you from creatures,
 *     surge   fast and strong for `time` seconds,
 *     bloom   a fan-shaped blast that pushes back, raise calls the two guardians,
 *     moss    has `hold`: works for as long as the key is down (all three: player/gloomroot.js).
 *     copy, shape and revert are Mimic: copy what you see, type a shape, change back (player/form.js).
 *   `alias` is other words for exactly this power.
 *   BOOSTS are always on while owned: flying, speed, jumping, toughness and the eye.
 *   A player's owned power is a record { key, level, xp, from, ... }, see player/abilities.js. A power that
 *   somebody typed has key "own" plus its own name n, colour c and the base power whose moves it uses.
 * Exports: POWERS, BOOSTS, MAX_LEVEL, RESERVED_POWERS, isReserved, SCHOOL_POWERS, FULL_POWER,
 *   powerInfo, readPower, xpForNextLevel.
 * Careful: keys are saved with worlds and sent to friends, so never rename them.
 */
export const MAX_LEVEL = 10;

export const POWERS = {
  fire: {
    n: 'Fire',
    c: '#ff7a1f',
    c2: '#ffd25a',
    words: /\b(fire|flame|flames|lava|heat|burn(ing)?|sun|magma)\b/,
    moves: [
      { n: 'Fire bolt', kind: 'bolt', wait: 0.5, dmg: 7, fx: 'fire', speed: 32 },
      { n: 'Flame ring', kind: 'ring', wait: 4, dmg: 6, fx: 'fire', reach: 6 },
      { n: 'Fire rush', kind: 'dash', wait: 3 },
    ],
  },
  wind: {
    n: 'Wind',
    c: '#cfe9dc',
    c2: '#ffffff',
    words: /\b(wind|air|gust|tornado|storm|gravity|telekinesis|cloud)\b/,
    moves: [
      { n: 'Gust', kind: 'bolt', wait: 0.5, dmg: 3, fx: 'launch', speed: 36 },
      { n: 'Whirlwind', kind: 'ring', wait: 4, dmg: 3, fx: 'launch', reach: 8 },
      { n: 'Soar', kind: 'soar', wait: 9, time: 6 },
    ],
  },
  ice: {
    n: 'Ice',
    c: '#9fdcf2',
    c2: '#ffffff',
    words: /\b(ice|icy|frost|snow|cold|freez\w*|time|crystal)\b/,
    moves: [
      { n: 'Ice shard', kind: 'bolt', wait: 0.45, dmg: 5, fx: 'freeze', speed: 34 },
      { n: 'Frost ring', kind: 'ring', wait: 5, dmg: 3, fx: 'freeze', reach: 9 },
      { n: 'Ice armor', kind: 'shield', wait: 12, time: 5 },
    ],
  },
  water: {
    n: 'Water',
    c: '#3f9fd0',
    c2: '#bfe8f5',
    words: /\b(water|sea|ocean|wave|rain|tide|bubbles?|heal(ing)?)\b/,
    moves: [
      { n: 'Water jet', kind: 'bolt', wait: 0.3, dmg: 4, fx: 'fan', speed: 30 },
      { n: 'Tidal wave', kind: 'ring', wait: 5, dmg: 5, fx: 'launch', reach: 8 },
      { n: 'Healing rain', kind: 'mend', wait: 10 },
    ],
  },
  earth: {
    n: 'Earth',
    c: '#9c7a4c',
    c2: '#d8c09a',
    words:
      /\b(earth|rock|stone|ground|sand|metal|strength|strong|muscles?|roots?|vines?|plants?|nature|poison)\b/,
    moves: [
      { n: 'Boulder', kind: 'bolt', wait: 0.9, dmg: 11, fx: null, speed: 24, size: 2.6 },
      { n: 'Quake', kind: 'ring', wait: 6, dmg: 9, fx: 'launch', reach: 7 },
      { n: 'Stone skin', kind: 'shield', wait: 14, time: 7 },
    ],
  },
  shadow: {
    n: 'Shadow',
    c: '#4a3470',
    c2: '#9a7fd0',
    words: /\b(shadows?|dark(ness)?|night|invisib\w*|teleport\w*|ghost|ninja)\b/,
    moves: [
      { n: 'Shadow bolt', kind: 'bolt', wait: 0.4, dmg: 7, fx: 'spin', speed: 38 },
      { n: 'Shadow cloak', kind: 'cloak', wait: 14, time: 8 },
      { n: 'Shadow step', kind: 'blink', wait: 1.5 },
    ],
  },
  gloomroot: {
    n: 'Gloomroot',
    c: '#a9b53c',
    c2: '#ffb84a',
    words: /\bgloom ?roots?\b/,
    alias: /^(gloom|gloom ?roots?|moss|skulk|sculk|skull)$/,
    moves: [
      { n: 'Bloomburst', kind: 'bloom', wait: 6, dmg: 12, reach: 13 },
      { n: 'Raise guardians', kind: 'raise', wait: 4 },
      { n: 'Hold for moss', kind: 'moss', wait: 0, hold: true },
    ],
  },
  mimic: {
    n: 'Mimic',
    c: '#b48ad8',
    c2: '#f2d5ff',
    words: /\bmimic\w*\b/,
    alias:
      /^(mimic(s|ry|ing|king)?|copy ?cat|(shape ?)?shift(er|ing)?|transform(s|er|ing|ation)?|morph(s|er|ing)?)$/,
    moves: [
      { n: 'Copy what you see', kind: 'copy', wait: 1.5 },
      { n: 'Type a shape', kind: 'shape', wait: 1 },
      { n: 'Change back', kind: 'revert', wait: 0.5 },
    ],
  },
  energy: {
    n: 'Energy',
    c: '#38e0c8',
    c2: '#f2ffd0',
    words: /\b(energy|electric\w*|lightning|laser|light|thunder|plasma|power)\b/,
    moves: [
      { n: 'Energy beam', kind: 'bolt', wait: 0.3, dmg: 11, fx: null, speed: 56 },
      { n: 'Energy wave', kind: 'ring', wait: 5, dmg: 11, fx: 'launch', reach: 9 },
      { n: 'Energy surge', kind: 'surge', wait: 14, time: 8 },
    ],
  },
};

export const BOOSTS = {
  fly: { n: 'Flying', c: '#dcd2f4', note: 'double-tap Space to fly', words: /\b(fly|flying|flight)\b/ },
  speed: { n: 'Super speed', c: '#e8c040', note: 'you move much faster', words: /\b(speed|fast(er)?)\b/ },
  jump: { n: 'Super jump', c: '#f0a880', note: 'you jump much higher', words: /\b(jump(ing|s)?)\b/ },
  tough: { n: 'Toughness', c: '#a87448', note: 'half the damage', words: /\b(tough(ness)?|armor)\b/ },
  eye: {
    n: 'Energy eye',
    c: '#38e0c8',
    note: 'danger comes in slow motion, and I finds anything',
    words: /\b(eye|vision|sight)\b/,
  },
};

/** Only a headmaster can have these or give them, by command. Everybody else is refused. */
export const RESERVED_POWERS = ['gloomroot', 'mimic'];
export const isReserved = (key) => RESERVED_POWERS.includes(key);

/** The powers on the PowerSchool's register, in order. A headmaster also sees RESERVED_POWERS there. */
export const SCHOOL_POWERS = ['fire', 'wind', 'ice', 'water', 'earth', 'shadow', 'energy'];

/** Choosing energy gives all of these, at full power. Gloomroot only to a headmaster. */
export const FULL_POWER = ['energy', 'shadow', 'gloomroot', 'eye'];

/** Points needed to go from this level to the next. */
export const xpForNextLevel = (level) => 15 + level * 15;

/** Name, colours, moves (or note) for an owned power record. */
export function powerInfo(owned) {
  if (BOOSTS[owned.key]) {
    return { ...BOOSTS[owned.key], c2: '#ffffff', moves: [] };
  }
  const base = POWERS[owned.key] || POWERS[owned.base] || POWERS.energy;
  if (owned.key !== 'own') {
    return base;
  }
  const moves = base.moves.map((move, i) => ({ ...move, n: owned.n + [' bolt', ' burst', ' special'][i] }));
  return { ...base, n: owned.n, c: owned.c, moves };
}

const OWN_COLORS = ['#ff8a5c', '#7fd06a', '#e86fb0', '#6f9cf0', '#e0c04a', '#a878e0'];

/**
 * Turn typed words into a power: { key } for a known one, or { key: 'own', n, base, c } for an invented
 * one. `exact` only accepts the name of a known power as a match, so that "bubbles" stays "Bubbles".
 */
export function readPower(text, exact) {
  const words = text
    .toLowerCase()
    .replace(/[^a-z' -]/g, ' ')
    .replace(/\b(the|a|an|of|to|my|power|powers|ability|abilities|please|super)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const all = { ...BOOSTS, ...POWERS };
  const named = Object.keys(all).find(
    (key) => words === key || words === all[key].n.toLowerCase() || all[key].alias?.test(words),
  );
  if (named || !words) {
    return named ? { key: named } : null;
  }
  const boost = Object.keys(BOOSTS).find((key) => BOOSTS[key].words.test(words));
  // A reserved power is never the base of an invented one, because everybody may invent powers.
  const base = Object.keys(POWERS).find((key) => !isReserved(key) && POWERS[key].words.test(words));
  if (!exact && (boost || base)) {
    return { key: boost || base };
  }
  if (boost && !base) {
    return { key: boost };
  }
  const name = (words[0].toUpperCase() + words.slice(1)).slice(0, 20).trim();
  const sum = [...words].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return {
    key: 'own',
    n: name,
    base: base || SCHOOL_POWERS[sum % SCHOOL_POWERS.length],
    c: base ? POWERS[base].c : OWN_COLORS[sum % OWN_COLORS.length],
  };
}
