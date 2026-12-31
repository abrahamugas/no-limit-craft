/*
 * Energy ball test: Z of the Energy power.
 *
 * What: how the ball gets into your hand, what it hits and how hard, that it lasts two minutes, and when you can
 *   make another one.
 * How: one browser page on a flat stone floor high above the land. Time is moved with __nlc.step(dt). Run with
 *   `node tests/energy-ball.mjs`. Prints one line per check and exits with code 1 if any failed.
 *   tests/strong-attacks-friends.mjs checks it between two players.
 * Careful: checks build on each other.
 */
import { openGame } from './harness.mjs';
import { POWERS } from '../src/js/data/powers.js';
import { cleanMoves } from '../src/js/data/move-kinds.js';

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

check('Z of Energy is the energy ball', POWERS.energy.moves[0][0] === 'Energy ball', POWERS.energy.moves);
check(
  'a typed power can\u2019t have it',
  !cleanMoves([
    ['A', 'energyball'],
    ['B', 'mend'],
    ['C', 'burst'],
    ['D', 'storm'],
  ]),
);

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
const HELPERS = `const { G, P, W, E, S } = window.__nlc; const at = (x, y, z) => x + z * 384 + y * 384 * 384;`;
const state = (expression) => page.evaluate(`(() => { ${HELPERS} return ${expression}; })()`);
const run = (code) => page.evaluate(`(() => { ${HELPERS} ${code} })()`);
const said = (count = 3) => page.evaluate((n) => window.__said.slice(-n).join(' | '), count);
const key = (code) => page.keyboard.press(code);
const panel = () => page.textContent('#pow');
const lost = () => state('E.mobs.map((m) => 400 - m.hp)');
/** A fresh floor and two bears, one behind the other. */
const start = async (level = 10) => {
  await run(`E.mobs = []; P.fx = {}; P.cool = 0; P.fly = false; P.hp = 20; P.form = null; P.sel = 0;
    for (let x = 176; x < 226; x++) for (let z = 176; z < 226; z++) for (let y = 60; y < 79; y++)
      W.vox[at(x, y, z)] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.16; P.active = 0;
    P.powers = [{ key: 'energy', level: ${level}, xp: 0, from: 'given', ok: 1 }, { key: 'fire', level: 10, xp: 0, from: 'given', ok: 1 }];
    for (const z of [203, 205]) { const m = window.__nlc.spawn('bear', 200.5, 61, z, { hp: 400 }); m.order = { do: 'stay' }; }`);
  // An arrow of the check before may still be flying.
  await page.evaluate(async () => {
    (await import('/js/entities/projectiles.js')).clearShots();
    (await import('/js/ui/power-hud.js')).drawPowerHud();
  });
  await tick(2, 0.02);
};
/** Hold the bears still and hit once. */
const hit = async () => {
  await run('E.mobs.forEach((m, i) => { m.p.set(200.5, 61, 203 + i * 2); m.v.set(0, 0, 0); }); P.cool = 0;');
  await key('KeyQ');
  await tick(1, 0.02);
};
/** Only the player's own clock moves, because drawing takes long. */
const wait = async (seconds) => {
  await page.evaluate(async (count) => {
    const { stepPlayer } = await import('/js/player/movement.js');
    for (let i = 0; i < count; i++) stepPlayer(0.5);
  }, seconds * 2);
  await tick(1, 0.01);
};

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await page.evaluate(() => window.__nlc.runCommand('make me headmaster'));
await page.evaluate(() => window.__nlc.runCommand('creative mode'));
await tick(4);

// ---- hitting ----
await start();
await hit();
check('without the ball a hit is an ordinary one', (await lost())[0] < 10, await lost());
await start();
await key('KeyZ');
await tick(1, 0.02);
check(
  'making it hurts nobody',
  (await lost()).every((hp) => hp === 0),
  await lost(),
);
const ballSeen = () =>
  page.evaluate(async () => {
    let found = false;
    (await import('/js/player/hand.js')).handGroup.traverse(
      (part) => (found = found || !!part.userData.sparks),
    );
    return found;
  });
check('you see it in your hand', await ballSeen());
check('the panel says how long it lasts', /Energy ball: (2:00|1:5\d)/.test(await panel()), await panel());
await hit();
check('a hit takes 20 health at level 10, a full bar', Math.abs((await lost())[0] - 20) < 0.5, await lost());
check('and only from the nearest', (await lost())[1] === 0, await lost());
await hit();
check('a hit doesn\u2019t use it up', Math.abs((await lost())[0] - 40) < 1, await lost());
await key('KeyQ');
await key('KeyQ');
await tick(1, 0.02);
check('two hits need half a second between them', Math.abs((await lost())[0] - 40) < 1, await lost());

// ---- blocks ----
await run(
  'E.mobs = []; P.cool = 0; for (let x = 198; x < 204; x++) for (let y = 61; y < 65; y++) W.vox[at(x, y, 202)] = 3;',
);
await key('KeyQ');
await tick(1, 0.02);
const wall = `(() => { let n = 0; for (let x = 198; x < 204; x++) for (let y = 61; y < 65; y++) n += W.vox[at(x, y, 202)] === 3; return n; })()`;
check('it breaks no blocks in creative mode', (await state(wall)) === 24, await state(wall));
await run("G.mode = 'survival'; P.cool = 0;");
await page.keyboard.down('KeyQ');
await tick(60);
await page.keyboard.up('KeyQ');
check('nor in survival mode', (await state(wall)) === 24, await state(wall));
await run(
  "G.mode = 'creative'; const m = window.__nlc.spawn('bear', 200.5, 61, 203.6, { hp: 400 }); m.order = { do: 'stay' }; P.cool = 0;",
);
await key('KeyQ');
await tick(1, 0.02);
check('it doesn\u2019t reach through a wall', (await lost())[0] === 0, await lost());

// ---- slots and powers ----
await start();
await key('KeyZ');
await key('Digit2');
await tick(1, 0.02);
check('in another slot you don\u2019t see it', !(await ballSeen()));
await hit();
check('in another slot you have your usual hands', (await lost())[0] < 15, await lost());
await start();
await key('KeyZ');
await key('Digit2');
await tick(1, 0.02);
await key('Digit1');
await hit();
check('back in its slot the ball is there again', Math.abs((await lost())[0] - 20) < 0.5, await lost());
await key('KeyB');
await hit();
check('it stays while you use another power', Math.abs((await lost())[0] - 40) < 1, await lost());
await run("P.powers = P.powers.filter((p) => p.key !== 'energy'); P.active = 0;");
await hit();
check('it is gone when the power is taken away', (await lost())[0] < 50, await lost());

// ---- time, the same at every level ----
for (const level of [1, 10]) {
  await start(level);
  await key('KeyZ');
  await wait(118);
  check(`level ${level}: it lasts two minutes`, /Energy ball: 0:0\d/.test(await panel()), await panel());
  await wait(4);
  check(
    `level ${level}: and then it fades`,
    !/Energy ball: \d/.test(await panel()) && /ball fades/.test(await said()),
    [await panel(), await said()],
  );
  await hit();
  check(`level ${level}: and a hit is an ordinary one again`, (await lost())[0] < 10, await lost());
  await wait(24);
  await key('KeyZ');
  await tick(1, 0.02);
  check(
    `level ${level}: no new one within 30 seconds`,
    !/Energy ball: \d/.test(await panel()),
    await panel(),
  );
  await wait(5);
  await key('KeyZ');
  await tick(1, 0.02);
  check(`level ${level}: but after that`, /Energy ball: \d/.test(await panel()), await panel());
}

check('no errors in the page', !game.errors.length, game.errors);
await game.close();
const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
