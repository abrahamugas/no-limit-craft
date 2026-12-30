/*
 * The land of the private dimensions: as big as a normal world, with caves.
 *
 * What: the island from before is exactly as it was, the land around it is as big, tall and deep as a normal world, everything
 *   saved before is still in its place, and every cave can be walked from its mouth down to its lair and back.
 * How: one page, with worlds loaded by hand. ISLAND holds fingerprints of the islands from before there was land around them.
 *   Run with `node tests/private-land.mjs`. Exits with code 1 if any check failed.
 * Careful: a changed fingerprint means that what players built would stand in different land. Never update them to make this
 *   pass.
 */
import { openGame } from './harness.mjs';

const ISLAND = [4175482172, 2070944040, 2176944635];
const KINDS = ['frost', 'garden', 'gloom'];

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}
const game = await openGame('src', { width: 480, height: 300 });
const { page } = game;
page.setDefaultTimeout(5000);
await page.waitForFunction(() => window.__nlc);
const inPage = (code) =>
  page.evaluate(`(async () => {
    const { G, P, W, E, BLOCKS, loadWorld, getB, step } = window.__nlc;
    const size = await import('/js/core/constants.js');
    const map = await import('/js/core/pocket-map.js');
    const vox = await import('/js/world/voxels.js');
    const land = await import('/js/world/pocket-land.js');
    const list = await import('/js/world/pockets.js');
    const load = (kinds, more = {}, edits = null) => loadWorld(5, 'isles', edits, null, { size: [384, 80], school: 3, grown: true,
      pockets: kinds.map((kind, n) => [n, 11 + n, kind, 'P' + n, 1234 + kind, 0.3, 0, 1]), ...more });
    ${code}
  })()`);

// ---- the island ----
for (const [kind, print] of ISLAND.entries()) {
  const now = await inPage(`load([${kind}]); let a = 7;
    for (let y = 1; y < 48; y++) for (let dz = -128; dz < 128; dz++) for (let dx = -128; dx < 128; dx++)
      if (Math.min(Math.abs(dx), Math.abs(dz)) > 2) a = Math.imul(a ^ getB(4224 + dx, y, 256 + dz), 16777619);
    return a >>> 0;`);
  check(`${KINDS[kind]}: the island is exactly as it was`, now === print, now);
}

// ---- the size ----
const sizes = await inPage(`load([0, 1, 2]); return W.pockets.map((pocket) => {
  const [mx, my, mz] = land.pocketMiddle(pocket);
  const rows = [[-1920, 0], [1919, 0], [0, -1920], [0, 1919], [-1920, 1919], [900, -1300]];
  const { WORLD_BOTTOM: bottom, POCKET_TOP: top } = size;
  return { ground: rows.every(([a, b]) => getB(mx + a, 1, mz + b) && getB(mx + a, bottom, mz + b) && vox.inWorld(mx + a, top - 1, mz + b)),
    ends: !vox.inWorld(mx - 1921, 5, mz) && !vox.inWorld(mx + 1920, 5, mz) && !vox.inWorld(mx, top, mz) && !vox.inWorld(mx, bottom - 1, mz),
    surface: rows.every(([a, b]) => { const y = land.pocketSurface(pocket, mx + a, mz + b); return y >= 1 && y <= 34; }) }; })
  .concat({ land: size.LAND_TO - size.LAND_FROM === size.POCKET_SIDE, top: size.WORLD_TOP === size.POCKET_TOP });`);
check(
  'all three are as wide, tall and deep as a normal world',
  sizes.every((row) => Object.values(row).every(Boolean)),
  sizes,
);
const other = await inPage(`const at = [[5000, 20, 900], [4230, -50, 256], [3000, 8, -900]];
  const read = () => at.map(([x, y, z]) => [getB(x, y, z), getB(x + 1, y - 9, z)].join()).join(' ');
  load([1]); const home = read(); load([1], { dimension: 'skyreach' }); const away = read();
  loadWorld(9, 'dream', null, null, { size: [96, 48], grown: true, pockets: [[0, 11, 1, 'P', 1235, 0.3, 0, 1]] });
  return [home, away, read()];`);
check('and the same from every world and dimension', new Set(other).size === 1, other);

// ---- numbers of cells ----
const numbers = await inPage(`load(Array(24).fill(0)); let wrong = []; const seen = new Set();
  for (let n = 0; n < 24; n++) { const [mx, , mz] = land.pocketMiddle(W.pockets[n]);
    for (const [a, y, b] of [[0, 18, 0], [-128, 0, -128], [127, 511, 127], [0, 512, 0], [0, -1, 0], [-129, 5, 0], [128, 5, 0], [-1920, -200, -1920], [1919, 579, 1919]]) {
      const i = vox.voxelIndex(mx + a, y, mz + b); seen.add(i);
      const place = [mx + a, y, mz + b].join();
      if (!vox.isCell(i) || vox.cellOf(i).join() !== place || W.pockets[n] !== W.pockets[map.pocketNumberAt(mx + a, mz + b)]) wrong.push(place); } }
  const [x, , z] = land.pocketMiddle(W.pockets[0]);
  const box = 65536 * 512;
  return { wrong, all: seen.size, first: vox.voxelIndex(x, 18, z) === 2 ** 40 + 128 + 128 * 256 + 18 * 65536,
    third: vox.voxelIndex(land.pocketMiddle(W.pockets[2])[0], 18, z) - vox.voxelIndex(x, 18, z) === 2 * box };`);
check('every cell has its own number', !numbers.wrong.length && numbers.all === 24 * 9, numbers);
check('and those of the islands kept theirs', numbers.first && numbers.third, numbers);

// ---- a save from before ----
const old = await inPage(`const cell = (n, a, y, b) => 2 ** 40 + a + b * 256 + (y + n * 512) * 65536;
  const saved = { edits: [[cell(0, 130, 30, 131), 3], [cell(2, 140, 31, 120), 3]], chests: {}, mobs: [['cow', 4226, 20, 260, 1], ['pig', 4096 + 768 + 100.5, 20, 200, 1]] };
  const place = list.withPockets({ edits: [], mobs: [] }, saved);
  load([0, 1, 2], {}, place.edits);
  const [mx, , mz] = land.pocketMiddle(W.pockets[2]);
  const again = list.withPockets({ edits: [], mobs: [] }, list.splitPockets(place).pockets);
  const moved = list.withPockets({ edits: [], mobs: [] }, list.movePocket(list.splitPockets(place).pockets, 2, 7)).mobs[1];
  load(Array(8).fill(0));
  const seventh = land.pocketMiddle(W.pockets[7]);
  return { blocks: getB(4226, 30, 259), cow: place.mobs[0].join(), pig: place.mobs[1].join(), wanted: ['pig', mx - 27.5, 20, mz - 56, 1].join(),
    again: JSON.stringify(again.mobs) === JSON.stringify(place.mobs), moved: moved.join(), there: ['pig', seventh[0] - 27.5, 20, seventh[2] - 56, 1].join() };`);
const oldBlocks = await inPage(`const cell = 2 ** 40 + 140 + 120 * 256 + (31 + 2 * 512) * 65536;
  load([0, 1, 2], {}, [[2 ** 40 + 130 + 131 * 256 + 30 * 65536, 3], [cell, 3]]);
  const [mx, , mz] = land.pocketMiddle(W.pockets[2]); return [getB(4226, 30, 259), getB(mx + 12, 31, mz - 8)];`);
check('blocks from an older save are where they were', oldBlocks.join() === '3,3', oldBlocks);
check('creatures too', old.cow === 'cow,4226,20,260,1' && old.pig === old.wanted, old);
check('and saving them again keeps them there', old.again && old.moved === old.there, old);

// ---- caves ----
/** Walk from the lair to the mouth with steps of one block at most, so that the same way leads down again. */
const WALK = `const free = (x, y, z) => !vox.isSolid(x, y, z);
  const walk = ({ mouth, halls, lair }) => {
    const key = (x, y, z) => x + ',' + y + ',' + z;
    const seen = new Set([key(lair.x, lair.y, lair.z)]);
    let edge = [[lair.x, lair.y, lair.z]]; let out = false; const met = new Set();
    while (edge.length) { const next = [];
      for (const [x, y, z] of edge) {
        if (y >= mouth.y && Math.hypot(x - mouth.x, z - mouth.z) < 3) out = true;
        halls.forEach((hall, i) => { if (hall.x === x && hall.z === z && hall.y === y) met.add(i); });
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const d of [0, 1, -1]) {
          const [X, Y, Z] = [x + a, y + d, z + b];
          if (Math.abs(X - lair.x) < 80 && Math.abs(Z - lair.z) < 80 && !seen.has(key(X, Y, Z)) && Y < mouth.y + 3 &&
            free(X, Y, Z) && free(X, Y + 1, Z) && !free(X, Y - 1, Z) && (d < 1 || free(x, y + 2, z)) && (d > -1 || free(X, Y + 2, Z))) {
            seen.add(key(X, Y, Z)); next.push([X, Y, Z]); } } }
      edge = next; }
    return out && met.size === halls.length; };`;
for (const kind of [0, 1, 2]) {
  const caves = await inPage(`load([${kind}]); ${WALK}
    const all = land.pocketCaves(W.pockets[0], 4224, 256);
    const every = land.pocketCaves(W.pockets[0]);
    const some = [...all.slice(0, 4), every.at(-1), every[200], every[400]];
    const room = every.filter((_, i) => i % 40 === 0).every(({ lair: { x, y, z, r } }) => {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.hypot(a, b) < r) {
        if (!vox.isSolid(x + a, y - 1, z + b)) return false;
        for (let c = 0; c < 8; c++) if (getB(x + a, y + c, z + b)) return false; }
      return true; });
    return { count: every.length, near: Math.hypot(all[0].mouth.x - 4224, all[0].mouth.z - 256), depth: all[0].lair.y, walked: some.map(walk), room,
      lairs: land.pocketLairs(W.pockets[0], 4224, 256)[0].x === all[0].lair.x };`);
  check(
    `${KINDS[kind]}: caves lead from the ground to a big hall far below, on foot`,
    caves.count > 500 && caves.near < 330 && caves.depth < -150 && caves.walked.every(Boolean),
    caves,
  );
  check(`${KINDS[kind]}: the lairs are empty, with a floor`, caves.room && caves.lairs, caves);
}
const drawn = await inPage(`load([0]); const chunks = await import('/js/world/chunks.js');
  const { lair } = land.pocketCaves(W.pockets[0], 4224, 256)[0];
  const deep = () => [...chunks.chunkMeshes.values()].flat().filter((mesh) => mesh.userData.section < 0);
  for (let i = 0; i < 60; i++) chunks.rebuildDirtyChunks(99, lair.x, lair.z, 20);
  const above = deep().filter((mesh) => mesh.userData.section < -9).length;
  for (let i = 0; i < 60; i++) chunks.rebuildDirtyChunks(99, lair.x, lair.z, lair.y);
  const below = deep().filter((mesh) => mesh.userData.section < -9).length;
  const { setBlocks } = await import('/js/world/edits.js');
  const wall = [lair.x, lair.y - 1, lair.z];
  setBlocks([[vox.voxelIndex(...wall), 0]]);
  for (let i = 0; i < 5; i++) chunks.rebuildDirtyChunks(99, lair.x, lair.z, lair.y);
  return { above, below, hole: getB(...wall) === 0, under: getB(wall[0], wall[1] - 1, wall[2]) > 0, still: getB(lair.x, lair.y, lair.z) === 0 };`);
check(
  'caves are drawn when you are near them, not from the ground',
  drawn.above === 0 && drawn.below > 5,
  drawn,
);
check('and you can dig in them', drawn.hole && drawn.under && drawn.still, drawn);

check('no errors in the page', game.errors.length === 0, game.errors);
await game.close();
console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
