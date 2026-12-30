/*
 * Rooms made of Gloomroot: castles, chest rooms and libraries by order to the moss (P).
 *
 * What: which words ask for rooms, what they are made of, the box after the punch, that chests work, that a hill makes
 *   way but the domain's own roots don't, that rooms stay after the domain closes, and the same in the Gloom Dimension.
 * How: see tests/snow-arena.mjs. Run with `node tests/moss-rooms.mjs`. Exits with code 1 if any check failed.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await say('give me gloomroot powers level 10');
await run('G.set.mobsBite = false; G.time = 0.3;');

const order = async (text) => {
  await run('P.fx.ice = 0');
  await key('KeyP');
  await page.fill('#moss', text);
  await page.click('#modal button:has-text("Do it")');
  await page.waitForTimeout(60);
  await tick(4);
};
const punch = async (words = '') => {
  // With the mouse, because Q turns you into your domain here.
  await page.evaluate(async () => (await import('/js/player/tools.js')).hit());
  await tick(4);
  const isAsked = await page.isVisible('#describe');
  if (isAsked) {
    await page.fill('#describe', words);
    await page.click('#build-it');
  }
  await tick(70, 0.1);
  return isAsked;
};
/** What stands on the floor away from the roots, by name. */
const standing = () =>
  run(`const c = {}; for (let x = 160; x < 241; x++) for (let z = 194; z < 241; z++) for (let y = 61; y < 90; y++) {
    const b = W.vox[at(x, y, z)]; if (b) c[BLOCKS[b].n] = (c[BLOCKS[b].n] || 0) + 1; } return c;`);
const spot = (z) => run(`P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.25; P.hp = 20;`);

// ---- in the domain ----
await arena();
await spot(166.5);
await key('KeyH');
await tick(110);
check('the domain is open', await state("W.realms[0]?.kind === 'gloom'"), await said());
await spot(192.5);
const empty = await state('hash()');

await order('make a chest room');
check('a chest room is shown first', /house is ready/.test(await said()), await said());
check('and nothing is built yet', (await state('hash()')) === empty);
check('the punch asks how you want it', await punch());
let there = await standing();
check(
  'it is a moss house with a chest room and dark wood',
  there.Gloomroot > 100 && there['Storage chest'] === 6 && there['Ebony shingles'] > 20,
  [there, await said(4)],
);
check('it says where the room is', /chest room is on the ground floor/.test(await said(3)), await said(4));
await order('clear my moss');
check('"clear my moss" takes it away', (await state('hash()')) === empty, await said());

await order('make a library');
await punch('2 chest rooms');
there = await standing();
check(
  'a library has real bookshelves, and more rooms can be added after the punch',
  there.Bookshelf > 20 && there['Storage chest'] === 12,
  [there, await said(4)],
);
await order('clear my moss');

// A hill where the house comes, and a chest that somebody put there.
await run(`for (let x = 190; x < 212; x++) for (let z = 216; z < 222; z++) for (let y = 61; y < 64; y++)
  W.vox[at(x, y, z)] = 3;`);
await spot(192.5);
const hill = await state('hash()');
await order('I want a chest room and a library');
await punch();
const inside = await run(`let free = 0; for (let x = 190; x < 212; x++) for (let z = 216; z < 222; z++)
  if (!W.vox[at(x, 61, z)] && !W.vox[at(x, 62, z)]) free++; return free;`);
check('a hill makes way for the rooms', inside > 60, [inside, await said(4)]);
await order('clear my moss');
check('and comes back afterwards', (await state('hash()')) === hill);
await run(`for (let x = 190; x < 212; x++) for (let z = 216; z < 222; z++) for (let y = 61; y < 64; y++)
  W.vox[at(x, y, z)] = 0;`);

// Right over the roots and the portal.
await run(`for (let x = 160; x < 241; x++) for (let z = 120; z < 160; z++) for (let y = 60; y < 80; y++)
  W.vox[at(x, y, z)] = y === 60 ? 3 : 0;`);
await spot(130.5);
await run(
  `window.__roots = [...W.realms[0].before].filter(([i, { block }]) => block && W.vox[i] === block);`,
);
const dugAway = () => state('window.__roots.filter(([i, { block }]) => W.vox[i] !== block).length');
await order('make a castle');
await punch();
const over =
  await state(`(() => { const [x, z] = [Math.floor(W.realms[0].p.x), Math.floor(W.realms[0].p.z)]; let n = 0;
  for (let dx = -14; dx < 15; dx++) for (let dz = -14; dz < 15; dz++) for (let y = 60; y < 80; y++)
    if (BLOCKS[W.vox[at(x + dx, y, z + dz)]]?.n === 'Walnut parquet') n++; return n; })()`);
check('a castle can stand between the roots', over > 50, [over, await said(3)]);
check('the roots and the portal are never dug away', (await dugAway()) === 0, [
  await dugAway(),
  await said(3),
]);
await order('clear my moss');

// ---- words ----
await spot(192.5);
for (const [text, wanted] of [
  ['make a castle with a library and 2 chest rooms', /moss castle is ready/],
  ['build a tower with a trap room on the second floor', /moss tower is ready/],
  ['give me a kitchen', /house is ready/],
  ['library', /house is ready/],
  ['make a wall', /wall/],
  ['make a throne', /throne/],
]) {
  await order(text);
  check(`"${text}"`, wanted.test(await said()) && /punch/.test(await said()), await said());
}
await order('grow a giant golem');
check('other orders still work', await state("E.mobs.some((m) => m.k === 'cairnroot' && m.s > 2)"));

// ---- chests, and closing ----
await spot(192.5);
await order('make a chest room');
await punch();
await run(`const c = W.vox.indexOf(BLOCKS.findIndex((b) => b?.n === 'Storage chest'));
  window.__chest = c;
  P.p.set((c % 384) + 0.5, 61, (Math.floor(c / 384) % 384) - 1.5);`);
await tick(1);
await page.evaluate(async () => (await import('/js/ui/chest.js')).openChest(window.__chest));
await tick(4);
check('a chest opens, and is empty', await page.isVisible('#modal'), await said());
await page.keyboard.press('Escape');
await key('KeyH');
await tick(10);
there = await standing();
check('the rooms stay when the domain closes', there['Storage chest'] === 6 && there.Gloomroot > 100, [
  await said(),
  there,
]);

// ---- in the dimension ----
await page.evaluate(async () => {
  const { openPocket } = await import('/js/world/pockets.js');
  const { pocketMiddle } = await import('/js/world/pocket-land.js');
  const { playerId } = await import('/js/core/identity.js');
  const [x, y, z] = pocketMiddle(openPocket(playerId(), 'gloom', 'Somebody'));
  const { P, E } = window.__nlc;
  P.p.set(x + 0.5, y + 0.05, z + 0.5);
  P.v.set(0, 0, 0);
  P.yaw = 0;
  P.pitch = -0.2;
  P.fx = {};
  E.mobs = [];
});
await tick(10);
await order('make a chest room and a library');
const asked = await punch();
check('it works in the Gloom Dimension too', asked && /chest room is on/.test(await said(3)), await said(4));
await finish();
