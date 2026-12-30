/*
 * Plant power test: poison ivy, growing things, healing herbs and the plant domain with its fighting plants.
 *
 * What: checks the power the way a player meets it. Two players are in tests/multiplayer.mjs.
 * How: see tests/snow-arena.mjs. Run with `node tests/plants.mjs`. Prints one line per check and exits with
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
await choose('Thornbloom');
check(
  'anybody can choose it at the PowerSchool, at level 1',
  (await state('P.powers[0]?.key + P.powers[0]?.level')) === 'plant1',
);

await run('G.set.mobsBite = false; G.time = 0.3');

// ---- Z ----
await arena(-0.15);
await spawn('zombie', 200.5, 206);
await tick(1);
await run('window.__victim = E.mobs[0]');
await key('KeyZ');
await tick(2);
check('Z poisons the creature you look at', await state('(E.mobs[0].flags & 768) === 768'), await said());
check(
  'it is wound in ivy, not ice',
  await state('!!E.mobs[0].g.userData.vines && !E.mobs[0].g.userData.ice'),
);
check('poison gives no frost boost', (await state('P.rush.length')) === 0);
const health = await state('E.mobs[0].hp');
await tick(100);
check('it loses health', (await state('E.mobs[0].hp')) < health * 0.55);
await tick(110);
check('and dies within 10 seconds', await state('window.__victim.gone === true'));
await run('P.fx["move0:plant"] = 0');
await key('KeyZ');
check('without a target Z says so', /to poison them/.test(await said()), await said());

// ---- X ----
await arena();
const flat = await state('hash()');
for (const [text, name] of [
  ['tree house', 'Living hedge'],
  ['giant flower', 'Rose petals'],
  ['hedge maze', 'Living hedge'],
  ['mushroom', 'Rose petals'],
  ['fly trap', 'Sun petals'],
  ['castle', 'Dew window'],
  ['spider', 'Living hedge'],
  ['hello marco words', 'Rose petals'],
]) {
  await build(text, 1);
  await key('KeyR');
  await buildIt();
  await tick(210, 0.1);
  check(
    `X grows "${text}" out of plants`,
    (await state(`names()['${name}'] || 0`)) > 0 && !(await state(`names()['Snow bricks'] || 0`)),
    [await said(2), await state('names()')],
  );
  await say('clear my plants');
  check(`and "clear my plants" takes it away (${text})`, (await state('hash()')) === flat, await said());
}

// ---- C ----
await arena();
await run('P.hp = 5; P.fx.red = 0.3');
await page.evaluate(async () => (await import('/js/player/snowcrown.js')).beFrozen('Sam', 10, true));
await tick(10);
check(
  'poison ivy from somebody else hurts',
  (await state('P.hp')) < 5 && (await state('P.coreIvy')) === true,
);
await key('KeyC');
await tick(110);
check(
  'C ends the poison and heals about 9',
  await state('!(P.fx.core > 0) && P.hp > 12 && P.hp < 17'),
  await state('P.hp'),
);
await page.evaluate(async () => (await import('/js/player/snowcrown.js')).beFrozen('Sam', 10, true));
await tick(210);
check('without medicine it knocks you out', /bonked by Sam.s poison ivy/.test(await said(3)), await said(3));

// ---- H ----
await arena(-0.15);
const before = await state('hash()');
await key('KeyH');
check('the domain needs level 10', /level 10/.test(await said()), await said());
await run('P.powers[0].level = 10; P.fx["move3:plant"] = 0');
await spawn('cow', 194.5, 204);
await spawn('zombie', 206.5, 204);
await run(`window.__cow = E.mobs.find((m) => m.k === 'cow'); window.__zombie = E.mobs.find((m) => m.k === 'zombie');
  window.__zombie.order = { do: 'stay' }; window.__full = window.__zombie.hp;`);
await key('KeyH');
await tick(75);
check(
  'H grows a garden',
  await state(
    `names()['Garden heart'] === 1 && names()['Living hedge'] > 300 && W.realms[0]?.kind === 'garden'`,
  ),
  [await said(2), await state('names()')],
);
await tick(40);
check(
  'giant plants bite an enemy',
  await state('window.__zombie.gone || window.__zombie.hp < window.__full'),
);
await tick(300);
check('until it is gone', await state('window.__zombie.gone === true'));
check(
  'peaceful creatures are left alone',
  await state('!window.__cow.gone && window.__cow.hp === window.__cow.t.hp'),
);
check('the owner is left alone', await state('P.hp === 20 && P.caught === 0'));
await run('window.__nlc.saveWorld()');
check(
  'the garden is never saved',
  await state(`!G.world.edits.some(([, b]) => /Living hedge|Garden heart/.test(BLOCKS[b]?.n || ''))`),
);
await key('KeyH');
await tick(4);
check(
  'H again puts everything back',
  (await state('hash()')) === before && (await state('W.realms.length')) === 0,
);
await tick(8);
await key('KeyH');
await tick(4);
check('the next one needs a minute', /ready in \d+ seconds/.test(await said()), await said());

// ---- somebody else's domain ----
await arena();
await run('P.fx = {}; P.freed = 0');
await key('KeyH');
await tick(75);
await run('W.realms[0].uid = 12345; P.hp = 10');
check('it opened', await state('W.realms.length === 1'));
{
  // Friends only count the time, so the realm of somebody who isn't here stays open.
  await page.evaluate(async () => {
    (await import('/js/core/state.js')).NET.client = true;
  });
  await tick(60);
  check(
    'caught in one you lose no health just by being there',
    await state('P.caught > 0 && P.hp >= 10'),
    await state('[P.caught, P.hp]'),
  );
  await run('P.hp = 20');
  await page.evaluate(async () => (await import('/js/player/plants.js')).beBitten('Sam'));
  await tick(2);
  check('but a bite hurts and holds you', await state('P.hp < 17 && P.fx.freeze > 1'), await state('P.hp'));
  await page.evaluate(async () => {
    (await import('/js/core/state.js')).NET.client = false;
  });
  await tick(4);
}

await finish();
