/*
 * The private space inside a domain (O): nothing gets in except the domain's maker, until they let it.
 *
 * What: choosing a size and a place, who stays out and who may come in, what is stopped at its edge, and that it
 *   goes away with the domain. Alone here; between two real players in tests/private-space-friends.mjs.
 * How: see tests/snow-arena.mjs. Run with `node tests/private-space.mjs`. Exits with code 1 if any check failed.
 * Careful: checks build on each other.
 */
import {
  arena,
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

const far = (who) => state(`${who}.p.distanceTo(W.realms[0].space.p)`);
const press = (text) => page.click(`#modal button:has-text("${text}")`);

await choose();
await arena();
await key('KeyO');
check('O needs an open domain', /only possible inside your own open domain/.test(await said()), await said());
await key('KeyC');
await tick(80);

// ---- choosing it ----
await key('KeyO');
await press('Normal');
await press('Right here');
await tick(2);
check(
  'it never covers the heart, the way out',
  (await state('!W.realms[0].space')) && /way out/.test(await said()),
  await said(),
);

await run('P.p.set(200.5, 61, 180.5); P.yaw = 0; P.pitch = -0.5;');
await tick(2);
await key('KeyO');
await press('Small');
await press('Choose where');
await tick(2);
check('nothing is there before you punch', await state('!W.realms[0].space'));
await key('KeyQ');
await tick(2);
const spot = await state(
  'W.realms[0].space && { z: W.realms[0].space.p.z, y: W.realms[0].space.p.y, r: W.realms[0].space.r }',
);
check('a punch puts it where you look', spot && spot.z > 181 && spot.y === 61 && spot.r === 5, [
  spot,
  await said(),
]);
check('the punch breaks nothing', await state('names()[BLOCKS[3].n] >= 81 * 81'));
check('the power panel shows it', /Private space: only you/.test(await page.textContent('#pow')));

await key('KeyO');
await press('Move it');
await run('P.pitch = -1.5;');
await tick(1);
await key('KeyQ');
await tick(2);
check('it can be moved', (await far('P')) < 2, await far('P'));

// ---- who stays out ----
await run('P.p.copy(W.realms[0].space.p);');
await spawn('cow', 201.5, 181.5);
await spawn('zombie', 200.5, 183.5);
await run(
  `const golem = window.__nlc.spawn('cairnroot', 199.5, 61, 180.5, { owner: window.__nlc.store.player, born: 1 }); golem.jobs = [];`,
);
await run(`P.hp = 20;`);
let inside = 0;
for (let i = 0; i < 80; i++) {
  await tick(1);
  inside = Math.max(
    inside,
    await state(`E.mobs.filter((m) => m.p.distanceTo(W.realms[0].space.p) < 4.7).length`),
  );
}
check('a cow, a zombie and your own golem stay out', inside === 0 && (await state('E.mobs.length')) >= 2, [
  inside,
  await state('E.mobs.map((m) => [m.k, m.p.distanceTo(W.realms[0].space.p)])'),
]);
check('you stay in', (await far('P')) < 5);
check('and nothing hurt you', await state('P.hp === 20'), await state('P.hp'));

// ---- shots and explosions ----
const shoot = (options) =>
  page.evaluate(async (extra) => {
    const { shoot: fire } = await import('/js/entities/projectiles.js');
    const { P } = window.__nlc;
    fire(P.p.clone().add(new THREE.Vector3(0, 1.4, 9)), new THREE.Vector3(0, 0, -1), 20, {
      dmg: 4,
      col: '#ffffff',
      mob: 1,
      by: 'a test',
      ...extra,
    });
  }, options);
await run('E.mobs.length = 0; P.hp = 20; P.fx = {};');
await shoot({});
await tick(30);
check('a creature\u2019s shot stops at the edge', await state('P.hp === 20 && E.shots.length === 0'));
const explode = () =>
  page.evaluate(async () => {
    const { explode: bang } = await import('/js/entities/projectiles.js');
    bang(window.__nlc.P.p.clone().add(new THREE.Vector3(5.2, 0, 0)), 8, 6);
  });
await explode();
await tick(2);
check('an explosion outside does nothing inside', await state('P.hp === 20'), await state('P.hp'));

// ---- letting in ----
await say('let the animals in');
check('"let the animals in" works', /Wild creatures may come/.test(await said()), await said());
await run('E.mobs.length = 0; P.hp = 20; P.fx = {};');
await spawn('cow', 201.5, 181.5);
await tick(40);
check('a creature that may come in stays', (await far('E.mobs[0]')) < 5, await far('E.mobs[0]'));
check(
  'the cold doesn\u2019t reach it in there',
  await state('E.mobs[0].hp === E.mobs[0].t.hp'),
  await state('E.mobs[0].hp'),
);
await key('KeyO');
await press('Wild creatures');
await page.keyboard.press('Escape');
await tick(2);
check('and has to leave when you say so', (await far('E.mobs[0]')) >= 5, await far('E.mobs[0]'));
await say('let my golems in');
check(
  'the panel says who may come in',
  /you, your golems/.test(await page.textContent('#pow')),
  await page.textContent('#pow'),
);
await say('let nobodyhere in');
check('an unknown name is said', /There is no/.test(await said()), await said());

// ---- somebody else's ----
const other = (ok) =>
  run(`window.__nlc.NET.client = true; const s = W.realms[0]; window.__mine = window.__mine || s;
    W.realms = [{ ...s, uid: 4242, before: new Map(), queue: [], heart: -1, space: { p: s.space.p, r: 5, ok: [${ok}], lets: 0 } }];
    P.p.copy(s.space.p); P.hp = 20; P.fx = {}; P.caught = 0; P.freed = 0;`);
await other('');
await tick(3);
check(
  'you can\u2019t be in somebody else\u2019s',
  (await far('P')) >= 5 && /private space/.test(await said(3)),
  [await far('P'), await said(3)],
);
const uid = await state('window.__nlc.store.player');
await other(uid);
await tick(20);
check('until they let you', (await far('P')) < 5);
check(
  'and then the domain doesn\u2019t wear you down in there',
  await state('P.hp === 20 && P.caught > 0'),
  await state('[P.hp, P.caught]'),
);
await run('window.__nlc.NET.client = false; W.realms = [window.__mine]; P.caught = 0;');

// ---- words, and the end ----
await say('remove my private space');
check('"remove my private space"', await state('W.realms.length === 1 && !W.realms[0].space'), await said());
await run('P.p.set(200.5, 61, 170.5);');
await say('make a big private space');
check('"make a big private space"', await state('W.realms[0].space?.r === 16'), await said());
await run(`P.fx['move2:snowcrown'] = 0;`);
await key('KeyC');
await tick(3);
check('it goes away with the domain', await state('W.realms.length === 0'));
await finish();
