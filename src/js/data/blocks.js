/*
 * Block catalogue.
 *
 * What: every built-in block, plus the word lists that turn plain English into block effects.
 * How: defineBlock() pushes a record onto BLOCKS and returns its id (the array index). Id 0 is air, so
 *   BLOCKS[0] is null. Records are plain objects:
 *     n name, c side colour, top top colour, tint pattern accent, pat texture pattern name,
 *     fx list of effect names applied to whoever touches the block (see EFFECT_TEXT),
 *     alpha see-through amount, soft walk-through, liquid, glow unlit, cut alpha-tested (bars),
 *     box [x0,y0,z0,x1,y1,z1] for blocks that are not a full cube, door 1 closed / -1 open,
 *     hide not offered in the Items screen, trap listed under Traps, custom invented by a player,
 *     cat group in the Items screen, act what "use" opens.
 * Exports: BLOCKS, defineBlock, one id constant per block, FIRST_TRAP, FIRST_CUSTOM, LAST_CUSTOM, isGoneBlock, isGloomroot, isChest, COLOR_BLOCKS,
 *   COLOR_HEX, POWER_WORDS, LOOK_WORDS, EFFECT_TEXT.
 * Careful: ids are stored in saved worlds and sent over the network. Never reorder, insert or remove
 *   a block here; only append, and only before FIRST_CUSTOM is taken. Ids above FIRST_CUSTOM belong
 *   to invented blocks (world/custom-blocks.js), up to 255. Ids 256 to 399 are the special blocks in
 *   the second list below (append only), and 400 up is the big library (block-library.js). BLOCKS has
 *   gaps between these ranges, so always check that BLOCKS[id] exists.
 */
import { buildLibrary } from './block-library.js';

export const BLOCKS = [null];

export function defineBlock(name, color, options = {}) {
  BLOCKS.push({ n: name, c: color, pat: 'speck', fx: [], ...options });
  return BLOCKS.length - 1;
}

export const TURF = defineBlock('Turf', '#765638', { top: '#6a9440', pat: 'turf', tint: '#6a9440' });
export const SOIL = defineBlock('Soil', '#765638', { pat: 'soil' });
export const STONE = defineBlock('Slate', '#7f8287', { pat: 'rock' });
export const SAND = defineBlock('Sand', '#d9c48f', { pat: 'ripple' });
export const WATER = defineBlock('Water', '#2c6f9e', { pat: 'water', alpha: 0.65, soft: 1, liquid: 1 });
export const LOG = defineBlock('Trunk', '#5e4732', { top: '#b08f5f', pat: 'log' });
export const LEAF = defineBlock('Coral leaves', '#b9583f', { pat: 'leaf' });
export const PLANK = defineBlock('Planks', '#ab8453', { pat: 'plank' });
export const GLASS = defineBlock('Glass', '#d5e9ec', { alpha: 0.35, pat: 'pane' });
export const BRICK = defineBlock('Brick', '#9c4f3b', { pat: 'brick' });
export const SNOW = defineBlock('Snow', '#eef2f6', { pat: 'snow' });
export const ICE = defineBlock('Ice', '#9ccbe0', { alpha: 0.8, fx: ['slip'], pat: 'ice' });
export const LAVA = defineBlock('Lava', '#d9521a', {
  pat: 'lava',
  soft: 1,
  liquid: 1,
  glow: 1,
  fx: ['hurt'],
});
export const GOLD = defineBlock('Gold', '#d9a836', { pat: 'polished' });
export const CRYSTAL = defineBlock('Crystal', '#9a5fd0', { glow: 1, pat: 'facets' });
export const LAMP = defineBlock('Lamp', '#ffe3a0', { glow: 1, pat: 'lamp' });
export const CLOUD = defineBlock('Cloud', '#ffffff', { pat: 'snow', alpha: 0.85, fx: ['bounce'] });
export const RAINBOW = defineBlock('Rainbow', '#ff5f7a', { pat: 'rainbow' });
export const CANDY = defineBlock('Candy', '#ff9ccf', { pat: 'stripe' });
export const NIGHT = defineBlock('Nightstone', '#35303f', { pat: 'rock' });
export const WHITE = defineBlock('White', '#e9e5de', { pat: 'plaster' });
export const RED = defineBlock('Red', '#a8322f', { pat: 'plaster' });
export const BLUE = defineBlock('Blue', '#34549c', { pat: 'plaster' });
export const YELLOW = defineBlock('Yellow', '#dcbf45', { pat: 'plaster' });
export const GREEN = defineBlock('Green', '#4b8240', { pat: 'plaster' });
export const BLACK = defineBlock('Black', '#26242a', { pat: 'plaster' });
export const PINK = defineBlock('Pink', '#e394b4', { pat: 'plaster' });
export const ORANGE = defineBlock('Orange', '#d17a30', { pat: 'plaster' });
export const PURPLE = defineBlock('Purple', '#6f4796', { pat: 'plaster' });
export const BROWN = defineBlock('Brown', '#74502f', { pat: 'plaster' });
export const CHEST = defineBlock('Chest', '#e2a03f', {
  pat: 'chest',
  box: [0.06, 0, 0.06, 0.94, 0.85, 0.94],
});
export const DOOR = defineBlock('Door', '#ffb25c', { pat: 'door', box: [0, 0, 0.4, 1, 1, 0.6], door: 1 });
export const DOOR_O = defineBlock('Open door', '#ffb25c', {
  pat: 'door',
  box: [0, 0, 0.4, 0.18, 1, 1.2],
  soft: 1,
  door: -1,
  hide: 1,
});
export const DOOR2 = defineBlock('Door sideways', '#ffb25c', {
  pat: 'door',
  box: [0.4, 0, 0, 0.6, 1, 1],
  door: 1,
  hide: 1,
});
export const DOOR2_O = defineBlock('Open door sideways', '#ffb25c', {
  pat: 'door',
  box: [0.4, 0, 0, 1.2, 1, 0.18],
  soft: 1,
  door: -1,
  hide: 1,
});
export const BARS = defineBlock('Cage bars', '#aab3c9', { alpha: 0.99, pat: 'bars', cut: 1 });
export const FIRST_TRAP = BLOCKS.length;
export const BOING = defineBlock('Launch pad', '#ff5fa2', { trap: 1, pat: 'up', fx: ['launch'] });
export const TICKLE = defineBlock('Tickle machine', '#ffb3e6', { trap: 1, pat: 'face', fx: ['tickle'] });
export const GOO = defineBlock('Slime pit', '#8fe04a', { trap: 1, alpha: 0.75, soft: 1, fx: ['goo'] });
export const FAN = defineBlock('Sky fan', '#9fd8ff', { trap: 1, pat: 'cross', fx: ['fan'] });
export const SPIN = defineBlock('Dizzy spinner', '#ffd83d', { trap: 1, pat: 'swirl', fx: ['spin'] });
export const PIE = defineBlock('Pie cannon', '#c9835a', { trap: 1, pat: 'ring', fx: ['pie'] });
export const FREEZE = defineBlock('Freeze plate', '#7fe0ff', { trap: 1, pat: 'cross', fx: ['freeze'] });
export const PRICKLE = defineBlock('Prickle bush', '#4c9c6a', { trap: 1, pat: 'leaf', fx: ['hurt'] });
export const BOMB = defineBlock('Confetti bomb', '#e94fd0', { trap: 1, pat: 'stripe', fx: ['boom'] });
export const SHRINK = defineBlock('Shrink ray tile', '#ff9436', { trap: 1, pat: 'ring', fx: ['shrink'] });
export const DANCE = defineBlock('Disco floor', '#b46bff', {
  trap: 1,
  pat: 'rainbow',
  glow: 1,
  fx: ['dance'],
});
export const SPEED = defineBlock('Zoom tile', '#ffe98a', { pat: 'up', fx: ['speed'] });
export const HEAL = defineBlock('Healing tile', '#ffffff', { pat: 'cross', tint: '#ff5f7a', fx: ['heal'] });
export const FIRST_CUSTOM = BLOCKS.length;
export const LAST_CUSTOM = 255;

/** Special blocks: fixed ids from 256. Append only, stop before 400. */
const FIRST_SPECIAL = 256;
let nextSpecial = FIRST_SPECIAL;
function defineSpecial(name, color, options = {}) {
  BLOCKS[nextSpecial] = { n: name, c: color, pat: 'smooth', fx: [], cat: 'Special', ...options };
  return nextSpecial++;
}

export const PORTAL = defineSpecial('Portal', '#8a6cff', { pat: 'swirlglow', glow: 1, act: 'portal' });
export const REGISTER = defineSpecial('PowerSchool register', '#7a5a3a', {
  pat: 'register',
  act: 'register',
});
export const CHALLENGE = defineSpecial('Challenge bell', '#c0a04e', { pat: 'bell', act: 'challenge' });
export const SHRINE = defineSpecial('Power shrine', '#e8dcc0', { pat: 'swirlglow', glow: 1, act: 'shrine' });
export const CAMPFIRE = defineSpecial('Campfire', '#5a4030', {
  pat: 'campfire',
  glow: 1,
  box: [0.1, 0, 0.1, 0.9, 0.45, 0.9],
  fx: ['hurt'],
});
export const LANTERN = defineSpecial('Camp lantern', '#ffd890', {
  pat: 'lamp',
  glow: 1,
  box: [0.32, 0, 0.32, 0.68, 0.6, 0.68],
});
export const GLOOMROOT = defineSpecial('Gloomroot', '#74803a', { pat: 'gloomroot' });
export const GLOOMGLOW = defineSpecial('Glowing Gloomroot', '#7f8a3c', { pat: 'gloomroot', glow: 1 });
/** Only players with the Gloomroot power can break these two, wherever they come from (mayBreakGloomroot). */
export const isGloomroot = (id) => id === GLOOMROOT || id === GLOOMGLOW;
export const PINKSTONE = defineSpecial('Castle pinkstone', '#dfa0b4', { pat: 'brick' });
export const PINKTRIM = defineSpecial('Castle trim', '#f4d3dc', { pat: 'carved' });
export const PINKROOF = defineSpecial('Castle roof tiles', '#c0567f', { pat: 'shingle' });
export const PINKFLOOR = defineSpecial('Castle floor', '#edbccb', { pat: 'checks' });
export const PINKGLASS = defineSpecial('Castle glass', '#f3a6c4', { pat: 'pane', alpha: 0.5 });
export const PINKLEAF = defineSpecial('Blossom crown', '#e79dbb', { pat: 'leaf' });
export const CANVAS_TAN = defineSpecial('Tent canvas', '#b7a271', { pat: 'canvas' });
export const CANVAS_GREEN = defineSpecial('Green tent canvas', '#5c7145', { pat: 'canvas' });
export const CANVAS_RED = defineSpecial('Red tent canvas', '#a04a36', { pat: 'canvas' });
export const GRAVELPATH = defineSpecial('Gravel path', '#94897a', { pat: 'gravel' });
export const CHALKBOARD = defineSpecial('Chalkboard', '#2c4438', { pat: 'chalkboard' });
export const BOOKSHELF = defineSpecial('Bookshelf', '#7a5633', { pat: 'books' });
/** The numbers of the power fruits, which are gone. Saved worlds may hold them, so nothing else may ever use them. */
const FIRST_GONE = nextSpecial;
nextSpecial += 12;
export const isGoneBlock = (id) => id >= FIRST_GONE && id < FIRST_GONE + 12;

/** What the Snowcrown power builds with (player/snow-building.js) and what its Frost Realm is made of. */
export const PACKEDSNOW = defineSpecial('Packed snow', '#d9dee4', { pat: 'snow' });
export const SNOWBRICK = defineSpecial('Snow bricks', '#eef0f2', { pat: 'brick' });
export const BERRYSNOW = defineSpecial('Berry snow', '#b8566f', { pat: 'snow' });
export const SNOWGLASS = defineSpecial('Rime window', '#dcebe6', { pat: 'ice', alpha: 0.6 });
export const SNOWLAMP = defineSpecial('Snow lantern', '#ffd79a', { pat: 'lamp', glow: 1 });
export const REALMICE = defineSpecial('Realm ice', '#a9cfc9', { pat: 'ice', alpha: 0.85 });
export const DEEPICE = defineSpecial('Deep realm ice', '#4f8088', { pat: 'facets' });
export const REALMHEART = defineSpecial('Realm heart', '#e0607f', {
  pat: 'swirlglow',
  glow: 1,
  act: 'realmheart',
  hide: 1,
});
/** Hidden in the rock of Emberdeep, see world/sparkstone.js. */
export const SPARKSTONE = defineSpecial('Sparkstone', '#2b2f52', {
  pat: 'sparkstone',
  glow: 1,
  act: 'sparkstone',
  hide: 1,
});

/** Every storey of the PowerSchool has one: pick a class and go there. */
export const CLASSBOARD = defineSpecial('Class board', '#37505a', { pat: 'chalkboard', act: 'classes' });

/** What the plant power builds with (commands/plant-designs.js) and what its domain is made of (world/garden-plan.js). */
export const LIVEHEDGE = defineSpecial('Living hedge', '#4c7a34', { pat: 'denseleaf' });
export const VINEWOOD = defineSpecial('Twisted vine', '#75683a', { pat: 'bark' });
export const PETALS = defineSpecial('Rose petals', '#cf6f93', { pat: 'leaf' });
export const SUNPETALS = defineSpecial('Sun petals', '#e0ab35', { pat: 'leaf' });
export const DEWPANE = defineSpecial('Dew window', '#bfe3c4', { pat: 'pane', alpha: 0.5 });
export const GLOWBUD = defineSpecial('Glow bud', '#ffe9a0', { pat: 'lamp', glow: 1 });
export const GARDENHEART = defineSpecial('Garden heart', '#8fd64a', {
  pat: 'swirlglow',
  glow: 1,
  act: 'realmheart',
  hide: 1,
});

/** One piece of wood that was put down turns into it with a right click, see player/crafting.js. */
export const CRAFTTABLE = defineSpecial('Crafting table', '#8a6238', {
  top: '#a97c4a',
  pat: 'crafttable',
  act: 'craft',
});
/** Comes out of Sparkstone, see world/sparkstone.js. What the spark tools are made of. */
export const SPARKORE = defineSpecial('Spark ore', '#5b5f68', { pat: 'sparkore', hide: 1 });
/** The chest that builds are made with. It looks like the other one, but nobody has put treasure in it. */
export const STORAGE = defineSpecial('Storage chest', '#e2a03f', {
  pat: 'chest',
  box: [0.06, 0, 0.06, 0.94, 0.85, 0.94],
  hide: 1,
});
/** Everybody can open it and sees only their own things in it, and only its owner can break it (world/chests.js). */
export const PRIVATECHEST = defineSpecial('Private chest', '#b9782f', {
  pat: 'goldchest',
  box: [0.06, 0, 0.06, 0.94, 0.85, 0.94],
  act: 'chest',
});
export const isChest = (id) => id === CHEST || id === STORAGE || id === PRIVATECHEST;

buildLibrary((id, record) => {
  BLOCKS[id] = record;
});

export const COLOR_BLOCKS = {
  red: RED,
  blue: BLUE,
  yellow: YELLOW,
  green: GREEN,
  black: BLACK,
  white: WHITE,
  pink: PINK,
  orange: ORANGE,
  purple: PURPLE,
  violet: PURPLE,
  brown: BROWN,
  rainbow: RAINBOW,
};
export const COLOR_HEX = {
  red: '#d8383f',
  blue: '#3562d8',
  yellow: '#ffd83d',
  green: '#3fae4c',
  black: '#26222b',
  white: '#f5f0ea',
  pink: '#ff86b8',
  orange: '#ff9436',
  purple: '#8d4fd1',
  violet: '#8d4fd1',
  brown: '#875532',
  teal: '#35b79a',
  cyan: '#5fe3ff',
  gold: '#ffc93c',
  silver: '#c5cbd9',
  gray: '#8b8f9c',
  grey: '#8b8f9c',
};
// Plain-English words -> block effects. The first matching regular expression wins a slot in the list.
export const POWER_WORDS = [
  ['launch', /launch|super.?jump|throw|yeet|sky.?high|shoots? (me|you|them|mobs?) up/],
  ['bounce', /bounc|trampoline|spring/],
  ['speed', /fast|speed|zoom|quick/],
  ['slip', /slip|slid|ic[ey]/],
  ['heal', /heal|cure|health|life/],
  ['hurt', /hurt|damag|spik|burn|poke|fire|lava|sting/],
  ['tickle', /tickl|laugh|giggl/],
  ['spin', /spin|dizz/],
  ['freeze', /freez|frozen|stun|stop/],
  ['fan', /float|fan|wind|\bup\b|lift|levitat/],
  ['goo', /stick|slow|goo|slim|trap/],
  ['boom', /explo|boom|bomb|blow/],
  ['tele', /telepor|warp|portal/],
  ['shrink', /shrink|tiny/],
  ['dance', /danc|disco|party/],
  ['spawn', /spawn|make.*mob|creature/],
];
export const LOOK_WORDS = [
  ['glow', /glow|light|shin|bright|lamp/],
  ['glass', /see.?through|glass|clear|transparent|invisible/],
  ['ghost', /walk through|ghost|pass through|not solid/],
];
export const EFFECT_TEXT = {
  launch: 'launches you',
  bounce: 'bounces you',
  speed: 'speeds you up',
  slip: 'is slippery',
  heal: 'heals you',
  hurt: 'hurts',
  tickle: 'tickles',
  spin: 'spins you',
  freeze: 'freezes',
  fan: 'lifts you up',
  goo: 'slows you down',
  boom: 'explodes',
  tele: 'teleports you',
  shrink: 'shrinks creatures',
  dance: 'makes creatures dance',
  spawn: 'spawns a creature',
  pie: 'throws pies',
};
