/*
 * Smoke test: does the game in src/ start and do its main jobs?
 *
 * What: opens the game in headless Chromium and checks the features a player would notice first:
 *   starting a world, plain-English commands, ranks, game modes, screens, saving and graphics modes.
 * How: every check is a named assertion; the run prints one line per check and exits with code 1 if
 *   any failed. Time is driven with __nlc.step(dt), never by waiting. Run with `node tests/smoke.mjs`.
 *   Screenshots of both graphics modes are written to test-output/.
 * Careful: this reads game state through window.__nlc (set in main.js). Random numbers are seeded by
 *   the harness, so counts below are repeatable. An old-format save is injected to prove that worlds
 *   saved by the published game still load.
 */
import fs from 'node:fs';
import path from 'node:path';
import { openGame, ROOT } from './harness.mjs';

const OUTPUT = path.join(ROOT, 'test-output');
fs.mkdirSync(OUTPUT, { recursive: true });

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed || !detail ? '' : ' -> ' + detail}`);
}

const game = await openGame('src');
const { page } = game;

/** Run a command exactly as if it had been typed, then advance the game a little. */
const say = (text, ticks = 5) =>
  page.evaluate(
    async ([command, count]) => {
      await window.__nlc.runCommand(command);
      for (let i = 0; i < count; i++) window.__nlc.step(0.05);
    },
    [text, ticks],
  );
const tick = (count = 10) =>
  page.evaluate((n) => {
    for (let i = 0; i < n; i++) window.__nlc.step(0.05);
  }, count);
const lastSaid = () => page.evaluate(() => window.__said[window.__said.length - 1]);
const count = (key) => page.evaluate((k) => window.__nlc.E.mobs.filter((m) => m.k === k).length, key);
const state = (expression) =>
  page.evaluate(
    `(() => { const { G, P, W, E, S, BLOCKS, WEAPONS, store } = window.__nlc; return ${expression}; })()`,
  );
/** Number of solid cells in the whole world: a cheap way to see that blocks changed. */
const filledCells = () => state('W.vox.reduce((total, block) => total + (block ? 1 : 0), 0)');

// ---- boot ----
check('page loads without errors', game.errors.length === 0, game.errors.join('; '));
check('test hooks are exposed', await state('typeof window.__nlc.step === "function" && !!G && !!P'));
check('start menu is showing', await page.isVisible('#menu h1'));
check(
  'THREE is loaded from the classic script tag',
  await page.evaluate(() => typeof THREE === 'object' && THREE.REVISION === '147'),
);
check('menu backdrop has its creatures', (await state('E.mobs.length')) === 6);

// ---- quick play ----
await page.click('#quick');
check('a new world asks where to start', /Where do you want to start/.test(await page.innerText('#modal')));
await page.click('#modal button:has-text("PowerSchool")');
await tick(20);
check(
  'quick play starts a world, with its creator as headmaster',
  await state('G.on && G.mode === "creative" && G.role === "headmaster"'),
);
check(
  'menu is hidden and the HUD is shown',
  (await page.isHidden('#menu')) && (await page.isVisible('#hud')),
);
check(
  'hotbar has nine slots with the starter items',
  (await page.locator('#bar button').count()) === 9 && (await state('P.bar.length')) === 9,
);
check('wild creatures were scattered', (await state('E.mobs.length')) > 3);
check(
  'world was saved under the "wobblewild" key',
  await page.evaluate(() => JSON.parse(localStorage.getItem('wobblewild')).worlds.length === 1),
);

// ---- commands ----
const zombiesBefore = await count('zombie');
await say('spawn 5 zombies');
check('"spawn 5 zombies" adds five', (await count('zombie')) === zombiesBefore + 5, await lastSaid());

/** Nobody punches here, so it is ordered the way helpers do it, which builds at once. */
const buildAtOnce = (text) => page.evaluate((command) => window.__nlc.runCommand(command, true), text);

const cellsBeforeCastle = await filledCells();
await buildAtOnce('build a castle');
check(
  '"build a castle" changes blocks',
  (await filledCells()) !== cellsBeforeCastle && /castle appeared/.test(await lastSaid()),
  await lastSaid(),
);

const customs = 'BLOCKS.map((block, id) => (block && block.custom ? id : 0)).filter(Boolean)';
const lastCustom = `${customs}.pop()`;
await say('make a green block called Zapper that launches me');
const zapper = await state(`BLOCKS[${lastCustom}]`);
check(
  'inventing a block adds it to the catalogue',
  (await state(`${customs}.length`)) === 1 && zapper.n === 'Zapper',
);
check('the invented block is green and launches', zapper.c === '#3fae4c' && zapper.fx.includes('launch'));
check(
  'the invented block is in the hand',
  await state(`P.bar[P.sel] === "b:" + ${lastCustom} && P.inv[P.bar[P.sel]] === 16`),
);

await say('make it night');
check('"make it night" sets the clock to night', Math.abs((await state('G.time')) - 0.8) < 0.01);

await say('give me a nova suit');
check(
  '"give me a nova suit" gives the suit',
  await state('P.inv["a:nova"] === 1 && P.bar[P.sel] === "a:nova"'),
);

await say('undo');
check(
  '"undo" removes the castle',
  (await filledCells()) === cellsBeforeCastle && (await lastSaid()) === 'Undone.',
  await lastSaid(),
);

const zombies = await count('zombie');
await page.evaluate(() => window.__nlc.E.mobs.forEach((m) => (m.order = null)));
await say('halve zombies move towards me', 0);
const coming = await state(
  'E.mobs.filter((m) => m.k === "zombie" && m.order && m.order.do === "come").length',
);
check(
  '"halve zombies move towards me" orders half of them',
  coming === Math.ceil(zombies / 2),
  `${coming} of ${zombies}`,
);
await say('have zombies move towards me', 0);
check(
  '"have zombies move towards me" orders all of them',
  (await state('E.mobs.filter((m) => m.k === "zombie" && m.order && m.order.do === "come").length')) ===
    zombies,
);
// On a floor high above the land, because down there a wall or a tree can be in the way.
const walks = await page.evaluate(() => {
  const { E, P, W, step } = window.__nlc;
  const floor = (block) => {
    for (let x = 180; x < 221; x++) {
      for (let z = 180; z < 221; z++) {
        W.vox[x + z * 384 + 80 * 384 * 384] = block;
      }
    }
  };
  const home = P.p.clone();
  const walkers = E.mobs.filter((m) => m.order);
  floor(3);
  P.p.set(200.5, 81, 200.5);
  walkers.forEach((m, i) => m.p.set(192.5 + i * 3, 81, 212.5));
  // How near each one gets: whoever has arrived may wander off again.
  const near = walkers.map(() => Infinity);
  for (let i = 0; i < 200; i++) {
    step(0.05);
    walkers.forEach((m, k) => (near[k] = Math.min(near[k], +m.p.distanceTo(P.p).toFixed(1))));
  }
  floor(0);
  P.p.copy(home);
  return near;
});
check(
  'ordered zombies walk to the player',
  walks.length === zombies && walks.every((near) => near < 4),
  JSON.stringify(walks),
);

await say('blorp the fizzle');
check('nonsense gets a friendly answer', /didn.t understand/.test(await lastSaid()), await lastSaid());

// ---- ranks ----
await say('make me visitor');
check('the creator can become a visitor', (await state('G.role')) === 'visitor');
const cows = await count('cow');
await say('spawn 5 cows');
check(
  'a visitor cannot use commands',
  (await count('cow')) === cows && (await lastSaid()) === 'Visitors can only open doors.',
  await lastSaid(),
);
await page.evaluate(() => {
  // A flat, empty floor high up, so that neither a hill nor a creature is in the way.
  const { P, W, E } = window.__nlc;
  E.mobs = [];
  window.__before = { vox: W.vox.slice(), p: P.p.toArray() };
  for (let x = 185; x < 200; x++) {
    for (let z = 205; z < 220; z++) {
      for (let y = 60; y < 66; y++) W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    }
  }
  P.p.set(192.5, 61, 210.5);
  P.v.set(0, 0, 0);
  P.pitch = -1.2;
  P.sel = 2; // planks
});
await tick(2);
const cellsAsVisitor = await filledCells();
await page.keyboard.press('KeyR');
await page.keyboard.press('KeyQ');
await tick(5);
check('a visitor cannot place or break blocks', (await filledCells()) === cellsAsVisitor);
await page.keyboard.press('KeyE');
check('a visitor cannot open the Items screen', await page.isHidden('#modal'));

await say('make me member');
check('the creator can always change rank again', (await state('G.role')) === 'member');
await say('spawn 5 cows');
check(
  'a member needs permission for commands',
  (await count('cow')) === cows && /until the headmaster or operator allows it/.test(await lastSaid()),
  await lastSaid(),
);
await page.keyboard.press('KeyR');
await tick(5);
check('a member can build', (await filledCells()) === cellsAsVisitor + 1);
await page.evaluate(() => {
  const { P, W } = window.__nlc;
  W.vox.set(window.__before.vox);
  [...W.edits.keys()].filter((index) => index >= 60 * 384 * 384).forEach((index) => W.edits.delete(index));
  P.p.fromArray(window.__before.p);
});
await page.evaluate(() => (window.__nlc.G.allow.me = true));
await say('spawn 5 cows');
check('a member with permission can use commands', (await count('cow')) === cows + 5, await lastSaid());
await page.evaluate(() => delete window.__nlc.G.allow.me);

await say('make me operator');
await say('make me headmaster');
check('the creator can always go back to headmaster', (await state('G.role')) === 'headmaster');
await say('remove all mobs');
await say('spawn 30 chickens');
check('a headmaster may spawn more than twelve at once', (await count('chicken')) === 30);
await say('make me operator');
await say('remove all mobs');
await say('spawn 30 chickens');
check('an operator has no spawn limit either', (await count('chicken')) === 30);

// ---- game modes ----
for (const mode of ['survival', 'adventure', 'spectator', 'creative']) {
  await say(mode);
  check(`switching to ${mode} mode`, (await state('G.mode')) === mode);
  if (mode === 'survival') {
    check('survival shows the health bar', await page.isVisible('#hp'));
  }
  if (mode === 'adventure') {
    const cells = await filledCells();
    await page.evaluate(() => (window.__nlc.P.sel = 2));
    await page.keyboard.press('KeyR');
    await tick(3);
    check('adventure mode does not allow placing blocks', (await filledCells()) === cells);
  }
  if (mode === 'spectator') {
    check('spectators fly', await state('P.fly === true'));
    const y = await state('P.p.y');
    await page.evaluate(() => (window.__nlc.P.pitch = 0));
    await page.keyboard.down('ShiftLeft');
    await tick(40);
    await page.keyboard.up('ShiftLeft');
    check(
      'spectators pass through blocks',
      (await state('P.p.y')) < y - 3,
      `${y} -> ${await state('P.p.y')}`,
    );
  }
}
await say('teleport me home');

// ---- screens ----
await page.keyboard.press('KeyE');
check('E shows your chest first', await page.isVisible('#mychest'));
await page.click('#mychest');
await page.waitForSelector('#grid');
check(
  'Items screen opens',
  (await page.isVisible('#modal')) && /Items/.test(await page.innerText('#modal h2')),
);
check('Items screen lists blocks', (await page.locator('#grid button').count()) > 20);
await page.keyboard.press('Escape');
check('Escape closes the screen', await page.isHidden('#modal'));
await page.keyboard.press('KeyM');
const pauseText = await page.innerText('#modal .panel');
check(
  'pause screen opens with modes, ranks and settings',
  /Game mode/.test(pauseText) && /Players and ranks/.test(pauseText) && /Graphics/.test(pauseText),
);
await page.keyboard.press('Escape');
await page.keyboard.press('KeyT');
check('T does not open the command bar', await page.isHidden('#say'));
await page.keyboard.press('Slash');
check('the slash key opens the command bar', await page.isVisible('#say'));
await page.keyboard.press('Escape');

// ---- graphics ----
await say('remove all mobs');
await say('make it day');
await say('spawn 3 cows then spawn a dragon then build a small house', 30);
check('pixel graphics by default', (await state('S.gfx')) === 0 && (await state('G.set.story')) === false);
await page.screenshot({ path: path.join(OUTPUT, 'src-pixel.png'), timeout: 180000 });
await page.keyboard.press('KeyM');
await page.click('#modal button:has-text("Realistic")');
await page.keyboard.press('Escape');
await tick(3);
check(
  'realistic graphics can be switched on in Settings',
  (await state('S.gfx')) === 1 && (await state('G.set.story')) === true,
);
check(
  'the choice is saved',
  await page.evaluate(() => JSON.parse(localStorage.getItem('wobblewild')).set.story === true),
);
await page.screenshot({ path: path.join(OUTPUT, 'src-storybook.png'), timeout: 180000 });
await say('pixel graphics');
check('a command switches back to pixel graphics', (await state('S.gfx')) === 0);

// ---- save and reload ----
await buildAtOnce('build a tower');
const beforeReload = await state(
  '({ cells: W.vox.reduce((t, b) => t + (b ? 1 : 0), 0), edits: W.edits.size, inv: P.inv["a:nova"], blocks: BLOCKS.filter((block) => block && block.custom).length, pos: P.p.toArray().map(Math.round) })',
);
await page.evaluate(() => window.__nlc.saveWorld());
await page.reload({ waitUntil: 'load' });
check('the saved world is listed after a reload', (await page.locator('#worlds .w').count()) === 1);
await page.click('#worlds .w button:first-child');
await tick(20);
const afterReload = await state(
  '({ cells: W.vox.reduce((t, b) => t + (b ? 1 : 0), 0), edits: W.edits.size, inv: P.inv["a:nova"], blocks: BLOCKS.filter((block) => block && block.custom).length, pos: P.p.toArray().map(Math.round) })',
);
check(
  'edits, inventory, invented blocks and position survive a reload',
  JSON.stringify(beforeReload) === JSON.stringify(afterReload),
  `${JSON.stringify(beforeReload)} vs ${JSON.stringify(afterReload)}`,
);
check('the invented block is still called Zapper', (await state(`BLOCKS[${lastCustom}].n`)) === 'Zapper');

// ---- a save written by the published game still loads ----
// Leave the world first: closing a page while playing saves, which would overwrite the injected data.
await page.keyboard.press('KeyM');
await page.click('#modal button:has-text("Save and quit")');
check(
  '"Save and quit" returns to the menu',
  (await page.isVisible('#menu')) && (await state('G.on')) === false,
);
// Block id 50 is the first invented block: ids 1 to 49 are the built-in ones and never change.
await page.evaluate(() => {
  const index = (x, y, z) => x + z * 96 + y * 96 * 96;
  const old = {
    set: { tickRoam: true, sens: 1.5 },
    nick: 'Tester',
    worlds: [
      {
        id: 1,
        name: 'Old world',
        terrain: 'candy',
        mode: 'survival',
        seed: 4242,
        role: 'headmaster',
        time: 0.4,
        edits: [
          [index(50, 30, 50), 14],
          [index(50, 31, 50), 50],
          [index(51, 30, 50), 31],
        ],
        custom: [{ n: 'Wobble block', c: '#3562d8', fx: ['bounce'], glow: true, glass: false, ghost: false }],
        weapons: {
          xold: {
            n: 'Old zapper',
            dmg: 8,
            r: 32,
            cd: 0.4,
            shape: 'gun',
            col: '#74e3c5',
            fx: 'freeze',
            shot: true,
            custom: 1,
          },
        },
        chests: {
          [index(51, 30, 50)]: [
            ['w:sword', 1],
            ['b:14', 6],
          ],
        },
        inv: { 'b:50': 16, 'w:xold': 1 },
        bar: ['w:xold', 'b:50'],
        armor: 'comet',
        pos: [50.5, 33, 48.5],
        mobs: [
          ['cow', 48, 34, 48, 1],
          ['tickler', 52, 34, 52, 2.2],
        ],
      },
    ],
  };
  localStorage.setItem('wobblewild', JSON.stringify(old));
});
await page.reload({ waitUntil: 'load' });
check(
  'old save: world appears in the list',
  /Old world/.test(await page.innerText('#worlds')) &&
    /Candy fields, survival/.test(await page.innerText('#worlds')),
);
await page.click('#worlds .w button:first-child');
await tick(5);
check(
  'old save: mode, rank and settings',
  await state(
    'G.mode === "survival" && G.role === "headmaster" && G.set.tickRoam === true && G.set.sens === 1.5 && G.set.mobsBite === true',
  ),
);
check(
  'old save: block edits are applied',
  await page.evaluate(() => {
    const g = window.__nlc.getB;
    return g(50, 30, 50) === 14 && g(50, 31, 50) === 50 && g(51, 30, 50) === 31;
  }),
);
check(
  'old save: invented block and weapon are back',
  await state(
    'BLOCKS[50].n === "Wobble block" && BLOCKS[50].fx[0] === "bounce" && WEAPONS.xold.n === "Old zapper"',
  ),
);
check(
  'old save: inventory, suit, position and creatures',
  await state(
    'P.inv["b:50"] === 16 && P.bar[0] === "w:xold" && P.armor === "comet" && Math.round(P.p.x) === 51 && E.mobs.length === 2 && E.mobs[1].s === 2.2',
  ),
);
check(
  'old save: chest contents stay the owner\u2019s',
  await state('Object.values(G.kept)[0][0].length === 2'),
);

check('no page errors during the whole run', game.errors.length === 0, game.errors.join('; '));
await game.close();

const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
