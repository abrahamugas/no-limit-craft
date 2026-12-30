/*
 * Plant orders test: P inside your own plant domain, and what the garden does when it is told.
 *
 * What: checks every kind of order the way a player types it.
 * How: see tests/snow-arena.mjs. Between two players: tests/plant-orders-friends.mjs. In your own dimension:
 *   tests/pocket-orders.mjs. Run with `node tests/plant-orders.mjs`. Exits with code 1 if any check failed.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, spawn, state, tick } from './snow-arena.mjs';

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await page.evaluate(async () => {
  window.__me = (await import('/js/core/identity.js')).playerId();
});
await run('G.set.mobsBite = false; G.time = 0.3;');
await arena(0);
const box = () => page.locator('#plants').count();
await say('give me plant powers level 10');
await key('KeyP');
await tick();
check(
  'outside the domain P says what is missing',
  (await box()) === 0 && /plants only listen/i.test(await said()) && /press h/i.test(await said()),
  await said(),
);
await run('P.fx = {}; P.cool = 0;');
await key('KeyH');
await tick(75);
check('the domain is open', await state("W.realms[0]?.kind === 'garden'"), await said());
await key('KeyP');
await tick();
check('P opens the box in your domain', (await box()) === 1, await said());
check(
  'the box has ideas to tap',
  (await page.locator('#modal button:has-text("grow a plant fighter")').count()) === 1,
);
await page.keyboard.press('Escape');

const order = async (text, ticks = 3) => {
  await run('P.fx.ice = 0');
  await key('KeyP');
  await page.fill('#plants', text);
  await page.click('#modal button:has-text("Do it")');
  await page.waitForTimeout(60);
  await tick(ticks);
};
const only = async (kind, x = 204.5, z = 206) => {
  await run('E.mobs = []; P.hp = 20;');
  await spawn(kind, x, z);
  await run(`E.mobs.find((m) => m.k === '${kind}').hp = 1e4;`);
};
const mob = (kind) => `E.mobs.find((m) => m.k === '${kind}')`;

// ---- holding ----
await only('cow');
await order('grab the cow');
check('it holds a creature', await state(`${mob('cow')}.st.freeze > 5`), await said());
check(
  'it speaks of the garden',
  /garden/i.test(await said()) && !/\b(ice|moss)\b/i.test(await said()),
  await said(),
);
await order('let it go');
check('it lets go', await state(`!(${mob('cow')}.st.freeze > 0.1)`), await said());
await order('wrap the cow in vines');
check('also in other words', await state(`${mob('cow')}.st.freeze > 5`), await said());
await order('let it go');

// ---- healing ----
await run('P.hp = 5;');
await order('heal me');
check('it heals', await state('P.hp > 14'), await said());

// ---- building ----
await run('E.mobs = [];');
const countLeaves = "(names()['Living hedge'] || 0)";
const before = await state(countLeaves);
await order('make a wall');
check('a wall waits for a punch', (await state(countLeaves)) === before, await said());
await page.evaluate(async () => (await import('/js/player/tools.js')).hit());
await tick(80);
check('it builds out of plants', (await state(countLeaves)) > before + 10, [await said(3)]);
await order('clear my plants', 10);
check('"clear my plants" takes the build away', (await state(countLeaves)) === before, await said());

// ---- fighters ----
const fighters = "E.mobs.filter((m) => m.k === 'snapling')";
await order('grow a plant fighter');
check(
  'it grows a fighter that is yours',
  await state(`${fighters}.length === 1 && ${fighters}[0].owner === window.__me`),
  await said(),
);
await spawn('zombie', 212.5, 212.5);
await run(`${mob('zombie')}.order = { do: 'stay' }; window.__victim = ${mob('zombie')};`);
await spawn('cow', 203.5, 203.5);
await run(`window.__cow = ${mob('cow')}; W.realms[0].rests = { ['c' + window.__victim.id]: 1e9 };`);
await tick(160);
check(
  'it goes after a monster by itself',
  await state('window.__victim.gone === true'),
  await state('window.__victim.hp'),
);
check(
  'and leaves peaceful creatures alone',
  await state('!window.__cow.gone && window.__cow.hp === window.__cow.t.hp'),
);
await order('grow 3 plant monsters');
check('several at once', await state(`${fighters}.length === 4`), await state(`${fighters}.length`));
await order('grow an army of plants');
check('five at most', await state(`${fighters}.length === 5`), await state(`${fighters}.length`));
check(
  'they are no golems or servants',
  await page.evaluate(async () => {
    const { servantsOf, golemsOf } = await import('/js/entities/servants.js');
    const { guardiansOf } = await import('/js/entities/guardians.js');
    return (
      !servantsOf(window.__me).length && !golemsOf(window.__me).length && !guardiansOf(window.__me).length
    );
  }),
);
await run(`${fighters}.forEach((m) => (m.life = 0.01));`);
await tick(3);
check('they go away when their time is over', await state(`${fighters}.length === 0`));

// ---- anything else ----
await run('G.time = 0.3; E.mobs = [];');
await order('make it night');
check('other words are ordinary commands', await state('G.time > 0.7 || G.time < 0.25'), await said());
await order('spawn 3 cows', 6);
check('also for creatures', await state("E.mobs.filter((m) => m.k === 'cow').length >= 3"), await said());
await order('blorp the wizzle');
check('nonsense is answered', (await said()).length > 5, await said());
await order('close the domain', 10);
check('it closes the domain', await state('W.realms.length === 0'), await said());
await finish();
