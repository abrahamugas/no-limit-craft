/*
 * Snowcrown test: building in snow, freezing, the boosts, healing and Crownfall.
 *
 * What: checks the power the way a player meets it. The Frost Realm has its own test, frost-realm.mjs.
 * How: see tests/snow-arena.mjs. Run with `node tests/snowcrown.mjs`. Prints one line per check and exits with
 *   code 1 if any failed.
 * Careful: checks build on each other.
 */
import {
  arena,
  build,
  buildIt,
  check,
  choose,
  finish,
  key,
  page,
  run,
  said,
  say,
  spawn,
  state,
  tick,
} from './snow-arena.mjs';

// ---- choosing it ----
await choose();
check(
  'anybody can choose Snowcrown at the PowerSchool',
  (await state('P.powers[0]?.key + P.powers[0]?.level')) === 'snowcrown1',
);
check(
  'you wear the crown',
  await run(
    `S.third = true; window.__nlc.step(0.05); const on = !!S.me.userData.crown; S.third = false; return on;`,
  ),
);

// ---- healing ----
await run('P.hp = 10; P.fx.red = 0.3');
await tick(80);
check('she heals 1 health every 2 seconds', Math.abs((await state('P.hp')) - 12) < 0.05, await state('P.hp'));

// ---- Z ----
const flat = await state('hash()');
await build('igloo');
check(
  'a typed design waits for a punch',
  (await state('hash()')) === flat && /punch to build/.test(await said()),
  await said(),
);
await key('KeyQ');
await buildIt();
await tick(20);
const partly = await state('hash()');
await tick(200, 0.1);
check(
  'it builds itself bit by bit',
  partly !== flat && (await state('hash()')) !== partly && /finished/.test(await said()),
  await said(),
);
check(
  'out of snow',
  (await state(`names()['Packed snow'] || names()['Snow brick'] || 0`)) > 0,
  await state('names()'),
);
await say('melt my snow');
check('"melt my snow" puts everything back', (await state('hash()')) === flat, await said());
for (const [text, name] of [
  ['spider', 'creature statue'],
  ['big tower', 'shape'],
  ['hello marco words', 'word with "words" at the end'],
]) {
  await build(text);
  await key('KeyR');
  await buildIt();
  await tick(210, 0.1);
  check(
    `a ${name} works too`,
    (await state('hash()')) !== flat && /finished/.test(await said()),
    await said(),
  );
  await say('melt my snow');
  check(`and it melts (${text})`, (await state('hash()')) === flat, await said());
}

await build('zorp');
check(
  'something nobody designed gets a best try',
  (await state('hash()')) === flat && /is ready/.test(await said(2)) && /best try/.test(await said()),
  await said(),
);

// ---- X ----
await arena(-0.15);
await spawn('zombie', 200.5, 206);
await tick(1);
await run('window.__victim = E.mobs[0]');
await key('KeyX');
await tick(2);
check(
  'X freezes the creature you look at',
  await state('E.mobs[0].st.core > 9 && (E.mobs[0].flags & 256) > 0'),
  await said(),
);
check(
  'each freeze gives a boost',
  (await state('P.rush.length')) === 1 &&
    /2% damage, \+5% speed, \+10% jump/.test(await page.textContent('#pow')),
  await page.textContent('#pow'),
);
const health = await state('E.mobs[0].hp');
await tick(100);
check('it loses health', (await state('E.mobs[0].hp')) < health * 0.55);
await tick(110);
check('and after 10 seconds it is gone', (await state('window.__victim.gone')) === true);
await key('KeyX');
check(
  'without a target X says so and can be used again',
  /Look at a creature/.test(await said()) && (await state('P.fx["move1:snowcrown"]')) < 0.5,
);
await run('P.rush = [60, 50, 3]');
await tick(80);
check('boosts add up and each has its own minute', (await state('P.rush.length')) === 2);
await run('P.rush = []');
const speedNow = async () => {
  await run('P.p.set(200.5, 61, 190.5)');
  await page.keyboard.down('KeyW');
  await tick(20);
  const speed = await state('Math.hypot(P.v.x, P.v.z)');
  await page.keyboard.up('KeyW');
  await tick(10);
  // Pressing W again at once would be a sprint.
  await page.waitForTimeout(400);
  return speed;
};
const slow = await speedNow();
await run('P.rush = [60, 60]');
const fast = await speedNow();
check('two freezes are 10% more speed', Math.abs(fast / slow - 1.1) < 0.01, [slow, fast]);

// ---- somebody freezes you ----
await arena();
await page.evaluate(async () => (await import('/js/player/abilities.js')).removePowers());
await page.evaluate(async () => (await import('/js/player/snowcrown.js')).beFrozen('Sam', 10));
await tick(100);
check(
  'being frozen drains and slows you',
  (await state('P.hp')) < 11 && (await state('P.hp')) > 7,
  await state('P.hp'),
);
await tick(105);
check(
  'until you are knocked out',
  /bonked by Sam/.test(await said(3)) && (await state('P.hp > 19 && !(P.fx.core > 0)')),
  await said(3),
);

// ---- H ----
await say('give me snowcrown powers');
await arena(-0.5);
await key('KeyH');
check('Crownfall needs level 10', /level 10/.test(await said()), await said());
await run('P.powers[0].level = 10');
for (const x of [198, 200, 202]) await spawn('golem', x + 0.5, 206);
for (const x of [198, 200, 202]) await spawn('cow', x + 0.5, 207);
await run('P.fx["move3:snowcrown"] = 0');
await key('KeyH');
await tick(26);
check(
  'Crownfall hits and freezes a crowd',
  (await state('E.mobs.every((m) => m.st.core > 0)')) && (await state('P.rush.length')) > 0,
  [await said(), await state('E.mobs.map((m) => [m.k, m.hp, m.st.core])')],
);
await tick(100);

await finish();
