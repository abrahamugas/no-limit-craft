/*
 * Switching test: using one power never locks another one.
 *
 * What: every move of every power is used, then the player presses B. The other power's move on the same key has to
 *   be ready at once, and the first power has to work again after its own waiting time. Also the domains, which
 *   have a rest of their own, and riding the storm while another power is chosen.
 * How: one browser page on a flat stone floor. Time is moved with __nlc.step(dt). Run with `npm run test:switching`.
 *   Prints one line per check and exits with code 1 if any failed.
 * Careful: a move is "used" when the bar in the power panel shows a wait, which is what the player sees as well.
 */
import { openGame } from './harness.mjs';
import { POWERS, BOOSTS } from '../src/js/data/powers.js';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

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
const said = (count = 1) => page.evaluate((n) => window.__said.slice(-n).join(' | '), count);
const key = (code) => page.keyboard.press(code);
const KEYS = ['KeyZ', 'KeyX', 'KeyC', 'KeyH'];

/** Is the move on this key recharging, as the panel shows it? */
const isWaiting = async (slot) => {
  await tick(1, 0.01);
  return page.evaluate((n) => parseFloat(document.querySelectorAll('#pow .mv > i')[n].style.width) > 0, slot);
};
/** Let the waiting times run out. Only the player's own clock moves, because drawing 200 frames takes long. */
const waitLong = () =>
  page.evaluate(async () => {
    const { stepPlayer } = await import('/js/player/movement.js');
    for (let i = 0; i < 320; i++) stepPlayer(0.5);
  });
/** A fresh floor, seven bears ahead, nothing waiting, and these powers at level 10 with the first one chosen. */
const start = async (...powers) => {
  await run(`E.mobs = []; P.fx = {}; P.cool = 0; P.fly = false; P.hp = 20; P.form = null; P.sel = 0;
    for (let x = 176; x < 226; x++) for (let z = 176; z < 226; z++) for (let y = 60; y < 79; y++)
      W.vox[at(x, y, z)] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.16; P.active = 0;
    P.powers = ${JSON.stringify(powers)}.map((power) => ({ level: 10, xp: 0, from: 'given', ok: 1, ...power }));
    for (const [x, z] of [[200.5, 206], [202, 202.5], [201.5, 206.5], [199.5, 207], [200.5, 208], [202, 208], [199, 209]]) {
      const m = window.__nlc.spawn('bear', x, 61, z, { hp: 400 }); m.yaw = 0; m.order = { do: 'stay' }; }`);
  await page.evaluate(async () => (await import('/js/ui/power-hud.js')).drawPowerHud());
  await tick(2, 0.02);
};
const active = () => state('P.powers[P.active].key');

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await page.evaluate(() => window.__nlc.runCommand('make me headmaster'));
await page.evaluate(() => window.__nlc.runCommand('creative mode'));
await tick(4);

// ---- every power ----
// These only open a box, load a rocket or are held down, so they have no wait to share. Domains and rides are below.
const NO_WAIT = [
  'shape',
  'snowbuild',
  'plantbuild',
  'alchemake',
  'potions',
  'marks',
  'demon',
  'loadquick',
  'loadmiddle',
  'loadheavy',
  'moss',
  'raise',
  'copy',
  'realm',
  'garden',
  'gloomdomain',
  'serpent',
  'stormeye',
];
const powers = Object.entries({ ...POWERS, ...BOOSTS }).filter(([, power]) => power.moves.length);
for (const [powerKey, { n, moves }] of powers) {
  const wrong = [];
  // Its three neighbours on the same keys: fire, or wind for fire itself.
  const other = powerKey === 'fire' ? 'wind' : 'fire';
  for (const [slot, [name, kind]] of moves.entries()) {
    if (NO_WAIT.includes(kind)) {
      continue;
    }
    await start({ key: powerKey }, { key: other });
    if (kind === 'rewind') {
      await tick(20);
      await run('P.p.x += 3; P.hp = 5;');
    }
    await key(KEYS[slot]);
    const used = await isWaiting(slot);
    await key('KeyB');
    const switched = (await active()) === other;
    const free = !(await isWaiting(slot));
    await key(KEYS[slot]);
    const works = await isWaiting(slot);
    await key('KeyB');
    const own = await isWaiting(slot);
    await waitLong();
    const back = !(await isWaiting(slot));
    if (!(used && switched && free && works && own && back)) {
      wrong.push({ name, used, switched, free, works, own, back, said: await said(2) });
    }
    await page.evaluate(async () => (await import('/js/player/casting.js')).stopCasting());
    await tick(1, 21);
  }
  check(`${n}: using it leaves the other power ready`, !wrong.length, wrong);
}

// ---- typed powers ----
const TYPED = [
  ['A', 'flood'],
  ['B', 'dash'],
  ['C', 'mend'],
  ['D', 'quake'],
];
await start(
  { key: 'own', n: 'Fire', c: '#ff0000', m: TYPED },
  { key: 'own', n: 'Bubble', c: '#00ff00', m: TYPED },
  { key: 'fire' },
);
await key('KeyH');
const typed = [await isWaiting(3)];
await key('KeyB');
typed.push(await isWaiting(3));
await key('KeyB');
typed.push(await isWaiting(3));
check(
  'two typed powers and a built-in one of the same name each have their own',
  typed.join() === 'true,false,false',
  typed,
);

// ---- riding the storm ----
await start({ key: 'storm' }, { key: 'fire' });
await key('KeyH');
await tick(4);
await key('KeyB');
await key('KeyH');
check('H ends the cloud, also with the other power chosen', !(await state('P.storm')), await said());
check('and the other power is ready', !(await isWaiting(3)));
await key('KeyH');
check('and works', await isWaiting(3), await said());
await key('KeyB');
check('the storm itself recharges', (await active()) === 'storm' && (await isWaiting(3)));

// ---- domains ----
await start({ key: 'snowcrown' }, { key: 'plant' }, { key: 'gloomroot' });
const realm = () => state('W.realms[0]?.kind');
await key('KeyC');
await tick(20, 0.1);
check('the Frost Realm opens', (await realm()) === 'frost', await said());
await key('KeyC');
await tick(40, 0.1);
if (await realm()) {
  await key('KeyC');
  await tick(3);
}
check('and closes', !(await realm()), await said());
await key('KeyC');
await tick(2);
check('the next Frost Realm takes a minute', !(await realm()) && /ready in/.test(await said()), await said());
await key('KeyB');
await key('KeyH');
await tick(3);
check('but the Plant Domain opens at once', (await realm()) === 'garden', await said());
await tick(40, 0.1);
await key('KeyB');
await key('KeyH');
await tick(40, 0.1);
check('H with another power closes it first', !(await realm()), await said());
await key('KeyH');
await tick(3);
check('and then opens that power\u2019s own domain', (await realm()) === 'gloom', await said());
await tick(40, 0.1);
await key('KeyH');
await waitLong();
await key('KeyB');
await key('KeyC');
await tick(3);
check('after a minute the Frost Realm opens again', (await realm()) === 'frost', await said());

check('no errors in the page', !game.errors.length, game.errors);
await game.close();
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
