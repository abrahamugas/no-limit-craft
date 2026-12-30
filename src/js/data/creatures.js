/*
 * Creature catalogue.
 *
 * What: every creature type and the words players may use for it in commands.
 * How: CREATURE_TABLE rows are [name, health, speed, body colour, accent colour, size, look, temper,
 *   words]. They are expanded into records { k key, n, hp, sp, c, c2, s, look, hos, re, owned }.
 *   look picks the model builder (biped, quad, bug, blob, float, bird, fly, tickler, cairn, hand, sprig).
 *   hos: 0 passive, 1 hostile melee, 2 hostile ranged, 3 neutral (fights back when hit).
 *   re is a word-boundary regular expression built from the words column, with optional plural.
 *   Creatures of the private dimensions also have native and part (data/natives.js).
 * Exports: CREATURES, creatureKind.
 * Careful: creature keys are saved with the world and sent to friends. The row order decides which
 *   creature a command matches first, so append rather than reorder.
 */
import { nativeOf } from './natives.js';

const CREATURE_TABLE = {
  zombie: ['Mumbler', 20, 1.7, '#8a78c9', '#ffcf5c', 1, 'biped', 1, 'zombie|mumbler'],
  skeleton: ['Rattler', 16, 1.8, '#efe6d2', '#ff7a66', 1, 'biped', 2, 'skeleton|skeliton|rattler'],
  spider: ['Skitter', 14, 2.6, '#5a3a6e', '#74e3c5', 0.8, 'bug', 1, 'spider|skitter'],
  slime: ['Glorb', 12, 1.6, '#8fe04a', '#2a5a1c', 0.9, 'blob', 1, 'slime|glorb|blob'],
  ghost: ['Wisp', 12, 1.5, '#dff6ff', '#5f7bff', 0.9, 'float', 1, 'ghost|wisp'],
  golem: ['Boulderback', 60, 1.1, '#7f86a8', '#ff9436', 1.7, 'biped', 0, 'golem|boulderback|troll'],
  dragon: ['Drakelet', 50, 3, '#d8383f', '#ffd83d', 1.5, 'fly', 1, 'dragon|drakelet'],
  robot: ['Clankbot', 30, 1.6, '#aab3c9', '#ff5fa2', 1.1, 'biped', 0, 'robot|clankbot|bot'],
  cow: ['Moofle', 14, 1.1, '#f5f0ea', '#875532', 1.1, 'quad', 0, 'cow|moofle'],
  pig: ['Snortle', 12, 1.2, '#ff9ccf', '#d8538a', 0.8, 'quad', 0, 'pig|snortle'],
  sheep: ['Fluffet', 12, 1.1, '#fff8ee', '#3a3144', 0.9, 'quad', 0, 'sheep|fluffet'],
  chicken: ['Cluckle', 6, 1.4, '#fff2c9', '#ff7a3c', 0.5, 'bird', 0, 'chicken|cluckle|bird|duck'],
  fox: ['Emberfox', 12, 2.4, '#ff8a3c', '#fff', 0.7, 'quad', 0, 'fox|emberfox'],
  cat: ['Pudding cat', 10, 2, '#ffd9a0', '#7a4a2c', 0.6, 'quad', 0, 'cat|kitten'],
  dog: ['Woofer', 14, 2.2, '#b98a5a', '#fff', 0.7, 'quad', 0, 'dog|puppy|wolf|wolves|woofer'],
  horse: ['Galloper', 22, 3, '#8a5a36', '#2a1c14', 1.3, 'quad', 0, 'horse|unicorn|galloper'],
  bee: ['Buzzle', 5, 2.4, '#ffd83d', '#26222b', 0.45, 'fly', 0, 'bee|buzzle'],
  crab: ['Pinchy', 10, 1.6, '#ff6a4a', '#fff', 0.6, 'bug', 0, 'crab|pinchy'],
  gloomcap: ['Gloomcap', 22, 1.5, '#d9c7a8', '#b0305c', 1, 'biped', 1, 'gloomcap|mushroom man'],
  thornback: ['Thornback', 18, 2.2, '#5a4a3a', '#e94fd0', 0.9, 'quad', 1, 'thornback'],
  lanternjaw: ['Lanternjaw', 16, 2, '#24506b', '#ffe14a', 1, 'float', 2, 'lanternjaw|angler'],
  cinderpup: ['Cinderpup', 14, 2.8, '#3a2430', '#ff6a1f', 0.7, 'quad', 2, 'cinderpup'],
  bogblob: ['Bogblob', 26, 1.3, '#6c5a3a', '#d8e05a', 1.4, 'blob', 1, 'bogblob|swamp monster'],
  bat: ['Clatterbat', 8, 3.2, '#4a3a6e', '#ff86b8', 0.6, 'fly', 1, 'bat|clatterbat'],
  snapper: ['Sandsnapper', 18, 2.2, '#e0b060', '#7a3f2c', 1.2, 'bug', 1, 'sandsnapper|scorpion'],
  frostimp: ['Frostimp', 12, 2.4, '#a8e4ff', '#3562d8', 0.65, 'biped', 2, 'frostimp|imp|goblin'],
  ogre: ['Grumblegut', 50, 1.3, '#c9704a', '#35506b', 1.9, 'biped', 1, 'grumblegut|ogre'],
  bear: ['Bumblebear', 30, 1.9, '#a5713f', '#ffd83d', 1.5, 'quad', 3, 'bear|bumblebear'],
  goat: ['Ramblehorn', 16, 2.2, '#e8e0d0', '#6b4a86', 0.95, 'quad', 3, 'goat|ram|ramblehorn'],
  boar: ['Tuskle', 18, 2.3, '#7a4a3c', '#fff4e6', 0.9, 'quad', 3, 'boar|tuskle'],
  stork: ['Stiltstork', 12, 2.2, '#f4f8ff', '#d8383f', 1.1, 'bird', 3, 'stork|stiltstork|ostrich'],
  stoneling: ['Stoneling', 28, 1.4, '#8b93a8', '#74e3c5', 0.8, 'biped', 3, 'stoneling|dwarf'],
  hornet: ['Zingwing', 10, 3, '#ff9436', '#3a2430', 0.6, 'fly', 3, 'hornet|wasp|zingwing'],
  rabbit: ['Hopkin', 6, 2.4, '#d9b8a0', '#fff', 0.5, 'quad', 0, 'rabbit|bunny|bunnies|hopkin'],
  deer: ['Dapple', 14, 2.6, '#c98a5a', '#5a3a22', 1.15, 'quad', 0, 'deer|dapple'],
  turtle: ['Mossback', 24, 0.7, '#6a9a5a', '#4a6a3a', 0.8, 'quad', 0, 'turtle|tortoise|mossback'],
  frog: ['Froggle', 8, 1.8, '#4fc46a', '#ffe98a', 0.55, 'blob', 0, 'frog|froggle'],
  jelly: ['Lumijelly', 8, 1, '#ff9ccf', '#fff4b0', 0.8, 'float', 0, 'jellyfish|jelly|lumijelly'],
  owl: ['Hootle', 8, 1.4, '#9a7a5a', '#ffb25c', 0.65, 'bird', 0, 'owl|hootle'],
  butterfly: ['Flutterby', 4, 2, '#8d4fd1', '#5fe3ff', 0.5, 'fly', 0, 'butterfly|butterflies|flutterby'],
  panda: ['Bambumble', 22, 1.1, '#f5f0ea', '#26222b', 1.2, 'quad', 0, 'panda|bambumble'],
  tickler: [
    'The Tickler',
    100,
    2,
    '#ff5fa2',
    '#74e3c5',
    1.5,
    'tickler',
    0,
    'tickler|torture mob|tortur\\w*|prankster',
  ],
  pinkcat: ['Rosepaw', 12, 2.2, '#f29ac0', '#ffe3ee', 0.7, 'quad', 0, 'pink cat|pink kitten|rosepaw'],
  dummy: ['Straw dummy', 30, 0, '#d1b56a', '#a8322f', 1, 'biped', 0, 'straw dummy|dummy|dummies|scarecrow'],
  // Only the Gloomroot power raises these, see OWNED below.
  cairnroot: ['Cairnroot', 120, 2.6, '#6f6a5e', '#5a3524', 2, 'cairn', 0, 'cairnroot|guardian|warden'],
  // A player that Gloomroot has corrupted (entities/servants.js).
  mossbody: ['Moss body', 120, 2.8, '#5f6f2a', '#3d4a1f', 1, 'biped', 0, 'moss body'],
  // Only the shadow power raises these, see entities/shadow-hands.js.
  shadowhand: ['Shadow hand', 20, 4.2, '#1c1430', '#6a4a9c', 1.3, 'hand', 0, 'shadow hand|dark hand'],
  // Only a plant domain or Plant Dimension grows these, see entities/snaplings.js.
  snapling: ['Snapling', 40, 3.4, '#5c8a2e', '#b8395c', 1.1, 'sprig', 0, 'snapling'],
  // The private dimensions, see data/natives.js.
  rimeling: ['Rimeling', 24, 1.7, '#cfeefa', '#5fa8d8', 0.9, 'biped', 0, 'rimeling'],
  frosthorn: ['Frosthorn', 28, 2.4, '#eaf6fb', '#7cc4e8', 1.15, 'quad', 0, 'frosthorn'],
  icefang: ['Icefang', 26, 2.9, '#8fc6e6', '#eefaff', 1.1, 'quad', 1, 'icefang'],
  shardling: ['Shardling', 22, 1.8, '#4f86b8', '#bdf1ff', 1, 'biped', 2, 'shardling'],
  frosttyrant: ['Frost Tyrant', 260, 2.3, '#5b93c4', '#dff7ff', 3, 'biped', 1, 'frost tyrant'],
  mosskin: ['Mosskin', 24, 1.6, '#7f8f35', '#5a3524', 0.9, 'biped', 0, 'mosskin'],
  rootling: ['Rootling', 22, 2.2, '#6b4430', '#a9b53c', 0.9, 'bug', 0, 'rootling'],
  gloomcrawler: ['Gloomcrawler', 26, 2.8, '#2f2a26', '#ffb84a', 1.4, 'bug', 1, 'gloomcrawler'],
  sporecaster: ['Sporecaster', 22, 1.7, '#4a3a30', '#c9a13c', 1, 'biped', 2, 'sporecaster'],
  gloomtyrant: ['Gloom Tyrant', 260, 2.2, '#3f3128', '#8a9a35', 3, 'biped', 1, 'gloom tyrant'],
  petalkin: ['Petalkin', 24, 1.7, '#7fb35a', '#f08ab0', 0.9, 'biped', 0, 'petalkin'],
  fernback: ['Fernback', 28, 2, '#8a6a42', '#4f9a48', 1, 'quad', 0, 'fernback'],
  bramblehound: ['Bramblehound', 26, 3, '#3f5a2c', '#b5324f', 1.05, 'quad', 1, 'bramblehound'],
  thornspitter: ['Thornspitter', 22, 1.7, '#5d7d34', '#e94f7f', 1, 'biped', 2, 'thornspitter'],
  thorntyrant: ['Thorn Tyrant', 260, 2.4, '#35522a', '#d63a68', 3, 'biped', 1, 'thorn tyrant'],
};

/** Creatures that always belong to a player: no eggs, no spawning by command and never wild. */
const OWNED = ['cairnroot', 'mossbody', 'shadowhand', 'snapling'];

export const CREATURES = {};
for (const key in CREATURE_TABLE) {
  const [n, hp, sp, c, c2, s, look, hos, words] = CREATURE_TABLE[key];
  const re = new RegExp('\\b(' + words + ')(s|es)?\\b');
  CREATURES[key] = {
    k: key,
    n,
    hp,
    sp,
    c,
    c2,
    s,
    look,
    hos,
    re,
    owned: OWNED.includes(key),
    ...nativeOf(key),
  };
}

export const creatureKind = (type) => (type.hos === 3 ? 'neutral' : type.hos ? 'hostile' : 'passive');
