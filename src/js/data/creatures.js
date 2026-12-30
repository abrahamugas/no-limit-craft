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
  rimeling: ['Rimeling', 24, 1.7, '#f2f8fb', '#5fa8d8', 0.95, 'biped', 0, 'rimeling'],
  frosthorn: ['Frosthorn', 28, 2.4, '#d9e8f0', '#9fe3ff', 1.05, 'quad', 0, 'frosthorn'],
  waddlefrost: ['Waddlefrost', 20, 1.5, '#2f4459', '#ff9436', 0.85, 'bird', 0, 'waddlefrost|penguin'],
  floekin: ['Floekin', 26, 1.9, '#a9c2d2', '#6d8494', 1, 'quad', 0, 'floekin|seal'],
  snowback: ['Snowback', 60, 1.6, '#c3d6e2', '#fff4dc', 1.5, 'quad', 0, 'snowback|mammoth'],
  icefang: ['Icefang', 26, 2.9, '#8fc6e6', '#dff7ff', 1.15, 'quad', 1, 'icefang'],
  shardling: ['Shardling', 22, 1.8, '#4f86b8', '#bdf1ff', 1, 'biped', 2, 'shardling'],
  frostcoil: ['Frostcoil', 34, 2.6, '#5b93c4', '#d3f4ff', 1.3, 'bug', 1, 'frostcoil'],
  hailback: ['Hailback', 26, 1.6, '#6c8ca6', '#e6faff', 1, 'blob', 2, 'hailback'],
  rimewalker: ['Rimewalker', 30, 2.4, '#3d5f80', '#bdf1ff', 1.35, 'biped', 1, 'rimewalker'],
  frosttyrant: ['Glacier Gorilla', 280, 2.6, '#7d95a8', '#c9f1ff', 2.7, 'biped', 1, 'glacier gorilla'],
  frostknight: ['Rime Knight', 280, 2.4, '#4a6f94', '#c9f1ff', 2.5, 'biped', 1, 'rime knight|ice knight'],
  frostmaw: ['Frostmaw', 280, 0.5, '#5b93c4', '#d3f4ff', 2.9, 'sprig', 1, 'frostmaw'],
  mosskin: ['Mosskin', 24, 1.6, '#7f8f35', '#5a3524', 0.95, 'biped', 0, 'mosskin'],
  rootling: ['Rootling', 22, 2.2, '#6b4430', '#a9b53c', 0.95, 'bug', 0, 'rootling'],
  capling: ['Capling', 20, 1.8, '#e6d6b0', '#c9622e', 0.85, 'biped', 0, 'capling'],
  lanternsnail: ['Lanternsnail', 34, 1, '#a99a6a', '#7a4a2c', 1, 'bug', 0, 'lanternsnail|snail'],
  stumpback: ['Stumpback', 60, 1.3, '#7f8f4a', '#6b4430', 1.3, 'quad', 0, 'stumpback'],
  gloomcrawler: ['Gloomcrawler', 26, 2.8, '#2f2a26', '#ffb84a', 1.4, 'bug', 1, 'gloomcrawler'],
  sporecaster: ['Sporecaster', 22, 1.7, '#4a3a30', '#e0b84a', 1.05, 'biped', 2, 'sporecaster'],
  mudmaw: ['Mudmaw', 32, 2.2, '#5f4f33', '#b8a878', 1.15, 'quad', 1, 'mudmaw'],
  hollowbark: ['Hollowbark', 36, 2.1, '#3f3128', '#ffb84a', 1.3, 'biped', 1, 'hollowbark'],
  rotwing: ['Rotwing', 18, 3, '#8f8266', '#ffb84a', 1.1, 'fly', 1, 'rotwing'],
  gloomape: ['Rotback Gorilla', 280, 2.4, '#4f4338', '#7f8f35', 2.7, 'biped', 1, 'rotback gorilla|rotback'],
  gloomtyrant: ['Gloom Knight', 280, 2.3, '#54473d', '#8a9a35', 2.5, 'biped', 1, 'gloom knight'],
  gloommaw: ['Gloommaw', 280, 0.5, '#4f4a2c', '#7f8f35', 2.9, 'sprig', 1, 'gloommaw'],
  petalkin: ['Petalkin', 24, 1.7, '#7fb35a', '#f08ab0', 0.95, 'biped', 0, 'petalkin'],
  fernback: ['Fernback', 28, 2, '#a07a48', '#4f9a48', 1.1, 'quad', 0, 'fernback'],
  dewbug: ['Dewbug', 26, 1.8, '#2f2a3a', '#e0446a', 0.95, 'bug', 0, 'dewbug|ladybug'],
  hopleaf: ['Hopleaf', 20, 2.6, '#8cc763', '#f3f0cf', 0.9, 'quad', 0, 'hopleaf'],
  stemstrider: ['Stemstrider', 26, 2.6, '#74ab48', '#ff7a66', 1.15, 'bird', 0, 'stemstrider'],
  bramblehound: ['Bramblehound', 26, 3, '#3f5a2c', '#d63a5c', 1.1, 'quad', 1, 'bramblehound'],
  thornspitter: ['Thornspitter', 22, 1.7, '#5d7d34', '#e94f7f', 1, 'biped', 2, 'thornspitter'],
  vinecoil: ['Vinecoil', 24, 2.5, '#55802f', '#d63a68', 1.15, 'bug', 1, 'vinecoil'],
  stingbloom: ['Stingbloom', 18, 2.6, '#3a4a24', '#d63a68', 1.1, 'fly', 2, 'stingbloom'],
  burrball: ['Burrball', 28, 2.3, '#54702c', '#d9c98a', 1, 'blob', 1, 'burrball'],
  thornape: ['Bramble Gorilla', 280, 2.7, '#4c6b35', '#d63a68', 2.7, 'biped', 1, 'bramble gorilla'],
  thornknight: ['Rose Knight', 280, 2.6, '#4f7a3a', '#d63a68', 2.5, 'biped', 1, 'rose knight'],
  thorntyrant: ['Thornmaw', 280, 0.5, '#5c9a35', '#d63a68', 2.9, 'sprig', 1, 'thornmaw'],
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
