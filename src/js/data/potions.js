/*
 * Potions by their words.
 *
 * What: turns what somebody typed at the Potion Table into the effects of a potion, without asking anybody.
 * How: WORDS lists words and the effects (data/effects.js) they stand for. readPotion() adds up every word it knows:
 *     null                         nothing was typed
 *     { n, effects }               all of it was understood
 *     { n, effects, unknown }      some or all of the words are not in the list; player/potion-lookup.js asks Claude
 *     { n, effects, flying }       it asks for flying, which no potion does; the lookup says so
 *     { n, effects, tooMuch }      it asks for everything at once, or for more good things than MOST_GOOD
 *   Small words like "a potion of" don't count.
 * Exports: readPotion, POTION_IDEAS.
 * Careful: put words in the singular; an s at the end is ignored. Keep the ideas in the list understood.
 */
import { BAD, EFFECTS, GOOD, MOST_GOOD } from './effects.js';

const WORDS = [
  [
    'speed speedy fast faster quick quickness swift swiftness haste sugar coffee lightning cheetah zoom',
    'speed',
  ],
  ['jump jumping leap leaping hop bounce bouncy spring feather bird cloud frog rabbit kangaroo', 'jump'],
  ['strength strong stronger power powerful muscle might rage berserk bear giant', 'strength'],
  [
    'guard protection protect shield armor armour resistance defense defence tough stone rock iron turtle',
    'guard',
  ],
  ['regeneration regenerate regen life honey soup phoenix', 'regen'],
  ['invisibility invisible unseen hidden hiding hide stealth ghost chameleon', 'hidden'],
  ['fireproof lavaproof cooling', 'fireproof'],
  ['sight vision night owl cat carrot seeing', 'sight'],
  ['slow slower slowness snail sloth tired lazy', 'slow'],
  ['weak weaker weakness feeble noodle', 'weak'],
  ['poison poisonous poisoned venom venomous toxic toxin snake spider sick sickness rotten', 'poison'],
  ['burn burning fire flame lava hot spicy chili pepper dragon', 'burn'],
  ['dizzy dizziness confusion confuse confused nausea spinning backward backwards reverse silly', 'dizzy'],
  ['blind blindness dark darkness ink fog', 'blind'],
  ['heavy heaviness weight anvil lead', 'heavy'],
  ['fragile glass brittle paper eggshell', 'fragile'],
  ['freeze freezing frozen ice stuck glue sleep sleeping paralysis paralyze statue web', 'stuck'],
  ['heal healing health healthy medicine', 'heal'],
  ['cure antidote milk clean cleansing water purity', 'cure'],
  ['harm harming hurt damage pain death deadly doom explosion explosive boom bomb', 'harm'],
  ['launch rocket trampoline throw geyser', 'launch'],
  ['home homesick return recall spawn', 'home'],
  ['worst curse cursed evil nightmare', BAD.join(' ')],
  ['snow winter cold frost', 'slow stuck'],
  ['storm thunder', 'speed launch'],
  ['sun light glow', 'sight'],
  ['dream', 'regen'],
  ['ninja', 'speed hidden'],
  ['knight', 'guard strength'],
];
/** Two words that mean something else together. */
const PAIRS = [
  [/\b(fire|lava|heat)[ -]?(resistance|proof|resistant|protection|immunity)\b/g, 'fireproof'],
  [/\bnight vision\b/g, 'sight'],
  [/\b(instant|full) (health|healing)\b/g, 'heal'],
  [/\b(all|every|everything) (the )?good( effects?| things?)?\b/g, 'best'],
  [/\b(all|every|everything) (the )?bad( effects?| things?)?\b/g, 'worst'],
];
/** Nobody can fly by a potion, so these are never brewed and never go to Claude. */
const FLYING = /\b(flight|fly|flies|flying|flyer|wings?|levitat\w*|float(ing)?|hover(ing)?|slow falling)\b/;
/** Words for a potion that does everything, which there isn't. "Super speed" is just speed. */
const ALL_IN_ONE =
  /\b(gods?|godly|godlike|super|superman|superhero|ultra|mega|ultimate|omnipotent|overpowered|op|best|everything|all|hero|luck|lucky)\b/g;
const SMALL =
  /\b(a|an|the|of|and|or|with|to|for|that|which|makes?|you|me|my|them|really|very|so|some|potions?|elixirs?|brews?|drinks?|tonics?|juice|bottles?|please|can|be|get|give|gives|effects?)\b/g;

const meanings = new Map(
  WORDS.flatMap(([words, effects]) => words.split(' ').map((word) => [word, effects.split(' ')])),
);
const lookUp = (word) => meanings.get(word) || meanings.get(word.replace(/s$/, ''));

export const POTION_IDEAS = [
  'speed',
  'strength',
  'healing',
  'fire resistance',
  'poison',
  'dizziness',
  'blindness',
  'freezing',
  'launch',
];

export function readPotion(text) {
  let words = String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  const n = words.replace(/^(an? |the )?(potions?|elixirs?|brews?) (of )?/, '').replace(/ potions?$/, '');
  const flying = FLYING.test(words);
  PAIRS.forEach(([pattern, word]) => (words = words.replace(pattern, word)));
  const wantsAll = words.search(ALL_IN_ONE) >= 0;
  const content = words
    .replace(ALL_IN_ONE, ' ')
    .replace(SMALL, ' ')
    .split(/[\s-]+/)
    .filter(Boolean);
  if (!content.length) {
    return wantsAll ? { n: n || words, effects: [], tooMuch: true } : null;
  }
  const effects = new Set(
    content.flatMap((word) => (Object.hasOwn(EFFECTS, word) ? [word] : lookUp(word) || [])),
  );
  const unknown = content.some((word) => !Object.hasOwn(EFFECTS, word) && !lookUp(word));
  const tooMuch = [...effects].filter((key) => GOOD.includes(key)).length > MOST_GOOD;
  return {
    n: n || words,
    effects: [...effects],
    ...(unknown ? { unknown: true } : {}),
    ...(flying ? { flying } : {}),
    ...(tooMuch ? { tooMuch } : {}),
  };
}
