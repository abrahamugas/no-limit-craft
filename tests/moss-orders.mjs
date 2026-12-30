/*
 * Moss orders test: P inside your own Gloom Domain, and what the moss does when it is told.
 *
 * What: checks every kind of order the way a player types it.
 * How: see tests/snow-arena.mjs. Between two players: tests/moss-orders-friends.mjs. Run with
 *   `node tests/moss-orders.mjs`. Prints one line per check and exits with code 1 if any failed.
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
await arena();
await key('KeyP');
await tick();
const box = () => page.locator('#moss').count();
check('without Gloomroot P does nothing', (await box()) === 0);
await say('give me gloomroot powers level 10');
await key('KeyP');
await tick();
check('outside a domain P says what is missing', /press h/i.test(await said()), await said());
await run('P.fx = {}; P.cool = 0;');
await key('KeyH');
await tick(60);
check('the domain is open', await state("W.realms[0]?.kind === 'gloom'"), await said());
await key('KeyP');
await tick();
check('P opens the box in your domain', (await box()) === 1);
check(
  'the box has ideas to tap',
  (await page.locator('#modal button:has-text("grow a giant golem")').count()) === 1,
);
await page.keyboard.press('Escape');
check(
  'there is no new button on the screen, as the owner chose',
  (await page.locator('#pow button:has-text("tell the moss")').count()) === 0,
);

const order = async (text, ticks = 3) => {
  await run('P.fx.ice = 0');
  await key('KeyP');
  await page.fill('#moss', text);
  await page.click('#modal button:has-text("Do it")');
  await page.waitForTimeout(60);
  await tick(ticks);
};
const only = async (kind, x = 204.5, z = 206) => {
  await run('E.mobs = E.mobs.filter((m) => m.keep); P.hp = 20;');
  await spawn(kind, x, z);
  await run(`E.mobs.find((m) => m.k === '${kind}').hp = 1e4;`);
};
const mob = (kind) => `E.mobs.find((m) => m.k === '${kind}')`;

// ---- what the ice can ----
await only('zombie');
await order('grab the zombie');
check('it grabs', await state(`${mob('zombie')}.st.freeze > 5`), await said());
check(
  'it speaks of moss, not ice',
  /moss/i.test(await said()) && !/\bice\b/i.test(await said()),
  await said(),
);
await order('let it go');
check('it lets go', await state(`!(${mob('zombie')}.st.freeze > 0.1)`), await said());
await order('throw the zombie', 1);
check('it throws', await state(`${mob('zombie')}.p.y > 61.3`), await said());
await only('zombie', 215.5, 215.5);
await order('bring me the zombie', 1);
check('it brings', await state(`${mob('zombie')}.p.distanceTo(P.p) < 6`), await said());
await order('freeze the zombie');
check('to freeze is to hold', await state(`${mob('zombie')}.st.freeze > 5`), await said());
await order('crush the zombie');
check('it crushes', await state(`${mob('zombie')}.hp < 9990`), await said());
await run('P.hp = 5;');
await order('heal me');
check('it heals', await state('P.hp > 14'), await said());
await order('shield me');
check('it shields', await state('P.fx.safe > 4'), await said());
await run('E.mobs = [];');
const countMoss = "(names()['Gloomroot'] || 0)";
const beforeWall = await state(countMoss);
await order('make a wall');
check('a wall waits for a punch', (await state(countMoss)) === beforeWall, await said());
await page.evaluate(async () => (await import('/js/player/tools.js')).hit());
await tick(60);
check('it builds out of moss', (await state(countMoss)) > beforeWall + 10, await said());
await say('clear my moss', 10);
check('"clear my moss" takes the build away', (await state(countMoss)) === beforeWall, await said());

// ---- more than the ice ----
await only('sheep');
await order('corrupt the sheep');
check('it corrupts at once', await state(`${mob('sheep')}.owner === window.__me`), await said());
await only('cow');
await order('turn the cow into my servant');
check('also in other words', await state(`${mob('cow')}.owner === window.__me`), await said());
await only('zombie');
await run(`${mob('zombie')}.hp = ${mob('zombie')}.t.hp; P.hp = 10;`);
await order('drain the zombie', 1);
check(
  'it drains',
  await state(`!${mob('zombie')} || ${mob('zombie')}.hp < ${mob('zombie')}.t.hp * 0.7`),
  await said(),
);
check('and you get the health', await state('P.hp > 11.5'), await state('P.hp'));
await only('zombie');
const was = await state(`${mob('zombie')}.p.toArray()`);
await order('swallow the zombie', 1);
const now = await state(`${mob('zombie')}?.p.toArray()`);
check('it swallows and spits out elsewhere', now && Math.hypot(now[0] - was[0], now[2] - was[2]) > 25, [
  was,
  now,
]);
check('but still inside', await state(`${mob('zombie')}.p.distanceTo(W.realms[0].p) < 312`));
await run('E.mobs = [];');
const giants = "E.mobs.filter((m) => m.k === 'cairnroot' && m.s > 2)";
await order('grow a giant golem');
check(
  'it grows a giant golem',
  await state(`${giants}.length === 1 && ${giants}[0].owner === window.__me`),
  await said(),
);
await page.evaluate(async () => {
  window.__hurt = (await import('/js/entities/creatures.js')).hurtCreature;
});
await tick(2);
await run(`for (let i = 0; i < 9; i++) window.__hurt(${giants}[0], 1, 'spark');`);
await tick(1);
check('nine hits with Sparkstone don\u2019t break it', await state(`${giants}.length === 1`));
await run(`window.__hurt(${giants}[0], 1, 'spark');`);
await tick(1);
check('the tenth does', await state(`${giants}.length === 0`));
for (let i = 0; i < 7; i++) await order('grow a giant golem', 1);
check('five at most', await state(`${giants}.length === 5`), await state(`${giants}.length`));

// ---- anything else ----
await run('G.time = 0.5;');
await order('make it night');
check('other words are ordinary commands', await state('G.time > 0.7 || G.time < 0.25'), await said());
await run('E.mobs = [];');
await order('spawn 3 cows', 6);
check('also for creatures', await state("E.mobs.filter((m) => m.k === 'cow').length >= 3"), await said());
await order('golems come back');
check('golems listen to it too', /cairnroot/i.test(await said()), await said());
await order('blorp the wizzle');
check('nonsense is answered', (await said()).length > 5, await said());
await order('close the domain', 10);
check('it closes the domain', await state('W.realms.length === 0'), await said());
await finish();
