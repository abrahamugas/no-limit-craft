/*
 * Tall world test: 500 blocks of sky above the land to build in, and 200 blocks of rock below it to dig in.
 *
 * What: every kind of world has the room, old cells keep their numbers, building, digging, falling, drawing and
 *   saving work up there and down there, and none of it costs memory before somebody changes something.
 * How: one page, driven like tests/big-world.mjs, which checks that the land itself did not change.
 *   Run with `node tests/tall-world.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: NUMBERS are cell numbers as saves have them. If one changes, players' buildings move: never update them.
 */
import { openGame } from './harness.mjs';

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
    const { G, P, W, E, BLOCKS, loadWorld, getB, step, runCommand } = window.__nlc;
    const size = await import('/js/core/constants.js');
    const vox = await import('/js/world/voxels.js');
    const tall = await import('/js/world/tall-land.js');
    const { setBlocks, undoLast } = await import('/js/world/edits.js');
    const { chunkMeshes } = await import('/js/world/chunks.js');
    const id = (name) => BLOCKS.findIndex((b) => b && b.n === name);
    const put = (x, y, z, block) => setBlocks([[vox.voxelIndex(x, y, z), block]]);
    const tick = (n = 5, dt = 0.05) => { for (let i = 0; i < n; i++) step(dt); };
    const drawn = (key) => (chunkMeshes.get(key) || []).filter((m) => m.userData.section !== undefined);
    ${code}
  })()`);

// ---- every kind of world ----
const KINDS = [
  ['isles', [384, 80], 'home', 580],
  ['dream', [384, 80], 'home', 580],
  ['flat', [96, 48], 'home', 548],
  ['isles', [384, 80], 'umbra', 564],
  ['isles', [384, 80], 'skyreach', 564],
];
for (const [terrain, land, dimension, top] of KINDS) {
  const world = await inPage(`
    loadWorld(5, '${terrain}', null, null, { size: ${JSON.stringify(land)}, school: 3, grown: true, dimension: '${dimension}' });
    const wrong = []; const seen = new Set();
    const [a, b] = [size.LAND_FROM, size.LAND_TO - 1];
    for (const x of [a, -1, 0, 50, b]) for (const z of [a, 0, 70, b])
      for (const y of [-200, -199, -17, -16, -1, 0, 1, size.WORLD_Y - 1, size.WORLD_Y, 300, size.WORLD_TOP - 1]) {
        const i = vox.voxelIndex(x, y, z);
        if (String(vox.cellOf(i)) !== String([x, y, z]) || !vox.isCell(i) || seen.has(i)) wrong.push([x, y, z, i]);
        seen.add(i);
      }
    let holes = 0; let rock = 0; let gold = 0;
    for (let x = 0; x < size.WORLD_X; x += 3) for (let z = 0; z < size.WORLD_Z; z += 3) {
      if (!getB(x, 0, z)) holes++;
      const deep = getB(x, -1 - ((x * 7 + z) % 200), z); if (deep) rock++; if (deep === id('Gold')) gold++;
    }
    return { top: size.WORLD_TOP, bottom: size.WORLD_BOTTOM, wrong, holes, rock, gold, kept: tall.tallSections(),
      out: [vox.voxelIndex(0, size.WORLD_TOP, 0), vox.voxelIndex(0, -201, 0)], next: vox.isCell(vox.voxelIndex(b, size.WORLD_TOP - 1, b) + 1) };`);
  const name = `${dimension} ${terrain} ${land[1]}`;
  check(`${name}: 500 higher and 200 deeper`, world.top === top && world.bottom === -200, world);
  check(`${name}: every cell has a number of its own`, !world.wrong.length, world.wrong);
  check(`${name}: nothing beyond that`, world.out.join() === '-1,-1' && !world.next, world);
  const floats = terrain === 'dream' || dimension === 'skyreach';
  check(
    floats ? `${name}: open air under the islands` : `${name}: rock with gold in it, all the way down`,
    floats ? !world.rock : !world.holes && world.gold > 0 && world.rock > world.gold * 10,
    world,
  );
  check(`${name}: no memory before anybody comes`, world.kept === 0, world.kept);
}

const NUMBERS = { '10,3,20': 450058, '384,79,10': 1183374912, '5,-200,5': 1198100933, '5,80,5': 4147220933 };
const numbers = await inPage(`loadWorld(5, 'isles', null, null, { size: [384, 80], school: 3, grown: true });
  return Object.fromEntries(${JSON.stringify(Object.keys(NUMBERS))}.map((k) => [k, vox.voxelIndex(...k.split(',').map(Number))]));`);
check('cells keep the numbers that saves use', JSON.stringify(numbers) === JSON.stringify(NUMBERS), numbers);

// ---- building high ----
await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await inPage(`tick(); runCommand('creative mode'); tick();`);
const high = await inPage(`runCommand('teleport to 40 575 40'); P.fly = true; P.v.set(0, 0, 0); tick(2);
  const y = P.p.y;
  put(40, 570, 40, id('Gold')); put(40, 579, 44, id('Gold')); tick(12);
  P.fly = false; P.p.set(40.5, 573, 40.5); P.v.set(0, 0, 0); tick(40);
  return { y, put: getB(40, 570, 40), top: getB(40, 579, 44), gold: id('Gold'), feet: P.p.y, over: vox.groundY(40, 40), drawn: drawn('2,2').length };`);
check('you can go up there', high.y > 570, high);
check('you can build up to the top', high.put === high.gold && high.top === high.gold, high);
check('and stand on it', Math.abs(high.feet - 571) < 0.05 && high.over === 571, high);
check('it is drawn', high.drawn > 0, high);
const house = await inPage(`const n = W.edits.size; runCommand('build a house', true); tick(3);
  const ys = [...W.edits.keys()].slice(n).map((i) => vox.cellOf(i)[1]); undoLast(); tick(3);
  return { n: ys.length, low: Math.min(...ys), left: getB(40, 570, 40) === id('Gold') };`);
check(
  '"build a house" builds beside you, not on the ground far below',
  house.n > 5 && house.low > 540,
  house,
);
const tower =
  await inPage(`const floor = []; for (let x = 30; x < 90; x++) for (let z = 50; z < 110; z++) floor.push([vox.voxelIndex(x, 60, z), 3]);
  setBlocks(floor); P.fly = false; P.yaw = 0; P.p.set(60.5, 61.1, 55.5); P.v.set(0, 0, 0); tick(2);
  const n = W.edits.size; runCommand('build the biggest tower', true); tick(3);
  const top = [...W.edits.keys()].slice(n).reduce((m, i) => Math.max(m, vox.cellOf(i)[1]), 0); undoLast(); tick(3);
  setBlocks(floor.map(([i]) => [i, 0])); return top;`);
check('big builds go through the old limit of 80', tower > 110, tower);

// ---- digging deep ----
const deep =
  await inPage(`const dug = []; for (let y = -200; y < 60; y++) if (getB(70, y, 70)) dug.push([vox.voxelIndex(70, y, 70), 0]);
  setBlocks(dug); P.fly = false; P.p.set(70.5, -190, 70.5); P.v.set(0, 0, 0); put(70, -196, 70, id('Gold')); tick(60);
  return { feet: P.p.y, ground: vox.groundY(70, 70), open: getB(70, -100, 70), wall: getB(71, -100, 70), drawn: drawn('4,4').length, sections: tall.tallSections() };`);
check(
  'you can dig all the way down and stand there',
  deep.ground === -195 && Math.abs(deep.feet + 195) < 0.1,
  deep,
);
check('a shaft has walls, and they are drawn', !deep.open && deep.wall && deep.drawn >= 13, deep);
check('only what somebody touched is in memory', deep.sections < 60, deep.sections);
const edge =
  await inPage(`const spot = [80, -40, 72]; setBlocks([[vox.voxelIndex(...spot), 0]]); P.p.set(75, -40, 72); tick(12);
  return [drawn('5,4').length, drawn('4,4').some((m) => m.userData.section === -3)];`);
check('a hole at the edge of a section shows the rock next to it', edge[0] > 0 && edge[1], edge);
const fell =
  await inPage(`setBlocks([-196, -197, -198, -199, -200].map((y) => [vox.voxelIndex(70, y, 70), 0]));
  P.fly = false; P.p.set(70.5, -190, 70.5); P.v.set(0, 0, 0); window.__said.length = 0; tick(80);
  await new Promise((done) => setTimeout(done, 50));
  return { y: P.p.y, said: window.__said.join() };`);
check(
  'below the bottom you fall out and come back',
  fell.y > 0 && /fell off the world/.test(fell.said),
  fell,
);
const crowd = await inPage(
  `P.fly = true; for (let i = 0; i < 1200; i++) { P.p.set(70.5, -150, 70.5); P.v.set(0, 0, 0); step(0.05); } return E.mobs.length;`,
);
check('creatures do not pile up above somebody deep down', crowd < 60, crowd);

// ---- speed ----
const speed =
  await inPage(`const cells = []; for (let y = 100; y < 580; y++) for (const [x, z] of [[100, 100], [101, 100], [100, 101], [101, 101]]) cells.push([vox.voxelIndex(x, y, z), id('Gold')]);
  P.p.set(110, 300, 110); setBlocks(cells); tick(40);
  let worst = 0; for (let i = 0; i < 20; i++) { put(102, 300, 100, i % 2 ? 0 : 1); const t = performance.now(); step(0.05); worst = Math.max(worst, performance.now() - t); }
  let t = performance.now(); let sum = 0; for (let i = 0; i < 1e6; i++) sum += getB(i % 300, i % 60, (i * 7) % 300); const land = performance.now() - t;
  return { worst, land, sum: sum > 0 };`);
console.log(
  `     a frame with a change on a 480 high tower: ${speed.worst.toFixed(0)} ms; a million blocks read: ${speed.land.toFixed(0)} ms`,
);
check('one block on a high tower does not hold up the game', speed.worst < 250, speed);

// ---- saving ----
const saved =
  await inPage(`put(-300, 400, 700, id('Gold')); put(-300, -90, 700, id('Gold')); P.p.set(40.5, 571.1, 40.5);
  window.__nlc.saveWorld(); const world = JSON.parse(JSON.stringify(G.world));
  window.__nlc.quitToMenu(); window.__nlc.playWorld(world);
  return { y: P.p.y, high: getB(40, 570, 40), far: getB(-300, 400, 700), low: getB(-300, -90, 700), shaft: getB(70, -100, 70), gold: id('Gold') };`);
check(
  'high and deep changes come back, and so do you',
  [saved.high, saved.far, saved.low].every((b) => b === saved.gold) && saved.shaft === 0 && saved.y > 570,
  saved,
);
check('nothing went wrong in the page', !game.errors.length, game.errors);

console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await game.close();
process.exit(results.every(Boolean) ? 0 : 1);
