/*
 * Dropping one thing with N, for one player.
 *
 * What: what leaves your things and what doesn't, where it lands, picking it up again, saving, and the key that
 *   refuses and spares now that N drops.
 * How: see tests/snow-arena.mjs. Run with `npm run test:dropping`, which also runs tests/dropping-friends.mjs. Exits with
 *   code 1 if any check failed.
 */
import { arena, check, choose, finish, key, page, run, said, state, tick } from './snow-arena.mjs';

await choose();
await run('G.set.nightMobs = false; G.time = 0.3;');
/** Everything that lies around: [{ key, n, x, y, z }]. */
const lying = () =>
  page.evaluate(async () => {
    const module = await import('/js/entities/dropped-items.js').catch(() => null);
    return [...(module?.droppedItems.values() || [])].map(({ key, n, p }) => ({
      key,
      n,
      x: p.x,
      y: p.y,
      z: p.z,
    }));
  });
const clear = () =>
  page.evaluate(async () =>
    (await import('/js/entities/dropped-items.js').catch(() => null))?.clearDropped(),
  );
/** On the floor in survival mode with these things, the first one in the hand. */
async function carry(inv, more = '') {
  await clear();
  await arena(-0.2);
  await run(`G.mode = 'survival'; P.armor = null; P.inv = ${JSON.stringify(inv)}; P.bar = Array(9).fill(null);
    Object.keys(P.inv).forEach((k, i) => (P.bar[i] = k)); P.sel = 0; ${more}`);
  await tick(1);
}
const has = (item) => state(`P.inv['${item}'] || 0`);
const walkTo = async (x, z) => {
  await run(`P.p.set(${x}, 61, ${z});`);
  await tick(3);
};

await carry({ 'b:3': 5 });
await key('KeyN');
await tick(30);
let items = await lying();
check(
  'N drops one of what you hold',
  (await has('b:3')) === 4 && items.length === 1 && items[0].n === 1,
  items,
);
check(
  'it lands on the ground in front of you',
  items[0]?.key === 'b:3' && items[0].z > 202 && items[0].z < 203.5 && Math.abs(items[0].y - 61) < 0.1,
  items,
);
await tick(60);
check('and stays there', (await has('b:3')) === 4 && (await lying()).length === 1);
await page.keyboard.down('KeyN');
await page.keyboard.down('KeyN');
await page.keyboard.down('KeyN');
await page.keyboard.up('KeyN');
check('holding N drops only one', (await has('b:3')) === 3, await has('b:3'));
await tick(40);
await walkTo(items[0]?.x ?? 0, items[0]?.z ?? 0);
check('walking over them picks them up', (await has('b:3')) === 5 && !(await lying()).length, await lying());
check('and says so', /You picked up/.test(await said()), await said());

await carry({ 'w:sword': 1, 'b:3': 2 });
await key('KeyN');
await tick(30);
check(
  'the last one leaves the hand empty',
  await state(`!P.inv['w:sword'] && !P.bar.includes('w:sword')`),
  await state('P.bar'),
);
await key('KeyN');
check('an empty hand drops nothing', (await lying()).length === 1 && (await has('b:3')) === 2);
await run('P.sel = 1;');
await walkTo(200.5, 202.7);
check(
  'what is in the hand stays there when you pick something up',
  await state(`P.inv['w:sword'] === 1 && P.sel === 1 && P.bar.includes('w:sword')`),
  await state('[P.inv, P.sel, P.bar]'),
);

await carry({ 'a:icearmor': 1 }, `P.armor = 'icearmor';`);
await key('KeyN');
check('dropping the suit you wear takes it off', await state(`!P.armor && !P.inv['a:icearmor']`));
await tick(30);
check('and it lies there', (await lying())[0]?.key === 'a:icearmor', await lying());

await carry(
  { 'w:xtest1': 1 },
  `window.__nlc.WEAPONS.xtest1 = { n: 'Thunder spoon', dmg: 9, r: 5, cd: 1, shape: 'sword',
  col: '#ff0000', fx: 'freeze', shot: false, custom: 1 };`,
);
await key('KeyN');
await tick(30);
await walkTo(200.5, 202.7);
check(
  'an invented weapon keeps what it can do',
  await state(`P.inv['w:xtest1'] === 1 && window.__nlc.WEAPONS.xtest1.fx === 'freeze'`),
);

await carry({ 'b:3': 5 });
await run(
  'for (let x = 198; x < 204; x++) for (let y = 61; y < 65; y++) W.vox[at(x, y, 201)] = 3; P.p.z = 200.5;',
);
await key('KeyN');
await tick(40);
items = await lying();
check('it does not go through a wall', items.length === 1 && items[0].z < 201, items);
check('nor straight back to you', (await has('b:3')) === 4);
await run('W.vox[at(200, 60, 200)] = 0; W.vox[at(200, 59, 200)] = 3; P.p.set(210.5, 61, 210.5);');
await tick(30);
check('it falls when the block under it goes', (await lying())[0]?.y < 60.1, await lying());
await run('W.vox[at(200, 60, 200)] = 3;');
await tick(40);
check('and comes up when one is put on it', (await lying())[0]?.y >= 60.95, await lying());

await carry({ 'b:3': 5 }, `G.mode = 'spectator';`);
await key('KeyN');
check('a spectator drops nothing', !(await lying()).length);
await carry({ 'b:3': 5 }, `G.role = 'visitor';`);
await key('KeyN');
check('nor does a visitor', !(await lying()).length && (await has('b:3')) === 5, await said());
await run(`G.role = 'headmaster';`);

// ---- the cards that N used to answer ----
await carry({ 'b:3': 5 });
await page.evaluate(async () => {
  const contract = await import('/js/player/contracts.js');
});
await run(`P.armor = 'icearmor'; const m = (window.__m = window.__nlc.spawn('zombie', 200.5, 61, 210.5)); m.wt = 99; m.hp = m.t.hp;
  P.pitch = -0.05;`);
await tick(1, 0.01);
await key('KeyG');
await tick(52);
check('the card says which key spares', /Spare \(0\)/.test(await page.innerText('#judge')));
await key('KeyN');
await tick(2);
check('N drops while a card is open', (await has('b:3')) === 4 && (await page.isVisible('#judge')));
await key('Digit0');
await tick(3);
check('0 spares', (await state('!window.__m.gone')) && !(await page.isVisible('#judge')));

// ---- saving ----
await carry({ 'b:3': 5 });
await key('KeyN');
await tick(30);
await page.evaluate(() => {
  const { G, saveWorld, quitToMenu, playWorld } = window.__nlc;
  saveWorld();
  const world = G.world;
  quitToMenu();
  playWorld(JSON.parse(JSON.stringify(world)));
});
await tick(3);
items = await lying();
check('it is still there when you come back', items.length === 1 && items[0].key === 'b:3', items);
await page.evaluate(() => window.__nlc.travelTo('frosthold'));
await tick(2);
check('it does not come along to another place', !(await lying()).length, await state('W.dimension'));
await page.evaluate(() => window.__nlc.travelTo('home'));
await tick(2);
check('and waits where it was', (await lying()).length === 1, await lying());

const merged = await page.evaluate(async () => {
  const { takeIn, sharedPart } = await import('/js/core/world-parts.js');
  const { splitPockets, withPockets, movePocket } = await import('/js/world/pockets.js');
  const { pocketCorner } = await import('/js/core/pocket-map.js');
  const row = (id, x = 5) => [id, 'b:3', 1, x, 61, 5];
  const start = () => ({ split: 1, edits: [], chests: {}, drops: [row('a'), row('b')] });
  const mine = { ...start(), drops: [row('b'), row('c')] };
  takeIn(mine, start(), { ...start(), drops: [row('a'), row('d'), ['x', 'bad', 1, 1, 1, 1], 'junk'] });
  const [x, z] = pocketCorner(1);
  const place = { edits: [], drops: [row('land'), ['deep', 'b:3', 1, x + 9, 61, z + 9]] };
  const { land, pockets } = splitPockets(place);
  const moved = movePocket(pockets, 1, 4).drops[0];
  const [x4, z4] = pocketCorner(4);
  return {
    mine: mine.drops
      .map(([id]) => id)
      .sort()
      .join(''),
    shared: sharedPart(mine).drops.length,
    land: land.drops.map(([id]) => id).join(),
    pockets: pockets.drops.map(([id]) => id).join(),
    both: withPockets(land, pockets).drops.length,
    moved: moved[3] === x4 + 9 && moved[5] === z4 + 9,
  };
});
check(
  'friends and the owner both picked up and dropped',
  merged.mine === 'cd' && merged.shared === 2,
  merged,
);
check(
  'private dimensions keep their own',
  merged.land === 'land' && merged.pockets === 'deep' && merged.both === 2 && merged.moved,
  merged,
);
await finish();
