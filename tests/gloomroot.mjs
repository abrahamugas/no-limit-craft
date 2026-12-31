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
const schoolPowers = () =>
  page.evaluate(async () => (await import('/js/data/powers.js')).SCHOOL_POWERS.length);
await register();
check(
  'the PowerSchool does not offer Gloomroot to others',
  (await page.locator('#modal .pc').count()) === (await schoolPowers()) &&
    !(await page.locator('#modal .pc b').allInnerTexts()).includes('Gloomroot'),
);
await page.fill('#modal input', 'gloomroot');
await page.click('#modal button:has-text("Choose it")');
await tick();
check('typing it at the desk does not work either', (await powers()) === '', await powers());
await register();
await page.click('.pc:has-text("Energy")');
await page.click('#modal button:has-text("Yes, Energy")');
await tick();
check(
  'energy gives energy, shadow and the eye without Gloomroot',
  (await powers()) === 'energy10 shadow10 eye1' && !/Gloomroot/.test(await said()),
  [await powers(), await said()],
);
await page.evaluate(async () => {
  const { W, P } = window.__nlc;
  P.powers = [];
  const sources = await import('/js/player/power-sources.js');
  W.dimension = 'umbra';
  sources.useShrine();
  W.dimension = 'home';
});
check('the Umbra shrine leaves it out', (await powers()) === 'shadow1', await powers());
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
await run(
  'for (const cell of W.moss.values()) cell.o = 42; P.cool = 0; window.__powers = P.powers; P.powers = P.powers.map((owned) => ({ ...owned, key: "energy" }));',
);
const others = await state('mossCount()');
await key('KeyQ');
await tick(2);
check(
  'nobody else without the power can',
  (await state('mossy(at(200, 61, 203))')) && /only .* can break/i.test(await said()),
  await said(),
);
await run('P.powers = window.__powers;');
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
await say('spawn 5 guardians');
check('no command makes more', (await state('guardians().length')) === 2, await said());
await run('window.__first = guardians(); P.fx = {};');
await key('KeyX');
await tick(10);
check(
  'X again adds two more and keeps the first two',
  await state('guardians().length === 4 && window.__first.every((g) => !g.gone)'),
  await said(),
);
const raiseUntil = (total) =>
  page.evaluate(async (wanted) => {
    const { raise } = await import('/js/player/gloomroot.js');
    const count = () => window.__nlc.E.mobs.filter((m) => m.k === 'cairnroot').length;
    for (let i = 0; i < 60 && count() < wanted; i++) raise();
  }, total);
await raiseUntil(100);
check(
  'they stack up to 100 and none disappears',
  await state('guardians().length === 100 && window.__first.every((g) => !g.gone)'),
  await state('guardians().length'),
);
await run('window.__young = guardians().slice(2); P.fx = {};');
await key('KeyX');
await tick(2);
check(
  'two more at 100 send only the two oldest away',
  await state(
    'guardians().length === 100 && window.__first.every((g) => g.gone) && window.__young.every((g) => !g.gone)',
  ),
  await state('[guardians().length, window.__first.map((g) => g.gone)]'),
);
await tick(200);
const crowding = `(() => { const all = guardians(); let close = 0;
  all.forEach((a, i) => { if (all.some((b, j) => i !== j && a.p.distanceTo(b.p) < 1)) close++; }); return close; })()`;
check('a hundred golems spread out around you', (await state(crowding)) < 15, await state(crowding));
await run('guardians().forEach((g) => { g.p.set(175, 61, 175); g.tasked = true; });');
await say('golems come back', 5);
check(
  '"golems come back" calls all of them',
  await state('guardians().length === 100 && guardians().every((g) => g.p.distanceTo(P.p) < 26)'),
  await said(),
);
await run(
  'for (let x = 210; x < 215; x++) W.vox[at(x, 61, 215)] = id("Gold"); P.inv = {}; window.__said.length = 0;',
);
await run('guardians().forEach((g) => { g.old = g.p.clone(); });');
await page.evaluate(async () => {
  const { sendTask } = await import('/js/player/gloomroot.js');
  sendTask(window.__nlc.E.mobs.find((m) => m.k === 'cairnroot').id, 'get me 4 gold', true);
});
await tick(200);
check(
  'a hundred golems share the work and bring what was asked',
  await state(
    'P.inv["b:" + id("Gold")] === 4 && window.__said.filter((t) => /brought you/.test(t)).length === 1',
  ),
  [await state('P.inv'), await said(4)],
);
await page.evaluate(async () => {
  const { dismissGuardians } = await import('/js/entities/guardians.js');
  dismissGuardians(window.__nlc.E.mobs.find((m) => m.owner)?.owner);
});
await run('P.fx = {}; E.mobs = E.mobs.filter((m) => m.t.owned);');
await key('KeyX');
await tick(10);

const punch = async () => {
  await run(`const g = guardians()[0]; g.p.set(200.5, 61, 203); g.v.set(0, 0, 0); P.p.set(200.5, 61, 200.5);
    P.yaw = 0; P.pitch = 0; P.cool = 0;`);
  await tick(1, 0.01);
  await key('KeyQ');
};
const task = async (text, both) => {
  await punch();
  await page.fill('#task', text);
  const only = page.locator('#modal button:has-text("Only this one")');
  await (both || !(await only.count()) ? page.locator('#modal form button.go') : only).click();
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
await say('call my golems');
await run('P.p.set(222.5, 61, 222.5);');
check('calling makes it follow and guard again', await settle('guardians()[0].p.distanceTo(P.p) < 8', 12));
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
check(
  'it has to recharge',
  (await state('E.mobs[0].hp')) === hpAfter && (await state('P.fx["move0:gloomroot"] > 1')),
);
await tick(64);
await run('E.mobs[0].p.set(200.5, 61, 206.5);');
await key('KeyZ');
await tick(3);
check('after three seconds it is ready again', (await state('E.mobs[0].hp')) < hpAfter);
await arena(0);
await run('for (let x = 195; x < 206; x++) for (let y = 61; y < 66; y++) W.vox[at(x, y, 203)] = 3;');
await spawn('golem', 200.5, 206.5);
await key('KeyZ');
await tick(3);
check('a wall stops the blast', (await state('E.mobs[0].hp')) === 60);

await arena(0);
await run('Object.assign(P.powers.find((p) => p.key === "gloomroot"), { level: 3, xp: 0 }); P.fx = {};');
await key('KeyZ');
await tick(1);
const bar = await state('P.powers.find((p) => p.key === "gloomroot").xp / 60');
await run('P.fx = {};');
await key('KeyZ');
await tick(1);
check(
  'every blast fills half of the level bar, also when it misses',
  bar >= 0.5 && bar < 0.55 && (await state('P.powers.find((p) => p.key === "gloomroot").level')) === 4,
  bar,
);
await run('P.fx = {};');

// ---- golems out of the moss ----
const lay = (width) =>
  run(`W.moss.clear();
  for (let x = 0; x < ${width}; x++) for (let z = 0; z < 5; z++) {
    const i = at(180 + x, 60, 180 + z);
    W.vox[i] = id('Gloomroot');
    W.moss.set(i, { o: window.__uid, b: 3, t: 0 });
  }`);
await arena(0);
await key('KeyX');
await tick(2);
await page.evaluate(() => (window.__uid = window.__nlc.E.mobs.find((m) => m.owner).owner));
await run('E.mobs.length = 0;');
await lay(4);
await tick(24, 0.5);
check('4 by 5 moss makes no golems', (await state('guardians().length')) === 0);
await lay(5);
await tick(18, 0.5);
check('5 by 5 moss makes none before ten seconds', (await state('guardians().length')) === 0);
await tick(5, 0.5);
const climber = await state('guardians().map((g) => ({ x: g.p.x, z: g.p.z, born: g.born }))[0]');
check(
  'then one climbs out of the moss',
  climber?.born === 1 && Math.abs(climber.x - 182.5) < 1 && Math.abs(climber.z - 182.5) < 1,
  climber,
);
check('and the player hears how to stop it', /stop growing golems/.test(await said()), await said());
await tick(40, 0.5);
check(
  'another one every ten seconds',
  (await state('guardians().length')) === 3,
  await state('guardians().length'),
);
check('they come to their owner', await state('guardians()[0].p.distanceTo(P.p) < 9'));
for (let i = 0; i < 50; i++) await key('KeyX');
check(
  'X can be pressed fifty times without waiting',
  (await state('guardians().filter((g) => !g.born).length')) === 100,
  await state('guardians().length'),
);
await key('KeyX');
check(
  'above 100 only golems from X leave',
  await state('guardians().length === 103 && guardians().filter((g) => g.born).length === 3'),
  await state('guardians().length'),
);
await tick(20, 0.5);
check('the moss goes past 100', await state('guardians().filter((g) => g.born).length === 4'));
await say('stop growing golems');
await tick(44, 0.5);
check('"stop growing golems" stops them', await state('guardians().filter((g) => g.born).length <= 5'));
const still = await state('guardians().length');
await tick(22, 0.5);
check('for good', (await state('guardians().length')) === still);
await say('start growing golems');
await tick(24, 0.5);
check('and "start growing golems" starts it again', (await state('guardians().length')) > still);
await say('send all my golems away');
await tick(24, 0.5);
check('"send all my golems away" clears them and stops the moss', (await state('guardians().length')) === 0, [
  await state('guardians().length'),
  await said(),
]);
await say('let the golems grow again');
const wall = (height) =>
  run(`W.moss.clear(); E.mobs.length = 0;
  for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) W.vox[at(180 + x, 60, 180 + z)] = 3;
  for (let x = 0; x < 5; x++) for (let y = 0; y < ${height}; y++) {
    const i = at(190 + x, 61 + y, 212);
    W.vox[i] = id('Gloomroot');
    W.moss.set(i, { o: window.__uid, b: 3, t: 0 });
  }`);
await wall(4);
await tick(24, 0.5);
check('a wall of 5 by 4 moss makes no golems', (await state('guardians().length')) === 0);
await wall(5);
await run(
  'window.__spots = []; const push = E.mobs.push; E.mobs.push = function (m) { window.__spots.push([m.k, m.p.x, m.p.y, m.p.z]); return push.call(this, m); };',
);
await tick(23, 0.5);
check(
  'golems climb out of a wall of 5 by 5 moss too',
  await state(
    `guardians().length === 1 && window.__spots.some(([k, x, y, z]) => k === 'cairnroot' && x === 192.5 && Math.abs(z - 212.5) === 1)`,
  ),
  await state('[guardians().length, window.__spots]'),
);

// ---- very strong golems and the Sparkstone pickaxe ----
await arena(0);
const foreign = () =>
  run(`E.mobs.length = 0; const g = window.__nlc.spawn('cairnroot', 200.5, 61, 203); g.owner = 12345; g.jobs = [{ do: 'stay' }];
    P.yaw = 0; P.pitch = 0; P.cool = 0; P.fx = {}; P.p.set(200.5, 61, 200.5);`);
await foreign();
await tick(1, 0.01);
const strikeWith = async (item, times) => {
  await run(`P.bar[0] = ${JSON.stringify(item)}; P.sel = 0;`);
  for (let i = 0; i < times; i++) {
    await run('P.cool = 0;');
    await key('KeyQ');
    await tick(1, 0.01);
  }
};
await strikeWith('w:quake', 30);
await run('for (let i = 0; i < 6; i++) { P.fx = {}; }');
await key('KeyZ');
await tick(2);
await page.evaluate(async () => {
  const { explode } = await import('/js/entities/projectiles.js');
  const { freezeCore } = await import('/js/entities/core-frost.js');
  const golem = window.__nlc.E.mobs[0];
  explode(golem.p.clone(), 6, 20);
  window.__froze = freezeCore(golem);
});
await tick(5);
check(
  'hammers, the blast, bombs and frost do nothing to a golem',
  await state('E.mobs.length === 1 && E.mobs[0].hp === E.mobs[0].t.hp && !window.__froze'),
  await state('E.mobs.map((m) => m.hp)'),
);
check(
  'and the player hears what does',
  await page.evaluate(() => window.__said.some((t) => /Only the Sparkstone pickaxe/.test(t))),
);
await foreign();
await tick(1, 0.01);
await strikeWith('w:sparkpick', 4);
check('it stands four hits with the Sparkstone pickaxe', (await state('guardians().length')) === 1);
await strikeWith('w:sparkpick', 1);
check(
  'the fifth breaks it',
  (await state('guardians().length')) === 0,
  await state('E.mobs.map((m) => m.hp)'),
);
await arena(0);
await run(
  `const g = window.__nlc.spawn('cairnroot', 200.5, 61, 203); g.owner = window.__uid; g.jobs = [{ do: 'fight', kind: 'zombie' }]; window.__nlc.spawn('zombie', 203, 61, 204);`,
);
await tick(40);
check('a golem beats a zombie quickly', await state("!E.mobs.some((m) => m.k === 'zombie')"));

await arena(0);
await run(`const cow = window.__nlc.spawn('cow', 200.5, 61, 203); cow.hp = 500; cow.order = { do: 'fight', kind: 'zombie' };
  window.__nlc.spawn('zombie', 215, 61, 215).order = { do: 'stay' };`);
await tick(3, 0.01);
await strikeWith('w:sword', 1);
check(
  'you can hit a creature that is busy fighting',
  await state("E.mobs.find((m) => m.k === 'cow').hp < 500"),
);

// ---- Sparkstone beats everything else in one hit ----
for (const item of ['w:sparkpick', 'b:SPARK']) {
  await arena(0);
  await run(
    `G.set.tickSafe = 1; const c = window.__nlc.spawn('tickler', 200.5, 61, 203); c.hp = 5000; c.order = { do: 'stay' };`,
  );
  const real = item === 'b:SPARK' ? 'b:' + (await state('id("Sparkstone")')) : item;
  await tick(1, 0.01);
  await strikeWith('w:quake', 1);
  const stood = await state('E.mobs.length');
  await strikeWith(real, 1);
  check(`${item} beats even a safe Tickler in one hit`, stood === 1 && (await state('E.mobs.length')) === 0, [
    stood,
    await state('E.mobs.map((m) => m.hp)'),
  ]);
}
await foreign();
await tick(1, 0.01);
await strikeWith('b:' + (await state('id("Sparkstone")')), 6);
check('the plain stone does nothing to a golem', await state('guardians()[0]?.hp === guardians()[0]?.t.hp'));

// ---- one command for all golems ----
await arena(-0.2);
const army = (amount) =>
  run(`E.mobs.length = 0; for (let i = 0; i < ${amount}; i++) {
    const g = window.__nlc.spawn('cairnroot', 195 + (i % 10), 61, 206 + Math.floor(i / 10)); g.owner = window.__uid; g.slot = i; }`);
await say('golems, dance');
check('without golems the command says what to do', /Press X/.test(await said()), await said());
await army(30);
for (const words of ['golems, dance', 'tell all my golems to dance', 'I want the guardians to dance']) {
  await run('guardians().forEach((g) => (g.jobs = []));');
  await say(words, 1);
  check(`"${words}" reaches all of them`, await state("guardians().every((g) => g.jobs[0]?.do === 'dance')"));
}
await say('golems, make it night', 20);
check(
  'a world command is carried out once, however many hear it',
  await state('G.time > 0.6 && guardians().every((g) => !g.jobs.length)'),
  await state('[G.time, guardians().map((g) => g.jobs.length)]'),
);
await run('window.__cows = E.mobs.length;');
await say('golems, spawn 3 cows', 20);
check('so three cows are three cows', await state("E.mobs.filter((m) => m.k === 'cow').length === 3"));
await run(
  "E.mobs = E.mobs.filter((m) => m.t.owned); P.inv = {}; const candy = id('Candy'); W.vox.forEach((b, i) => { if (b === candy) W.vox[i] = 0; }); for (let x = 0; x < 40; x++) W.vox[at(180 + x, 61, 220)] = id('Candy');",
);
await say('golems, get me 100 candy', 1);
await page.evaluate(async () => {
  const { raiseFromMoss } = await import('/js/entities/guardians.js');
  raiseFromMoss(window.__uid, new THREE.Vector3(200.5, 61, 210.5), new THREE.Vector3());
});
check(
  'a golem that climbs out of the moss joins in',
  await state(
    "guardians().length === 31 && guardians().at(-1).jobs.map((j) => j.do).join() === 'climb,gather'",
  ),
  await state('guardians().at(-1).jobs'),
);
check(
  'they bring all there is and say that it was all',
  (await settle('window.__said.some((t) => /brought you 40 Candy. That was all/.test(t))', 60)) &&
    (await state('P.inv["b:" + id("Candy")] === 40')),
  [await state('P.inv'), await said(3)],
);
await page.evaluate(async () => {
  const { raiseFromMoss } = await import('/js/entities/guardians.js');
  raiseFromMoss(window.__uid, new THREE.Vector3(200.5, 61, 210.5), new THREE.Vector3());
});
check('but not in a task that is finished', await state('guardians().at(-1).jobs.length === 1'));
await say('make my golems bigger');
check(
  'changing how they look is not read as a task',
  (await state('guardians().every((g) => !g.tasked || g.jobs.length === 0)')) && !/on it/.test(await said()),
  await said(),
);

// ---- the button for all of them, pressed with the mouse ----
await arena(-0.2);
const pressAll = async (words, golems = 100, busy = false) => {
  await army(golems);
  if (busy) await say('golems, patrol', 10);
  await run('for (let i = 0; i < 30; i++) W.vox[at(185 + i, 61, 222)] = 6; window.__said.length = 0;');
  await punch();
  await page.keyboard.type(words);
  await page.click(`#modal button:text-is("All ${golems} do it")`);
};
await run("window.__nlc.spawn('zombie', 215, 61, 215);");
await pressAll('');
check(
  'the button without words says what is missing',
  (await page.isVisible('#task')) && /First type what they should do/.test(await page.innerText('#modal')),
);
await page.keyboard.type('dance');
await page.click('#modal button:text-is("All 100 do it")');
const everybody = (job) => state(`guardians().every((g) => g.jobs[0]?.do === '${job}')`);
check('and works once they are there', await everybody('dance'));
for (const [words, job, golems, busy] of [
  ['dance', 'dance', 1000, false],
  ['dance', 'dance', 100, true],
  ['golems dance', 'dance', 100, false],
  ['make them dance', 'dance', 100, false],
  ['tell them all to sit down', 'stay', 100, false],
  ['sleep', 'stay', 100, false],
  ['help me', 'guard', 100, false],
]) {
  await pressAll(words, golems, busy);
  check(`all ${golems}${busy ? ' busy ones' : ''}: "${words}"`, await everybody(job), [
    await state('guardians().length'),
    await state('guardians()[0]?.jobs'),
    await said(2),
  ]);
}
await pressAll('get me 10 wood');
check(
  'nobody stands idle when there is only work for ten',
  await state(`guardians().filter((g) => g.jobs[0]?.do === 'gather').length === 10 &&
    guardians().filter((g) => g.jobs[0]?.do === 'help').length === 90`),
);
await run('P.inv = {}; window.__was = guardians().map((g) => g.p.clone());');
await tick(40);
check(
  'the others go along',
  await state('guardians().filter((g, i) => g.p.distanceTo(window.__was[i]) > 2).length > 80'),
  await state('guardians().filter((g, i) => g.p.distanceTo(window.__was[i]) > 2).length'),
);
check('and all of them finish', await settle('guardians().every((g) => !g.jobs.length)', 40), await said(2));
await pressAll('attack');
check('"attack" with no monster around says so', /no monsters close by/.test(await said()), await said());
await pressAll('flibber the wug');
await tick(30);
check(
  'words they cannot follow never get "on it"',
  !/on it/.test(await said(5)) && /understand/.test(await said(5)),
  await said(5),
);

// ---- holding X ----
await arena(-0.2);
await run("P.powers = [{ key: 'gloomroot', level: 5, xp: 0, from: 'school', at: 0 }]; P.power = 0;");
await army(8);
await key('KeyX');
await tick(10);
check('a tap on X still raises two', (await state('guardians().length')) === 10);
await run('P.fx = {};');
await page.keyboard.down('KeyX');
await tick(20);
const warning = await page.evaluate(() => document.querySelector('#pow .left')?.textContent);
await page.keyboard.up('KeyX');
await tick(40);
check(
  'letting go in time keeps them',
  (await state('guardians().length')) === 12 && /Keep holding X/.test(warning),
  [await state('guardians().length'), warning],
);
await run('P.fx = {}; P.hp = 20;');
await page.keyboard.down('KeyX');
await tick(50);
check(
  'two seconds of X burst all of them',
  (await state('guardians().length')) === 0 && /14 Cairnroots burst!.*5 extra damage/.test(await said()),
  [await state('guardians().length'), await said()],
);
await tick(60);
check(
  'and only once',
  (await page.evaluate(() => window.__said.filter((t) => /burst!/.test(t)).length)) === 1,
);
await page.keyboard.up('KeyX');
check('the one who does it is not hurt', await state('P.hp === 20 && P.fx.thorns > 0'));
await run('P.fx = {};');

// ---- where the pickaxe comes from ----
await run("delete P.inv['w:sparkpick']; P.bar[0] = null;");
await say('give me a sparkstone pickaxe');
check(
  'nobody can just ask for it',
  !(await state("P.inv['w:sparkpick']")) && /Emberdeep/.test(await said()),
  await said(),
);
await page.evaluate(async () => (await import('/js/ui/inventory-screen.js')).openInventory());
await page.fill('#modal input', 'sparkstone');
check('nor find it in the Items screen', !/Sparkstone/.test(await page.locator('#modal #grid').innerText()));
await page.keyboard.press('Escape');
const count = () =>
  page.evaluate(async () => {
    const { hidesSparkstone } = await import('/js/world/sparkstone.js');
    const { W } = window.__nlc;
    const found = [];
    let rock = 0;
    for (let i = 0; i < W.vox.length; i++) {
      if (W.vox[i]) rock++;
      if (hidesSparkstone(i)) found.push(i);
    }
    window.__found = found;
    return [found.length, rock];
  });
const ownAtHome = () =>
  run(`E.mobs.length = 0; for (let i = 0; i < 3; i++) {
    const g = window.__nlc.spawn('cairnroot', P.p.x + 2, P.p.y, P.p.z); g.owner = window.__uid; g.slot = i; }`);
check('there is none at home', (await count())[0] === 0);
await ownAtHome();
await say('golems, get me 5 sparkstone');
check('at home the golems say where Sparkstone is', /only in Emberdeep/.test(await said()), await said());
await run('P.inv = {};');
await say('get me park stone');
check(
  'also when it is spelled wrong, instead of bringing Slate',
  /only in Emberdeep/.test(await said()) && (await state('!guardians().some((g) => g.jobs?.length)')),
  await said(),
);
await say('golems, travel to emberdeep and get me 5 sparkstone', 30);
check(
  'golems can take you to Emberdeep and go on with the rest there',
  (await state('W.dimension')) === 'emberdeep' &&
    (await state("guardians().some((g) => g.jobs?.[0]?.do === 'spark')")),
  [await state('W.dimension'), await state('guardians().map((g) => g.jobs?.[0]?.do)'), await said(2)],
);
const [sparks, rock] = await count();
check('in Emberdeep nobody finds it by digging', sparks === 0 && rock > 100000, [sparks, rock]);
const luck = (roll) =>
  page.evaluate(async (value) => {
    const { luckySparkstones } = await import('/js/world/sparkstone.js');
    const random = Math.random;
    Math.random = () => value;
    const found = luckySparkstones(1);
    Math.random = random;
    return found;
  }, roll);
check(
  'a rock needs two pieces of luck, 1 in 440 million and 1 in 500 million, so 1 in 220,000 trillion',
  (await luck(1 / 499e6)) === 0 && (await luck(1 / 501e6)) === 1 && 440e6 * 500e6 === 220000e12,
);
await run("E.mobs.length = 0; P.inv = {}; P.p.y += 1; P.fx = {}; G.mode = 'creative';");
const ownGolems = (amount) =>
  run(`for (let i = 0; i < ${amount}; i++) {
    const g = window.__nlc.spawn('cairnroot', P.p.x + 3, P.p.y, P.p.z);
    g.owner = window.__uid; g.slot = i; }`);
await ownGolems(20);
await say('golems, get me 100 sparkstone');
check(
  'every golem goes for the Sparkstone',
  /20 of your Cairnroots are on it/.test(await said()),
  await said(),
);
const settled = async (condition, seconds) => {
  for (let i = 0; i < seconds; i += 2) {
    await tick(40);
    if (await state(condition)) return true;
  }
  return false;
};
const edits = await state('W.edits.size');
check(
  "the headmaster's golems bring exactly 100",
  (await settled('window.__said.some((t) => /brought you 100 Sparkstone/.test(t))', 80)) &&
    (await state('P.inv["b:" + id("Sparkstone")] === 100')),
  [await state('P.inv'), await said(3)],
);
check('and leave no holes behind', (await state('W.edits.size')) === edits);
await run('window.__golems = E.mobs; E.mobs = [];');
await say('get me spark stone');
check('without golems it says to raise some', /Press X to raise two/.test(await said()), await said());
await run('E.mobs = window.__golems;');
for (const words of ['get me spark stone', 'GET THE SPARKSTONE NOW']) {
  await run('P.inv = {}; window.__said.length = 0;');
  await say(words);
  check(
    `"${words}" is enough, and every golem brings one`,
    (await settled('window.__said.some((t) => /brought you 20 Sparkstone/.test(t))', 60)) &&
      (await state('P.inv["b:" + id("Sparkstone")] === 20')),
    [await state('P.inv'), await said(3)],
  );
}
const spelling = await page.evaluate(async () => {
  const { wantsSparkstone } = await import('/js/world/sparkstone.js');
  const yes = `spark stone;SPARKSTONES;park stone;park stones;sparks tones;spar stone;spark ston;shark stone;
    sparkle stone;spark-stone;sparky stone;parkstone;spark stome;a park stone;sprakstone;spork stone;spark stown;spark\u00a0stone;Spark Stone.`;
  const no = 'stone;dark stone;slate;sandstone;red stone;moonstone;spark;a large stone;stone from the park';
  const wrong = (list, right) =>
    list.split(';').filter((words) => wantsSparkstone(`get me 10 ${words.trim()} now`) !== right);
  const names = window.__nlc.BLOCKS.map((b) => b?.n || '').filter(
    (n) => !['Sparkstone', 'Spark ore'].includes(n) && wantsSparkstone(n),
  );
  return [...wrong(yes, true), ...wrong(no, false), ...names];
});
check('near misses are Sparkstone, and no other block is', spelling.length === 0, spelling);
for (const words of [
  'get me Park stone',
  'Get me Spark\u00a0Stone.',
  'get me spork stone',
  'golems, get me 20 park stones',
  'golems, bring me sparks tones',
]) {
  await run('P.inv = {}; window.__said.length = 0;');
  // Typed into the bar like a player does.
  await key('Slash');
  await page.keyboard.type(words);
  await key('Enter');
  check(
    `"${words}" brings Sparkstone and nothing else`,
    (await settled('window.__said.some((t) => /brought you 20 Sparkstone/.test(t))', 60)) &&
      (await state('Object.keys(P.inv).join() === "b:" + id("Sparkstone")')),
    [await state('P.inv'), await said(3)],
  );
}
await run('P.inv = {}; window.__said.length = 0;');
await say('get me 2 million spark stones');
check(
  'a huge number is no problem',
  (await settled('P.inv["b:" + id("Sparkstone")] === 2e6', 400)) && /brought you 2000000/.test(await said()),
  [await state('P.inv'), await said(3)],
);
await run('P.inv = {}; window.__said.length = 0;');
await say('golems, bring me an unlimited amount of sparkstone');
await tick(600);
const soFar = await state('P.inv["b:" + id("Sparkstone")]');
await tick(400);
check(
  'without a limit they go on and on',
  (await state('P.inv["b:" + id("Sparkstone")]')) > soFar && soFar > 100,
  [soFar, await said(3)],
);
check('and say how to stop them', /golems, stop/.test(await page.evaluate(() => window.__said.join(' '))));
await say('stop getting spark stone', 2);
const end = await state('P.inv["b:" + id("Sparkstone")]');
await tick(300);
check('"stop getting spark stone" stops them', (await state('P.inv["b:" + id("Sparkstone")]')) === end);
await run("G.role = 'operator'; P.inv = {};");
await say('golems, get me 3 sparkstone');
check(
  "anybody else's golems look, find nothing and say so",
  (await settled('window.__said.some((t) => /found no Sparkstone/.test(t))', 160)) &&
    (await state('!P.inv["b:" + id("Sparkstone")]')),
  await said(3),
);
await run("G.role = 'headmaster';");
await run(`window.__stone = [Math.floor(P.p.x), Math.floor(P.p.y), Math.floor(P.p.z) + 2];`);
await page.evaluate(async () => {
  const { breakBlockAt } = await import('/js/player/tools.js');
  const { voxelIndex } = await import('/js/world/voxels.js');
  const { W, BLOCKS } = window.__nlc;
  const [x, y, z] = window.__stone;
  W.vox[voxelIndex(x, y, z)] = BLOCKS.findIndex((b) => b?.n === 'Sparkstone');
  breakBlockAt({ x, y, z });
});
check(
  'breaking Sparkstone gives spark ore, not the pickaxe',
  await state("P.inv['b:' + id('Spark ore')] === 1 && !P.inv['w:sparkpick']"),
);
await say('go home', 5);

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
await page.click('#quick');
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
await run('guardians().forEach((g) => g.p.set(175, 61, 175));');
await say('golems, come back!', 5);
check(
  'they still know who raised them',
  await state('guardians().length === 2 && guardians().every((g) => g.p.distanceTo(P.p) < 8)'),
);
const homeGolems = await state('guardians().length');
await say('travel to frosthold', 5);
check(
  'they come along to another dimension',
  (await state('W.dimension')) === 'frosthold' && (await state('guardians().length')) === homeGolems,
  await state('[W.dimension, guardians().length]'),
);
await say('go home', 5);
check('and back home', (await state('guardians().length')) === homeGolems, await state('guardians().length'));
await say('clear my moss');
check('and the moss still knows its maker', (await state('mossCount()')) === 0);
// Worlds from before this rule: Gloomroot that came with energy is only kept by a headmaster.
await run(`P.powers = [{ key: 'energy', level: 10, xp: 0, from: 'school', at: 0 }, { key: 'gloomroot', level: 10, xp: 0, from: 'school', at: 0 }];
  G.role = 'operator'; window.__nlc.quitToMenu();`);
await page.click('#quick');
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
