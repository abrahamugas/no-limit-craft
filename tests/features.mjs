/*
 * Feature test: the controls, powers, places and dimensions.
 *
 * What: checks each feature of the 25 December 2026 update the way a player meets it: new controls, spectator
 *   ghosts, the PowerSchool, powers, blocks from older worlds, headmaster commands, dimensions, castles and big crowds.
 * How: one browser page. Keys are pressed for real; time is moved with __nlc.step(dt). Run with
 *   `node tests/features.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other (the player keeps powers from one section to the next), so read
 *   the section above when one fails.
 */
import { openGame } from './harness.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const game = await openGame('src');
const { page } = game;
const tick = (count = 5, dt = 0.05) =>
  page.evaluate(
    ([n, d]) => {
      for (let i = 0; i < n; i++) window.__nlc.step(d);
    },
    [count, dt],
  );
const state = (expression) =>
  page.evaluate(
    `(() => { const { G, P, W, E, S, NET, BLOCKS, CREATURES, store } = window.__nlc; return ${expression}; })()`,
  );
const run = (code) =>
  page.evaluate(`(() => { const { G, P, W, E, S, BLOCKS, store } = window.__nlc; ${code} })()`);
const say = async (text, ticks = 4) => {
  await page.evaluate((command) => window.__nlc.runCommand(command), text);
  await tick(ticks);
};
const said = (count = 1) => page.evaluate((n) => window.__said.slice(-n).join(' | '), count);
const key = (code) => page.keyboard.press(code);
const powers = () => state('P.powers.map((p) => p.key + p.level).join(" ")');
const place = (x, y, z, yaw = 0, pitch = 0) =>
  run(`P.p.set(${x}, ${y}, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = ${pitch};`);
/** Set one block directly. */
const put = (x, y, z, id) =>
  run(
    `W.vox[${x} + ${z} * W_X + ${y} * W_X * W_Z] = ${id};`.replaceAll('W_X', '384').replaceAll('W_Z', '384'),
  );
const blockAt = (x, y, z) => page.evaluate((at) => window.__nlc.getB(...at), [x, y, z]);
const idOf = (name) => state(`BLOCKS.findIndex((b) => b && b.n === ${JSON.stringify(name)})`);

// ---- block library ----
const library = await state(`(() => {
  const names = BLOCKS.filter(Boolean).map((b) => b.n.toLowerCase());
  return { total: names.length, unique: new Set(names).size };
})()`);
check('there are more than 2,000 blocks', library.total > 2000, library);
check('every block has its own name', library.total === library.unique, library);
// Saved worlds store block numbers, so a number may never change its meaning.
const pinned = await state('[1, 32, 256, 400, 1000, 2000].map((id) => BLOCKS[id]?.n)');
check('block numbers keep their meaning', JSON.stringify(pinned) === JSON.stringify(PINNED()), pinned);
function PINNED() {
  return ['Turf', 'Door', 'Portal', 'Raw granite', 'Mossy duskstone bricks', 'Teal wool'];
}

// ---- start picker ----
await page.click('#quick');
check('a new world asks where to start', (await page.locator('#modal .pc').count()) === 3);
await page.click('#modal button:has-text("Pink castle")');
await say('make me operator');
await tick();
check(
  'starting at the castle puts you at the castle',
  (await state('Math.hypot(P.p.x - 112, P.p.z - 196)')) < 60,
);
check('pink cats live there', (await state('E.mobs.filter((m) => m.k === "pinkcat").length')) >= 9);

// ---- controls ----
await run('P.fly = true; P.p.y = 60;');
let before = await state('P.p.y');
await page.keyboard.down('ShiftLeft');
await tick(10);
await page.keyboard.up('ShiftLeft');
check('Shift goes down while flying', (await state('P.p.y')) < before - 2);
// Pressed inside the page: on a slow computer two presses from outside can come too far apart.
await run(`for (const type of ['keydown', 'keyup', 'keydown', 'keyup']) {
  document.body.dispatchEvent(new KeyboardEvent(type, { code: 'ControlLeft', key: 'Control', bubbles: true }));
}`);
check('Control twice opens commands', await page.isVisible('#say'));
await page.fill('#cmd', 'make it day');
await key('Enter');
await key('Enter');
await page.fill('#cmd', 'make it rain');
await key('Enter');
await key('Tab');
check('Tab brings back the last command', (await page.inputValue('#cmd')) === 'make it rain');
await key('Tab');
check('Tab again goes further back', (await page.inputValue('#cmd')) === 'make it day');
await key('Escape');
await run('P.fly = false; P.fast = 1;');
await place(192.5, 18, 192.5);
await tick(20);
const walk = async (double) => {
  await place(192.5, 18, 185.5);
  await tick(10);
  // Pressed inside the page: on a busy computer two presses from out here can be too far apart.
  const press = (...types) =>
    page.evaluate((all) => {
      for (const type of all) {
        document.body.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w', bubbles: true }));
      }
    }, types);
  await press(...(double ? ['keydown', 'keyup', 'keydown'] : ['keydown']));
  await tick(20);
  const speed = await state('Math.hypot(P.v.x, P.v.z)');
  await press('keyup');
  await tick(5);
  await page.waitForTimeout(400);
  return speed;
};
const slow = await walk(false);
const fast = await walk(true);
check('double-tap W and hold sprints', fast > slow * 1.4, { slow, fast });

// ---- spectator ghost ----
await say('spectator mode');
await put(192, 20, 200, 3);
await place(192.5, 19, 195.5);
await page.keyboard.down('KeyW');
await tick(20);
await page.keyboard.up('KeyW');
check('spectators fly through blocks', (await state('P.p.z')) > 201);
await key('KeyE');
check('spectators can open their things', await page.isVisible('#mychest'));
await key('Escape');
await place(192.5, 19, 196.5);
await tick();
await run('P.bar[2] = "b:3"; P.sel = 2;');
await tick(8);
await key('KeyR');
check('spectators can place blocks to trap people', (await blockAt(192, 20, 199)) === 3);
await say('creative mode');
await put(192, 20, 199, 0);
await put(192, 20, 200, 0);

// ---- creature orders and crowds ----
await say('remove all mobs');
await say('spawn 3 zombies');
await say('have zombies move towards me');
check('"have zombies move towards me" works', await state('E.mobs.every((m) => m.order)'), await said());
await say('remove all mobs');
await say('spawn 700 cows', 1);
await tick(60, 0.02);
check('there is no spawn limit', (await state('E.mobs.length')) >= 700, await state('E.mobs.length'));
await say('remove all mobs');

// ---- PowerSchool ----
await place(192.5, 17.2, 223);
await run('P.pitch = -0.35;');
await tick(4);
await key('KeyR');
check(
  'the register opens at the front desk',
  (await page.locator('#modal .pc').count()) ===
    (await page.evaluate(async () => (await import('/js/data/powers.js')).SCHOOL_POWERS.length)),
);
await page.click('.pc:has-text("Water")');
await page.click('#modal button:has-text("Yes, Water")');
await tick();
check('other powers start at level 1', (await powers()) === 'water1', await powers());
await key('KeyZ');
await tick(3);
check('Z uses the power', await state('P.fx["move0:water"] > 0 && P.powers[0].xp > 0'));
await key('KeyR');
await page.fill('#modal input', 'bubbles');
await page.click('#modal button:has-text("Choose it")');
await page.click('#modal button:has-text("Yes, Bubbles")');
await tick();
check(
  'you can type any power, and it comes next to the first',
  await state('P.powers.length === 2 && P.powers[0].key === "water" && /bubbles/i.test(P.powers[1].n)'),
  await powers(),
);
await key('KeyR');
check('with two powers the register offers no more', !(await page.locator('#modal .pc').count()));
if (await page.isVisible('#modal')) await key('Escape');

// ---- headmaster commands ----
await say('give me fire powers');
check(
  'an operator cannot give powers',
  !(await powers()).includes('fire') && /Only a headmaster/.test(await said()),
);
await say('make me headmaster');
await say('give me fire powers');
check('a headmaster can', (await powers()).includes('fire1'), await powers());
await say('set my fire power to level 5');
check('a headmaster can set a level', (await powers()).includes('fire5'), await powers());
await say('change my fire power to energy');
check(
  'energy comes at full power with shadow, Gloomroot and the eye',
  /energy10/.test(await powers()) &&
    /shadow10/.test(await powers()) &&
    /gloomroot10/.test(await powers()) &&
    /eye/.test(await powers()),
  await powers(),
);
await say('take away my fire power');
check(
  'one power can be taken away',
  !(await powers()).includes('fire') && (await powers()).includes('energy'),
  await powers(),
);

// ---- energy eye ----
await key('KeyI');
await page.fill('#find', 'pink castle');
await key('Enter');
await tick();
check(
  'the eye says where and how far',
  /Pink castle: \d+ blocks away/.test(await said()) && (await page.isVisible('#mark')),
  await said(),
);
await say('survival mode');
await place(192.5, 18, 192.5);
await tick(3);
await say('spawn a dragon', 0);
await run('E.mobs.at(-1).p.copy(P.p); E.mobs.at(-1).p.x += 3; E.mobs.at(-1).mad = 9;');
await tick(2, 0.02);
check(
  'danger slows the world and shows a warning',
  (await state('!!S.danger')) && (await page.isVisible('#warn')),
  await state(
    '({ d: !!S.danger, m: E.mobs.map((m) => [m.k, m.p.distanceTo(P.p)]), mode: G.mode, powers: P.powers.map((p) => p.key), cloak: P.fx.cloak })',
  ),
);
await say('creative mode');
await say('remove all mobs');
await say('take away all my powers');
check('all powers can be taken away', (await state('P.powers.length')) === 0, await powers());

// ---- challenge ----
await say('give me wind powers');
await place(192.5, 18, 212.5);
await run('S.bell = 1;');
await page.evaluate(async () => {
  const { startChallenge } = await import('/js/player/challenges.js');
  startChallenge('dash');
});
for (let i = 0; i < 7; i++) {
  await page.evaluate(() => {
    const { P } = window.__nlc;
    const ring = window.__nlc.scene.children.filter((c) => c.geometry?.type === 'TorusGeometry').at(-1);
    if (ring) P.p.set(ring.position.x, ring.position.y - 1, ring.position.z);
  });
  await tick(1, 0.02);
}
check('passing a school challenge raises the power a level', (await powers()) === 'wind2', [
  await powers(),
  await said(),
]);

const startChallenge = (name) =>
  page.evaluate(async (k) => (await import('/js/player/challenges.js')).startChallenge(k), name);
await place(192.5, 18, 225.5);
await startChallenge('smash');
check(
  'five straw dummies stand in the gym',
  (await state('E.mobs.filter((m) => m.k === "dummy").length')) === 5,
);
await run('P.bar[0] = "w:sword"; P.sel = 0;');
for (let i = 0; i < 40 && (await powers()) === 'wind2'; i++) {
  await run(`const d = E.mobs.find((m) => m.k === 'dummy');
    if (d) { P.p.set(d.p.x, d.p.y, d.p.z - 1.6); P.yaw = 0; P.pitch = -0.35; P.v.set(0, 0, 0); P.cool = 0; }`);
  await tick(1, 0.02);
  await key('KeyQ');
}
check('hitting the dummies passes Dummy smash', (await powers()) === 'wind3', [
  await powers(),
  await said(3),
]);
await startChallenge('aim');
await tick(3, 0.02);
for (let i = 0; i < 60 && (await powers()) === 'wind3'; i++) {
  // Aim at the next target the way a player would, from where the challenge puts you.
  await run(`const t = window.__nlc.scene.children.filter((c) => c.geometry?.type === 'SphereGeometry' && c.geometry.parameters.radius === 0.6).at(-1);
    if (t) { const dx = t.position.x - P.p.x, dy = t.position.y - P.p.y - 1.6, dz = t.position.z - P.p.z;
      P.yaw = Math.atan2(dx, dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)) + 0.02; }`);
  await tick(1, 0.02);
  await key('KeyZ');
  await tick(28, 0.02);
}
check('shooting the targets passes Target practice', (await powers()) === 'wind4', [
  await powers(),
  await said(3),
]);
await run('P.powers[0].level = 2;');

// ---- castles switch ----
const castleId = await idOf('Castle pinkstone');
const pinkBlocks = () => state(`W.vox.reduce((t, b) => t + (b === ${castleId} ? 1 : 0), 0)`);
const pink = await pinkBlocks();
await key('KeyM');
await page.click('#modal button:has-text("Pink castles: on")');
check('the setting removes every pink castle', pink > 1000 && (await pinkBlocks()) === 0, pink);
await page.click('#modal button:has-text("Pink castles: off")');
check('and brings them back', (await pinkBlocks()) === pink);
await key('Escape');

// ---- render scale ----
const drawnWidth = () => page.evaluate(() => document.getElementById('view').width);
const setScale = (percent) =>
  page.evaluate((value) => {
    const slider = document.querySelector('#modal .render-scale');
    slider.value = value;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }, percent);
const fullWidth = await drawnWidth();
await key('KeyM');
check('render scale starts at 100%', (await page.inputValue('#modal .render-scale')) === '100');
await setScale(50);
check('50% draws half as many pixels across', (await drawnWidth()) === fullWidth / 2, await drawnWidth());
await setScale(0);
check('the slider stops at 20%', (await drawnWidth()) === Math.floor(fullWidth * 0.2), await drawnWidth());
check(
  'the picture still fills the window',
  await page.evaluate(() => document.getElementById('view').clientWidth === innerWidth),
);
await page.setViewportSize({ width: 800, height: 600 });
await page.waitForFunction(() => document.getElementById('view').width === 160, null, { polling: 50 });
check('resizing the window keeps the scale', (await drawnWidth()) === 160, await drawnWidth());
await page.setViewportSize({ width: 960, height: 600 });
await key('Escape');

// ---- dimensions ----
await run('P.p.set(200.5, 40, 200.5);');
const marker = await idOf('Gold');
await say('build a gold platform');
const goldAtHome = await state(`W.vox.reduce((t, b) => t + (b === ${marker} ? 1 : 0), 0)`);
await say('travel to emberdeep');
check('you can travel to another dimension', (await state('W.dimension')) === 'emberdeep', await said(3));
await page.evaluate(async () => (await import('/js/player/power-sources.js')).useShrine());
check('its shrine gives a power to keep', (await powers()).includes('fire1'), await powers());
await say('build a gold platform');
await say('go home');
check('you can come home', (await state('W.dimension')) === 'home', await said(3));
check(
  'home is as you left it',
  (await state(`W.vox.reduce((t, b) => t + (b === ${marker} ? 1 : 0), 0)`)) === goldAtHome,
);
await say('travel to emberdeep');
check(
  'the other dimension remembers your builds too',
  (await state(`W.vox.reduce((t, b) => t + (b === ${marker} ? 1 : 0), 0)`)) > 0,
);
for (const name of ['Frosthold', 'Skyreach', 'Tidehollow', 'Stoneheart', 'Umbra']) {
  await say('travel to ' + name);
  await tick(20);
  check(
    `${name} loads and you stand on something`,
    (await state('W.dimension')) === name.toLowerCase() && (await state('P.p.y')) > 3,
    await state('P.p.y'),
  );
}

// ---- save and return ----
await say('go home');
// As if the world came from a version with power fruits.
const FRUIT = 276;
await run(
  `W.edits.set(${20 + 20 * 384 + 60 * 384 * 384}, FRUIT_ID); P.inv['b:FRUIT_ID'] = 3; P.bar[4] = 'b:FRUIT_ID';
  P.powers.push({ key: 'ice', level: 3, xp: 0, from: 'fruit', left: 50 });`.replaceAll('FRUIT_ID', FRUIT),
);
await run('window.__nlc.quitToMenu();');
await page.reload();
await page.click('#quick');
await tick();
check(
  'powers survive a reload',
  (await powers()).includes('wind2') && (await powers()).includes('fire1'),
  await powers(),
);
check(
  'power fruits from an older world are gone',
  !(await blockAt(20, 60, 20)) &&
    (await state(`!P.inv['b:${FRUIT}'] && !P.bar.includes('b:${FRUIT}') && !BLOCKS[${FRUIT}]`)) &&
    !(await powers()).includes('ice'),
);
check('and you are not asked for a start again', !(await page.isVisible('#modal')));
check(
  'render scale survives a reload',
  (await drawnWidth()) === Math.floor(fullWidth * 0.2) && (await state('G.set.renderScale')) === 0.2,
  await drawnWidth(),
);
check('no page errors', game.errors.length === 0, game.errors);

await game.close();
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
