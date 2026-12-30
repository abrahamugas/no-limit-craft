/*
 * Finding the portals of the private dimensions with the energy eye.
 *
 * What: every kind, close spellings, when the marker goes away, and what is said without a portal.
 * How: see tests/snow-arena.mjs. Run with `npm run test:portals`. Exits with code 1 if any check failed.
 * Careful: checks build on each other.
 */
import { arena, check, choose, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

const find = async (text) => {
  await run('S.target = null');
  await key('KeyI');
  await page.fill('#find', text);
  await page.click('#modal button:has-text("Find it")');
  await tick(1);
  return state('S.target && [S.target.n, ...S.target.p.toArray()].join()');
};
const enter = async () => {
  await run(
    'P.fx.portal = 0; const { door } = W.realms[0]; P.p.set(door.x - 1.5, door.y + 0.05, door.z + 0.5); P.yaw = Math.PI / 2;',
  );
  await tick(1);
  await page.keyboard.down('KeyW');
  await tick(14);
  await page.keyboard.up('KeyW');
  await tick(2);
};

await choose();
await key('KeyI');
check('without the energy eye there is no box to type it in', !(await page.isVisible('#find')));
await key('Escape');
await say('give me the energy eye');
await arena(0);
check(
  'without an open domain it says what to do',
  (await find('ice portal')) === null && /Open your Frost Realm/.test(await said()),
  await said(),
);

for (const [power, kind, name, spellings, openKey] of [
  ['snowcrown', 'frost', 'Frost Dimension portal', ['ice portal', 'Frost Portal', 'the snow portal'], 'KeyC'],
  [
    'plant',
    'garden',
    'Plant Dimension portal',
    ['plant portal', 'garden portal', 'thornbloom portal', 'thorn bloom portal'],
    'KeyH',
  ],
  [
    'gloomroot',
    'gloom',
    'Gloom Dimension portal',
    ['gloom root portal', 'gloomroot portal', 'gloom portal', 'Gloom Root Dimension'],
    'KeyH',
  ],
]) {
  await say(`give me ${power} powers level 10`, 2);
  await arena(0);
  await run(`P.active = P.powers.findIndex((p) => p.key === '${power}'); W.realms.length = 0;`);
  await key(openKey);
  await tick(80);
  const outside = await state(
    'W.realms[0] && [W.realms[0].door.x + 0.5, W.realms[0].door.y + 2.5, W.realms[0].door.z + 0.5].join()',
  );
  const seen = await find(spellings[0]);
  check(`${kind}: outside it is the portal of the open domain`, seen === `${name},${outside}`, [
    seen,
    outside,
    await said(),
  ]);
  await enter();
  check(`${kind}: the marker is gone after going in`, (await state('S.target')) === null);
  const [x, y, z] = await state('P.p.toArray()');
  await run(`P.fly = true; P.p.set(${x} + 900, 150, ${z} + 1200); P.v.set(0, 0, 0);`);
  await tick(1);
  const goal = `${name},${Math.floor(x) + 0.5}`;
  for (const words of [...spellings, 'portal', 'where I started']) {
    const target = await find(words);
    check(`${kind}: \u201c${words}\u201d in the finder`, target?.startsWith(goal), [
      target,
      goal,
      await said(),
    ]);
  }
  check(`${kind}: it says how far`, /portal: 15\d\d blocks away/.test(await said()), await said());
  await tick(2);
  check(
    `${kind}: the marker shows, also from far away`,
    /portal, 15\d\d blocks/.test(await page.textContent('#mark')) && (await page.isVisible('#mark')),
    await page.textContent('#mark'),
  );
  check(`${kind}: nobody is moved`, (await state('P.p.x')) > x + 800);
  const other = kind === 'frost' ? 'plant portal' : 'ice portal';
  check(
    `${kind}: another portal is not in here`,
    (await find(other)) === null && /You are in the/.test(await said()),
    await said(),
  );
  await find(spellings[0]);
  await run(`P.fly = false; P.p.set(${x}, 19.05, 253.5); P.v.set(0, 0, 0); P.fx.portal = 9;`);
  await tick(2);
  check(`${kind}: the marker goes away at the portal`, (await state('S.target')) === null, [
    await state('P.p.toArray()'),
    y,
  ]);
  await say('leave');
  await run('W.realms.length = 0; for (const name in P.fx) P.fx[name] = 0;');
}
await finish();
