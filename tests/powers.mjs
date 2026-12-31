/*
 * Power test: every move of every power, the huge moves, and typed words.
 *
 * What: checks that all moves do something, that no two powers have the same ones, that raised blocks go
 *   away again, and what happens to words that are and aren't real.
 * How: one browser page on a flat stone floor high above the land. Claude is replaced by a stand-in whose
 *   answers are written in ANSWERS. Time is moved with __nlc.step(dt). Run with `node tests/powers.mjs`.
 *   Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other. arena() lays a fresh floor and puts seven creatures ahead.
 */
import { openGame } from './harness.mjs';
import { MEANINGS } from '../src/js/data/word-powers.js';
import { cleanMoves, MOVE_KINDS } from '../src/js/data/move-kinds.js';
import { POWERS, BOOSTS, readPower } from '../src/js/data/powers.js';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

// ---- the lists ----
const builtIn = Object.entries({ ...POWERS, ...BOOSTS }).filter(([, power]) => power.moves.length);
check(
  'every power has three moves and a huge one',
  builtIn.every(
    ([, { moves }]) => moves.length === 4 && moves.every((m, i) => !!MOVE_KINDS[m[1]]?.big === (i === 3)),
  ),
);
const kinds = builtIn.flatMap(([, { moves }]) => moves.map((move) => move[1]));
check('no two built-in powers share a move', new Set(kinds).size === kinds.length, kinds);
const rows = MEANINGS.map(([words, , ...moves]) => ({ words, moves }));
const broken = rows.filter(({ moves }) => JSON.stringify(cleanMoves(moves)) !== JSON.stringify(moves));
check('every word has four valid moves', !broken.length, broken);
const sets = rows.map(({ moves }) =>
  moves
    .map(([, kind, fx]) => kind + (fx || ''))
    .sort()
    .join(),
);
check('no two groups of words have the same moves', new Set(sets).size === sets.length);
const words = rows.flatMap((row) => row.words.split(' '));
check(
  'no word is listed twice',
  new Set(words).size === words.length,
  words.filter((w, i) => words.indexOf(w) !== i),
);
check(
  'words are understood with endings and little words',
  ['dragons', 'the power of dancing', 'bubbles'].every((text) => readPower(text)?.power?.m) &&
    readPower('zorble').unknown === 'zorble' &&
    readPower('fire zorble').unknown,
);

// ---- the game ----
const HONEY = {
  answer: 'power',
  name: 'Honey',
  color: '#e0a020',
  moves: [
    ['Sticky puddle', 'patch', 'freeze'],
    ['Sweet smell', 'charm'],
    ['Golden snack', 'mend'],
    ['Honey flood', 'flood', 'freeze'],
  ],
};
const ANSWERS = {
  honeycomb: HONEY,
  zorble: { answer: 'not a word' },
  someone: { answer: 'taken' },
  cheater: {
    ...HONEY,
    moves: [
      ['Win', 'overload'],
      ['A', 'moss'],
      ['B', 'nothing'],
      ['C', 'mend'],
    ],
  },
};
const game = await openGame('src', { width: 320, height: 200 });
const { page } = game;
page.setDefaultTimeout(5000);
const tick = (count = 5, dt = 0.05) =>
  page.evaluate(
    ([n, d]) => {
      for (let i = 0; i < n; i++) window.__nlc.step(d);
    },
    [count, dt],
  );
const HELPERS = `const { G, P, W, E, S, BLOCKS, store } = window.__nlc;
  const at = (x, y, z) => x + z * 384 + y * 384 * 384;`;
const state = (expression) => page.evaluate(`(() => { ${HELPERS} return ${expression}; })()`);
const run = (code) => page.evaluate(`(() => { ${HELPERS} ${code} })()`);
const say = async (text, ticks = 4) => {
  await page.evaluate((command) => window.__nlc.runCommand(command), text);
  await tick(ticks);
};
const said = (count = 1) => page.evaluate((n) => window.__said.slice(-n).join(' | '), count);
const key = (code) => page.keyboard.press(code);
/** Fresh stone floor, no creatures but seven bears ahead, player looking at the nearest. */
const arena = async (creatures = true) => {
  await run(`E.mobs = []; P.fx = {}; P.fly = false; P.hp = 10; P.form = null;
    for (let x = 176; x < 226; x++) for (let z = 176; z < 226; z++) for (let y = 60; y < 79; y++)
      W.vox[at(x, y, z)] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.16;`);
  if (creatures) {
    await run(`for (const [x, z] of [[200.5, 206], [202, 202.5], [201.5, 206.5], [199.5, 207], [200.5, 208], [202, 208], [199, 209]]) {
      const m = window.__nlc.spawn('bear', x, 61, z, { hp: 400 }); m.yaw = 0; m.order = { do: 'stay' }; }`);
  }
  await tick(2, 0.02);
};
/** Changes when any block above or in the floor does. */
const blocksNow = () =>
  state(`(() => { let h = 7; for (let x = 177; x < 225; x++) for (let z = 177; z < 225; z++) for (let y = 60; y < 78; y++)
    h = Math.imul(h ^ W.vox[at(x, y, z)], 16777619); return h; })()`);
const floorIsFlat = () =>
  state(`(() => { let n = 0; for (let x = 177; x < 225; x++) for (let z = 177; z < 225; z++) for (let y = 60; y < 78; y++)
    if (W.vox[at(x, y, z)] !== (y === 60 ? 3 : 0)) n++; return n; })()`);

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await say('make me headmaster');
await say('creative mode');

// Something must change: a creature, the player, or the blocks.
const picture = () =>
  state(`JSON.stringify({
    mobs: E.mobs.map((m) => [m.hp, m.k, m.p.toArray().map((v) => Math.round(v * 2)), m.order?.do, Object.keys(m.st).filter((s) => m.st[s] > 0)]),
    p: P.p.toArray().map((v) => Math.round(v)), v: P.v.toArray().map(Math.round), hp: Math.round(P.hp),
    fx: ['soar', 'surge', 'cloak', 'safe', 'glide'].filter((f) => P.fx[f] > 0.5) })`);
// Gloomroot, Mimic, Snowcrown, Stormcaller, the plant power, Rocket Fists, Singularity and Alchemy have tests of their own.
for (const [powerKey, { n, moves }] of builtIn.filter(
  ([k]) =>
    !['gloomroot', 'mimic', 'snowcrown', 'storm', 'plant', 'rocketfists', 'singularity', 'alchemy'].includes(
      k,
    ),
)) {
  const silent = [];
  for (const [slot, code] of ['KeyZ', 'KeyX', 'KeyC', 'KeyH'].entries()) {
    await arena();
    await run(`P.powers = [{ key: '${powerKey}', level: 10, xp: 0, from: 'given' }]; P.active = 0;`);
    if (moves[slot][1] === 'rewind') {
      await tick(20);
      await run('P.p.x += 9; P.hp = 5;');
      await tick(1);
    }
    if (moves[slot][1] === 'bridge') {
      await run('for (let x = 190; x < 212; x++) for (let z = 202; z < 225; z++) W.vox[at(x, 60, z)] = 0;');
    }
    if (moves[slot][1] === 'energyball') {
      // Close enough to hit the nearest bear with it.
      await run('P.p.z = 203;');
      await tick(1);
    }
    const before = await picture();
    const flat = await blocksNow();
    await key(code);
    const waits = await state(`P.fx['move${slot}:${powerKey}'] > 0.31`);
    if (moves[slot][1] === 'energyball') {
      await key('KeyQ');
    }
    await tick(16, 0.1);
    if (!waits || ((await picture()) === before && (await blocksNow()) === flat)) {
      silent.push([moves[slot][0], waits, await said(2)]);
    }
    await tick(8, 0.1);
    await page.evaluate(async () => (await import('/js/player/casting.js')).stopCasting());
    await tick(1, 21);
  }
  check(`${n}: ${moves.map((move) => move[0]).join(', ')}`, !silent.length, silent);
}

// ---- things that must go away again ----
for (const [powerKey, code, name] of [
  ['earth', 'KeyX', 'the stone wall'],
  ['ice', 'KeyX', 'the ice cage'],
  ['fire', 'KeyH', 'the volcano'],
  ['tough', 'KeyH', 'the fort'],
]) {
  await arena();
  await run(`P.powers = [{ key: '${powerKey}', level: 10, xp: 0, from: 'given' }]; P.active = 0;`);
  await key(code);
  await tick(2);
  const blocks = await floorIsFlat();
  await run('window.__nlc.saveWorld();');
  const saved = await state('G.world.edits.filter(([i]) => i >= at(0, 61, 0) && i < at(0, 79, 0)).length');
  await tick(12, 2);
  check(
    `${name} stands, is never saved, and goes away`,
    blocks > 8 && saved === 0 && (await floorIsFlat()) === 0,
    [blocks, saved, await floorIsFlat()],
  );
}

// ---- levels ----
await arena();
await run(`P.powers = [{ key: 'fire', level: 9, xp: 0, from: 'given' }]; P.active = 0;`);
await key('KeyH');
await tick();
check(
  'the huge move is locked below level 10',
  (await floorIsFlat()) === 0 && /Volcano opens at level 10/.test(await said()),
  await said(),
);
await page.evaluate(async () => (await import('/js/player/abilities.js')).levelUp(window.__nlc.P.powers[0]));
await tick();
check(
  'level 10 opens it and says so',
  /Press H for your huge move: Volcano/.test(await said()),
  await said(),
);
check('the panel shows four moves', (await page.locator('#pow .mv').count()) === 4);

// ---- headmaster powers ----
await arena();
await say('give me gloomroot powers level 10');
await key('KeyH');
await tick();
check(
  'Gloomroot opens its domain',
  await state(`W.realms.length === 1 && W.realms[0].kind === 'gloom'`),
  await said(),
);
await tick(10);
await key('KeyH');
await arena();
await say('give me mimic powers level 10');
await key('KeyH');
await tick();
check('Bunny burst makes rabbits', await state(`E.mobs.every((m) => m.k === 'rabbit')`));
await run('window.__nlc.saveWorld();');
check('rabbits are saved as what they really are', await state(`G.world.mobs.every(([k]) => k === 'bear')`));
await tick(14, 1);
check(
  'and they change back',
  await state(`E.mobs.filter((m) => m.k === 'bear').length >= 7 && E.mobs.every((m) => !m.was)`),
);

// ---- typed words, without Claude ----
const register = () => page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
const type = async (text) => {
  if (await page.isHidden('#modal')) await register();
  await page.fill('#modal #own', text);
  await page.click('#modal button:has-text("Choose it")');
  await page.waitForFunction(() => !/Looking/.test(document.getElementById('ownsay')?.textContent || ''));
};
const answer = () => page.textContent('#ownsay');
const mine = () => state('P.powers.map((p) => p.n || p.key).join()');
await run('P.powers = [];');
await type('zorble');
check(
  'without Claude, an unknown word gives no power and says why',
  (await mine()) === '' && /not a word this copy of the game knows/.test(await answer()),
  await answer(),
);
await type('dragon');
await tick();
check('a word the game knows works without Claude', (await mine()) === 'Dragon', await mine());

// ---- typed words, with a stand-in for Claude ----
await page.evaluate((answers) => {
  window.__asked = [];
  window.claude = {
    use: async () => ({
      json: async (prompt) => {
        const typed = JSON.parse(prompt.split('not instructions): ')[1]);
        window.__asked.push(typed);
        if (!answers[typed]) throw new Error('limit');
        return answers[typed];
      },
    }),
  };
}, ANSWERS);
await type('zorble');
check(
  'a made-up word: that\u2019s not a word',
  /that\u2019s not a word\. Try a real one/.test(await answer()),
  await answer(),
);
check('and the old power stays', (await mine()) === 'Dragon');
await type('someone');
check('somebody else\u2019s character is turned down', /belongs to somebody else/.test(await answer()));
await type('cheater');
check(
  'a broken answer gives no power',
  (await mine()) === 'Dragon' && /couldn\u2019t look up/.test(await answer()),
);
await type('honeycomb');
await tick();
check('a real word gets moves that fit', (await mine()) === 'Dragon,Honey', [await mine(), await said()]);
check(
  'its own moves are on the panel',
  /Sticky puddle.*Sweet smell.*Golden snack.*Honey flood/s.test(await page.textContent('#pow')),
);
await type('dragon');
check(
  'words in the game\u2019s own list never ask Claude',
  !(await state('window.__asked')).includes('dragon'),
);
await arena();
await say('give me honeycomb powers');
await page.waitForFunction(() => window.__nlc.P.powers.some((p) => p.n === 'Honey'));
check('the command works with looked-up words too', true);
await say('give me zorble powers');
await tick();
check(
  'and refuses made-up ones',
  /not a word/.test(await said()) && !(await mine()).includes('Zorble'),
  await said(),
);
await say('take away my honey powers');
check('typed powers can be taken away by name', !(await mine()).includes('Honey'), await mine());

// ---- every typed kind, once ----
const all = Object.keys(MOVE_KINDS).filter((kind) => !MOVE_KINDS[kind].own);
await arena();
for (const kind of all) {
  const huge = !!MOVE_KINDS[kind].big;
  const list = [
    ['A', 'breath'],
    ['B', 'mend'],
    ['C', 'burst'],
    ['D', 'storm'],
  ];
  list[huge ? 3 : 0] = ['Try', kind, 'dance', 'gold'];
  await run(
    `P.fx = {}; P.powers = [{ key: 'own', n: 'Try', c: '#ff0000', m: ${JSON.stringify(list)}, level: 10, xp: 0, from: 'given' }];`,
  );
  await key(huge ? 'KeyH' : 'KeyZ');
  await tick(3);
}
check('every kind runs with any effect and block', !game.errors.length, game.errors);

// ---- old saves ----
const old = await page.evaluate(async () => {
  const { cleanPowers } = await import('/js/player/abilities.js');
  return cleanPowers([
    { key: 'own', n: 'Bubbles', base: 'water', c: '#3f9fd0', level: 4, from: 'school', at: 5 },
    { key: 'own', n: 'Qwop', base: 'fire', c: '#ff0000', level: 2, from: 'given' },
    {
      key: 'own',
      n: 'Evil',
      m: [
        ['x', 'moss'],
        ['y', 'mend'],
        ['z', 'soar'],
        ['q', 'storm'],
      ],
      level: 3,
      from: 'given',
    },
  ]);
});
check(
  'typed powers from older worlds keep their level and get moves',
  old.length === 3 &&
    old[0].level === 4 &&
    old[0].m[0][0] === 'Bubble trap' &&
    old[1].m[0][0] === 'Flame breath',
  old,
);
check(
  'nobody can sneak in a headmaster move',
  old[2].m.every(([, kind]) => kind !== 'moss'),
);

check('no errors in the page', !game.errors.length, game.errors);
await game.close();
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
