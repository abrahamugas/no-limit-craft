/*
 * The classes at the PowerSchool and who teaches them.
 *
 * What: one record per class: the power it is about, its teacher, how the room looks and how the teacher fights.
 * How: the order is the order of the classrooms, three on each storey from the ground up, and
 *   the last ones in the basement (world/landmarks/big-school-plan.js).
 *     key     a key of POWERS or BOOSTS, or "own" for powers that somebody typed
 *     n       the name on the door          who     the teacher
 *     hello   what the teacher says first   tip     one piece of advice for using the power
 *     look    colours and clothes, see entities/teacher-model.js
 *     room    blocks by name: accent wall and floor trim, rug, pool what the basins hold, art what stands around
 *     fight   three attacks [name, style]; the styles are in player/duel-attacks.js
 *   classFor(owned) finds the class for an owned power. classByWords() finds one from plain words.
 * Exports: CLASSES, OWN_MOVE_SAYS, classFor, classByWords, classColors.
 * Careful: only append classes, because the position decides the room. Teachers are made up for this game;
 *   keep it that way. Block names are checked when a school is built, so a typo shows up in the first test.
 */
import { POWERS, BOOSTS } from './powers.js';

export const CLASSES = [
  {
    key: 'fire',
    n: 'Fire class',
    who: 'Miss Cinderby',
    hello: 'Come in, mind the sparks. What shall we set alight today?',
    tip: 'Lay Burning ground first, then use Flame breath to push them back into it.',
    look: {
      skin: '#b9795a',
      hair: '#3a1d14',
      coat: '#b5432a',
      legs: '#3b2622',
      trim: '#ffb84d',
      style: 'bun',
    },
    room: {
      accent: 'Lava rock tiles',
      rug: 'Crimson wool',
      pool: 'Lava',
      art: 'Sunstone cluster',
    },
    fight: [
      ['Ember throw', 'bolt'],
      ['Hot floor', 'ring'],
      ['Flame roll', 'wave'],
    ],
  },
  {
    key: 'water',
    n: 'Water class',
    who: 'Mr Brookwhistle',
    hello: 'Hello, hello! Dry socks are over there. You will need them.',
    tip: 'Pull everybody together with Whirlpool, then send Tidal wave through the middle.',
    look: {
      skin: '#e9c3a0',
      hair: '#c9cdd0',
      coat: '#2f6f93',
      legs: '#24404f',
      trim: '#bfe8f5',
      style: 'cap',
    },
    room: {
      accent: 'Seastone tiles',
      rug: 'Sky blue wool',
      pool: 'Water',
      art: 'Aquamarine cluster',
    },
    fight: [
      ['Splash', 'bolt'],
      ['Big wave', 'wave'],
      ['Fresh water', 'heal'],
    ],
  },
  {
    key: 'earth',
    n: 'Earth class',
    who: 'Dame Cobblestow',
    hello: 'Stand firm. The floor is your friend in this room.',
    tip: 'Raise Stone wall when something charges at you, then answer with Rock spikes over the top.',
    look: {
      skin: '#8a5a3f',
      hair: '#5b5148',
      coat: '#7a5a34',
      legs: '#40352a',
      trim: '#d8c09a',
      style: 'hat',
    },
    room: {
      accent: 'Mudstone tiles',
      rug: 'Tan wool',
      pool: 'Rocky loam',
      art: 'Mossy river stone',
    },
    fight: [
      ['Rock toss', 'bolt'],
      ['Ground crack', 'ring'],
      ['Stone coat', 'shield'],
    ],
  },
  {
    key: 'wind',
    n: 'Wind class',
    who: 'Mr Galefinch',
    hello: 'Hold on to your hat! Oh, you have none. Clever.',
    tip: 'Updraft gets you out of any trouble. Throw Tornado while you float down.',
    look: {
      skin: '#f0cba8',
      hair: '#d9b25f',
      coat: '#8fb8a4',
      legs: '#4d6b62',
      trim: '#ffffff',
      style: 'scarf',
    },
    room: {
      accent: 'Alabaster tiles',
      rug: 'Ivory wool',
      pool: 'Cloud',
      art: 'Moonstone cluster',
    },
    fight: [
      ['Gust', 'bolt'],
      ['Whirl', 'rush'],
      ['Falling air', 'rain'],
    ],
  },
  {
    key: 'ice',
    n: 'Ice class',
    who: 'Miss Rimewick',
    hello: 'Good. You are on time. Cold things never rush.',
    tip: 'Deep freeze stops everybody close to you. Use it, step back, and lock the strongest one in Ice cage.',
    look: {
      skin: '#f3dccb',
      hair: '#e4eef2',
      coat: '#7fb4cc',
      legs: '#4a6f86',
      trim: '#ffffff',
      style: 'bun',
    },
    room: {
      accent: 'Moonstone tiles',
      rug: 'Cyan wool',
      pool: 'Ice',
      art: 'Opal cluster',
    },
    fight: [
      ['Icicle', 'bolt'],
      ['Frost patch', 'ring'],
      ['Hail', 'rain'],
    ],
  },
  {
    key: 'shadow',
    n: 'Shadow class',
    who: 'Professor Duskery',
    hello: 'You found me. Most people walk past twice.',
    tip: 'Call Shadow hands where they stand, then Shadow step away. Punch a hand to tell them what to do.',
    look: {
      skin: '#6b4436',
      hair: '#17131f',
      coat: '#372a52',
      legs: '#1e1830',
      trim: '#9a7fd0',
      style: 'hood',
    },
    room: {
      accent: 'Duskstone tiles',
      rug: 'Purple wool',
      pool: 'Nightstone',
      art: 'Amethyst cluster',
    },
    fight: [
      ['Dark bolt', 'bolt'],
      ['Out of nowhere', 'rush'],
      ['Creeping dark', 'ring'],
    ],
  },
  {
    key: 'energy',
    n: 'Energy class',
    who: 'Dr Ampersby',
    hello: 'Do not touch the shiny ones. Or the humming ones. Welcome!',
    tip: 'Hit with your energy ball as often as you like, but throw it only once: then it is gone. With the energy eye, press I to find anything and the eye slows danger down.',
    look: {
      skin: '#d9a27c',
      hair: '#8fe0d2',
      coat: '#e8ece9',
      legs: '#33454a',
      trim: '#38e0c8',
      style: 'glasses',
    },
    room: {
      accent: 'Turquoise tiles',
      rug: 'Teal wool',
      pool: 'Turquoise cluster',
      art: 'Peridot cluster',
    },
    fight: [
      ['Spark', 'bolt'],
      ['Live wire', 'ring'],
      ['Charge up', 'shield'],
    ],
  },
  {
    key: 'snowcrown',
    n: 'Snowcrown class',
    who: 'Lady Hollowfrost',
    hello: 'A crown is heavy. Sit up straight and we shall see if you can carry one.',
    tip: 'Freeze somebody from inside first, because every one you freeze makes you faster and stronger.',
    look: {
      skin: '#a9694c',
      hair: '#f4f1ec',
      coat: '#8f2f4c',
      legs: '#4c2030',
      trim: '#f7f1ea',
      style: 'crown',
    },
    room: {
      accent: 'Rosestone tiles',
      rug: 'Crimson wool',
      pool: 'Packed snow',
      art: 'Rose quartz cluster',
    },
    fight: [
      ['Snow lance', 'bolt'],
      ['Crown drop', 'ring'],
      ['White wave', 'wave'],
    ],
  },
  {
    key: 'gloomroot',
    n: 'Gloomroot class',
    who: 'Old Mossgrave',
    hello: 'Hush. It is growing. Listen. There.',
    tip: 'Hold C on a creature to root it, then press Z. Nobody dodges Bloomburst with moss on their boots.',
    look: {
      skin: '#c79a78',
      hair: '#7d8450',
      coat: '#59622f',
      legs: '#363b22',
      trim: '#ffb84a',
      style: 'beard',
    },
    room: {
      accent: 'Mosslime tiles',
      rug: 'Forest wool',
      pool: 'Thick moss',
      art: 'Citrine cluster',
    },
    fight: [
      ['Seed shot', 'bolt'],
      ['Roots', 'ring'],
      ['Deep breath', 'heal'],
    ],
  },
  {
    key: 'mimic',
    n: 'Mimic class',
    who: 'Mx Otherby',
    hello: 'Was I a teapot when you came in? No? Good, good.',
    tip: 'Pick the shape for the job: something small to hide, something big to fight. Punching uses the shape\u2019s own attack.',
    look: {
      skin: '#e2b08f',
      hair: '#b48ad8',
      coat: '#7a5a9c',
      legs: '#c79a3c',
      trim: '#f2d5ff',
      style: 'mask',
    },
    room: {
      accent: 'Amethyst tiles',
      rug: 'Magenta wool',
      pool: 'Rainbow',
      art: 'Tourmaline cluster',
    },
    fight: [
      ['Odd socks', 'bolt'],
      ['Not a chair', 'rush'],
      ['Mixed weather', 'rain'],
    ],
  },
  {
    key: 'fly',
    n: 'Flying class',
    who: 'Captain Plumewell',
    hello: 'Wings on, chin up! The ceiling is only a suggestion.',
    tip: 'Tap Space twice to take off. Barrel roll through danger and throw Feather dart as you pass.',
    look: {
      skin: '#f0c7a3',
      hair: '#7c4a2a',
      coat: '#6d5f94',
      legs: '#d8cba8',
      trim: '#dcd2f4',
      style: 'goggles',
    },
    room: {
      accent: 'Quartzite tiles',
      rug: 'White wool',
      pool: 'Cloud',
      art: 'Silver leaves',
    },
    fight: [
      ['Feather dart', 'bolt'],
      ['Dive', 'rush'],
      ['Feather fall', 'rain'],
    ],
  },
  {
    key: 'speed',
    n: 'Speed class',
    who: 'Coach Zipperton',
    hello: 'You took four seconds to say hello. We can fix that.',
    tip: 'Zip strike in, Dust ring while you are close, and Rewind if it goes wrong.',
    look: {
      skin: '#7a4d38',
      hair: '#1d1a18',
      coat: '#d3a62b',
      legs: '#2b2c33',
      trim: '#fff6c8',
      style: 'band',
    },
    room: {
      accent: 'Honeystone tiles',
      rug: 'Yellow wool',
      pool: 'Zoom tile',
      art: 'Topaz cluster',
    },
    fight: [
      ['Quick jab', 'rush'],
      ['Dust devil', 'ring'],
      ['Double jab', 'rush'],
    ],
  },
  {
    key: 'jump',
    n: 'Jumping class',
    who: 'Miss Springett',
    hello: 'Boing! Sorry. It is a habit. Your turn.',
    tip: 'Look up before Spring tower. Ground stomp hurts everybody around you, so land in the middle.',
    look: {
      skin: '#eab893',
      hair: '#b4532e',
      coat: '#d98a66',
      legs: '#5d6f8c',
      trim: '#ffe3cf',
      style: 'pigtails',
    },
    room: {
      accent: 'Coral stone tiles',
      rug: 'Coral wool',
      pool: 'Orange',
      art: 'Rose gold trim',
    },
    fight: [
      ['Bouncing ball', 'bolt'],
      ['Big stomp', 'ring'],
      ['Long hop', 'rush'],
    ],
  },
  {
    key: 'tough',
    n: 'Toughness class',
    who: 'Sergeant Ironbrook',
    hello: 'Boots tied? Then we begin. Slowly, and with great force.',
    tip: 'Call them over with Come here, then Shoulder charge. Second wind keeps you standing.',
    look: {
      skin: '#c98e6a',
      hair: '#8c8f93',
      coat: '#6e4a2c',
      legs: '#3a3a38',
      trim: '#e2c39a',
      style: 'helmet',
    },
    room: {
      accent: 'Ironstone tiles',
      rug: 'Brown wool',
      pool: 'Riveted iron',
      art: 'Hammered copper',
    },
    fight: [
      ['Charge', 'rush'],
      ['Heavy step', 'ring'],
      ['Iron skin', 'shield'],
    ],
  },
  {
    key: 'own',
    n: 'Any word class',
    who: 'Professor Quillabee',
    hello: 'Ah, a new word! I collect them. Which one is yours?',
    tip: 'Every word has its own four moves. Try all of them on the dummies before you judge a word.',
    look: {
      skin: '#5f3c2e',
      hair: '#e8e2d4',
      coat: '#3f5a52',
      legs: '#6b4a34',
      trim: '#e6c66a',
      style: 'quill',
    },
    room: {
      accent: 'Marble tiles',
      rug: 'Green wool',
      pool: 'Bookshelf',
      art: 'Pure gold trim',
    },
    fight: [
      ['Full stop', 'bolt'],
      ['Long sentence', 'wave'],
      ['Falling letters', 'rain'],
    ],
  },
  // The basement starts here.
  {
    key: 'plant',
    n: 'Thornbloom class',
    who: 'Madam Fernhollow',
    hello: 'Mind the roots, dear. They were here before the stairs were.',
    tip: 'Hold somebody still with your ivy first, then you have time to grow whatever you like around them.',
    look: {
      skin: '#8f5f43',
      hair: '#4a2e22',
      coat: '#4e7a3a',
      legs: '#5b4632',
      trim: '#e58fb0',
      style: 'petals',
    },
    room: {
      accent: 'Mossy limestone',
      rug: 'Lime wool',
      pool: 'Flowering hedge',
      art: 'Emerald cluster',
    },
    fight: [
      ['Seed scatter', 'bolt'],
      ['Creeping roots', 'ring'],
      ['Herbal tea', 'heal'],
    ],
  },
  {
    key: 'storm',
    n: 'Stormcaller class',
    who: 'Mr Thunderley',
    hello: 'Ah, hello! Did you feel the air change? That was me. Sorry.',
    tip: 'Your serpent strikes hardest. Ride it with X, look at whoever you mean and keep left clicking.',
    look: {
      skin: '#d9a57f',
      hair: '#e4e8f0',
      coat: '#3d4a66',
      legs: '#262d40',
      trim: '#ffe066',
      style: 'stormy',
    },
    room: {
      accent: 'Stormstone tiles',
      rug: 'Gray wool',
      pool: 'Cloud',
      art: 'Sapphire cluster',
    },
    fight: [
      ['Forked lightning', 'rain'],
      ['Gust', 'wave'],
      ['Thunder step', 'rush'],
    ],
  },
  {
    key: 'rocketfists',
    n: 'Rocket Fists class',
    who: 'Dr Fusewright',
    hello: 'Gloves on, goggles down, and stand behind the yellow line!',
    tip: 'Pick the rocket before you need it, and aim at the floor next to somebody quick.',
    look: {
      skin: '#6b4430',
      hair: '#c4552d',
      coat: '#d8d2c4',
      legs: '#4a4f57',
      trim: '#e0472f',
      style: 'welder',
    },
    room: {
      accent: 'Riveted steel',
      rug: 'Orange wool',
      pool: 'Copper ingot stack',
      art: 'Red concrete',
    },
    fight: [
      ['Triple launch', 'bolt'],
      ['Falling fireworks', 'rain'],
      ['Jet punch', 'rush'],
    ],
  },
  {
    key: 'singularity',
    n: 'Singularity class',
    who: 'Professor Vantwell',
    hello: 'You are early. I saw you come in tomorrow. Mind the flasks, one of them is a Tuesday.',
    tip: 'Mark a spot before you need it. A name and one X, and any friend in trouble is back at your side.',
    look: {
      skin: '#8a5a44',
      hair: '#d9d4e8',
      coat: '#2c2358',
      legs: '#17142b',
      trim: '#c9a45c',
      style: 'orrery',
    },
    room: {
      accent: 'Amethyst tiles',
      rug: 'Purple wool',
      pool: 'Obsidian tiles',
      art: 'Amethyst cluster',
    },
    fight: [
      ['Thrown flask', 'bolt'],
      ['Collapse', 'ring'],
      ['Yesterday\u2019s step', 'rush'],
    ],
  },
  {
    key: 'alchemy',
    n: 'Alchemy class',
    who: 'Master Quillon',
    hello: 'Mind the chalk lines, please. Now then: what have you brought, and what would you like it to be?',
    tip: 'Fight where the ground is hard. Your fists are made of whatever you stand on, and so are your castles.',
    look: {
      skin: '#6f4a38',
      hair: '#efe6d6',
      coat: '#7a2f2a',
      legs: '#2f2620',
      trim: '#e0a83a',
      style: 'chalk',
    },
    room: {
      accent: 'Brass plate',
      rug: 'Ivory plaster',
      pool: 'Pure gold trim',
      art: 'Iron ingot stack',
    },
    fight: [
      ['Flying cobble', 'bolt'],
      ['Chalk circle', 'ring'],
      ['Pebble storm', 'rain'],
    ],
  },
];

/** What the moves do that belong to one power only. The others are explained in data/move-kinds.js. */
export const OWN_MOVE_SAYS = {
  energyball:
    'a ball of energy stays in your hand for two minutes, and whoever you hit with it is hurt a lot. You can also throw it, once',
  hands:
    'three dark hands reach out of the ground, go after players first and then creatures, and do what you tell them',
  bloom: 'a wide blast that throws everything in front of you back',
  raise: 'two stone guardians come out of the ground and do what you tell them',
  moss: 'hold the key and moss grows over whatever you look at, and traps any creature or player you can see',
  gloomdomain:
    'a giant dome of moss that nobody gets out of, where moss drains your enemies and golems hunt them',
  copy: 'you take the shape of the creature, block or player you look at',
  shape: 'type anything and you turn into it',
  revert: 'you are yourself again',
  bunnies: 'everything around you is a harmless rabbit for a while',
  snowbuild: 'say what you want and it is built out of snow',
  corefrost: 'freezes one creature from the inside out',
  realm: 'an ice castle in a storm that wears down everybody else inside it',
  stormtwist: 'throws a tornado that sucks up what it meets and grows with everything it catches',
  serpent: 'you ride a giant snake of lightning that finds its prey by heat',
  dread: 'everybody around you is too scared to move',
  stormeye: 'you are a cloud in the sky that sends down lightning and tornadoes',
  ivy: 'poison ivy winds around whoever you look at and takes their health for ten seconds',
  plantbuild: 'type what you want and it grows out of plants',
  medicine: 'healing herbs wrap around your friends and you',
  garden: 'a huge garden where giant plants grab and bite your enemies',
  crownfall: 'a giant crown falls where you look and freezes what it hits',
  loadquick: 'a small, fast rocket that explodes like a grenade',
  loadmiddle: 'a rocket that explodes like a grenade',
  loadheavy: 'a big, slow rocket with the widest explosion of the three',
  giantrocket: 'a rocket as big as a truck, with a huge explosion',
  potions: 'type any potion for yourself, or for somebody near, whom you then touch or punch',
  marks: 'name a spot, and later send yourself there, or anybody who signs a contract',
  foresight: 'for a minute every hit misses, and you stand behind whoever tried',
  demon:
    'somebody gets every good effect for ten minutes or until they are knocked out, and their hits give every bad one',
  alchemake: 'type anything, and it rises out of a glowing circle, made of the ground around it',
  groundfist: 'slap the ground, and giant fists and spikes of it shoot up under whoever you look at',
  mendcircle: 'a circle that heals everybody in it and puts broken blocks back',
  goldcircle: 'a huge circle spreads, and everybody in it is a gold statue until somebody breaks them free',
};

export const classFor = (owned) =>
  CLASSES.find(({ key }) => key === (owned.key === 'eye' ? 'energy' : owned.key));

/** [colour, second colour] of a class. */
export function classColors({ key, look }) {
  const power = POWERS[key] || BOOSTS[key];
  return power ? [power.c, power.c2] : [look.trim, '#ffffff'];
}

/** Find a class in words such as "the fire class", "Miss Cinderby" or "typed powers". */
export function classByWords(text) {
  const words = text.toLowerCase();
  const surname = ({ who }) => who.toLowerCase().split(' ').at(-1);
  return (
    CLASSES.find((entry) => words.includes(surname(entry))) ||
    CLASSES.find(
      ({ key, n }) =>
        key !== 'own' && new RegExp(`\\b(${key}|${n.toLowerCase().split(' ')[0]})\\b`).test(words),
    ) ||
    (/\b(any|typed?|own|words?|other)\b/.test(words) ? CLASSES.find(({ key }) => key === 'own') : null) ||
    null
  );
}
