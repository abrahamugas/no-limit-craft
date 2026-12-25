/*
 * Gloomroot test: moss, guardians, the blast, and who may have the power.
 *
 * What: checks the Gloomroot power the way a player meets it, on a flat stone floor high above the land.
 * How: one browser page. Keys are pressed for real; time is moved with __nlc.step(dt). Run with
 *   `node tests/gloomroot.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other. arena() lays a fresh floor and removes creatures and moss.
 */
import { openGame } from './harness.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const game = await openGame('src', { width: 480, height: 300 });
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
  const at = (x, y, z) => x + z * 384 + y * 384 * 384;
  const id = (name) => BLOCKS.findIndex((b) => b && b.n === name);
  const mossy = (i) => /Gloomroot/.test(BLOCKS[W.vox[i]]?.n);
  const mossCount = () => W.moss?.size || 0;
  const hash = () => { let h = 7; for (const b of W.vox) h = Math.imul(h ^ b, 16777619); return h >>> 0; };
  const guardians = () => E.mobs.filter((m) => m.k === 'cairnroot');`;
const state = (expression) => page.evaluate(`(() => { ${HELPERS} return ${expression}; })()`);
const run = (code) => page.evaluate(`(() => { ${HELPERS} ${code} })()`);
const say = async (text, ticks = 4) => {
  await page.evaluate((command) => window.__nlc.runCommand(command), text);
  await tick(ticks);
};
const said = (count = 1) => page.evaluate((n) => window.__said.slice(-n).join(' | '), count);
const key = (code) => page.keyboard.press(code);
const powers = () => state('P.powers.map((p) => p.key + p.level).join(" ")');
const hold = async (code, ticks) => {
  await page.keyboard.down(code);
  await tick(ticks);
  await page.keyboard.up(code);
  await tick(2);
};
/** Fresh stone floor at y 60, player in the middle looking along +z and down by `pitch`. */
const arena = async (pitch = -0.6) => {
  await say('clear my moss', 1);
  await run(`E.mobs.length = 0; W.moss?.clear();
    for (let x = 170; x < 231; x++) for (let z = 170; z < 231; z++) for (let y = 60; y < 76; y++)
      W.vox[at(x, y, z)] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = ${pitch}; P.fly = false; P.fx = {}; P.cool = 0;
    P.bar[0] = null; P.sel = 0;`);
  await tick(3);
};
const spawn = (kind, x, z) => run(`window.__nlc.spawn('${kind}', ${x}, 61, ${z}).yaw = 0;`);

// ---- who may have it ----
await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await say('creative mode');
await say('make me operator');
await arena();
const register = () => page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
await register();
check(
  'the PowerSchool does not offer Gloomroot to others',
  (await page.locator('#modal .pc').count()) === 7 &&
    !(await page.locator('#modal .pc b').allInnerTexts()).includes('Gloomroot'),
);
await page.fill('#modal input', 'gloomroot');
await page.click('#modal button:has-text("Choose it")');
await tick();
check('typing it at the desk does not work either', (await powers()) === '', await powers());
await register();
await page.click('.pc:has-text("Energy")');
await tick();
check(
  'energy gives energy, shadow and the eye without Gloomroot',
  (await powers()) === 'energy10 shadow10 eye1' && !/Gloomroot/.test(await said()),
  [await powers(), await said()],
);
await page.evaluate(async () => {
  const { W, P, BLOCKS } = window.__nlc;
  P.powers = [];
  const sources = await import('/js/player/power-sources.js');
  sources.eatFruit(BLOCKS.findIndex((b) => b?.n === 'Mossapple'));
  W.dimension = 'umbra';
  sources.useShrine();
  W.dimension = 'home';
});
check('fruit and the Umbra shrine leave it out', (await powers()) === 'shadow1', await powers());
await say('give me gloomroot powers');
check('an operator cannot give it', !(await powers()).includes('gloom') && /headmaster/.test(await said()));
await say('make me headmaster');
await say('take away all my powers');
await say('give me skulk powers');
check('a headmaster gets it by command, also as "skulk"', (await powers()) === 'gloomroot1', await powers());
await say('take away all my powers');
await say('give me poison vines powers');
check(
  'an invented plant power is not a way around it',
  await state('P.powers.length === 1 && P.powers[0].key === "own" && P.powers[0].base !== "gloomroot"'),
  await state('P.powers'),
);
await say('take away all my powers');
await say('give me gloomroot powers');

// ---- C: moss on anything you look at ----
await arena();
await tick(10);
check('nothing grows before you hold C', (await state('mossCount()')) === 0);
await hold('KeyC', 10);
const first = await state('mossCount()');
check(
  'holding C turns what you look at into moss',
  first > 0 && (await state('[...W.moss.keys()].every(mossy)')),
  first,
);
await run('P.yaw = 0.8;');
await tick(10);
check('letting go stops it', (await state('mossCount()')) === first);
await page.keyboard.down('KeyC');
await tick(6);
await run('P.yaw = 1.6;');
await tick(6);
await page.keyboard.up('KeyC');
check('it follows where you look', (await state('mossCount()')) > first * 2, [
  first,
  await state('mossCount()'),
]);

for (const [what, block] of [
  ['water', 'Water'],
  ['a plant', 'Prickle bush'],
  ['a chest', 'Chest'],
  ['a portal', 'Portal'],
  ['a small lantern', 'Camp lantern'],
]) {
  await arena(-0.35);
  const found = await state(`id('${block}')`);
  await run(`for (let x = 199; x < 203; x++) W.vox[at(x, 61, 204)] = ${found};`);
  await hold('KeyC', 6);
  check(`${what} turns into moss`, found > 0 && (await state('mossy(at(200, 61, 204))')), found);
}

// ---- only the maker can break it ----
await arena();
await run('W.vox[at(200, 61, 203)] = 3; P.pitch = -0.4;');
await tick(2);
await hold('KeyC', 4);
const facing = await state('mossy(at(200, 61, 203))');
await key('KeyQ');
await tick(2);
check('the maker can break the moss', facing && (await state('W.vox[at(200, 61, 203)]')) === 0, facing);
await run('W.vox[at(200, 61, 203)] = 3;');
await hold('KeyC', 4);
await run('for (const cell of W.moss.values()) cell.o = 42; P.cool = 0;');
const others = await state('mossCount()');
await key('KeyQ');
await tick(2);
check(
  'nobody else can',
  (await state('mossy(at(200, 61, 203))')) && /only .* can break/i.test(await said()),
  await said(),
);
await say('turn the ground into gold');
await say('undo');
check(
  'commands cannot change it either',
  await state(`mossCount() === ${others} && [...W.moss.keys()].every(mossy)`),
);
await say('clear my moss');
check('and "clear my moss" leaves theirs', (await state('mossCount()')) === others);

// ---- clear my moss ----
await arena(-0.35);
await run('W.vox[at(200, 61, 204)] = id("Chest"); G.chests[at(200, 61, 204)] = [["b:3", 2]];');
const before = await state('hash()');
await hold('KeyC', 12);
const changed = (await state('hash()')) !== before;
await say('clear my moss');
check('"clear my moss" brings everything back', changed && (await state('hash()')) === before);
check('with the things in the chest', (await state('G.chests[at(200, 61, 204)]?.length')) === 1);

await hold('KeyC', 12);
await run('const { x, y, z } = P.p; P.p.set(x, y, z); P.pitch = -0.35;');
await tick(6);
const overChest = await state('mossy(at(200, 61, 204))');
await run(
  "import('/js/world/moss.js').then((m) => import('/js/core/identity.js').then((i) => m.breakMoss(200 + 204 * 384 + 61 * 384 * 384, i.playerId())));",
);
await page.waitForTimeout(100);
check(
  'breaking the moss on a chest gives the chest back',
  overChest &&
    (await state('W.vox[at(200, 61, 204)] === id("Chest") && G.chests[at(200, 61, 204)]?.length === 1')),
);

// ---- C on a creature: a trap ----
for (const kind of ['cow', 'zombie', 'dragon', 'bee']) {
  await arena(-0.2);
  await spawn(kind, 200.5, 205.5);
  await run('const m = E.mobs[0]; P.pitch = Math.atan2(m.p.y + 0.6 * m.t.s - 62.6, 5); m.v.set(0, 0, 0);');
  await page.keyboard.down('KeyC');
  await tick(3, 0.03);
  await page.keyboard.up('KeyC');
  const where = await state('E.mobs[0].p.toArray()');
  await say('all mobs follow me', 1);
  await tick(60);
  const now = await state('E.mobs[0]?.p.toArray()');
  check(
    `a ${kind} is trapped in moss and stays a ${kind}`,
    (await state(
      `E.mobs[0]?.k === '${kind}' && !!E.mobs[0].trap && [...W.moss.values()].some((c) => c.t)`,
    )) && Math.hypot(now[0] - where[0], now[1] - where[1], now[2] - where[2]) < 0.1,
    [where, now, await state('E.mobs[0]?.trap')],
  );
}
await arena(-0.2);
await spawn('cow', 200.5, 204.5);
await hold('KeyC', 4);
await run('P.pitch = -0.45; P.cool = 0;');
await tick(2);
const cage = await state('[...W.moss.values()].filter((c) => c.t).length');
await run(`const i = [...W.moss].find(([, c]) => c.t)[0]; window.__cell = i;`);
await page.evaluate(async () =>
  (await import('/js/world/moss.js')).breakMoss(
    window.__cell,
    (await import('/js/core/identity.js')).playerId(),
  ),
);
await tick(3);
check(
  'breaking one piece opens the whole trap',
  cage > 8 && (await state('!E.mobs[0].trap && ![...W.moss.values()].some((c) => c.t)')),
  cage,
);

// ---- X: two guardians ----
await arena(0);
await key('KeyX');
await tick(10);
check('X raises two guardians', (await state('guardians().length')) === 2, await said());
await run('guardians().forEach((g, i) => g.p.set(175 + i * 3, 61, 175)); P.fx = {};');
await key('KeyX');
await tick(10);
check(
  'X again brings the same two back',
  await state('guardians().length === 2 && guardians().every((g) => g.p.distanceTo(P.p) < 7)'),
  await state('guardians().map((g) => g.p.distanceTo(P.p))'),
);
await say('spawn 5 guardians');
check('no command makes more', (await state('guardians().length')) === 2, await said());

const punch = async () => {
  await run(`const g = guardians()[0]; g.p.set(200.5, 61, 203); g.v.set(0, 0, 0); P.p.set(200.5, 61, 200.5);
    P.yaw = 0; P.pitch = 0; P.cool = 0;`);
  await tick(1, 0.01);
  await key('KeyQ');
};
const task = async (text, both) => {
  await punch();
  await page.fill('#task', text);
  await page.click(both ? '#modal button:has-text("Both")' : '#modal button:has-text("This one")');
  await tick(2);
};
await punch();
check(
  'punching one opens the task box and does not hurt it',
  (await page.isVisible('#task')) && (await state('guardians().every((g) => g.hp === g.t.hp)')),
);
if (await page.isVisible('#modal')) await key('Escape');

const settle = async (condition, seconds = 40) => {
  for (let i = 0; i < seconds; i += 2) {
    await tick(40);
    if (await state(condition)) return true;
  }
  return false;
};
await spawn('zombie', 212, 212);
await spawn('zombie', 190, 212);
await spawn('cow', 205, 214);
await task('attack the zombies');
check(
  'task: attack the zombies',
  (await settle('!E.mobs.some((m) => m.k === "zombie")')) &&
    (await state('E.mobs.some((m) => m.k === "cow")')),
);
await task('stay here', true);
await run('P.p.set(220.5, 61, 220.5);');
const spots = await state('guardians().map((g) => g.p.toArray())');
await tick(60);
check(
  'task for both: stay here',
  await state(
    `guardians().every((g, i) => Math.hypot(g.p.x - ${JSON.stringify(spots)}[i][0], g.p.z - ${JSON.stringify(spots)}[i][2]) < 1)`,
  ),
);
await task('follow me', true);
await run('P.p.set(222.5, 61, 222.5);');
check('task: follow me', await settle('guardians().every((g) => g.p.distanceTo(P.p) < 8)', 20));
await run('for (let x = 210; x < 215; x++) W.vox[at(x, 61, 205)] = id("Gold"); P.inv = {};');
await task('get me 3 gold');
check('task: get me 3 gold', await settle('P.inv["b:" + id("Gold")] === 3'), [
  await state('P.inv'),
  await said(),
]);
await run('E.mobs = E.mobs.filter((m) => m.t.owned);');
await spawn('sheep', 214, 208);
await task('bring me the sheep');
check(
  'task: bring me the sheep',
  await settle('E.mobs.find((m) => m.k === "sheep")?.p.distanceTo(P.p) < 5'),
  await state('E.mobs.map((m) => [m.k, m.p.distanceTo(P.p)])'),
);
await run('E.mobs.find((m) => m.k === "sheep").p.set(212, 61, 212);');
await task('trap the sheep');
check('task: trap the sheep', await settle('!!E.mobs.find((m) => m.k === "sheep")?.trap'));
await run('window.__solid = W.vox.reduce((t, b) => t + (b ? 1 : 0), 0);');
await task('build a tower');
check(
  'task: build a tower',
  await settle('W.vox.reduce((t, b) => t + (b ? 1 : 0), 0) > window.__solid + 40', 10),
  await said(2),
);
await say('undo');
await run('window.__solid = W.vox.reduce((t, b) => t + (b ? 1 : 0), 0);');
await task('dig a hole');
check(
  'task: dig a hole',
  await settle('W.vox.reduce((t, b) => t + (b ? 1 : 0), 0) < window.__solid', 16),
  await said(2),
);
await task('dance');
check('task: dance', await settle('guardians().some((g) => g.flags & 8)', 4));
await task('make it night then come here');
check(
  'task: several things in a row',
  await settle('G.time > 0.6 && guardians()[0].p.distanceTo(P.p) < 8', 20),
);
await task('flibber the wug');
check(
  'a task it cannot do gets an answer',
  await settle('window.__said.slice(-2).some((t) => /understand/.test(t))', 6),
  await said(2),
);

// ---- tasks are done where the guardian stands ----
const standAt = (x, z) =>
  run(`const g = guardians()[0]; g.p.set(${x}, 61, ${z}); g.v.set(0, 0, 0); window.__spot = g.p.clone();
    P.p.set(200.5, 61, 200.5);`);
const giveTask = (text) =>
  page.evaluate(async (words) => {
    const { sendTask } = await import('/js/player/gloomroot.js');
    sendTask(window.__nlc.E.mobs.find((m) => m.k === 'cairnroot').id, words, false);
  }, text);
const moved = 'Math.hypot(guardians()[0].p.x - window.__spot.x, guardians()[0].p.z - window.__spot.z)';
const changedAt = `(() => { const list = []; window.__was.forEach((b, i) => { if (b !== W.vox[i]) list.push(i); }); return list; })()`;
/** The middle of all blocks that changed since the floor was laid. */
const middle = `(() => { const list = ${changedAt}; const sum = [0, 0];
  for (const i of list) { sum[0] += (i % 384) + 0.5; sum[1] += (Math.floor(i / 384) % 384) + 0.5; }
  return list.length ? sum.map((v) => +(v / list.length).toFixed(1)) : null; })()`;
await arena(0);
await run('P.fx = {};');
await key('KeyX');
await tick(30);
const remember = () => run('window.__was = W.vox.slice();');
await remember();
await standAt(218.5, 218.5);
await giveTask('build a tower');
await tick(10);
const tower = await state(middle);
check(
  'a build starts right away and stands where the guardian was',
  tower && Math.hypot(tower[0] - 218.5, tower[1] - 218.5) < 1.5,
  tower,
);
await tick(100);
check(
  'the guardian is not stuck inside it, and stays there',
  await state(
    `${moved} < 8 && !BLOCKS[W.vox[at(...guardians()[0].p.toArray().map((v) => Math.floor(v + 0.05)))]] `,
  ),
  await state(`[${moved}, guardians()[0].p.y]`),
);
await say('undo');
await standAt(182.5, 218.5);
await remember();
await giveTask('dig a hole');
await tick(10);
const hole = await state(middle);
check('it digs right where it stands', hole && Math.hypot(hole[0] - 182.5, hole[1] - 218.5) < 1, hole);
await say('undo');
await standAt(182.5, 182.5);
await giveTask('spawn 3 cows');
await tick(30);
check(
  'what it spawns appears around it',
  await state(
    `(() => { const cows = E.mobs.filter((m) => m.k === 'cow' && !m.wild); return cows.length === 3 && cows.every((m) => m.p.distanceTo(window.__spot) < 7); })()`,
  ),
  await state(`E.mobs.filter((m) => m.k === 'cow' && !m.wild).map((m) => m.p.distanceTo(window.__spot))`),
);
await run('E.mobs = E.mobs.filter((m) => m.t.owned);');
await spawn('sheep', 196, 182);
await standAt(182.5, 182.5);
await giveTask('trap the sheep');
await tick(10);
check(
  'it traps from where it stands',
  await state(`!!E.mobs.find((m) => m.k === 'sheep').trap && ${moved} < 0.6`),
  await state(moved),
);
await giveTask('dance');
await tick(240);
check('after a task it waits there instead of walking back', await state(`${moved} < 2`), await state(moved));
await run(`E.mobs = E.mobs.filter((m) => m.t.owned);
  const reply = { say: 'Done', build: [{ b: 'Gold', x: 0, y: 0, z: 0, w: 1, h: 3, d: 1 }], commands: ['spawn 2 cows'] };
  window.claude = { use: async () => ({ json: async () => reply }) };`);
await standAt(182.5, 182.5);
await remember();
await giveTask('flibber the wug');
await tick(10);
await page.waitForTimeout(200);
await tick(10);
check(
  'what Claude thinks up is made where the guardian stands too',
  await state(
    `Math.hypot(${middle}[0] - 182.5, ${middle}[1] - 182.5) < 2 && E.mobs.filter((m) => m.k === 'cow' && m.p.distanceTo(window.__spot) < 7).length === 2`,
  ),
  await state(`[${middle}, E.mobs.filter((m) => m.k === 'cow').map((m) => m.p.distanceTo(window.__spot))]`),
);
await run('delete window.claude; E.mobs = E.mobs.filter((m) => m.t.owned);');
await giveTask('come here then dig a hole');
await remember();
check(
  'a hole after walking is dug where it walked to',
  (await settle(`${middle}`, 20)) &&
    (await state(`Math.hypot(${middle}[0] - 200.5, ${middle}[1] - 200.5) < 7`)),
  await state(middle),
);
await say('undo');
await run('P.fx = {};');
await key('KeyX');
await run('P.p.set(222.5, 61, 222.5);');
check('X makes it follow and guard again', await settle('guardians()[0].p.distanceTo(P.p) < 8', 12));
await run('P.p.set(200.5, 61, 200.5);');
await task('go away', true);
check('task: go away', await settle('guardians().length === 0', 6));

// ---- Z: the blast ----
await arena(0);
await spawn('golem', 200.5, 206.5);
await spawn('golem', 200.5, 194.5);
await run('E.mobs.forEach((m) => { m.order = { do: "stay" }; });');
const blocks = await state('hash()');
await key('KeyZ');
await tick(1, 0.02);
await tick(12);
const [front, behind] = await state('E.mobs.map((m) => [m.hp, m.p.z])');
check('Z hurts and pushes back what is in front', front[0] < 60 && front[1] > 208, front);
check('and not what is behind', behind[0] === 60 && Math.abs(behind[1] - 194.5) < 0.6, behind);
check('it breaks no blocks', (await state('hash()')) === blocks);
const hpAfter = front[0];
await key('KeyZ');
await tick(3);
check('it has to recharge', (await state('E.mobs[0].hp')) === hpAfter && (await state('P.fx.move0 > 2')));
await arena(0);
await run('for (let x = 195; x < 206; x++) for (let y = 61; y < 66; y++) W.vox[at(x, y, 203)] = 3;');
await spawn('golem', 200.5, 206.5);
await key('KeyZ');
await tick(3);
check('a wall stops the blast', (await state('E.mobs[0].hp')) === 60);

// ---- save and return ----
await arena(-0.2);
await spawn('cow', 200.5, 204.5);
await hold('KeyC', 4);
await key('KeyX');
await tick(5);
const cells = 'JSON.stringify([...W.moss].map(([i, m]) => [i, m.o, m.b, m.t]).sort((a, b) => a[0] - b[0]))';
const saved = await state(cells);
await run('window.__nlc.quitToMenu();');
await page.reload();
await page.click('#menu button:has-text("Play")');
await tick(3);
check(
  'moss, trap and guardians survive a reload',
  await state(
    `mossCount() > 0 && ${cells} === '${saved}' && [...W.moss.keys()].every(mossy) && guardians().length === 2 && !!E.mobs.find((m) => m.k === 'cow')?.trap`,
  ),
  await state(
    '({ moss: mossCount(), g: guardians().length, trap: E.mobs.find((m) => m.k === "cow")?.trap })',
  ),
);
await key('KeyX');
await tick(5);
check('they still know who raised them', (await state('guardians().length')) === 2);
await say('clear my moss');
check('and the moss still knows its maker', (await state('mossCount()')) === 0);
// Worlds from before this rule: Gloomroot that came with energy is only kept by a headmaster.
await run(`P.powers = [{ key: 'energy', level: 10, xp: 0, from: 'school', at: 0 }, { key: 'gloomroot', level: 10, xp: 0, from: 'school', at: 0 }];
  G.role = 'operator'; window.__nlc.quitToMenu();`);
await page.click('#menu button:has-text("Play")');
await tick();
check('an old world keeps it only for a headmaster', (await powers()) === 'energy10', [
  await powers(),
  await said(),
]);
check('no page errors', game.errors.length === 0, game.errors);

await game.close();
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
