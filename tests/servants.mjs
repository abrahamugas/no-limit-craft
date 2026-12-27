/*
 * Servants test: creatures and players that Gloomroot corrupts.
 *
 * What: creatures that stay in moss for ten seconds turn, take orders, are as tough as golems and can go free,
 *   and what happens to a player who is held in a friend's Gloom Domain.
 * How: see tests/snow-arena.mjs. Two real players are in tests/servants-friends.mjs. Run with
 *   `node tests/servants.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, spawn, state, tick } from './snow-arena.mjs';

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await say('give me gloomroot powers level 10');
await arena(-0.15);
const holdC = async (ticks = 12) => {
  await page.keyboard.down('KeyC');
  await tick(ticks);
  await page.keyboard.up('KeyC');
};
const zombie = "E.mobs.find((m) => m.k === 'zombie')";
const me = 'window.__me';
await run(`import('/js/core/identity.js').then((m) => (window.__me = m.playerId()));
  import('/js/entities/creatures.js').then((m) => (window.__hurt = m.hurtCreature));`);

// ---- a creature in the trap ----
await spawn('zombie', 200.5, 206.5);
await holdC();
check('C traps the zombie', await state(`!!${zombie}?.trap`), await state(`${zombie}?.p`));
await tick(160);
check('after 8 seconds it is still itself', await state(`${zombie} && !${zombie}.owner`));
check('but moss is creeping over it', await state(`(${zombie}.flags & 2048) > 0`));
await tick(60);
check('after 10 seconds it serves you', await state(`${zombie}?.owner === ${me}`), await said());
check('the cage opens', await state(`!${zombie}.trap`));
check('it looks mossy', await state(`(${zombie}.g?.userData.mossCount || 0) > 20`));
await tick(200);
check('it does not hurt you', await state('P.hp === 20'), await state('P.hp'));

// ---- what it does ----
await spawn('spider', 207, 200.5);
const spider = "E.mobs.find((m) => m.k === 'spider')";
for (let i = 0; i < 20; i++) {
  await run(`if (${spider}) ${spider}.mad = 8;`);
  await tick(10);
}
check('it fights your enemies', await state(`!${spider} || ${spider}.hp < ${spider}.t.hp`));
await run(`E.mobs = E.mobs.filter((m) => m.owner);`);
await say('all golems stay here');
await tick(5);
await run('P.p.set(200.5, 61, 225.5);');
const stood = await state(`${zombie}.p.toArray()`);
await tick(80);
const now = await state(`${zombie}.p.toArray()`);
check('it takes orders with the golems', Math.hypot(stood[0] - now[0], stood[2] - now[2]) < 4, [stood, now]);

// ---- how tough it is ----
const hurt = (how) => run(`window.__hurt(${zombie}, 500, ${how});`);
await hurt('undefined');
await tick(3);
check('a big hit does nothing', await state(`${zombie}?.hp === ${zombie}?.t.hp`));
for (let i = 0; i < 4; i++) await hurt("'spark'");
await tick(2);
check('four hits with Sparkstone are not enough', await state(`!!${zombie}`));
await hurt("'spark'");
await tick(2);
check('the fifth breaks it', await state(`!${zombie}`));

// ---- letting go ----
await arena(-0.15);
await spawn('zombie', 200.5, 206.5);
await holdC();
await tick(220);
check('another one turns', await state(`${zombie}?.owner === ${me}`));
await run('P.fx = {};');
await say('send all my golems away');
check('sending the golems away leaves servants', await state(`${zombie}?.owner === ${me}`), await said());
await say('free the cow');
check('it says so when you have no such servant', /no servant/i.test(await said()), await said());
await say('let the zombie go');
check('you can let it go by name', await state(`!!${zombie} && !${zombie}.owner`), await said());
await tick(20);
check('it is not mossy any more', await state(`!(${zombie}.g?.userData.mossCount > 0)`));

// ---- saving ----
await arena(-0.15);
await spawn('zombie', 200.5, 206.5);
await holdC();
await tick(220);
await run('window.__nlc.saveWorld();');
check(
  'servants are saved',
  await state(`G.world.mobs.some((row) => row[0] === 'zombie' && row.includes(${me}))`),
);

// ---- in the Gloom Domain ----
await arena(-0.15);
await run('P.fx = {}; P.cool = 0;');
await key('KeyH');
await tick(30);
check('the domain is open', await state("W.realms[0]?.kind === 'gloom'"), await said());
await run('E.mobs = E.mobs.filter((m) => m.domain);');
await spawn('cow', 240, 240);
const cow = "E.mobs.find((m) => m.k === 'cow')";
await run(`${cow}.hp = 1e6;`);
await tick(230);
check(
  'whoever is held there 10 seconds turns too',
  await state(`${cow}?.owner === ${me}`),
  await state(`${cow}?.rot`),
);
await say('let my servants go');
await tick(230);
check('a freed creature does not turn again', await state(`!${cow}?.owner`));
await run('P.fx = {}; P.cool = 0;');
await key('KeyH');
await tick(10);

// ---- you, in somebody else's ----
await arena();
await run(`const body = new THREE.Group();
  body.userData.legs = [];
  window.__nlc.NET.others.set('x', { id: 'x', uid: 4242, name: 'Sam', p: new THREE.Vector3(230, 61, 230),
    to: new THREE.Vector3(230, 61, 230), g: body, mode: 'survival', hp: 20, powers: [], effects: [] });
  W.realms = [{ id: 77, kind: 'gloom', uid: 4242, p: new THREE.Vector3(200.5, 61, 200.5), r: 312, left: 1e9,
    before: new Map(), queue: [], heart: -1 }]; P.caught = 0; P.hp = 20;`);
// The golems of the domain knock an ordinary player out with one hit.
const keepAlive = async (ticks) => {
  for (let i = 0; i < ticks; i += 10) {
    await run('P.hp = 9000; P.fx.breath = 0;');
    await tick(10);
  }
};
check('you are the headmaster', await state("G.role === 'headmaster'"));
await keepAlive(260);
check(
  'the headmaster never turns',
  await state('!P.turned && P.caught === 77'),
  await state('[P.rot, P.caught]'),
);
await run("G.role = 'member';");
await keepAlive(230);
check(
  'anybody else turns after 10 seconds',
  await state('!!P.turned'),
  await state('[P.rot, P.caught, G.role]'),
);
const body = 'E.mobs.find((m) => m.id === P.turned?.id)';
check('their moss body serves Sam', await state(`${body}?.k === 'mossbody' && ${body}.owner === 4242`));
check('you see through its eyes', await state(`P.p.distanceTo(${body}.p) < 0.5`));
check('you do not see the body itself', await state(`!${body}.g || !${body}.g.visible`));
await run(`${body}.p.x += 3;`);
await tick(2);
check('also when it walks', await state(`P.p.distanceTo(${body}.p) < 0.5`));
const before = await state('P.hp');
await run('P.hp = 20; window.__was = P.p.clone(); G.time = 0.5;');
await say('fly');
check('you can\u2019t use commands', /servant/.test(await said()), await said());
await key('KeyC');
await tick(40);
check('and are not hurt', await state('P.hp === 20 && !!P.turned'), before);
await run('W.realms = [];');
await run(`{ const b = ${body}; for (let i = 0; i < 5; i++) window.__hurt(b, 1, 'spark'); }`);
await tick(4);
check('you are back when the body is broken', await state('!P.turned && P.hp === 20'), await said());
check('the body is gone', await state("!E.mobs.some((m) => m.k === 'mossbody')"));
await finish();
