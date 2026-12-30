/*
 * Chests for one player: the private chest, what older worlds had in their chests, and breaking them.
 *
 * What: makes a private chest at the crafting table, uses both kinds by clicking, opens worlds that were saved
 *   before chests were shared, and merges and files those worlds.
 * How: one browser page. Keys and clicks are real; time is moved with __nlc.step(dt). Run with
 *   `npm run test:chests`, which also runs tests/chests-friends.mjs. Exits with code 1 if any check failed.
 *   Pictures go to test-output/.
 * Careful: arena() puts the player on a floor in the air, looking at the cell (200, 61, 202).
 */
import fs from 'node:fs';
import path from 'node:path';
import { openGame, ROOT } from './harness.mjs';

const OUTPUT = path.join(ROOT, 'test-output');
fs.mkdirSync(OUTPUT, { recursive: true });

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const game = await openGame('src', { paint: true });
const { page } = game;
page.setDefaultTimeout(5000);
const tick = (count = 3, dt = 0.05) =>
  page.evaluate(
    ([n, d]) => {
      for (let i = 0; i < n; i++) window.__nlc.step(d);
    },
    [count, dt],
  );
const inPage = (code) =>
  page.evaluate(`(async () => {
    const { G, P, W, E, NET, BLOCKS, WEAPONS, store } = window.__nlc;
    const id = (name) => BLOCKS.findIndex((b) => b?.n === name);
    const item = (name) => 'b:' + id(name);
    const { voxelIndex } = await import('/js/world/voxels.js');
    const { setBlocks, undoLast, placeWithUndo } = await import('/js/world/edits.js');
    const { playerId } = await import('/js/core/identity.js');
    const at = (x, y, z) => W.vox[voxelIndex(x, y, z)];
    const spot = voxelIndex(200, 61, 202);
    ${code}
  })()`);
const state = (expression) => inPage(`return ${expression};`);
const said = () => page.evaluate(() => window.__said.slice(-3));
const use = async () => {
  await page.keyboard.press('KeyR');
  await tick();
};
const dialog = () => page.innerText('#modal');
const click = (text) => page.click(`#modal button:has-text("${text}")`);
const shut = () => page.evaluate(() => (document.getElementById('modal').hidden = true));

/** A chest of this kind straight ahead, and these things with the player. */
const arena = (block, inv = {}, bar = []) =>
  inPage(`
    document.getElementById('modal').hidden = true;
    const edits = [];
    for (let x = 194; x < 207; x++) for (let z = 194; z < 212; z++) {
      edits.push([voxelIndex(x, 60, z), id('Slate')]);
      for (let y = 61; y < 67; y++) edits.push([voxelIndex(x, y, z), 0]);
    }
    setBlocks(edits);
    ${block ? `setBlocks([[spot, id('${block}')]]);` : ''}
    E.mobs.length = 0;
    P.fx = {}; P.cool = 0; P.hp = 20; P.fly = false; P.v.set(0, 0, 0); P.armor = null;
    P.p.set(200.5, 61, 200.5); P.yaw = 0; P.pitch = -0.6;
    const named = (key) => (key[1] === ':' ? key : item(key));
    P.inv = Object.fromEntries(Object.entries(${JSON.stringify(inv)}).map(([k, n]) => [named(k), n]));
    P.bar = Array(9).fill(null);
    ${JSON.stringify(bar)}.forEach((key, i) => (P.bar[i] = named(key)));
    P.sel = 0; window.__nlc.step(0.01);`);
const breakIt = () =>
  inPage(`const { breakBlockAt } = await import('/js/player/tools.js');
    breakBlockAt({ x: 200, y: 61, z: 202, b: at(200, 61, 202), n: [0, 1, 0], t: 2 });`);

await page.click('#quick');
await page.click('#modal button >> nth=0');
await tick();
await inPage("G.mode = 'survival'; G.set.mobs = 0;");

// ---- making one ----
await arena('Crafting table', { Chest: 1, Gold: 8 });
await use();
await click('Chest');
await page.click('#modal [data-spot="4"]');
await click('Gold');
for (const spot of [0, 1, 2, 3, 5, 6, 7, 8]) await page.click(`#modal [data-spot="${spot}"]`);
await page.click('#modal #result button');
check(
  'a chest with gold all around it makes a private chest',
  await state("P.inv[item('Private chest')] === 1 && !P.inv[item('Gold')] && !P.inv[item('Chest')]"),
  await state('P.inv'),
);

// ---- using one ----
await arena(null, { 'Private chest': 1, Gold: 5, 'w:sword': 1 }, ['Private chest', 'Gold', 'w:sword']);
await use();
check('it can be put down', await state("BLOCKS[at(200, 61, 202)].n === 'Private chest'"));
check('and belongs to who put it down', await state('W.locks.get(spot)?.o === playerId()'));
await inPage('P.sel = 1');
await use();
check(
  'it opens and is empty',
  /private chest/i.test(await dialog()) && /empty/i.test(await dialog()),
  await dialog(),
);
await click('Put Gold');
check(
  'things go in',
  (await state("!P.inv[item('Gold')]")) && /Gold x5/.test(await dialog()),
  await dialog(),
);
check(
  'and are kept as theirs only',
  await state('G.kept[spot][playerId()][0][1] === 5 && !(G.chests[spot] || []).length'),
);
await page.screenshot({ path: path.join(OUTPUT, 'private-chest.png') });
await inPage(`G.kept[spot][77] = [['w:axe', 1]];`);
await shut();
await use();
check("somebody else's things don't show", !/axe/i.test(await dialog()), await dialog());
await click('Gold x5');
check('and out again', await state("P.inv[item('Gold')] === 5"));
await shut();

// ---- breaking ----
await inPage(`G.kept[spot][playerId()] = [['b:3', 4]]; W.locks.set(spot, { o: 99, n: 'Sam' });`);
await breakIt();
check(
  "nobody breaks somebody else's, not even the headmaster",
  (await state("BLOCKS[at(200, 61, 202)]?.n === 'Private chest'")) && /Sam/.test((await said()).join()),
  await said(),
);
check(
  'nor builds over it',
  await state("(placeWithUndo([[spot, 3]]), BLOCKS[at(200, 61, 202)].n === 'Private chest')"),
);
await inPage('W.locks.set(spot, { o: playerId(), n: "Me" });');
await breakIt();
check('its owner can', await state("!at(200, 61, 202) && P.inv[item('Private chest')] === 1"));
check('and has what was theirs in it', await state("P.inv['b:3'] === 4"), await state('P.inv'));
check(
  'what others had in it waits for them',
  await state("G.kept.w[77][0][0] === 'w:axe'"),
  await state('G.kept'),
);

await arena('Chest', { Gold: 3 }, ['Gold']);
await inPage("G.chests[spot] = [['w:axe', 1]];");
await use();
check('a regular chest shows what everybody shares', /Battle axe/.test(await dialog()), await dialog());
await click('Put Gold');
check('and takes things', await state('G.chests[spot].length === 2 && !P.inv[item("Gold")]'));
await page.screenshot({ path: path.join(OUTPUT, 'chest.png') });
await shut();
await breakIt();
check(
  'whoever breaks a regular chest gets what is in it',
  await state("P.inv['w:axe'] === 1 && P.inv[item('Gold')] === 3 && !G.chests[spot]"),
  await state('P.inv'),
);

// ---- hands ----
await arena('Private chest', { 'a:max': 1 }, ['a:max']);
await inPage("P.armor = 'max'");
await use();
await click('Put Max');
check('a suit that is worn comes off when it goes in', await state('P.armor === null && !P.inv["a:max"]'));
await arena('Private chest', {}, ['Gold']);
await use();
check(
  'what you only see in your bar but do not have stays out',
  !/Put Gold/.test(await dialog()),
  await dialog(),
);
await arena('Private chest', { 'Spark ore': 2 }, ['Spark ore']);
await inPage("G.mode = 'creative'");
await use();
await click('Put Spark ore');
check('spark ore is counted in creative mode too', await state("!P.inv[item('Spark ore')]"));
await inPage("G.mode = 'survival'");
await shut();

// ---- saving and coming back ----
await arena('Private chest', { Gold: 2 }, ['Gold']);
await use();
await click('Put Gold');
await shut();
const back = await inPage(`
  window.__nlc.saveWorld();
  const world = JSON.parse(JSON.stringify(G.world));
  window.__nlc.quitToMenu();
  window.__nlc.playWorld(world);
  return G.kept[spot]?.[playerId()]?.[0][1] === 2 && W.locks.get(spot)?.o === playerId();`);
check('things and owner are there after leaving and coming back', back);

// ---- worlds from before ----
const old = await inPage(`
  window.__nlc.saveWorld();
  const world = JSON.parse(JSON.stringify(G.world));
  delete world.split; delete world.kept; delete world.locks;
  world.chests = { [spot]: [['w:katana', 1], ['b:14', 6]], 999: [] };
  world.edits = [...new Map(world.edits).set(spot, id('Chest'))];
  world.dims = { emberdeep: { chests: { 5: [['b:3', 1]] }, edits: [] } };
  world.pos = [200.5, 61, 200.5];
  window.__nlc.quitToMenu();
  window.__old = JSON.stringify(world);
  window.__nlc.playWorld(world);
  P.yaw = 0; P.pitch = -0.6; P.inv = {}; P.bar = Array(9).fill(null); E.mobs.length = 0;
  window.__nlc.step(0.01);
  return { shared: G.chests[spot], ember: G.world.dims.emberdeep };`);
check('older worlds: nothing old becomes shared', old.shared.length === 0, old);
check('in every dimension', old.ember.kept?.[5]?.[0]?.length === 1 && !old.ember.chests[5].length, old);
await use();
check(
  'the owner still finds everything, marked as theirs',
  /Curved sword/.test(await dialog()) && /Gold x6/.test(await dialog()) && /only you/i.test(await dialog()),
  await dialog(),
);
await page.screenshot({ path: path.join(OUTPUT, 'chest-old-things.png') });
await click('Curved sword');
check('and can take it', await state("P.inv['w:katana'] === 1"));
await shut();
await breakIt();
check(
  'breaking that chest gives the owner the rest',
  await state("P.inv['b:14'] === 6"),
  await state('P.inv'),
);
check(
  'opening it a second time changes nothing more',
  await inPage(`
    window.__nlc.saveWorld();
    const world = JSON.parse(JSON.stringify(G.world));
    world.chests[spot] = [['b:3', 9]];
    window.__nlc.quitToMenu();
    window.__nlc.playWorld(world);
    return G.chests[spot].length === 1;`),
);

const merged = await inPage(`
  const { takeIn, replaceShared, sharedPart } = await import('/js/core/world-parts.js');
  const copy = (value) => JSON.parse(JSON.stringify(value));
  // The owner's copy and the online one are old; a friend has played with the new version.
  const mine = JSON.parse(window.__old);
  const base = copy(sharedPart(mine));
  const theirs = copy(base);
  theirs.split = 1;
  theirs.kept = { [spot]: { 0: theirs.chests[spot], 42: [['b:1', 2]] } };
  theirs.chests[spot] = [['b:1', 7]];
  theirs.locks = { 12: [42, 'Sam'], 13: ['x', 'y'] };
  takeIn(mine, base, theirs);
  const first = copy(mine);
  // Then the owner takes one thing out while the friend adds another to the same chest.
  const base2 = copy(sharedPart(mine));
  const theirs2 = copy(base2);
  theirs2.kept[spot][42].push(['w:axe', 1]);
  mine.kept[spot][0].pop();
  takeIn(mine, base2, theirs2);
  // Back to a version from before.
  const world = copy(mine);
  replaceShared(world, copy(sharedPart(JSON.parse(window.__old))));
  return { first, second: copy(mine), restored: world, spot };`);
const { first, second, restored, spot } = merged;
check(
  "a friend's version of an older world: old things stay the owner's, new ones are shared",
  first.kept[spot][0].length === 2 && first.chests[spot][0][1] === 7 && first.kept[spot][42].length === 1,
  first.kept,
);
check('and only proper owners come along', first.locks[12]?.[0] === 42 && !first.locks[13], first.locks);
check(
  'two players changing their own things in one chest both keep them',
  second.kept[spot][0].length === 1 && second.kept[spot][42].length === 2,
  second.kept,
);
check(
  'a version from before chests were shared is brought back the same way',
  restored.kept[spot][0].length === 2 && !restored.kept[spot][42] && !restored.chests[spot].length,
  restored.kept,
);
const moved = await inPage(`
  const { changeOwner } = await import('/js/ui/world-file.js');
  const world = { locks: { 1: [5, 'A'], 2: [6, 'B'] }, kept: { 1: { 5: [['b:1', 1]], 6: [['b:2', 1]] } } };
  changeOwner(world, 5, 8);
  return world;`);
check(
  'a world file: the things and chests go along to the new number',
  moved.locks[1][0] === 8 &&
    moved.locks[2][0] === 6 &&
    moved.kept[1][8]?.length === 1 &&
    moved.kept[1][6] &&
    !moved.kept[1][5],
  moved,
);

check('no page errors', game.errors.length === 0, game.errors);
await game.close();
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
