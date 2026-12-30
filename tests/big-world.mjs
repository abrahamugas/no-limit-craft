/*
 * Big world test: the land around the middle of a world, 100 times as much ground as before.
 *
 * What: old land must not change by a single block, the new land must be the same every time, and playing, building,
 *   saving and drawing must work there as they do in the middle.
 * How: one page, driven like the other tests. MIDDLE holds fingerprints of the land from before the world grew.
 *   Run with `node tests/big-world.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: a changed fingerprint means that players' buildings would stand in different land. Never update them to
 *   make this pass, unless the middle of the world was meant to change. That happened on 2026-12-27, when the power fruits went: only
 *   the 50 to 64 cells that held a fruit are different.
 */
import { openGame } from './harness.mjs';

const MIDDLE = {
  isles: [1316101069, [384, 80], 3],
  dream: [946215169, [384, 80], 3],
  frost: [1030053263, [384, 80], 1],
  ember: [4163978851, [96, 48], 1],
  flat: [407339303, [96, 48], 1],
};
/** The same for the other dimensions, from before they grew on 2026-12-29. */
const DIMENSIONS = {
  emberdeep: 135795908,
  frosthold: 1947368740,
  skyreach: 4076693727,
  tidehollow: 647234497,
  stoneheart: 719015946,
  umbra: 3055650245,
};

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}
const game = await openGame('src', { width: 480, height: 300 });
const { page } = game;
page.setDefaultTimeout(5000);
const inPage = (code) =>
  page.evaluate(`(async () => {
    const { G, P, W, E, S, NET, BLOCKS, loadWorld, getB, step, runCommand } = window.__nlc;
    const size = await import('/js/core/constants.js');
    const vox = await import('/js/world/voxels.js');
    const far = await import('/js/world/far-land.js');
    const sites = await import('/js/world/sites.js');
    const { setBlocks, undoLast } = await import('/js/world/edits.js');
    const { chunkMeshes } = await import('/js/world/chunks.js');
    const id = (name) => BLOCKS.findIndex((b) => b && b.n === name);
    const mix = (list) => { let a = 7; for (const b of list) a = Math.imul(a ^ b, 16777619); return a >>> 0; };
    const area = (x0, z0, x1, z1) => { const l = [];
      for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) for (let y = 0; y < size.WORLD_Y; y++) l.push(getB(x, y, z));
      return l; };
    const tick = (n = 5, dt = 0.05) => { for (let i = 0; i < n; i++) step(dt); };
    ${code}
  })()`);
/** Load a world in the page. */
const load = (terrain, more = '') =>
  `loadWorld(5, '${terrain}', null, null, { size: ${JSON.stringify(MIDDLE[terrain][1])}, school: ${MIDDLE[terrain][2]}, grown: true ${more} });`;

// ---- the land ----
for (const [terrain, [print, [side]]] of Object.entries(MIDDLE)) {
  const now = await inPage(`${load(terrain)} return [mix(W.vox), size.LAND_TO - size.LAND_FROM];`);
  check(`${terrain}: the old land is exactly as it was`, now[0] === print, now[0]);
  check(`${terrain}: the world is ten times as wide`, now[1] === side * 10, now[1]);
}
for (const terrain of Object.keys(MIDDLE)) {
  const land = await inPage(`${load(terrain)}
    const spot = [size.LAND_TO - 100, size.LAND_FROM + 40];
    const first = area(spot[0], spot[1], spot[0] + 48, spot[1] + 48);
    far.forgetFarLand();
    // Again, but reaching it from the other side.
    for (let x = spot[0] + 60; x >= spot[0]; x -= 7) getB(x, 5, spot[1] + 40);
    const again = area(spot[0], spot[1], spot[0] + 48, spot[1] + 48);
    return { solid: first.filter(Boolean).length, same: mix(first) === mix(again) };`);
  check(`${terrain}: there is land far out`, land.solid > 5000, land);
  check(`${terrain}: it is the same every time`, land.same);
}
check(
  'trees and spikes are whole where two pieces of land meet',
  await inPage(`${load('isles')}
    let trunks = 0; let bare = 0;
    for (let x = 500; x < 700; x++) for (let z = 500; z < 700; z++) {
      if (x % 16 > 1 && x % 16 < 14) continue;
      const y = vox.topY(x, z) + 1;
      if (getB(x, y, z) !== id('Trunk')) continue;
      trunks++;
      let top = y; while (getB(x, top, z) === id('Trunk')) top++;
      const leaves = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dz]) => getB(x + dx, top - 1, z + dz) || getB(x + dx, top, z + dz));
      if (leaves.length < 4) bare++;
    }
    return trunks > 20 && bare === 0 ? true : [trunks, bare];`).then(
    (r) => r === true || (console.log(r), false),
  ),
);
check(
  'shallow sea lies between the old land and the new',
  await inPage(`${load('isles')}
    for (let z = 0; z < 384; z += 16) for (const x of [-3, 0, 386]) if (vox.topY(x, z) !== size.SEA_LEVEL) return false;
    return true;`),
);
const cells = await inPage(`${load('isles')}
  const wrong = [];
  for (const [x, y, z] of [[0, 0, 0], [383, 79, 383], [-1, 0, 0], [0, 5, -1], [384, 79, 10], [size.LAND_FROM, 0, size.LAND_FROM], [size.LAND_TO - 1, 79, size.LAND_TO - 1]]) {
    const back = vox.cellOf(vox.voxelIndex(x, y, z));
    if (String(back) !== String([x, y, z])) wrong.push([x, y, z, back]);
  }
  return { wrong, old: vox.voxelIndex(10, 3, 20) === 10 + 20 * 384 + 3 * 384 * 384,
    out: [[-1729, 1, 0], [0, 580, 0], [0, -201, 0], [2112, 1, 1]].map((c) => vox.voxelIndex(...c)) };`);
check('every cell has a number of its own', !cells.wrong.length, cells.wrong);
check('old cells keep the number that old saves use', cells.old);
check(
  'cells outside the world have none',
  cells.out.every((n) => n === -1),
  cells.out,
);

const places = await inPage(`${load('isles')}
  const near = sites.nearestSite('castle', 1500, 1500);
  const wall = near && [near.x, near.y, near.z];
  const pink = near ? area(near.x - 30, near.z - 30, near.x + 31, near.z + 31).filter((b) => b === id('Castle pinkstone')).length : 0;
  const kinds = {}; W.farSites.forEach((s) => { kinds[s.type] = (kinds[s.type] || 0) + 1; });
  const island = sites.nearestSite('island', -900, 900);
  const portal = area(island.x - 4, island.z - 4, island.x + 5, island.z + 5).includes(id('Portal'));
  return { wall, pink, kinds, portal, d: Math.hypot(near.x - 1500, near.z - 1500), old: sites.nearestSite('castle', 112, 190).x };`);
check(
  'there are castles, camps and islands far out',
  places.kinds.castle > 40 && places.kinds.camp > 40 && places.kinds.island > 40,
  places.kinds,
);
check('a far castle really stands there', places.pink > 2000 && places.d < 600, places);
check('a far island has its portal', places.portal);
check('the old castle is where it was', places.old === 112);
check(
  'without castles, far castles are left out too',
  await inPage(`${load('isles', ', castles: false')} const s = [...W.farSites.values()].find((site) => site.type === 'castle');
    return !area(s.x - 20, s.z - 20, s.x, s.z).some((b) => b === id('Castle pinkstone')) && !sites.nearestSite('castle', 900, 900);`),
);

// ---- the other dimensions ----
const place = (dimension) =>
  `loadWorld(5, 'isles', null, null, { size: [384, 80], school: 3, grown: true, dimension: '${dimension}' });`;
for (const [dimension, print] of Object.entries(DIMENSIONS)) {
  const land = await inPage(`${place(dimension)}
    const shrine = W.sites.find((site) => site.type === 'shrine');
    const spot = [size.LAND_TO - 100, size.LAND_FROM + 40];
    const first = area(spot[0], spot[1], spot[0] + 48, spot[1] + 48);
    far.forgetFarLand();
    for (let x = spot[0] + 60; x >= spot[0]; x -= 7) getB(x, 5, spot[1] + 40);
    const again = area(spot[0], spot[1], spot[0] + 48, spot[1] + 48);
    return { print: mix(W.vox), wide: size.LAND_TO - size.LAND_FROM, shrine: !!shrine && size.LAND_FROM < 0,
      solid: first.filter(Boolean).length, same: mix(first) === mix(again) };`);
  check(`${dimension}: the old land is exactly as it was`, land.print === print, land.print);
  check(`${dimension}: it is ten times as wide`, land.wide === 1600 && land.shrine, land);
  check(`${dimension}: there is land far out, the same every time`, land.solid > 5000 && land.same, land);
}

// ---- playing there ----
await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await inPage(`tick(); runCommand('creative mode'); tick();`);
check('a new world is big', await inPage('return size.LAND_TO - size.LAND_FROM === 3840;'));
const walk = await inPage(`runCommand('teleport to 1500 70 -1200'); tick(3);
  const at = [P.p.x, P.p.z];
  for (let i = 0; i < 80; i++) step(0.05);
  return { at, y: P.p.y, ground: vox.groundY(P.p.x, P.p.z), meshes: [...chunkMeshes.keys()].filter((k) => k.startsWith('93,') || k.startsWith('94,')).length };`);
check('you can go far out', walk.at[0] === 1500.5 && walk.at[1] === -1199.5, walk);
check('you stand on the land there', walk.y >= walk.ground - 0.1 && walk.y > 5, walk);
check('the land there is drawn', walk.meshes > 10, walk);
const built = await inPage(`const spot = [1503, 70, -1200]; const i = vox.voxelIndex(...spot);
  setBlocks([[i, id('Gold')]]); const put = getB(...spot);
  for (let x = -1600; x < 1900; x += 16) for (let z = 1500; z < 1700; z += 16) getB(x, 5, z);
  return { put, still: getB(...spot), gold: id('Gold'), pieces: far.farLandSize() };`);
check('you can build there', built.put === built.gold, built);
check('buildings stay when you look at the rest of the world', built.still === built.gold);
check('land that nobody is near does not pile up', built.pieces <= 1300, built.pieces);
const bigBuild = await inPage(`const e = W.edits.size; runCommand('build a house', true); tick(20);
  const grew = W.edits.size - e; undoLast(); return { grew, all: [...W.edits.keys()].every((i) => vox.isCell(i)) };`);
check('building commands work there', bigBuild.grew > 50 && bigBuild.all, bigBuild);
check(
  'creatures live there',
  await inPage(
    `E.mobs.length = 0; for (let i = 0; i < 400; i++) step(0.05); return E.mobs.filter((m) => m.p.x > 1400).length;`,
  ),
);
// In some worlds this castle is so near that its cats were already there, and were cleared away just now.
const cats = await inPage(`const c = sites.nearestSite('castle', 1500, -1200); c.lived = false;
  P.fly = true; P.p.set(c.x, 78, c.z); for (let i = 0; i < 160; i++) { P.p.set(c.x, 78, c.z); step(0.05); }
  const here = () => E.mobs.filter((m) => m.k === 'pinkcat' && Math.hypot(m.p.x - c.x, m.p.z - c.z) < 60).length;
  const some = here(); for (let i = 0; i < 160; i++) { P.p.set(c.x, 78, c.z); step(0.05); } const later = here();
  P.p.set(1500.5, 74, -1199.5); return [some, later];`);
check('pink cats live in far castles, once', cats[0] === 9 && cats[1] === 9, cats);
check(
  'the end of the world is a wall',
  await inPage(
    `return vox.isSolid(size.LAND_TO, 70, 0) && vox.isSolid(0, 70, size.LAND_FROM - 1) && !vox.isSolid(size.LAND_TO - 1, 79, 0);`,
  ),
);

// ---- saving ----
const saved = await inPage(`window.__nlc.saveWorld(); const world = JSON.parse(JSON.stringify(G.world));
  window.__nlc.quitToMenu(); const menu = size.LAND_TO === 96 && size.LAND_FROM === 0;
  window.__nlc.playWorld(world); tick();
  return { menu, x: P.p.x, gold: getB(1503, 70, -1200) === id('Gold'), edit: W.edits.get(vox.voxelIndex(1503, 70, -1200)) === id('Gold') };`);
check('the menu keeps its small land', saved.menu);
check('you come back where you were', saved.x === 1500.5, saved);
check('and so does what you built', saved.gold && saved.edit, saved);
const old = await inPage(`window.__nlc.quitToMenu();
  window.__nlc.playWorld({ id: 'old', name: 'Old', terrain: 'isles', mode: 'creative', seed: 7, edits: [[40 + 40 * 96 + 30 * 9216, id('Gold')]], pos: [40, 32, 41] });
  tick(); return [size.LAND_TO - size.LAND_FROM, getB(40, 30, 40) === id('Gold'), P.p.x];`);
check(
  'the oldest, smallest worlds grow too, with everything in place',
  old[0] === 960 && old[1] && old[2] === 40,
  old,
);
const trip =
  await inPage(`runCommand('travel to umbra'); tick(); runCommand('teleport to 700 60 -600'); tick(3);
  const spot = [703, 60, -600]; setBlocks([[vox.voxelIndex(...spot), id('Gold')]]);
  for (let i = 0; i < 80; i++) step(0.05);
  const there = { x: P.p.x, z: P.p.z, y: P.p.y, ground: vox.groundY(P.p.x, P.p.z), drawn: [...chunkMeshes.keys()].filter((k) => k.startsWith('43,')).length };
  runCommand('go home'); tick(); const home = [W.dimension, size.LAND_TO - size.LAND_FROM];
  runCommand('travel to umbra'); tick();
  return { there, home, where: W.dimension, kept: getB(...spot) === id('Gold') };`);
check(
  'you can go far out in another dimension',
  trip.where === 'umbra' &&
    trip.there.x === 700.5 &&
    trip.there.y >= trip.there.ground - 0.1 &&
    trip.there.drawn > 3,
  trip,
);
check('home keeps its own size', trip.home[0] === 'home' && trip.home[1] === 960, trip);
check('what you build far out in a dimension stays', trip.kept, trip);
check('nothing went wrong in the page', !game.errors.length, game.errors);

console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await game.close();
process.exit(results.every(Boolean) ? 0 : 1);
