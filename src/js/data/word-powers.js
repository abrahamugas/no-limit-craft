/*
 * What typed powers mean.
 *
 * What: words the game knows by itself, each with moves that fit its meaning.
 * How: every row of MEANINGS is [words, colour, move, move, move, huge move]; a move is a recipe from
 *   data/move-kinds.js. SAME lists words that mean just the same as a built-in power. meaningOf() looks
 *   every typed word up, also without endings such as -s and -ing. One unknown word makes the whole text
 *   unknown. With several words the last one that means something decides ("chocolate rain" is rain), and
 *   the answer is marked rough, so that player/word-lookup.js can ask Claude for something better.
 * Exports: MEANINGS, meaningOf.
 * Careful: this list is all the game has when Claude cannot be asked, so it holds plain, everyday words.
 *   Never add names of characters or moves from other games, films or shows. tests/powers.mjs checks that
 *   every recipe is valid and that no two rows have the same moves.
 */
const SAME = {
  fire: 'flame blaze burn burning heat hot ember inferno',
  wind: 'air gust breeze',
  ice: 'icy frost frozen freeze cold frosty',
  water: 'aqua wet river lake splash',
  earth: 'rock stone ground dirt mud boulder soil',
  shadow: 'dark darkness shade',
  energy: 'electric electricity electro volt voltage shock spark plasma',
};

export const MEANINGS = [
  [
    'lava magma',
    '#ff5a1f',
    ['Lava pool', 'patch'],
    ['Lava splash', 'burst', 'fire'],
    ['Hot rock tower', 'pillar', 0, 'dark'],
    ['Lava mountain', 'erupt', 'fire', 'dark'],
  ],
  [
    'lightning thunder thunderstorm',
    '#ffe45c',
    ['Thunder strike', 'rain', 'spin'],
    ['Lightning step', 'zip'],
    ['Thunder clap', 'burst', 'scare'],
    ['Mega thunderstorm', 'storm', 'spin'],
  ],
  [
    'storm tornado hurricane weather cyclone',
    '#8fa7b8',
    ['Hail', 'rain', 'freeze'],
    ['Tornado', 'twister', 'spin'],
    ['Eye of the storm', 'repel'],
    ['Storm of storms', 'storm', 'shove'],
  ],
  [
    'snow snowball blizzard winter snowflake',
    '#eaf4fb',
    ['Snowball', 'toss', 'freeze'],
    ['Snowfall', 'rain', 'freeze'],
    ['Snow fort', 'wall', 0, 'snow'],
    ['Avalanche', 'stampede', 'freeze'],
  ],
  [
    'sand desert dune beach',
    '#dcc48a',
    ['Sand blast', 'breath', 'shove'],
    ['Quicksand', 'whirl'],
    ['Dust devil', 'twister', 'spin'],
    ['Sandstorm', 'storm', 'scare'],
  ],
  [
    'metal iron steel copper silver',
    '#aeb6bf',
    ['Iron spikes', 'spikes'],
    ['Metal cage', 'cage', 'freeze', 'metal'],
    ['Steel skin', 'shield'],
    ['Iron fortress', 'bastion', 'shove', 'metal'],
  ],
  [
    'plant nature vine leaf leaves tree forest wood jungle grass root',
    '#5fa043',
    ['Vine grab', 'grab'],
    ['Leaf storm', 'orbit'],
    ['Tree tower', 'pillar', 0, 'wood'],
    ['Wild jungle', 'quake', 'launch', 'leaves'],
  ],
  [
    'flower rose petal garden blossom',
    '#f08bb4',
    ['Petal storm', 'twister', 'dance'],
    ['Sweet smell', 'charm'],
    ['Flower bed', 'patch', 'dance'],
    ['Endless spring', 'rally'],
  ],
  [
    'poison venom toxic acid',
    '#8fc93a',
    ['Poison cloud', 'patch', 'spin'],
    ['Acid spit', 'toss', 'shrink'],
    ['Toxic breath', 'breath', 'spin'],
    ['Poison rainstorm', 'storm', 'shrink'],
  ],
  [
    'gravity weight heavy',
    '#6a5acd',
    ['Heavy pull', 'pull'],
    ['Float up', 'hex', 'bounce'],
    ['Zero gravity', 'soar'],
    ['Falling sky', 'meteor'],
  ],
  [
    'time clock hour minute past future',
    '#d6b25e',
    ['Stop the clock', 'hex', 'freeze'],
    ['Turn back time', 'rewind'],
    ['Fast forward', 'surge'],
    ['Time stands still', 'glacier', 'freeze', 'gold'],
  ],
  [
    'ghost spirit phantom haunt haunted',
    '#dfe9f5',
    ['Boo', 'burst', 'scare'],
    ['Ghost walk', 'cloak'],
    ['Haunting', 'orbit', 'scare'],
    ['Night of ghosts', 'eclipse'],
  ],
  [
    'invisible invisibility hide hidden',
    '#b9d3d8',
    ['Vanish', 'cloak'],
    ['Sneak attack', 'zip'],
    ['Smoke puff', 'burst', 'spin'],
    ['Nobody saw it', 'blitz'],
  ],
  [
    'teleport teleportation portal',
    '#a06cff',
    ['Teleport', 'blink'],
    ['Portal pull', 'whirl'],
    ['Return trip', 'rewind'],
    ['Everywhere at once', 'blitz', 'spin'],
  ],
  [
    'ninja stealth spy',
    '#3c4350',
    ['Throwing star', 'toss'],
    ['Ninja dash', 'dash'],
    ['Smoke escape', 'cloak'],
    ['Hundred strikes', 'blitz', 'spin'],
  ],
  [
    'sound music song sing noise drum guitar piano singing',
    '#ff7ac8',
    ['Loud note', 'breath', 'shove'],
    ['Dance beat', 'hex', 'dance'],
    ['Soothing song', 'regen'],
    ['Mega concert', 'rally'],
  ],
  [
    'light bright shine glow sunlight',
    '#fff3b0',
    ['Bright flash', 'burst', 'spin'],
    ['Light bridge', 'bridge', 0, 'crystal'],
    ['Warm glow', 'regen'],
    ['Sunbeam', 'overload', 'fire'],
  ],
  [
    'laser beam',
    '#ff3d5a',
    ['Laser net', 'chain'],
    ['Laser fence', 'wall', 0, 'glass'],
    ['Mirror shield', 'repel'],
    ['Giant laser', 'overload'],
  ],
  [
    'sun solar',
    '#ffc02e',
    ['Sunburn', 'patch'],
    ['Sunrise', 'leap'],
    ['Solar ring', 'orbit', 'fire'],
    ['Falling sun', 'meteor', 'fire'],
  ],
  [
    'moon lunar',
    '#cfd6ea',
    ['Moonbeam', 'hex', 'fan'],
    ['Moon jump', 'leap'],
    ['Tide pull', 'pull'],
    ['Full moon', 'eclipse'],
  ],
  [
    'star stars space galaxy cosmic comet meteor planet universe',
    '#7f7bff',
    ['Shooting stars', 'rain'],
    ['Star ring', 'orbit'],
    ['Space float', 'soar'],
    ['Giant meteor', 'meteor'],
  ],
  [
    'rainbow color colour paint red orange yellow green blue purple pink black white art draw drawing crayon',
    '#ff8fd0',
    ['Paint splash', 'hex', 'pie'],
    ['Rainbow bridge', 'bridge', 0, 'rainbow'],
    ['Color spin', 'burst', 'dance'],
    ['Rainbow waves', 'flood'],
  ],
  [
    'crystal diamond gem jewel ruby emerald',
    '#b57bff',
    ['Crystal spikes', 'spikes', 'freeze'],
    ['Gem armor', 'shield'],
    ['Crystal cage', 'cage', 'freeze', 'crystal'],
    ['Crystal world', 'glacier', 'freeze', 'crystal'],
  ],
  [
    'gold golden money rich treasure coin',
    '#f0b92e',
    ['Coin throw', 'toss', 'spin'],
    ['Coin rain', 'rain', 'dance'],
    ['Golden tower', 'pillar', 0, 'gold'],
    ['Golden palace', 'bastion', 'dance', 'gold'],
  ],
  [
    'heal healing health medicine doctor life',
    '#ff8a9a',
    ['Quick fix', 'mend'],
    ['Healing glow', 'regen'],
    ['Safe bubble', 'repel'],
    ['Hospital', 'bastion', 'shove', 'white'],
  ],
  [
    'love heart kind kindness friend friendship hug',
    '#ff5f8f',
    ['Make friends', 'charm'],
    ['Big hug', 'grab', 'dance'],
    ['Warm heart', 'mend'],
    ['Everybody is friends', 'rally'],
  ],
  [
    'magnet magnetic magnetism',
    '#d9484e',
    ['Magnet pull', 'pull'],
    ['Push away', 'burst', 'shove'],
    ['Metal storm', 'orbit'],
    ['Super magnet', 'quake', 'shove', 'metal'],
  ],
  [
    'bubble soap foam',
    '#bfe9ff',
    ['Bubble trap', 'grab', 'fan'],
    ['Bubble shield', 'repel', 'fan'],
    ['Slippery slide', 'dash'],
    ['Bubble bath', 'flood', 'launch'],
  ],
  [
    'rain cloud drizzle rainy',
    '#7fa6c4',
    ['Downpour', 'rain', 'shove'],
    ['Cloud ride', 'soar'],
    ['Cloud steps', 'bridge', 0, 'cloud'],
    ['Endless rain', 'storm', 'shove'],
  ],
  [
    'sea ocean wave tide tsunami flood swim',
    '#2f7fb5',
    ['Rolling wave', 'surf'],
    ['Sea spray', 'breath', 'shove'],
    ['Undertow', 'pull'],
    ['Tsunami', 'flood'],
  ],
  [
    'fish shark whale dolphin octopus squid',
    '#4fa3b8',
    ['Tentacle grab', 'grab'],
    ['Fish leap', 'slam'],
    ['Ink cloud', 'cloak'],
    ['Shark rush', 'stampede'],
  ],
  [
    'candy sugar sweet chocolate cake cookie donut lollipop dessert cupcake',
    '#ff9ccf',
    ['Sticky sweets', 'patch', 'freeze'],
    ['Cake throw', 'toss', 'pie'],
    ['Sugar rush', 'surge'],
    ['Candy castle', 'bastion', 'dance', 'candy'],
  ],
  [
    'food pizza burger cheese taco fruit apple banana bread pasta egg sandwich hungry eat noodle',
    '#f2a541',
    ['Food fight', 'rain', 'pie'],
    ['Snack time', 'mend'],
    ['Banana slip', 'hex', 'spin'],
    ['Giant feast', 'meteor', 'pie'],
  ],
  [
    'pie cream custard pudding',
    '#fff0d2',
    ['Pie throw', 'toss', 'pie'],
    ['Cream wave', 'surf', 'pie'],
    ['Pudding bounce', 'slam', 'pie'],
    ['Pie storm', 'storm', 'pie'],
  ],
  [
    'animal pet zoo wild beast creature',
    '#b98a5a',
    ['Animal friend', 'charm'],
    ['Wild roar', 'breath', 'scare'],
    ['Pounce', 'zip'],
    ['Stampede', 'stampede'],
  ],
  [
    'cat kitten tiger lion leopard panther',
    '#e8a95c',
    ['Claw swipe', 'breath', 'spin'],
    ['Pounce', 'slam'],
    ['Cat step', 'cloak'],
    ['Hundred paws', 'blitz'],
  ],
  [
    'dog puppy wolf wolves',
    '#a87a52',
    ['Loud bark', 'burst', 'scare'],
    ['Fetch', 'pull'],
    ['Zoomies', 'trail', 'dance'],
    ['Wolf pack', 'rally'],
  ],
  [
    'bird eagle owl hawk feather',
    '#c9d7e6',
    ['Feather throw', 'toss'],
    ['Take off', 'leap'],
    ['Wing gust', 'breath', 'launch'],
    ['Giant flock', 'stampede', 'launch'],
  ],
  [
    'bee bug insect ant wasp hornet butterfly',
    '#f2c230',
    ['Swarm', 'orbit'],
    ['Sting', 'zip'],
    ['Honey trap', 'patch', 'freeze'],
    ['Endless swarm', 'storm', 'scare'],
  ],
  [
    'spider web',
    '#8d8794',
    ['Web shot', 'toss', 'freeze'],
    ['Web pull', 'pull'],
    ['Web cage', 'cage', 'freeze', 'white'],
    ['Giant web', 'glacier', 'freeze', 'white'],
  ],
  [
    'snake lizard reptile crocodile',
    '#7f9c3b',
    ['Squeeze', 'grab'],
    ['Quick strike', 'zip'],
    ['Shed skin', 'mend'],
    ['Snake pit', 'quake', 'scare', 'sand'],
  ],
  [
    'dragon',
    '#d8432e',
    ['Dragon breath', 'breath'],
    ['Dragon wings', 'soar'],
    ['Tail sweep', 'burst', 'launch'],
    ['Dragon comet', 'meteor', 'fire'],
  ],
  [
    'dinosaur dino raptor fossil',
    '#7f8f4e',
    ['Dino stomp', 'slam'],
    ['Roar', 'breath', 'scare'],
    ['Horn charge', 'ram'],
    ['Dino stampede', 'stampede'],
  ],
  [
    'horse unicorn pony bull rhino',
    '#d9b3f0',
    ['Horn charge', 'ram'],
    ['Gallop', 'surge'],
    ['Back kick', 'burst', 'launch'],
    ['Wild herd', 'stampede', 'launch'],
  ],
  [
    'robot machine technology tech computer gear engine',
    '#8fa3ad',
    ['Rocket fist', 'toss', 'launch'],
    ['Force wall', 'wall', 0, 'metal'],
    ['Scan and shock', 'chain'],
    ['Robot army', 'rally'],
  ],
  [
    'rocket spaceship jet plane airplane',
    '#e86a4a',
    ['Rocket jump', 'leap'],
    ['Jet trail', 'trail', 'fire'],
    ['Landing crash', 'slam', 'fire'],
    ['Rocket crash', 'meteor', 'fire'],
  ],
  [
    'car race truck train motorcycle drive',
    '#e2433b',
    ['Bumper crash', 'ram'],
    ['Skid marks', 'trail', 'spin'],
    ['Turbo', 'surge'],
    ['Runaway train', 'stampede'],
  ],
  [
    'firework fireworks party celebration birthday confetti',
    '#ff6fb1',
    ['Firework', 'rain', 'dance'],
    ['Party popper', 'breath', 'dance'],
    ['Sky rocket', 'leap'],
    ['Grand finale', 'erupt', 'dance', 'rainbow'],
  ],
  [
    'explosion bomb explode boom blast',
    '#ff8c2e',
    ['Boom toss', 'toss', 'launch'],
    ['Blast jump', 'slam'],
    ['Shock ring', 'burst', 'launch'],
    ['Biggest boom', 'meteor', 'launch'],
  ],
  [
    'ball football soccer basketball baseball tennis sport sports game',
    '#f28c38',
    ['Power kick', 'toss', 'shove'],
    ['Slam dunk', 'slam'],
    ['Tackle', 'ram'],
    ['Championship', 'stampede'],
  ],
  [
    'dance dancing disco ballet',
    '#c86bff',
    ['Dance floor', 'patch', 'dance'],
    ['Spin move', 'orbit', 'spin'],
    ['Slide', 'dash'],
    ['Dance party', 'storm', 'dance'],
  ],
  [
    'laugh funny joke tickle comedy silly clown',
    '#ffd24a',
    ['Tickle attack', 'hex', 'tickle'],
    ['Bad joke', 'breath', 'tickle'],
    ['Bouncy shoes', 'leap'],
    ['Everybody laughs', 'storm', 'tickle'],
  ],
  [
    'fear scary horror nightmare monster spooky',
    '#6b3f7a',
    ['Scary face', 'breath', 'scare'],
    ['Creep up', 'blink'],
    ['Cold hand', 'grab'],
    ['Worst nightmare', 'eclipse'],
  ],
  [
    'dream sleep sleepy night nap',
    '#6f7fd0',
    ['Sleep dust', 'hex', 'freeze'],
    ['Dream float', 'soar'],
    ['Power nap', 'regen'],
    ['Everyone asleep', 'glacier', 'freeze', 'cloud'],
  ],
  [
    'luck lucky magic wizard witch wish spell',
    '#9d6bff',
    ['Shrinking spell', 'hex', 'shrink'],
    ['Magic step', 'blink'],
    ['Circling stars', 'orbit', 'spin'],
    ['Spell of spells', 'eclipse', 'dance'],
  ],
  [
    'mind brain psychic think smart telekinesis mental',
    '#e08bd8',
    ['Mind lift', 'grab', 'fan'],
    ['Change your mind', 'charm'],
    ['Thought pull', 'pull'],
    ['One big mind', 'rally'],
  ],
  [
    'mirror glass reflect reflection',
    '#cfe6ea',
    ['Mirror wall', 'wall', 0, 'glass'],
    ['Mirror step', 'blink'],
    ['Glass shards', 'spikes', 'spin'],
    ['Hall of mirrors', 'glacier', 'spin', 'glass'],
  ],
  [
    'smoke fog mist steam',
    '#b5bcc2',
    ['Smoke cloud', 'patch', 'spin'],
    ['Into the fog', 'cloak'],
    ['Steam jet', 'breath', 'launch'],
    ['Thick fog', 'eclipse'],
  ],
  [
    'bone skeleton skull',
    '#e8e2cf',
    ['Bone throw', 'toss'],
    ['Bone wall', 'wall', 0, 'white'],
    ['Rib cage', 'cage', 'freeze', 'white'],
    ['Bone yard', 'quake', 'launch', 'white'],
  ],
  [
    'slime glue goo sticky jelly gum',
    '#86d94c',
    ['Slime puddle', 'patch', 'freeze'],
    ['Slime bounce', 'slam', 'bounce'],
    ['Sticky pull', 'pull'],
    ['Slime flood', 'flood', 'bounce'],
  ],
  [
    'spring rubber elastic bounce bouncy trampoline',
    '#ff9f6b',
    ['Bounce field', 'hex', 'bounce'],
    ['Big bounce', 'slam', 'bounce'],
    ['Rubber skin', 'repel', 'bounce'],
    ['Bounce world', 'quake', 'bounce', 'candy'],
  ],
  [
    'small tiny shrink mini little',
    '#8fd0c0',
    ['Shrink ray', 'chain', 'shrink'],
    ['Tiny step', 'blink'],
    ['Too small to see', 'cloak'],
    ['Shrink everything', 'storm', 'shrink'],
  ],
  [
    'big giant huge grow growth large',
    '#c98b4e',
    ['Giant stomp', 'slam'],
    ['Giant push', 'surf'],
    ['Rise up', 'pillar', 0, 'stone'],
    ['Giant quake', 'quake'],
  ],
  [
    'book story word school knowledge read reading paper math science history',
    '#a9804f',
    ['Paper storm', 'twister', 'spin'],
    ['Good idea', 'surge'],
    ['Book wall', 'wall', 0, 'wood'],
    ['The end', 'meteor', 'spin'],
  ],
  [
    'sword blade knight weapon knife axe',
    '#c2c9d1',
    ['Blade ring', 'orbit'],
    ['Knight charge', 'ram'],
    ['Raise shield', 'shield'],
    ['Thousand blades', 'blitz'],
  ],
  [
    'castle king queen crown royal prince princess',
    '#d8a93a',
    ['Castle wall', 'wall', 0, 'brick'],
    ['Loyal subjects', 'charm'],
    ['Tower', 'pillar', 0, 'brick'],
    ['Royal castle', 'bastion', 'shove', 'brick'],
  ],
  [
    'build building brick block construction builder',
    '#b5654a',
    ['Quick wall', 'wall', 0, 'brick'],
    ['Quick bridge', 'bridge', 0, 'wood'],
    ['Quick tower', 'pillar', 0, 'stone'],
    ['Finished house', 'bastion', 'shove', 'wood'],
  ],
  [
    'protect protection shield guard defense safe safety',
    '#6fa8dc',
    ['Shield', 'shield'],
    ['Keep out', 'repel'],
    ['Barrier', 'wall', 0, 'crystal'],
    ['Safe house', 'bastion'],
  ],
  [
    'balloon float kite hover',
    '#ff7a7a',
    ['Balloon lift', 'hex', 'fan'],
    ['Float away', 'soar'],
    ['Balloon pop', 'burst', 'spin'],
    ['Balloon parade', 'rally'],
  ],
];

/** A colour named next to something else tints the power: "blue dragon". */
const TINTS = {
  red: '#e2433b',
  orange: '#f28c38',
  yellow: '#ffd83d',
  green: '#4fb052',
  blue: '#3f7fe0',
  purple: '#8d5fd3',
  pink: '#ff8fc0',
  black: '#3a3640',
  white: '#f4f4f0',
  gold: '#f0b92e',
  golden: '#f0b92e',
  silver: '#c2c9d1',
};
/** Real words that only add to another word. */
const LITTLE_WORDS =
  /^(and|with|for|in|on|very|really|ultra|mega|best|cool|good|great|control|master|super|new|magical|ball|storm)$/;

const byWord = new Map();
for (const [words, c, ...m] of MEANINGS) {
  words.split(' ').forEach((word) => byWord.set(word, { c, m }));
}
for (const same in SAME) {
  SAME[same].split(' ').forEach((word) => byWord.set(word, { same }));
}
for (const same of Object.keys(SAME)) {
  byWord.set(same, { same });
}

function lookUp(word) {
  const stems = [word, word.replace(/'s$/, ''), word.replace(/s$/, ''), word.replace(/es$/, '')];
  stems.push(
    word.replace(/ies$/, 'y'),
    word.replace(/ing$/, ''),
    word.replace(/ing$/, 'e'),
    word.replace(/y$/, ''),
  );
  return stems.map((stem) => byWord.get(stem)).find(Boolean) || null;
}

/** { same built-in key } or { c, m recipes }, with `rough` and `color` for several words, or null. */
export function meaningOf(text) {
  const words = text.split(/[ -]+/).filter(Boolean);
  const found = words.map(lookUp);
  if (words.some((word, i) => !found[i] && !LITTLE_WORDS.test(word))) {
    return null;
  }
  const last = found.filter(Boolean).at(-1);
  if (!last) {
    return null;
  }
  const tint = words.length > 1 && words.map((word) => TINTS[word]).find(Boolean);
  return { ...last, ...(words.length > 1 ? { rough: true } : {}), ...(tint ? { color: tint } : {}) };
}
