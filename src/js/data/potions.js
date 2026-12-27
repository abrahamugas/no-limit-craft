/*
 * Potions by their words.
 *
 * What: turns what somebody typed at the Potion Table into the effects of a potion, without asking anybody.
 * How: WORDS lists words and the effects (data/effects.js) they stand for. readPotion() adds up every word it knows:
 *     null                         nothing was typed
 *     { n, effects }               all of it was understood
 *     { n, effects, unknown }      some or all of the words are not in the list; player/potion-lookup.js asks Claude
 *   Small words like "a potion of" don't count.
 * Exports: readPotion, POTION_IDEAS.
 * Careful: put words in the singular; an s at the end is ignored. Keep the ideas in the list understood.
 */
import { GOOD, BAD, EFFECTS } from './effects.js';

const WORDS = [
  [
    'speed speedy fast faster quick quickness swift swiftness haste sugar coffee lightning cheetah zoom',
    'speed',
  ],
  ['jump jumping leap leaping hop bounce bouncy spring frog rabbit kangaroo', 'jump'],
  ['strength strong stronger power powerful muscle might rage berserk bear giant', 'strength'],
  [
    'guard protection protect shield armor armour resistance defense defence tough stone rock iron turtle',
    'guard',
  ],
  ['regeneration regenerate regen life honey soup phoenix', 'regen'],
  ['flight fly flying wing levitation levitate float feather bird cloud', 'flight'],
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
  ['luck lucky best everything ultimate super hero', GOOD.join(' ')],
  // The God Potion: stronger, faster and higher, but no flying or healing, and shadows hurt.
  ['god godly', 'speed jump strength shadowed'],
  ['worst curse cursed evil nightmare', BAD.join(' ')],
  ['snow winter cold frost', 'slow stuck'],
  ['storm thunder', 'speed launch'],
  ['sun light glow', 'sight'],
  ['dream', 'flight regen'],
  ['ninja', 'speed jump hidden'],
  ['knight', 'guard strength'],
];
/** Two words that mean something else together. */
const PAIRS = [
  [/\b(fire|lava|heat)[ -]?(resistance|proof|resistant|protection|immunity)\b/g, 'fireproof'],
  [/\bslow falling\b/g, 'flight'],
  [/\bnight vision\b/g, 'sight'],
  [/\b(instant|full) (health|healing)\b/g, 'heal'],
  [/\b(all|every|everything) (the )?good( effects?| things?)?\b/g, 'best'],
  [/\b(all|every|everything) (the )?bad( effects?| things?)?\b/g, 'worst'],
];
const SMALL =
  /\b(a|an|the|of|and|or|with|to|for|that|which|makes?|you|me|my|them|really|very|so|some|potions?|elixirs?|brews?|drinks?|tonics?|juice|bottles?|please|can|be|get|give|gives|effects?)\b/g;

const meanings = new Map(
  WORDS.flatMap(([words, effects]) => words.split(' ').map((word) => [word, effects.split(' ')])),
);
const lookUp = (word) => meanings.get(word) || meanings.get(word.replace(/s$/, ''));

export const POTION_IDEAS = [
  'god',
  'speed',
  'flight',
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
  PAIRS.forEach(([pattern, word]) => (words = words.replace(pattern, word)));
  const content = words
    .replace(SMALL, ' ')
    .split(/[\s-]+/)
    .filter(Boolean);
  if (!content.length) {
    return null;
  }
  const effects = new Set(
    content.flatMap((word) => (Object.hasOwn(EFFECTS, word) ? [word] : lookUp(word) || [])),
  );
  const unknown = content.some((word) => !Object.hasOwn(EFFECTS, word) && !lookUp(word));
  return { n: n || words, effects: [...effects], ...(unknown ? { unknown: true } : {}) };
}
