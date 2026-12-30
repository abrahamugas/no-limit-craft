/*
 * Frost Realm test: Snowcrown's C move, its castle, who it holds, and the ice that follows orders.
 *
 * What: checks the realm the way a player meets it.
 * How: see tests/snow-arena.mjs. Run with `node tests/frost-realm.mjs`. Prints one line per check and exits with
 *   code 1 if any failed.
 * Careful: checks build on each other.
 */
import {
  arena,
  check,
  choose,
  finish,
  key,
  order,
  page,
  run,
  said,
  say,
  spawn,
  state,
  tick,
} from './snow-arena.mjs';

// ---- C ----
await choose();
await arena(-0.15);
const before = await state('hash()');
await spawn('cow', 200.5, 210);
await spawn('zombie', 215.5, 200);
await key('KeyC');
await tick(80);
check(
  'C opens a castle of ice',
  await state(`names()['Realm ice'] > 500 && W.realms.length === 1`),
  await said(),
);
check('for ten minutes', Math.abs((await state('W.realms[0].left')) - 596) < 1);
const cow = await state(`E.mobs.find((m) => m.k === 'cow').hp / E.mobs.find((m) => m.k === 'cow').t.hp`);
check('everybody inside loses health', cow < 0.95 && cow > 0.8, cow);
await run(
  `E.mobs.find((m) => m.k === 'cow').p.set(200.5, 61, 355.5); E.mobs.find((m) => m.k === 'cow').v.set(0, 0, 30)`,
);
await tick(10);
check(
  'nobody gets out',
  (await state(`E.mobs.find((m) => m.k === 'cow').p.distanceTo(W.realms[0].p)`)) <= 156.1,
);
check('it reaches 156 blocks in every direction', (await state('W.realms[0].r')) === 156);
check('the owner is free and does not lose health', await state('P.caught === 0 && P.hp === 20'));
await run('window.__nlc.saveWorld()');
check(
  'the castle is never saved',
  await state(`!G.world.edits.some(([, b]) => /ealm/.test(BLOCKS[b]?.n || ''))`),
);

// ---- J ----
const pig = async () => {
  await run('E.mobs.length = 0');
  await spawn('zombie', 204.5, 203);
  await tick(1);
};
await order('make a wall');
check('"make a wall" shows it first', /wall is ready.*punch/i.test(await said()), await said());
await page.evaluate(async () => (await import('/js/player/tools.js')).hit());
await tick(120);
check('"make a wall" builds in ice', /finished|Wall|wall/.test(await said(3)), await said(3));
await order('melt my snow');
await pig();
await order('grab that zombie');
check('"grab that zombie" holds it', await state('E.mobs[0]?.st.freeze > 5'), await said());
await order('let it go');
check('"let it go" frees it', await state('!(E.mobs[0]?.st.freeze > 0)'), await said());
await order('throw everyone', 1);
check('"throw everyone" throws', await state('E.mobs[0]?.v.y > 5'), [
  await said(),
  await state('E.mobs[0]?.v.y'),
]);
await tick(60);
await order('make the zombies dance');
check(
  '"make the zombies dance" is an order, not a statue',
  (await state(`E.mobs[0]?.order?.do`)) === 'dance',
  await said(),
);
await run('P.rush = []');
await order('freeze the zombie');
check(
  '"freeze the zombie" is the same as X',
  await state('E.mobs[0]?.st.core > 4 && P.rush.length === 1'),
  await said(),
);
await pig();
await order('crush the nearest creature');
check('"crush" hurts', await state('(E.mobs[0]?.hp ?? 0) < 14'), [
  await said(),
  await state('E.mobs[0]?.hp'),
]);
await run('P.hp = 5');
await order('heal me');
check('"heal me" heals', (await state('P.hp')) > 14, await said());
await order('shield me');
check('"shield me" shields', await state('P.fx.safe > 5'), await said());
await order('blorp the wizzle');
check('nonsense gets a helpful answer', /didn.t understand/.test(await said()), await said());
// The claws of an earlier grab take eight seconds to melt.
await tick(90, 0.1);
await order('close the realm', 10);
check(
  'closing it brings every block back',
  (await state('hash()')) === before && (await state('W.realms.length')) === 0,
  await said(),
);
await key('KeyJ');
check(
  'the ice does not listen outside the realm',
  !(await page.isVisible('#ice')) && /only listens inside/.test(await said()),
  await said(),
);
await run('P.fx["move2:snowcrown"] = 0');
await key('KeyC');
check(
  'the next realm takes a minute',
  /ready in/.test(await said()) && (await state('W.realms.length')) === 0,
  await said(),
);

// ---- the heart ----
await run('P.fx["rest:frost"] = 0; P.fx["move2:snowcrown"] = 0');
await arena();
await key('KeyC');
await tick(80);
const heart = await state(`find('Realm heart')`);
check('there is a glowing heart in the castle', heart);
if (heart) {
  await run(
    `P.p.set(${heart[0]} + 0.5, ${heart[1]} - 0.5, ${heart[2]} - 2.5); P.yaw = 0; P.pitch = -0.15; P.fly = true`,
  );
  await tick(2);
  await key('KeyR');
  await tick(3);
}
check('a right click on it ends the realm', (await state('W.realms.length')) === 0, await said());

// ---- drawing it all ----
for (const mode of ['realistic graphics', 'pixel graphics']) {
  await say(mode);
  await run('P.fx["rest:frost"] = 0; P.fx["move2:snowcrown"] = 0');
  await key('KeyC');
  await tick(40);
  await run('P.fx["move2:snowcrown"] = 0');
  await key('KeyC');
  await tick(5);
}
await finish();
