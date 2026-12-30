/*
 * Your own private dimension behind the portal in your domain, alone.
 *
 * What: the portal in each kind of domain, going in and coming back, ruling it by typing, that everything in
 *   it is saved apart from the land, and that domains leave the land as it was.
 * How: see tests/snow-arena.mjs. Run with `node tests/private-dimension.mjs`. Exits with code 1 if any check failed.
 *   With friends: tests/private-dimension-friends.mjs.
 * Careful: checks build on each other.
 */
import { arena, check, choose, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

const POCKET_X = 4096;
const inside = () => state(`P.p.x >= ${POCKET_X}`);
/** Block and door at the first domain. */
const block = (x, y, z) =>
  page.evaluate(
    async ([a, b, c]) => {
      const { getBlock } = await import('/js/world/voxels.js');
      return window.__nlc.BLOCKS[getBlock(a, b, c)]?.n || '';
    },
    [x, y, z],
  );
const land = () => state('hash()');
const stand = async (x, y, z, yaw = 0) => {
  await run(`P.p.set(${x}, ${y}, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = 0;`);
  await tick(2);
};
/** Walk through the portal of the domain: into its opening from the side of the middle. */
const walkIn = async () => {
  await run(
    'P.fx.portal = 0; const { door } = W.realms[0]; P.p.set(door.x + 0.5 - 2, door.y + 0.05, door.z + 0.5); P.yaw = Math.PI / 2;',
  );
  await tick(1);
  await page.keyboard.down('KeyW');
  await tick(14);
  await page.keyboard.up('KeyW');
  await tick(2);
};
const walkOut = async () => {
  await run('P.fx.portal = 0;');
  await run(`P.p.set(4224.5, 19.05, 252.5); P.yaw = Math.PI;`);
  await page.keyboard.down('KeyW');
  await tick(20);
  await page.keyboard.up('KeyW');
};

await choose();
await arena(0);
const before = await land();

// ---- the portal ----
await key('KeyC');
await tick(80);
const door = await state('W.realms[0].door');
check(
  'a domain has a portal, on the side you look at',
  door.x === 208 && door.z === 200 && door.axis === 'x',
  door,
);
const ring = [await block(208, 63, 197), await block(208, 66, 200), await block(208, 63, 203)];
check(
  'with a ring of glowing ice around it',
  ring.every((name) => /ice|lantern/i.test(name)),
  ring,
);
check('its opening is free', (await block(208, 61, 200)) === '' && (await block(208, 64, 201)) === '');
await walkIn();
check('walking in takes you to your own dimension', await inside(), [
  await said(2),
  await state('P.p.toArray()'),
]);
check('it says whose it is', /your own Frost Dimension/.test(await said()), await said());
check('the ground is snow or ice', /snow|ice/i.test(await block(4224, 18, 256)), await block(4224, 18, 256));
check(
  'there is a portal back',
  /ice|lantern/i.test(await block(4224, 24 - 0, 250)),
  await block(4224, 24, 250),
);
await tick(30);
check('you stay there', await inside());

// ---- ruling it ----
await run('G.time = 0.3; G.rain = 0; G.g = 1;');
await say('make it night');
await say('make it snow');
await say('low gravity');
const own = await state(
  '[W.pockets[0].time, W.pockets[0].rain, W.pockets[0].g, Math.round(G.time * 10) / 10, G.rain, G.g]',
);
check('time, weather and gravity change only in here', own.join() === '0.8,1,0.25,0.3,0,1', own);
await say('normal gravity');
await run('P.p.set(4224.5, 19.05, 256.5); P.yaw = 0;');
await say('spawn 5 cows');
await tick(60);
const cows = await state(`E.mobs.filter((m) => m.k === 'cow' && m.p.x > ${POCKET_X}).length`);
check('creatures appear in here', cows === 5, [cows, await said()]);
await say('member', 1);
await say('spawn a pig');
await tick(20);
check(
  'that needs no permission in here',
  (await state("E.mobs.filter((m) => m.k === 'pig').length")) === 1,
  await said(),
);
await say('turn the ground into gold');
check('blocks change', /gold/i.test(await block(4226, 18, 258)), [await said(), await block(4226, 18, 258)]);
await say('undo');
check(
  'but nothing that is about the whole world',
  /more than your own dimension/.test(await said()),
  await said(),
);
await say('make me headmaster', 1);
await say('leave');
check('typing "leave" takes you back', !(await inside()), await said());
const [x, z] = await state('[P.p.x, P.p.z]');
check('to the portal you came from', Math.hypot(x - 208.5, z - 200.5) < 4, [x, z]);
await tick(30);
check('you don\u2019t fall right back in', !(await inside()));
await run('P.p.set(204.5, 61, 200.5);');
await tick(3);
await walkIn();
await tick(3);
check(
  'it is the same one again',
  (await inside()) && (await state('W.pockets.filter(Boolean).length')) === 1,
);
check('and keeps what you made', /gold/i.test(await block(4226, 18, 258)));
await run('P.p.y = -205;');
await tick(2);
check(
  'falling out of the bottom brings you back to its middle',
  (await inside()) && (await state('P.p.y')) > 15,
);
await key('KeyC');
await tick(3);
check('the domain can be closed from there', (await state('W.realms.length')) === 0, await said());
await run('for (const name in P.fx) P.fx[name] = 0;');
await key('KeyC');
await tick(3);
check(
  'but none can be opened in there',
  (await state('W.realms.length')) === 0 && /private dimension/.test(await said()),
  await said(),
);
await walkOut();
check('the portal back works, also without the domain', !(await inside()), await state('P.p.toArray()'));
check('everything outside is as it was', (await land()) === before);

// ---- the other two domains ----
for (const [power, kind, ground, slot] of [
  ['plant', 'garden', /turf|grass|meadow/i, 1],
  ['gloomroot', 'gloom', /gloomroot|duskstone/i, 2],
]) {
  await say(`give me ${power} powers level 10`, 2);
  await arena(0);
  const old = await land();
  await run(`P.active = P.powers.findIndex((p) => p.key === '${power}'); W.realms.length = 0;`);
  await key('KeyH');
  await tick(80);
  check(
    `the ${kind} domain has a portal`,
    (await state('W.realms[0]?.kind')) === kind && !!(await state('W.realms[0]?.door')),
    await said(),
  );
  await walkIn();
  const name = await block(4224 + slot * 4096, 18, 256);
  check(
    `and its own dimension, made of its own things`,
    (await inside()) && (await state(`W.pockets[${slot}]?.kind`)) === kind && ground.test(name),
    [name, await said()],
  );
  await say('go home');
  await key('KeyH');
  await tick(3);
  check(
    'and the land is as it was',
    (await state('W.realms.length')) === 0 && (await land()) === old,
    await said(),
  );
}

// ---- saving ----
await say('survival mode', 1);
await run("for (let i = 0; i < 6; i++) window.__nlc.spawn('cow', 4220 + i, 20, 260);");
await page.evaluate(() => window.__nlc.saveWorld());
const record = await page.evaluate(() => {
  const { world } = window.__nlc.G;
  const far = 2 ** 40;
  return {
    pockets: world.dims.private.pockets.length,
    land: world.edits.filter(([i]) => i >= far).length + world.mobs.filter((row) => row[1] >= 4096).length,
    gold: world.dims.private.edits.length,
    mobs: world.dims.private.mobs.filter(([kind]) => kind === 'cow').length,
    pos: world.pos,
  };
});
check(
  'they are saved apart from the land',
  record.pockets === 3 && record.land === 0 && record.gold > 50 && record.mobs === 6,
  record,
);
await run('W.pockets[0].time = 0.5;');
const id = await state('G.world.id');
// Save while inside: next time you start where you came from.
await run('P.back = { p: P.p.clone(), realm: 0, freed: 0 }; P.p.set(4224.5, 19.05, 256.5); P.fx.portal = 9;');
await tick(1);
await page.evaluate(() => window.__nlc.saveWorld());
await page.reload();
await page.waitForFunction(() => window.__nlc);
await page.evaluate(async (wanted) => {
  const { store } = await import('/js/core/storage.js');
  const list = Object.values(store).find(
    (value) => Array.isArray(value) && value.some?.((w) => w?.id === wanted),
  );
  await window.__nlc.playWorld(list.find((w) => w.id === wanted));
}, id);
await tick(3);
check('after loading you start on the land', !(await inside()), await state('P.p.toArray()'));
check(
  'the dimensions are there',
  (await state('W.pockets.filter(Boolean).map((p) => p.kind).join()')) === 'frost,garden,gloom',
);
check('with their own time', (await state('W.pockets[0].time')) === 0.5);
check('what was made in them', /gold/i.test(await block(4226, 18, 258)), await block(4226, 18, 258));
check(
  'and the creatures',
  (await state(`E.mobs.filter((m) => m.k === 'cow' && m.p.x > ${POCKET_X}).length`)) === 6,
);

// ---- the same in another dimension of the world ----
await say('make me headmaster', 1);
await say('travel to umbra', 10);
check(
  'they are the same in every dimension',
  (await state('W.dimension')) !== 'home' && /gold/i.test(await block(4226, 18, 258)),
  [await state('W.dimension'), await said()],
);
check(
  'with their creatures',
  (await state(`E.mobs.filter((m) => m.k === 'cow' && m.p.x > ${POCKET_X}).length`)) === 6,
  await state(`E.mobs.filter((m) => m.k === 'cow' && m.p.x > ${POCKET_X}).length`),
);
await say('go home', 10);
check('and back', (await state('W.dimension')) === 'home' && /gold/i.test(await block(4226, 18, 258)));
check('once each', (await state(`E.mobs.filter((m) => m.k === 'cow' && m.p.x > ${POCKET_X}).length`)) === 6);

// ---- a friend and the owner both opened a first dimension while the other was away ----
const merged = await page.evaluate(async () => {
  const { takeIn } = await import('/js/core/world-parts.js');
  const cell = 2 ** 40 + 5;
  const step = 256 * 256 * 512;
  const start = () => ({ edits: [[7, 3]], dims: {} });
  const withOne = (uid, block, x) => ({
    ...start(),
    dims: {
      private: {
        pockets: [[0, uid, 0, 'P' + uid, 9, 0.3, 0, 1]],
        edits: [[cell, block]],
        chests: { [cell + 1]: [['b:3', block]] },
        mobs: [['cow', x, 20, 200, 1]],
      },
    },
  });
  const mine = withOne(11, 3, 4200);
  takeIn(mine, start(), withOne(22, 4, 4201));
  const again = JSON.parse(JSON.stringify(mine));
  takeIn(again, JSON.parse(JSON.stringify(mine)), JSON.parse(JSON.stringify(mine)));
  const { pockets, edits, chests, mobs } = mine.dims.private;
  return {
    owners: pockets.map((row) => [row[0], row[1]]).join(' '),
    edits: edits.map(([index, block]) => [(index - cell) / step, block]).join(' '),
    chests: Object.keys(chests)
      .map((index) => (index - cell - 1) / step)
      .join(' '),
    cow: mobs[0][1],
    same: JSON.stringify(again.dims.private.pockets.sort()) === JSON.stringify([...pockets].sort()),
  };
});
check(
  'both are kept, each with a place of its own',
  merged.owners === '1,22 0,11' &&
    merged.edits === '1,4 0,3' &&
    merged.chests === '1 0' &&
    merged.cow === 1e6 + 4201 + 4096 &&
    merged.same,
  merged,
);
await finish();
