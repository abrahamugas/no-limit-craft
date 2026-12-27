/*
 * What potions and curses do to a body.
 *
 * What: every effect somebody can be under, good or bad, with its name and colour.
 * How: EFFECTS[key] is { n name, c colour, good, says }. An effect lasts a number of seconds. The ones with `once`
 *   happen in a moment instead. player/effects.js carries them out for the local player and is the place to look for
 *   what each one changes.
 *   Only a Demon has more than MOST_GOOD good effects at once from one thing: limitPotion() cuts a potion down.
 *   GOOD are the effects of a Demon, BAD those that a Demon's hit gives.
 * Exports: EFFECTS, GOOD, BAD, MOST_GOOD, DEMON_SECONDS, cleanEffects, limitPotion.
 * Careful: keys are sent to friends, so never rename them. To add one: a line here, words for it in data/potions.js,
 *   and what it does in player/effects.js.
 */
export const EFFECTS = {
  speed: { n: 'Speed', c: '#7fe3ff', good: 1, says: 'run and fly much faster' },
  jump: { n: 'High jump', c: '#b8f06a', good: 1, says: 'jump much higher' },
  strength: { n: 'Strength', c: '#ff9a4d', good: 1, says: 'hits do nearly double damage' },
  guard: { n: 'Stone skin', c: '#c9b79a', good: 1, says: 'only half the damage from hits' },
  regen: { n: 'Healing', c: '#ff8fb4', good: 1, says: 'health comes back all the time' },
  hidden: { n: 'Unseen', c: '#a9b6c9', good: 1, says: 'creatures cannot see them' },
  fireproof: { n: 'Fireproof', c: '#ffc14d', good: 1, says: 'fire and lava do nothing' },
  sight: { n: 'Night sight', c: '#fff3a0', good: 1, says: 'sees in the dark' },

  slow: { n: 'Slowness', c: '#7a8aa8', says: 'walk at half speed' },
  weak: { n: 'Weakness', c: '#8f7f8a', says: 'hits do half the damage' },
  poison: { n: 'Poison', c: '#7fae3c', says: 'lose health all the time' },
  burn: { n: 'Burning', c: '#ff6a1f', says: 'on fire until they are in water' },
  dizzy: { n: 'Dizziness', c: '#d58fe0', says: 'left is right and forwards is backwards' },
  blind: { n: 'Blindness', c: '#4a4458', says: 'can hardly see anything' },
  heavy: { n: 'Heaviness', c: '#6d6a72', says: 'too heavy to jump' },
  fragile: { n: 'Glass skin', c: '#cfe9ee', says: 'more damage from hits' },
  stuck: { n: 'Stuck', c: '#9fdcf2', once: 1, says: 'frozen to the spot for a few seconds' },

  heal: { n: 'Full health', c: '#ff5f7a', once: 1, good: 1, says: 'full health at once' },
  cure: { n: 'Cure', c: '#f3efff', once: 1, good: 1, says: 'takes every bad effect away' },
  harm: { n: 'Harm', c: '#8a1f2d', once: 1, says: 'half of their health gone at once' },
  launch: { n: 'Launch', c: '#f2d24a', once: 1, says: 'thrown high into the air, but not flying' },
  home: { n: 'Way home', c: '#74e3c5', once: 1, says: 'back to where they start' },
};

const lasting = (good) =>
  Object.keys(EFFECTS).filter((key) => !!EFFECTS[key].good === good && !EFFECTS[key].once);

export const GOOD = lasting(true);
export const BAD = [...lasting(false), 'stuck'];

/** Only known effects, each once. The list may come from Claude or from a friend. */
export const cleanEffects = (list) =>
  [...new Set(Array.isArray(list) ? list : [])].filter(
    (key) => typeof key === 'string' && Object.hasOwn(EFFECTS, key),
  );

/** No potion does everything: this many good things that last, at most. */
export const MOST_GOOD = 2;

/** A potion from Claude, a friend or an older version of the game: known effects, without the good ones too many. */
export function limitPotion(list) {
  const effects = cleanEffects(list);
  const tooMany = effects.filter((key) => GOOD.includes(key)).slice(MOST_GOOD);
  return effects.filter((key) => !tooMany.includes(key));
}

/** How long somebody stays a Demon (player/demon.js). */
export const DEMON_SECONDS = 600;
