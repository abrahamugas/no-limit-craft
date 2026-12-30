/*
 * The order boxes in your own private dimension: J for the ice, P for the moss and the plants.
 *
 * What: that each box opens there without an open domain, that orders work, and that nobody else's dimension obeys.
 * How: see tests/snow-arena.mjs. Run with `node tests/pocket-orders.mjs`. Exits with code 1 if any check failed.
 * Careful: checks build on each other.
 */
import { check, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await run('G.set.mobsBite = false; G.time = 0.3;');

/** Straight into a private dimension of this kind. `uid` 0 is your own. */
const enter = async (kind, uid = 0) => {
  await page.evaluate(
    async ([what, whose]) => {
      const { openPocket } = await import('/js/world/pockets.js');
      const { pocketMiddle } = await import('/js/world/pocket-land.js');
      const { playerId } = await import('/js/core/identity.js');
      window.__me = playerId();
      const [x, y, z] = pocketMiddle(openPocket(whose || playerId(), what, 'Somebody'));
      const { P, E } = window.__nlc;
      P.p.set(x + 0.5, y + 0.05, z + 0.5);
      P.v.set(0, 0, 0);
      P.yaw = 0;
      P.pitch = -0.1;
      P.fx = {};
      P.hp = 20;
      E.mobs = [];
    },
    [kind, uid],
  );
  await tick(10);
};
const beside = (kind) =>
  run(`const { x, y, z } = P.p; window.__nlc.spawn('${kind}', x + 3, y + 0.5, z + 5).hp = 1e4;`);
const mob = (kind) => `E.mobs.find((m) => m.k === '${kind}')`;
const order = async (button, id, text, ticks = 3) => {
  await run('P.fx.ice = 0');
  await key(button);
  await page.fill(id, text);
  await page.click('#modal button:has-text("Do it")');
  await page.waitForTimeout(60);
  await tick(ticks);
};
const count = (id) => page.locator(id).count();

for (const [kind, power, button, id, word, build] of [
  ['gloom', 'gloomroot', 'KeyP', '#moss', /moss/i, 'moss'],
  ['frost', 'snowcrown', 'KeyJ', '#ice', /ice/i, 'snow'],
  ['garden', 'plant', 'KeyP', '#plants', /garden/i, 'plants'],
]) {
  await enter(kind);
  await key(button);
  await tick();
  check(`${kind}: without the power there is no box`, (await count(id)) === 0);
  await say(`give me ${power} powers level 10`);
  await key(button);
  await tick();
  check(`${kind}: the box opens in your own dimension`, (await count(id)) === 1, await said());
  await page.keyboard.press('Escape');
  await beside('cow');
  await order(button, id, 'grab the cow');
  check(`${kind}: it holds a creature`, await state(`${mob('cow')}.st.freeze > 5`), await said());
  check(`${kind}: and says who did it`, word.test(await said()), await said());
  await order(button, id, 'let it go');
  await run('P.hp = 5;');
  await order(button, id, 'heal me');
  check(`${kind}: it heals you`, await state('P.hp > 14'), await said());
  await run('E.mobs = [];');
  await order(button, id, 'make a wall');
  const waiting = await said();
  await page.evaluate(async () => (await import('/js/player/tools.js')).hit());
  await tick(80);
  check(`${kind}: it builds`, /is finished/.test(await said(3)), [waiting, await said(3)]);
  await order(button, id, `clear my ${build}`, 10);
  await run('W.pockets.filter(Boolean).forEach((pocket) => (pocket.time = 0.3));');
  await order(button, id, 'make it night');
  check(
    `${kind}: other words still change the dimension`,
    await state(`W.pockets.find((pocket) => pocket?.kind === '${kind}').time > 0.6`),
    await said(),
  );
}

// ---- what belongs to one kind ----
await enter('gloom');
await order('KeyP', '#moss', 'grow a giant golem');
check(
  'gloom: a giant golem grows',
  await state("E.mobs.some((m) => m.k === 'cairnroot' && m.s > 2)"),
  await said(),
);
await run('E.mobs = [];');
await beside('cow');
const was = await state(`${mob('cow')}.p.toArray()`);
await order('KeyP', '#moss', 'swallow the cow', 1);
const now = await state(`${mob('cow')}.p.toArray()`);
const far = Math.hypot(now[0] - was[0], now[2] - was[2]);
check('gloom: the swallowed come out elsewhere, not too far away', far > 25 && far < 200, [was, now]);
await enter('garden');
await order('KeyP', '#plants', 'grow a plant fighter');
check('garden: a fighter grows', await state("E.mobs.some((m) => m.k === 'snapling')"), await said());

// ---- somebody else's ----
await enter('gloom', 12345);
await key('KeyP');
await tick();
check(
  'the moss of somebody else\u2019s dimension doesn\u2019t listen',
  (await count('#moss')) === 0 && /only listen/.test(await said()),
  await said(),
);
await finish();
