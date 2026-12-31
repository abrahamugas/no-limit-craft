/*
 * Playing on an iPad, without a keyboard or a mouse.
 *
 * What: the four move buttons, the three powers with the ultimate above them, hitting, placing, flying, looking, typing,
 *   several fingers at once, the hints that name buttons, and that nothing overlaps on iPads and phones.
 * How: one page with a touch screen. Fingers are real touches, sent through the browser's own debugging connection,
 *   because Playwright alone only has one finger. Run with `node tests/touch.mjs`. With SHOTS=<folder> it also writes
 *   pictures there.
 * Careful: checks build on each other. Chromium stands in for Safari, so the keyboard of a real iPad is not tested.
 */
import { openGame } from './harness.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const shots = process.env.SHOTS;
const game = await openGame('src', { width: 1180, height: 820, touch: true, paint: !!shots });
const { page } = game;
page.setDefaultTimeout(15000);
const cdp = await page.context().newCDPSession(page);

// ---- fingers ----
const fingers = new Map();
const send = (type) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: [...fingers].map(([id, [x, y]]) => ({ id, x, y })),
  });
const middle = async (selector) => {
  const box = await page.locator(selector).boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
};
const spot = (where) => (typeof where === 'string' ? middle(where) : where);
async function down(id, where) {
  fingers.set(id, await spot(where));
  await send('touchStart');
}
async function slide(id, where) {
  fingers.set(id, await spot(where));
  await send('touchMove');
  // The browser hands on moves once per picture.
  await page.waitForTimeout(40);
}
async function up(id) {
  const [x, y] = fingers.get(id);
  fingers.delete(id);
  // An end names the fingers that were lifted, not those that stay.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, x, y }] });
}
async function tap(where) {
  await down(9, where);
  await up(9);
}

const there = (code) =>
  page.evaluate(`(async () => { const { G, P, W, E, S, step } = window.__nlc; ${code} })()`);
const value = (expression) => there(`return ${expression};`);
const tick = (count = 1) => there(`for (let i = 0; i < ${count}; i++) step(0.05);`);
const command = (text) => there(`await window.__nlc.runCommand(${JSON.stringify(text)}); step(0.05);`);
const text = (selector) => page.locator(selector).textContent();
const shot = async (name) =>
  shots && (await tick(3), await page.screenshot({ path: `${shots}/${name}.png` }));
const pad = (key) => `#pad [data-go="${key}"]`;
const act = (name) => `#touch [data-do="${name}"]`;
const power = (slot) => `#touch [data-move="${slot}"]`;

/** Stand in the open on a floor of its own, looking north, away from everything. */
const stand = () =>
  there(`
    const { setBlocks } = await import('/js/world/edits.js');
    const { voxelIndex } = await import('/js/world/voxels.js');
    const x = Math.floor(P.p.x), z = Math.floor(P.p.z);
    window.__floor = 70;
    const edits = [];
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) for (let y = 66; y <= 70; y++) edits.push([voxelIndex(x + i, y, z + j), 3]);
    setBlocks(edits);
    P.p.set(x + 0.5, 71.01, z + 0.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.fly = false;
    window.__at = P.p.clone(); step(0.05); step(0.05);`);
/** Steps ahead and to the right since stand(). */
const walked = () =>
  value(`[P.p.z - window.__at.z, -(P.p.x - window.__at.x)].map((n) => Math.round(n * 10) / 10)`);

// ---- the layout ----
await page.tap('#quick');
await tick();
await page.locator('#modal button').first().tap();
await tick(4);
check('an iPad starts with the touch buttons', await page.isVisible('#pad'));
check(
  'the first hint names buttons',
  await page.evaluate(() => window.__said.some((line) => /Tap Command.*Menu for more/.test(line))),
  await page.evaluate(() => window.__said),
);
check('without a power the buttons say what goes there', /Power 1/.test(await text(power(0))));
await tap(power(0));
check(
  'and tell how to get one',
  await page.evaluate(() => /You have no powers yet/.test(window.__said.at(-1))),
  await page.evaluate(() => window.__said.at(-1)),
);
await command('make me headmaster');
await command('remove all mobs');
await command('give me snowcrown powers');
await tick(2);
check(
  'each power button has the name of its move',
  (await Promise.all([0, 1, 2, 3].map((slot) => text(power(slot))))).every(
    (name) => name && !/^(Power|Ultimate)/.test(name),
  ),
);

/** Buttons that lie on each other or outside the screen. */
const clashes = () =>
  page.evaluate(() => {
    const seen = [
      ...document.querySelectorAll(
        '#touch button, #bar button, #top button, #voice button, #pow button, #hp, #log, #goal, #duel',
      ),
    ]
      .filter((element) => element.checkVisibility({ visibilityProperty: true }))
      .map((element) => ({
        name: element.id || element.textContent || element.ariaLabel,
        box: element.getBoundingClientRect(),
      }))
      .filter(({ box }) => box.width && box.height);
    const out = seen
      .filter(({ box }) => box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight)
      .map(({ name }) => name + ' is outside');
    seen.forEach((a, i) =>
      seen.slice(i + 1).forEach((b) => {
        const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const high = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (wide > 1 && high > 1) out.push(`${a.name} on ${b.name}`);
      }),
    );
    return out;
  });
await there(`(await import('/js/player/inventory.js')).wearSuit('comet');`);
await tick(2);
check('a suit with a power has a button', await page.isVisible(act('suit')));
for (const [name, width, height] of [
  ['iPad', 1180, 820],
  ['iPad upright', 820, 1180],
  ['iPad mini', 1133, 744],
  ['iPad mini upright', 744, 1133],
  ['iPad Pro', 1366, 1024],
  ['iPad in Safari with tabs', 1080, 690],
  ['phone', 390, 844],
  ['phone on its side', 844, 390],
]) {
  await page.setViewportSize({ width, height });
  await tick();
  const found = await clashes();
  await there(`
    const other = (name) => ({ id: name, name, state: 'on', loud: false, silenced: false });
    const others = ['Sam', 'Alex', 'Somebody Longer'].map(other);
    (await import('/js/ui/voice-panel.js')).drawVoice({ mic: 'on', loud: true, others });`);
  const withVoice = await clashes();
  check(`nor with voice on: ${name}`, !withVoice.length, withVoice);
  await shot('voice-' + name.replaceAll(' ', '-'));
  await there(`(await import('/js/ui/voice-panel.js')).drawVoice(null);`);
  check(`nothing overlaps: ${name}`, !found.length, found);
  await shot(name.replaceAll(' ', '-'));
}
await page.setViewportSize({ width: 1180, height: 820 });
const places = await Promise.all([0, 1, 2, 3].map((slot) => middle(power(slot))));
check(
  'the three powers are on the right in one row, the ultimate above them',
  places.every(([x]) => x > 1180 * 0.7) &&
    places[0][1] === places[1][1] &&
    places[1][1] === places[2][1] &&
    places[3][1] < places[0][1] - 60 &&
    Math.abs(places[3][0] - places[1][0]) < 1,
  places,
);

for (const [name, width, height] of [
  ['iPad', 1180, 820],
  ['phone', 390, 844],
]) {
  await page.setViewportSize({ width, height });
  const tooLong = await there(`
    const { POWERS } = await import('/js/data/powers.js');
    const { powerInfo } = await import('/js/data/powers.js');
    const buttons = [...document.querySelectorAll('.power')];
    return Object.keys(POWERS).flatMap((key) =>
      buttons.flatMap((button) => {
        const label = button.children[1];
        const move = powerInfo({ key }).moves[+button.dataset.move];
        if (!move) return [];
        label.textContent = move.n;
        label.style.cssText = 'overflow-wrap: normal; display: block; width: min-content';
        const fits = label.offsetWidth <= button.clientWidth && label.offsetHeight <= button.clientHeight;
        label.style.cssText = '';
        return fits ? [] : [move.n];
      }));`);
  check(`the names of all moves fit their buttons: ${name}`, !tooLong.length, tooLong);
}
await page.setViewportSize({ width: 1180, height: 820 });
const keyHints = await page.evaluate(async () => {
  const { forTouch } = await import('/js/ui/touch-words.js');
  // Every text in the game's code that names a key, as the player would read it.
  const files =
    'data/classes player/abilities player/challenges player/crafting player/duel player/energy-ball player/eye player/form player/golem-burst player/move-kinds player/power-sources player/rocket-fists player/shadow-hands player/singularity player/snow-building player/snowcrown player/storm player/teacher-answers player/tools commands/ability-commands commands/creature-commands commands/guardian-tasks commands/ice-orders commands/player-commands commands/run entities/guardians ui/ice-box ui/inventory-screen ui/snow-box ui/start-picker session';
  const found = [];
  for (const file of files.split(' ')) {
    const code = (await (await fetch(`/js/${file}.js`)).text()).replace(/\/\*[^]*?\*\/|\/\/.*/g, '');
    for (const [words] of code.matchAll(/'[^'\n]{12,}'|`[^`\n]{12,}`/g)) {
      const said = forTouch(words);
      if (
        /\b(press|hold|holding|use|with|on) [A-Z]\b(?!\w)|\b[ZXC], |\bclick|\bShift\b/i.test(said) &&
        !/\b(press|hold|holding|use|with|on) a\b/i.test(said) &&
        !/and one X/.test(said)
      ) {
        found.push(said);
      }
    }
  }
  return found;
});
check('no message names a key', !keyHints.length, keyHints);

// ---- moving ----
for (const [key, name, test] of [
  ['KeyW', 'forward', ([ahead, right]) => ahead > 2 && !right],
  ['KeyS', 'back', ([ahead, right]) => ahead < -2 && !right],
  ['KeyA', 'left', ([ahead, right]) => right < -2 && !ahead],
  ['KeyD', 'right', ([ahead, right]) => right > 2 && !ahead],
]) {
  await stand();
  await down(1, pad(key));
  await tick(14);
  await up(1);
  const way = await walked();
  check(`the ${name} button moves ${name}`, test(way), way);
}
await tick(20);
const rest = await walked();
await tick(10);
check('letting go stops', String(rest) === String(await walked()));

await stand();
await down(1, pad('KeyW'));
await slide(1, pad('KeyD'));
await tick(14);
const slid = await walked();
check('a thumb can slide from one arrow to the next', slid[1] > 2 && Math.abs(slid[0]) < 0.3, slid);
const box = await page.locator('#pad').boundingBox();
await slide(1, [box.x + box.width - 8, box.y + 8]);
await stand();
await tick(14);
const corner = await walked();
check('a corner of the pad means both arrows', corner[0] > 1.4 && corner[1] > 1.4, corner);
await slide(1, [box.x + box.width / 2, box.y - 60]);
check(
  'sliding off the pad keeps going',
  await value(`(await import('/js/player/input.js')).keysDown.KeyW === 1`),
);
await up(1);

const speed = async (press) => {
  await stand();
  await press();
  await tick(14);
  const [ahead] = await walked();
  await up(1);
  return ahead;
};
// Longer than a double tap, or a fast computer would sprint here already.
await page.waitForTimeout(400);
const walk = await speed(() => down(1, pad('KeyW')));
await page.waitForTimeout(400);
const sprint = await speed(async () => {
  await tap(pad('KeyW'));
  await down(1, pad('KeyW'));
});
check('forward twice sprints', sprint > walk * 1.3, [walk, sprint]);
await page.waitForTimeout(400);
await down(2, act('run'));
const run = await speed(() => down(1, pad('KeyW')));
await up(2);
check('Run sprints', run > walk * 1.3, [walk, run]);

// ---- looking, and several fingers ----
await stand();
await down(1, pad('KeyW'));
await down(2, [600, 300]);
await slide(2, [500, 340]);
await tick(6);
const turned = await value('[P.yaw, P.pitch]');
check('dragging on the world looks around while you walk', turned[0] > 0.2 && turned[1] < -0.05, turned);
check('and you keep walking', (await walked())[0] > 0.8);
await up(2);
await up(1);

await stand();
// Hovering, so that you don't fall into the hole.
await there('P.pitch = -1.2; P.fly = true; P.bar[P.sel] = "b:4"; step(0.05);');
const floorBlocks = () =>
  there(`let n = 0; const x = Math.floor(window.__at.x), z = Math.floor(window.__at.z);
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) for (let y = 66; y <= 70; y++) n += !!window.__nlc.getB(x + i, y, z + j);
    return n;`);
const whole = await floorBlocks();
await down(1, pad('KeyA'));
await down(2, act('hit'));
await up(1);
await tick(30);
const broken = whole - (await floorBlocks());
check(
  'lifting one finger ends only what that one did',
  await value(`(await import('/js/player/input.js')).keysDown.KeyA === undefined`),
);
check('holding Hit keeps breaking, also when another finger is lifted', broken > 2, broken);
const before = await value('P.yaw');
const [hitX, hitY] = await middle(act('hit'));
await slide(2, [hitX - 5, hitY]);
check('a finger that trembles on Hit does not turn you', (await value('P.yaw')) === before);
await slide(2, [hitX - 20, hitY]);
await slide(2, [hitX - 90, hitY]);
check('sliding it aims', (await value('P.yaw')) > before + 0.1);
await up(2);
const after = await floorBlocks();
await tick(20);
check('letting go of Hit stops', (await floorBlocks()) === after);

await stand();
const blocksAbove = () =>
  there(`let n = 0; const x = Math.floor(P.p.x), z = Math.floor(P.p.z);
    for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) n += window.__nlc.getB(x + i, 71, z + j) === 4;
    return n;`);
await there('P.pitch = -0.6; P.bar[P.sel] = "b:4"; step(0.05);');
await tap(act('use'));
check('Use places a block', (await blocksAbove()) === 1, await blocksAbove());

// ---- jumping and flying ----
await stand();
await down(1, act('jump'));
await tick(4);
check('Jump jumps', (await value('P.p.y')) > 71.5);
await up(1);
await tick(20);
// The next press of Jump must not count as the second of a double tap, which ends flying.
await page.waitForTimeout(400);
await tap(act('fly'));
await tick(2);
check('Fly starts flying', await value('P.fly'));
check(
  'and Jump and Run are Up and Down now',
  (await text(act('jump'))) === 'Up' && (await text(act('run'))) === 'Down',
);
const height = await value('P.p.y');
await down(1, act('jump'));
await tick(10);
await up(1);
const high = await value('P.p.y');
check('Up goes up', high > height + 2);
await down(1, act('run'));
await tick(6);
await up(1);
check('Down goes down', (await value('P.p.y')) < high - 1);
await tap(act('fly'));
check('Land ends it', !(await value('P.fly')));
await tap(act('view'));
check('View shows yourself', await value('S.third'));
await tap(act('view'));

// ---- powers ----
await command('give me fire powers');
await command('remove my snowcrown');
await there(`P.powers = P.powers.filter((owned) => owned.key === 'fire'); P.powers.forEach((owned) => (owned.level = 9));
  (await import('/js/ui/power-hud.js')).drawPowerHud(); step(0.05);`);
for (const slot of [0, 1, 2]) {
  await tap(power(slot));
  await tick();
  const waits = await there(
    `const a = await import('/js/player/abilities.js'); return a.moveWait(a.activePower(), ${slot});`,
  );
  check(`power ${slot + 1} is used with its button`, waits > 0, waits);
}
check(
  'a button shows how long to wait',
  await page.evaluate(() => document.querySelectorAll('.power i').item(1).offsetHeight > 0),
);
await tap(power(3));
check('the ultimate says what it needs', await page.evaluate(() => /level 10/.test(window.__said.at(-1))));
await there('P.powers.forEach((owned) => (owned.level = 10)); P.fx = {}; step(0.05);');
await tap(power(3));
await tick();
check(
  'the ultimate works from level 10',
  await there(
    `const a = await import('/js/player/abilities.js'); return a.moveWait(a.activePower(), 3) > 0;`,
  ),
);
await shot('fire');

await command('give me gloomroot powers');
await there(
  `P.powers = P.powers.filter((owned) => owned.key === 'gloomroot'); (await import('/js/ui/power-hud.js')).drawPowerHud();`,
);
await stand();
await there('P.pitch = -0.9; P.fx = {}; step(0.05);');
const moss = await value('W.moss.size');
await down(1, power(2));
await tick(10);
const grown = (await value('W.moss.size')) - moss;
await up(1);
const stopped = await value('W.moss.size');
await tick(10);
check(
  'a move that is held works as long as the finger stays',
  grown > 0 && (await value('W.moss.size')) === stopped,
  grown,
);

// ---- typing ----
await page.tap('#b-cmd');
const bar = await page.locator('#say').boundingBox();
check('the command bar is above where the keyboard comes', bar.y + bar.height < 820 / 2, bar);
await page.fill('#cmd', 'make it night');
await shot('typing');
await page.tap('#say .go');
await page.tap('#b-cmd');
await page.tap('#say-last');
check('Last brings the last command back', (await page.inputValue('#cmd')) === 'make it night');
await page.tap('#say-close');
check('Close closes the bar', await page.isHidden('#say'));
await command('give me snowcrown powers');
await there(
  `P.powers = P.powers.filter((owned) => owned.key === 'snowcrown'); P.fx = {}; (await import('/js/ui/power-hud.js')).drawPowerHud(); step(0.05);`,
);
await tap(power(0));
check(
  'a power that asks for text opens its box, ready to type',
  await page.evaluate(() => document.activeElement.matches('#modal input')),
);
check(
  'and explains it with buttons',
  /tap Hit/.test(await text('#modal')) && !/punch|right-click/i.test(await text('#modal')),
);
await page.locator('#modal button:has-text("Back to game")').tap();
await page.tap('#b-menu');
await page.locator('#modal button:text-is("Help")').tap();
const help = await text('#modal');
check(
  'the help is about the buttons',
  /Slide your thumb/.test(help) && !/WASD|click|\b[ZXCHJPKN]\b/.test(help),
  help.match(/.{30}(WASD|click|\b[ZXCHJP]\b).{20}/g),
);
await page.locator('#modal button:has-text("Back to game")').tap();

await there(
  `(await import('/js/ui/contract-card.js')).showContract({ i: 1, by: 'Sam', n: 'home' }, 9, (yes) => (window.__signed = yes));`,
);
check(
  'a contract names no keys',
  /Sign.*Refuse/.test(await text('#contract')) && !/\(/.test(await text('#contract')),
);
for (const [width, height] of [
  [1180, 820],
  [820, 1180],
]) {
  await page.setViewportSize({ width, height });
  await page.evaluate(() => (window.__signed = null));
  await page.locator('#contract .go').tap();
  check(`and can be signed with a tap: ${width} wide`, await page.evaluate(() => window.__signed === true));
}
// ---- made of Gloomroot: Run is for sinking (player/domain-powers.js) ----
await page.setViewportSize({ width: 1180, height: 820 });
await command('survival mode');
await command('no mobs at night');
await command('give me gloomroot powers level 10');
await stand();
await tick(10);
await tap(power(3));
await tick(60);
await stand();
await tick(10);
await tap('#pow .turn');
await tick(5);
const heard = await page.evaluate(() => window.__said.slice(-1)[0]);
check('the message names the buttons', /hold Sink.*tap Come out/i.test(heard) && !/Shift/.test(heard), heard);
check('the Run button says Sink', (await text(act('run'))) === 'Sink', await text(act('run')));
await shot('sink');
await down(1, act('run'));
await tick(8);
await up(1);
await tick(2);
check('holding it sinks', await value('!!P.sunk'));
check('and now it says Come out', (await text(act('run'))) === 'Come out', await text(act('run')));
const from = await value('P.p.toArray()');
await down(2, pad('KeyW'));
await tick(20);
await shot('underground');
await up(2);
const gone = await value('P.p.toArray()');
check('the arrows move you below', Math.hypot(gone[0] - from[0], gone[2] - from[2]) > 6, [from, gone]);
await down(1, act('run'));
await tick(12);
await up(1);
await tick(2);
check('it brings you out', (await value('!P.sunk')) && (await text(act('run'))) === 'Sink');
// ---- telling the moss and the plants, in your own dimensions ----
await command('give me plant powers level 10');
for (const [kind, name, id] of [
  ['gloom', 'Tell the moss', '#moss'],
  ['garden', 'Tell the plants', '#plants'],
]) {
  await page.evaluate(async (which) => {
    const { openPocket } = await import('/js/world/pockets.js');
    const { pocketMiddle } = await import('/js/world/pocket-land.js');
    const { playerId } = await import('/js/core/identity.js');
    const [x, y, z] = pocketMiddle(openPocket(playerId(), which, 'Me'));
    window.__nlc.P.p.set(x + 0.5, y + 0.05, z + 0.5);
  }, kind);
  await tick(5);
  await page.locator(`#pow button:text-is("${name}")`).tap();
  check(`a button opens the box: ${name}`, (await page.locator(id).count()) === 1);
  check('and no key is named beside it', !/\bP:/.test(await text('#pow')), await text('#pow'));
  await page.locator('#modal button:has-text("Back to game")').tap();
}
check('no errors on the page', !game.errors.length, game.errors);
await game.close();

// ---- with a mouse nothing changes ----
const desk = await openGame('src', { width: 960, height: 600 });
await desk.page.click('#quick');
check('with a mouse there are no touch buttons', await desk.page.isHidden('#touch'));
check(
  'nor Last and Close',
  !(await desk.page.locator('#say-close').evaluate((button) => button.checkVisibility())),
);
await desk.close();

const failed = results.filter((passed) => !passed).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
