/*
 * Weapon catalogue.
 *
 * What: every built-in weapon.
 * How: WEAPON_TABLE rows are [name, damage, reach or shot speed, cooldown seconds, shape, colour, effect].
 *   They are expanded into records { n, dmg, r, cd, shape, col, fx, shot }. A reach of 16 or more makes
 *   the weapon a ranged one (shot: true) and r is then the projectile speed.
 *   entities/weapon-art.js draws each shape.
 *   The rows of FOUND can only be found, dropped or crafted, never picked from the Items screen, given or copied (found: 1).
 *   Sparkstone, as a tool or as the plain stone in your hand, beats everything in one hit (BEATS_ALL),
 *   except a Cairnroot: that takes the pickaxe and five hits, see entities/creatures.js. The sword is the
 *   quickest of the three, the spear reaches farthest, and the pickaxe also breaks any block in one hit,
 *   up to 10 x 10 of them (player/mining-size.js).
 * Exports: WEAPONS, BEATS_ALL, RAW_SPARKSTONE, isFree.
 * Careful: invented weapons are added to WEAPONS at run time under keys starting with "x" and are saved
 *   with the world using the same record shape, so do not rename the record fields.
 */
const WEAPON_TABLE = {
  sword: ['Sword', 6, 4, 0.35, 'blade', '#cfe3f5'],
  dagger: ['Dagger', 4, 3, 0.15, 'short', '#e5e9f2'],
  greatsword: ['Greatsword', 11, 5, 0.8, 'big', '#a9bfd9'],
  katana: ['Curved sword', 7, 4.5, 0.25, 'blade', '#ffd1dc'],
  axe: ['Battle axe', 9, 4, 0.6, 'axe', '#b8c2cf'],
  hammer: ['War hammer', 12, 4, 0.9, 'hammer', '#8b93a8', 'launch'],
  mace: ['Mace', 8, 4, 0.5, 'mace', '#9aa0b5'],
  spear: ['Spear', 7, 6.5, 0.5, 'pole', '#e8d28a'],
  trident: ['Trident', 8, 6.5, 0.55, 'fork', '#58d1c0'],
  scythe: ['Scythe', 9, 5, 0.6, 'scythe', '#d8d2ef'],
  club: ['Wooden club', 5, 4, 0.45, 'mace', '#a5713f'],
  whip: ['Whip', 3, 8, 0.4, 'pole', '#7a4a2c', 'spin'],
  fish: ['Floppy fish', 2, 4, 0.2, 'fish', '#6fb8ff', 'tickle'],
  feather: ['Tickle feather', 0, 5, 0.2, 'pole', '#ffb3e6', 'tickle'],
  lightsword: ['Glow blade', 10, 4.5, 0.25, 'blade', '#74ffcf'],
  bow: ['Bow', 7, 34, 0.5, 'bow', '#b06a33'],
  crossbow: ['Crossbow', 10, 44, 0.9, 'gun', '#8a5a36'],
  slingshot: ['Slingshot', 3, 28, 0.25, 'fork', '#b06a33'],
  boomerang: ['Boomerang', 5, 24, 0.6, 'scythe', '#ffb25c'],
  star: ['Throwing star', 4, 36, 0.18, 'mace', '#cdd5e3'],
  firestaff: ['Fire staff', 9, 26, 0.5, 'staff', '#ff6a1f', 'fire'],
  icestaff: ['Ice staff', 4, 28, 0.45, 'staff', '#7fe0ff', 'freeze'],
  windstaff: ['Wind staff', 1, 30, 0.5, 'staff', '#d9fff2', 'launch'],
  magicwand: ['Shrink wand', 0, 30, 0.5, 'staff', '#ff9436', 'shrink'],
  bomb: ['Confetti bomb launcher', 8, 20, 1, 'gun', '#e94fd0', 'boom'],
  pie: ['Pie thrower', 2, 24, 0.4, 'gun', '#c9835a', 'tickle'],
  bubble: ['Bubble blaster', 1, 16, 0.2, 'gun', '#8fdcff', 'fan'],
  growwand: ['Grow wand', 0, 30, 0.5, 'staff', '#3fae4c', 'grow'],
  rapier: ['Rapier', 5, 5.2, 0.18, 'thin', '#eef3ff'],
  saber: ['Storm saber', 8, 4.5, 0.3, 'blade', '#8d9bff', 'launch'],
  broad: ['Broadsword', 9, 4.6, 0.5, 'big', '#d7c38f'],
  crystalblade: ['Crystal blade', 11, 4.6, 0.4, 'blade', '#b46bff'],
  emberblade: ['Ember blade', 9, 4.5, 0.4, 'blade', '#ff6a1f', 'fire'],
  frostblade: ['Frost blade', 8, 4.5, 0.4, 'blade', '#7fe0ff', 'freeze'],
  candyblade: ['Candy cane sword', 6, 4.5, 0.3, 'blade', '#ff9ccf', 'dance'],
  twin: ['Twin daggers', 5, 3.4, 0.1, 'claw', '#cfd6e6'],
  claws: ['Badger claws', 6, 3.2, 0.14, 'claw', '#ffd83d'],
  halberd: ['Halberd', 10, 6, 0.65, 'axe', '#9fb3c9'],
  lance: ['Lance', 12, 8, 1, 'thin', '#ff7a66', 'launch'],
  hatchet: ['Hatchet', 5, 3.6, 0.25, 'axe', '#d98a55'],
  pickaxe: ['Mining pick', 6, 4, 0.35, 'scythe', '#7f86a8'],
  quake: ['Quake maul', 16, 4.5, 1.2, 'hammer', '#8d4fd1', 'launch'],
  flail: ['Star flail', 9, 5.5, 0.55, 'mace', '#ffc93c', 'spin'],
  anchor: ['Ship anchor', 14, 4.5, 1.1, 'fork', '#59616e'],
  saw: ['Buzz disc blade', 7, 4, 0.12, 'disc', '#c5cbd9'],
  pan: ['Frying pan', 6, 4, 0.4, 'disc', '#3a3144', 'spin'],
  spoon: ['Giant spoon', 5, 4.6, 0.35, 'mace', '#f0d9a8'],
  broom: ['Bristle broom', 3, 5.5, 0.3, 'pole', '#e0a04a', 'launch'],
  umbrella: ['Battle umbrella', 5, 5, 0.35, 'pole', '#35b79a', 'fan'],
  pillow: ['Pillow', 1, 4, 0.2, 'hammer', '#fff4e6', 'launch'],
  carrot: ['Mega carrot', 5, 4.5, 0.3, 'thin', '#ff9436'],
  guitar: ['Rock guitar', 7, 4.5, 0.45, 'hammer', '#d8383f', 'dance'],
  longbow: ['Longbow', 11, 46, 0.8, 'bow', '#6b4a86'],
  emberbow: ['Ember bow', 8, 36, 0.5, 'bow', '#ff6a1f', 'fire'],
  frostbow: ['Frost bow', 6, 36, 0.5, 'bow', '#7fe0ff', 'freeze'],
  repeater: ['Quick crossbow', 4, 40, 0.12, 'gun', '#a5713f'],
  chakram: ['Chakram', 7, 30, 0.4, 'disc', '#74e3c5'],
  dart: ['Dart pipe', 3, 38, 0.15, 'thin', '#3fae4c'],
  javelin: ['Javelin', 12, 34, 0.8, 'pole', '#ffc93c'],
  snowball: ['Snowball', 1, 24, 0.15, 'orb', '#f4f8ff', 'freeze'],
  plasma: ['Plasma blaster', 9, 48, 0.25, 'gun', '#74ffcf'],
  ray: ['Star ray', 14, 60, 0.6, 'gun', '#ffd83d'],
  burstgun: ['Popcorn popper', 2, 30, 0.07, 'gun', '#fff2c9'],
  rocket: ['Party rocket', 16, 30, 1.2, 'gun', '#d8383f', 'boom'],
  magnet: ['Disco blaster', 1, 30, 0.4, 'gun', '#b46bff', 'dance'],
  storm: ['Storm staff', 12, 42, 0.7, 'staff', '#8d9bff', 'launch'],
  sunstaff: ['Sun staff', 15, 34, 0.9, 'staff', '#ffd83d', 'fire'],
  moonstaff: ['Moon staff', 9, 34, 0.5, 'staff', '#cfd6ff', 'fan'],
  spinwand: ['Dizzy wand', 2, 30, 0.4, 'staff', '#ff86b8', 'spin'],
  book: ['Spell book', 8, 30, 0.4, 'book', '#8d4fd1', 'fire'],
  orb: ['Gravity orb', 6, 20, 0.5, 'orb', '#2d2350', 'fan'],
  multitool: ['Camp multitool', 7, 4, 0.25, 'tool', '#a8323a'],
  campknife: ['Camp knife', 5, 3.2, 0.18, 'short', '#a9b2ba'],
  paddle: ['Canoe paddle', 6, 5.5, 0.4, 'paddle', '#a9753f', 'launch'],
  firepoker: ['Campfire poker', 7, 5, 0.4, 'thin', '#5c5f66', 'fire'],
  rosewand: ['Rose scepter', 8, 32, 0.4, 'staff', '#e56f9c', 'dance'],
};

/** Crafted from spark ore: data/recipes.js. The effect "spark" is what breaks a Cairnroot. */
const FOUND = {
  sparkpick: ['Sparkstone pickaxe', 9, 4.5, 0.4, 'sparkpick', '#6fd9ee', 'spark'],
  sparksword: ['Sparkstone sword', 9, 4.5, 0.18, 'sparksword', '#6fd9ee', 'rawspark'],
  sparkspear: ['Sparkstone spear', 9, 9, 0.5, 'sparkspear', '#6fd9ee', 'rawspark'],
  // Dropped in the private dimensions: data/natives.js.
  icesword: ['Ice sword', 10, 4.6, 0.35, 'icesword', '#8fdcf5', 'freeze'],
  icepick: ['Ice pickaxe', 7, 4.2, 0.35, 'icepick', '#8fdcf5'],
  rootsword: ['Gloomroot sword', 12, 4.6, 0.42, 'rootsword', '#8a9a35', 'infect'],
  rootpick: ['Gloomroot pickaxe', 7, 4.2, 0.35, 'rootpick', '#8a9a35'],
  thornsword: ['Thornbloom sword', 13, 4.6, 0.38, 'thornsword', '#5f8f3c'],
  thornpick: ['Thornbloom pickaxe', 7, 4.2, 0.35, 'thornpick', '#5f8f3c'],
  // Only the bosses drop these: player/boss-prizes.js.
  apemaul: ['Avalanche maul', 18, 4.6, 0.95, 'apemaul', '#8fdcf5', 'launch'],
  knightshield: ['Knight\u2019s shield', 7, 3.8, 0.45, 'shield', '#54473d', 'shove'],
  snapjaw: ['Snapjaw', 10, 9, 0.45, 'snapjaw', '#5c9a35'],
  halberdice: ['Rime halberd', 13, 6.5, 0.6, 'halberdice', '#8fdcf5', 'freeze'],
  breathbloom: ['Frostmaw bloom', 7, 4, 1, 'breathbloom', '#8fc6e6', 'freeze'],
  rotfist: ['Rotback fist', 15, 4.4, 0.75, 'rotfist', '#5a3f2c', 'slow'],
  mawbulb: ['Gloommaw bulb', 8, 4, 1.1, 'mawbulb', '#6b4430', 'launch'],
  bramblefists: ['Bramble fists', 9, 4, 0.25, 'bramblefists', '#4c6b35'],
  roselance: ['Rose lance', 14, 8, 0.7, 'roselance', '#efe9d2', 'shove'],
};
/** These break blocks this much faster than a bare hand (stepMining in player/tools.js). */
const DIGGERS = { icepick: 8, rootpick: 8, thornpick: 8 };

export const WEAPONS = {};
for (const [key, row] of Object.entries({ ...WEAPON_TABLE, ...FOUND })) {
  const [n, dmg, r, cd, shape, col, fx] = row;
  WEAPONS[key] = { n, dmg, r, cd, shape, col, fx, shot: r >= 16 };
  if (FOUND[key]) {
    WEAPONS[key].found = 1;
  }
}
for (const [key, digs] of Object.entries(DIGGERS)) {
  WEAPONS[key].digs = digs;
}
/** Blocks whose name fits break at once, however hard they are. */
const MELTS = {
  icepick: /\b(ice|icicle)\b/i,
  rootpick: /gloomroot|duskstone|nightstone/i,
  thornpick: /turf|soil|trunk|\blog\b|bark|leaves|leaf|hedge|petals|vine|blossom/i,
};
for (const [key, melts] of Object.entries(MELTS)) {
  WEAPONS[key].melts = melts;
}
/** Every hit with it gives you this much health. */
WEAPONS.thornsword.sips = 1;
/** What they do besides hitting. */
WEAPONS.apemaul.prize = 'quake';
WEAPONS.knightshield.prize = 'guard';
WEAPONS.snapjaw.prize = 'bite';
WEAPONS.halberdice.prize = 'hail';
WEAPONS.breathbloom.prize = 'breath';
WEAPONS.rotfist.prize = 'cloud';
WEAPONS.mawbulb.prize = 'ambush';
WEAPONS.bramblefists.prize = 'thorns';
WEAPONS.roselance.prize = 'whirl';
/** Whoever hits you while you hold it is pricked, see player/native-gear.js. */
WEAPONS.thornsword.bites = 'prick';

/** Effects that beat anything but a Cairnroot in one hit. */
export const BEATS_ALL = ['spark', 'rawspark'];
/** What the plain stone does as a weapon. It is a block, so it is not in WEAPONS. */
export const RAW_SPARKSTONE = { n: 'Sparkstone', dmg: 9, r: 4, cd: 0.4, fx: 'rawspark' };

/** May everybody just have it? */
export const isFree = (key) => !WEAPONS[key]?.found;
