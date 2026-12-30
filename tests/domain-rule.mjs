/*
 * The rule of every domain: everybody's abilities work inside it, except that Singularity can't teleport.
 *
 * What: checks moves, running and passive powers in somebody else's domain, in your own, and afterwards.
 * How: see tests/snow-arena.mjs. A made-up friend owns the domains. Between real players:
 *   tests/singularity-friends.mjs. Run with `node tests/domain-rule.mjs`. Exits with code 1 if any check failed.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

const open = (kind, uid = 4242, x = 200.5) =>
  run(
    `window.__nlc.NET.client = true; W.realms = [{ id: ++window.__id, kind: '${kind}', uid: ${uid}, p: new THREE.Vector3(${x}, 61, 200.5), r: 100, left: 500, before: new Map(), queue: [], heart: -1 }];`,
  );
const close = async () => {
  await run('W.realms = []; window.__nlc.NET.client = false; P.caught = 0; P.freed = 0;');
  await tick(2);
};
const ready = () => run(`for (const name in P.fx) if (name.startsWith('move')) P.fx[name] = 0;`);
const use = (power) => run(`P.active = P.powers.findIndex((p) => p.key === '${power}');`);

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await run('window.__id = 70;');
for (const power of ['fire', 'singularity', 'mimic', 'fly', 'rocket fists', 'gloomroot']) {
  await say(`give me ${power} powers level 10`);
}
await arena();
check(
  'the test has its powers',
  await state(
    `['fire', 'singularity', 'mimic', 'fly', 'rocketfists', 'gloomroot'].every((k) => P.powers.some((p) => p.key === k))`,
  ),
  await state('P.powers.map((p) => p.key)'),
);

for (const kind of ['frost', 'garden', 'gloom']) {
  await arena();
  await open(kind);
  await tick(3);
  await use('fire');
  for (const [slot, code] of ['KeyZ', 'KeyX', 'KeyC', 'KeyH'].entries()) {
    await ready();
    await key(code);
    check(
      `${code} works in somebody's ${kind} domain`,
      await state(`P.fx['move${slot}:fire'] > 0`),
      await said(3),
    );
    await tick(2);
  }
  await close();
}

// ---- what was running already ----
await arena();
await use('rocketfists');
await key('KeyZ');
await run(
  `P.fx.foresight = 60; P.fx.soar = 9; P.fx.surge = 9; P.rush = [50]; P.fly = true; P.p.y = 70; P.effects = {};`,
);
await say('turn me into a fox');
check('you are a fox before', await state('!!P.form'), await said());
await open('garden');
await tick(3);
check(
  'running abilities go on',
  await state('P.fx.foresight > 0 && P.fx.soar > 0 && P.rush.length > 0 && !!P.form'),
  await state('[P.fx.foresight, P.fx.soar, P.rush, P.form]'),
);
check('so does flying with a power', await state('P.fly'));
check('the power panel says nothing of it', !/Canceled/.test(await page.textContent('#pow')));
await say('turn back');
await run('P.fx.tired = 0;');
await say('turn me into a fox');
check('you can change shape in there', await state('!!P.form'), await said());
await say('turn back');
await tick(2);
await use('fly');
await run('P.fly = true; P.p.set(200.5, 61, 299);');
await tick(1);
await run('P.p.z = 310;');
await tick(260);
check(
  'flying doesn\u2019t get you out once it has caught you',
  await state('P.caught > 0 && P.p.distanceTo(W.realms[0].p) <= 100'),
  await state('[P.caught, P.p.toArray()]'),
);
await close();

// ---- a Demon ----
await arena();
const strong = () => page.evaluate(async () => (await import('/js/player/effects.js')).hasEffect('strength'));
const uid = await state('window.__nlc.store.player');
await run(`G.world.demons = [[${uid}, 'Me', 600]]; window.__nlc.NET.demons = G.world.demons;`);
check('a Demon is strong', await strong());
await open('frost');
await tick(3);
check('also in somebody\u2019s domain', await strong());
await close();
await run('G.world.demons = []; window.__nlc.NET.demons = [];');

// ---- the energy eye ----
await say('give me the energy eye');
await arena();
await open('frost');
await tick(3);
check('the energy eye still warns before a domain catches you', await state('P.caught === 0 && !!S.danger'));
await tick(240);
check('then it catches you', await state('P.caught > 0'));
await key('KeyJ');
await tick(2);
check('J slows down time in there', /Time is slow/.test(await page.textContent('#pow')), await said());
await key('KeyJ');
await run('P.hp = 20; P.fx.safe = 0;');
await page.evaluate(async () => {
  const { seeComing } = await import('/js/player/eye.js');
  seeComing('Sam', () => (window.__landed = 1));
});
check('and the eye still catches attacks', await state('!window.__landed'));
await close();

// ---- one inside another ----
await arena();
await open('frost');
await tick(2);
await page.evaluate(async () => {
  const { toggleRealm } = await import('/js/world/frost-realm.js');
  window.__second = toggleRealm({ uid: 99, p: window.__nlc.P.p }, 'garden');
});
check(
  'nobody can open a domain inside another one',
  await state('W.realms.length === 1 && /too close/.test(window.__second)'),
  await state('window.__second'),
);
await close();

// ---- your own ----
await arena();
await open('frost', await state('window.__nlc.store.player'));
await tick(3);
await ready();
await use('fire');
await key('KeyZ');
check('in your own domain your abilities work', await state(`P.fx['move0:fire'] > 0`), await said());
await run(
  `P.marks = [{ n: 'Far', p: [230.5, 61, 230.5], d: W.dimension }]; window.__nlc.NET.client = false;`,
);
const send = async () => {
  await use('singularity');
  await ready();
  await run('window.__said.length = 0;');
  await key('KeyX');
  await page.fill('#mark-where', 'Far');
  await page.click('#modal button:has-text("Send")');
};
await run('window.__nlc.NET.client = true;');
await send();
check('but Singularity can\u2019t teleport there', /can.t teleport into/.test(await said(3)), await said(3));
check('you stay where you were', await state('P.p.x < 205'));
await page.evaluate(async () => {
  (await import('/js/player/effects.js')).giveEffects(['home'], 1, 'a test');
});
check('nor with a potion of home', await state('Math.hypot(P.p.x - 200.5, P.p.z - 200.5) < 5'));

// ---- into one ----
await close();
await arena();
await run('window.__nlc.NET.client = false;');
await open('frost', 4242, 325.5);
await tick(2);
check('outside of it your abilities are your own', await state('P.caught === 0'));
await send();
check('nobody can be sent into one', /can.t teleport into/.test(await said(3)), await said(3));
await close();
await send();
await tick(2);
check('without a domain the teleport works', await state('P.p.x > 228'), await said(3));
await ready();
await use('fire');
await key('KeyZ');
check('and so does everything else', await state(`P.fx['move0:fire'] > 0`), await said());
await finish();
