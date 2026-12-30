/*
 * The private space inside a domain (O): nothing gets in except the domain's maker, until they let it.
 *
 * What: choosing it from corner to corner, who stays out and who may come in, what is stopped at its edge, and that it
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

const IN = `((q) => { const { from, to } = W.realms[0].space;
  return ['x', 'y', 'z'].every((axis, i) => q[axis] >= from[i] && q[axis] < to[i] + 1); })`;
const isIn = (who) => state(`${IN}(${who}.p)`);
const press = (text) => page.click(`#modal button:has-text("${text}")`);
const stand = async (x, z, y = 61) => {
  await run(`P.p.set(${x}, ${y}, ${z}); P.v.set(0, 0, 0);`);
  await tick(1);
};
const corner = async (x, z, y) => {
  await stand(x, z, y);
  await key('KeyO');
  await tick(1);
};
const space = () => state('W.realms[0].space && [W.realms[0].space.from, W.realms[0].space.to]');

await choose();
await arena();
await key('KeyO');
check('O needs an open domain', /only possible inside your own open domain/.test(await said()), await said());
await key('KeyC');
await tick(80);

// ---- from corner to corner ----
await corner(195.5, 175.5);
check(
  'O marks a corner, without a box to choose from',
  /one corner/.test(await said()) && !(await page.isVisible('#modal')),
);
check('nothing is there yet', !(await space()));
await corner(205.5, 215.5);
check(
  'it never covers the heart, the way out',
  !(await space()) && /way out/.test(await said()),
  await said(),
);
await corner(195.5, 185.5);
check('a line is too narrow', !(await space()) && /narrow/.test(await said()), await said());
await corner(205.5, 185.5);
check(
  'the first corner stays, and O at the opposite one makes the space between them',
  JSON.stringify(await space()) === '[[195,59,175],[205,66,185]]',
  [await space(), await said()],
);
check('the power panel shows it', /Private space: only you/.test(await page.textContent('#pow')));

await key('KeyO');
await press('Choose new corners');
await corner(206.5, 186.5, 61);
await corner(206.5, 186.5, 61);
check('O twice in the same place stops', /Stopped/.test(await said()), await said());
check(
  'and the old space stays',
  JSON.stringify(await space()) === '[[195,59,175],[205,66,185]]',
  await space(),
);
await key('KeyO');
await press('Choose new corners');
await corner(204.5, 184.5);
await run('P.fly = true;');
await corner(196.5, 176.5, 73);
check(
  'new corners move it, in any order, and as high as you fly',
  JSON.stringify(await space()) === '[[196,59,176],[204,73,184]]',
  await space(),
);
await run('P.fly = false;');
await key('KeyO');
await press('Choose new corners');
await corner(195.5, 175.5);
await corner(205.5, 185.5);

// ---- who stays out ----
await stand(200.5, 180.5);
await spawn('cow', 201.5, 181.5);
await spawn('zombie', 200.5, 183.5);
await run(
  `const golem = window.__nlc.spawn('cairnroot', 199.5, 61, 180.5, { owner: window.__nlc.store.player, born: 1 }); golem.jobs = []; P.hp = 20;`,
);
let inside = 0;
for (let i = 0; i < 80; i++) {
  await tick(1);
  // One step over the edge is taken back in the next frame.
  inside = Math.max(
    inside,
    await state(
      `E.mobs.filter(({ p }) => p.y < 66 && Math.max(Math.abs(p.x - 200.5), Math.abs(p.z - 180.5)) < 5).length`,
    ),
  );
}
check('a cow, a zombie and your own golem stay out', inside === 0 && (await state('E.mobs.length')) >= 2, [
  inside,
  await state('E.mobs.map((m) => [m.k, m.p.toArray()])'),
]);
check('you stay in', await isIn('P'));
check('and nothing hurt you', await state('P.hp === 20'), await state('P.hp'));
await run('E.mobs.length = 0;');
await run(`window.__nlc.spawn('cow', 200.5, 70, 180.5);`);
await tick(60);
check(
  'what falls on top doesn\u2019t fall in',
  await state('E.mobs[0].p.y > 66 || Math.abs(E.mobs[0].p.z - 180.5) > 5'),
  await state('E.mobs[0]?.p.toArray()'),
);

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
    bang(window.__nlc.P.p.clone().add(new THREE.Vector3(6.2, 0, 0)), 8, 6);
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
check('a creature that may come in stays', await isIn('E.mobs[0]'));
check(
  'the cold doesn\u2019t reach it in there',
  await state('E.mobs[0].hp === E.mobs[0].t.hp'),
  await state('E.mobs[0].hp'),
);
await key('KeyO');
await press('Wild creatures');
await page.keyboard.press('Escape');
await tick(2);
check('and has to leave when you say so', !(await isIn('E.mobs[0]')));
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
    W.realms = [{ ...s, uid: 4242, before: new Map(), queue: [], heart: -1, space: { ...s.space, ok: [${ok}], lets: 0 } }];
    P.p.set(200.5, 61, 180.5); P.hp = 20; P.fx = {}; P.caught = 0; P.freed = 0;`);
await other('');
await tick(3);
check(
  'you can\u2019t be in somebody else\u2019s',
  !(await isIn('P')) && /private space/.test(await said(3)),
  await said(3),
);
const uid = await state('window.__nlc.store.player');
await other(uid);
await tick(20);
check('until they let you', await isIn('P'));
check(
  'and then the domain doesn\u2019t wear you down in there',
  await state('P.hp === 20 && P.caught > 0'),
  await state('[P.hp, P.caught]'),
);
await run('window.__nlc.NET.client = false; W.realms = [window.__mine]; P.caught = 0;');

// ---- blocks ----
const blocksIn = () =>
  state(`(() => { const { from, to } = W.realms[0].space; let n = 0;
    for (let x = from[0]; x <= to[0]; x++) for (let z = from[2]; z <= to[2]; z++) for (let y = 61; y <= to[1]; y++) if (W.vox[at(x, y, z)]) n++;
    return n; })()`);
const put = (block, uid) =>
  page.evaluate(
    async ([id, who]) => {
      const { setBlocks, onBehalfOf } = await import('/js/world/edits.js');
      const { voxelIndex } = await import('/js/world/voxels.js');
      const edits = [[voxelIndex(200, 62, 180), id]];
      return who ? onBehalfOf(who, () => setBlocks(edits)) : setBlocks(edits);
    },
    [block, uid],
  );
await put(3);
check('you can put blocks in it', (await blocksIn()) === 1, await blocksIn());
await put(0, 777);
check('somebody else can\u2019t change them', (await blocksIn()) === 1, await blocksIn());
await put(0);
await put(3, 777);
check('or put any in', (await blocksIn()) === 0, await blocksIn());
const moss = (x, z) =>
  page.evaluate(
    async ([a, b]) => {
      const { growPatch } = await import('/js/world/moss.js');
      const { voxelIndex } = await import('/js/world/voxels.js');
      growPatch(777, voxelIndex(a, 60, b), 3, []);
    },
    [x, z],
  );
const mossIn = () =>
  state(`[...W.moss.keys()].filter((i) => { const x = i % 384, z = Math.floor(i / 384) % 384;
    return x >= W.realms[0].space.from[0] && x <= W.realms[0].space.to[0] && z >= W.realms[0].space.from[2] && z <= W.realms[0].space.to[2]; }).length`);
await moss(194, 180);
check(
  'moss next to it doesn\u2019t grow into it',
  (await mossIn()) === 0 && (await state('W.moss.size')) > 0,
  await mossIn(),
);
// The wall of the castle is 13 blocks from its middle, and the portal to your own dimension 8.
await stand(211.5, 200.5);
await key('KeyO');
await press('Choose new corners');
const ice = await state(
  `(() => { let n = 0; for (let x = 208; x < 220; x++) for (let z = 194; z < 206; z++) if (/ealm ice/.test(BLOCKS[W.vox[at(x, 61, z)]]?.n)) n++; return n; })()`,
);
await corner(209.5, 194.5);
await corner(219.5, 205.5);
check('the castle was there', ice > 0, ice);
check(
  'its blocks go out of the space, and the floor stays',
  (await blocksIn()) === 0 && (await state('W.vox[at(213, 60, 200)] === 3')),
  [await blocksIn(), await space(), await said()],
);
await corner(193.5, 176.5);
await key('KeyO');
await press('Choose new corners');
await corner(193.5, 176.5);
await corner(199.5, 184.5);
check('moss that was there goes too', (await space())[0][0] === 193 && (await mossIn()) === 0, [
  await space(),
  await mossIn(),
]);
await page.evaluate(async () => (await import('/js/world/moss.js')).clearMoss(777));

// ---- words, and the end ----
await say('remove my private space');
check('"remove my private space"', await state('W.realms.length === 1 && !W.realms[0].space'), await said());
await stand(190.5, 160.5);
await say('make a private space');
await stand(200.5, 170.5);
await say('make a private space');
check(
  '"make a private space" is the same as O',
  JSON.stringify(await space()) === '[[190,59,160],[200,66,170]]',
  [await space(), await said()],
);
await run(`P.fx['move2:snowcrown'] = 0;`);
await key('KeyC');
await tick(3);
check('it goes away with the domain', await state('W.realms.length === 0'));
await finish();
