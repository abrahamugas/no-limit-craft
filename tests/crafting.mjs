/*
 * Crafting test: the crafting table, its shapes and the spark tools.
 *
 * What: makes a table out of wood the way a player does, crafts by clicking, and tries the three spark
 *   tools on blocks and creatures, in survival and creative mode.
 * How: one browser page. Keys and clicks are real; time is moved with __nlc.step(dt). Run with
 *   `node tests/crafting.mjs`. Prints one line per check and exits with code 1 if any failed.
 *   Pictures go to test-output/.
 * Careful: arena() empties a space high above the ground and puts the player on its floor, looking north
 *   (towards larger z). Everything is placed relative to that.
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

const game = await openGame('src');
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
    const { G, P, W, E, S, BLOCKS, WEAPONS } = window.__nlc;
    const id = (name) => BLOCKS.findIndex((b) => b?.n === name);
    const item = (name) => 'b:' + id(name);
    const { voxelIndex } = await import('/js/world/voxels.js');
    const { setBlocks } = await import('/js/world/edits.js');
    const at = (x, y, z) => W.vox[voxelIndex(x, y, z)];
    ${code}
  })()`);
const state = (expression) => inPage(`return ${expression};`);
const said = () => page.evaluate(() => window.__said.slice(-1)[0] || '');
const click = (selector) => page.click('#modal ' + selector);
const use = async () => {
  await page.keyboard.press('KeyR');
  await tick();
};

/** Stone floor at y 60, air above, no creatures. The block straight ahead is at (200, 61, 202). */
const arena = (inv, bar = []) =>
  inPage(`
    document.getElementById('modal').hidden = true;
    const edits = [];
    for (let x = 190; x < 211; x++) for (let z = 190; z < 216; z++) {
      edits.push([voxelIndex(x, 60, z), id('Slate')]);
      for (let y = 61; y < 68; y++) edits.push([voxelIndex(x, y, z), 0]);
    }
    setBlocks(edits);
    E.mobs.length = 0;
    P.fx = {}; P.cool = 0; P.hp = 20; P.fly = false; P.v.set(0, 0, 0);
    P.p.set(200.5, 61, 200.5); P.yaw = 0; P.pitch = -0.6;
    const named = (key) => (key[1] === ':' ? key : item(key));
    P.inv = Object.fromEntries(Object.entries(${JSON.stringify(inv)}).map(([k, n]) => [named(k), n]));
    P.bar = Array(9).fill(null);
    ${JSON.stringify(bar)}.forEach((key, i) => (P.bar[i] = named(key)));
    P.sel = 0; window.__nlc.step(0.01);`);
const ahead = () => state('BLOCKS[at(200, 61, 202)]?.n || ""');

await page.click('#quick');
await page.click('#modal button >> nth=0');
await tick();
await inPage("G.mode = 'survival'; G.set.mobs = 0;");

// ---- the recipes themselves ----
const clashes = await page.evaluate(async () => {
  const { RECIPES, MATERIALS } = await import('/js/data/recipes.js');
  const { findRecipe, fillFor } = await import('/js/player/crafting.js');
  const wrong = [];
  for (const recipe of RECIPES) {
    const spots = fillFor(recipe);
    const flipped = spots.map((_, i) => spots[i - (i % 3) + 2 - (i % 3)]);
    if (findRecipe(spots) !== recipe || findRecipe(flipped) !== recipe) wrong.push(recipe.key);
    if (!recipe.rows.every((row) => row.length === recipe.rows[0].length)) wrong.push(recipe.rows);
    if ([...recipe.rows.join('')].some((c) => c !== '.' && !MATERIALS[c])) wrong.push(recipe.rows);
  }
  return wrong;
});
check('every shape makes its own thing, also mirrored', clashes.length === 0, clashes);

// ---- wood becomes a table ----
await arena({ Trunk: 2 }, ['Trunk']);
await tick();
await use();
check('wood can be put down', (await ahead()) === 'Trunk', await ahead());
await use();
check('right click turns it into a table, with more wood in hand', (await ahead()) === 'Crafting table');
check('and costs nothing more', (await state("P.inv[item('Trunk')]")) === 1);
check('the table is not open yet', !(await page.isVisible('#modal')));
await page.evaluate(async () => (await import('/js/player/tools.js')).use(true));
check('a button that is still held down does not open it', !(await page.isVisible('#modal')));

await arena({ Trunk: 1 }, ['Trunk']);
await use();
await use();
check('it also works with the last piece of wood', (await ahead()) === 'Crafting table');

await arena({ Trunk: 5 }, ['Trunk']);
await inPage(
  "setBlocks([[voxelIndex(200, 61, 202), id('Trunk')], [voxelIndex(201, 61, 202), id('Trunk')]]);",
);
await use();
check('wood next to other wood stays wood', (await ahead()) === 'Trunk');
await arena({ Planks: 5 }, ['Planks']);
await inPage("setBlocks([[voxelIndex(200, 61, 202), id('Trunk')]]);");
await use();
check(
  'another block goes against the wood',
  (await ahead()) === 'Trunk' && (await state("P.inv[item('Planks')]")) === 4,
);
await arena({ Trunk: 5 }, ['Trunk']);
await inPage("setBlocks([[voxelIndex(200, 61, 202), id('Trunk')]]);");
await page.keyboard.down('ShiftLeft');
await use();
await page.keyboard.up('ShiftLeft');
check(
  'with Shift wood goes against it too',
  (await ahead()) === 'Trunk' && (await state("P.inv[item('Trunk')]")) === 4,
);
await inPage(
  'P.inv = {}; P.bar[0] = null; W.edits.delete(voxelIndex(200, 61, 202)); [201, 199].forEach((x) => setBlocks([[voxelIndex(x, 61, 202), 0]])); setBlocks([[voxelIndex(200, 62, 202), 0], [voxelIndex(200, 61, 201), 0]]);',
);
await use();
check('wood that grew there is not a table', (await ahead()) === 'Trunk', await ahead());

// ---- crafting by hand ----
const table = async (inv) => {
  await arena(inv);
  await inPage("setBlocks([[voxelIndex(200, 61, 202), id('Crafting table')]]);");
  await use();
};
const lay = async (name, spots) => {
  await click(`.materials button:has-text("${name}")`);
  for (const spot of spots) await click(`[data-spot="${spot}"]`);
};
const make = () => click('#result button');
const canMake = () => page.isEnabled('#modal #result button');

await table({ 'Spark ore': 9, Trunk: 2 });
check('the table opens with nine spots', (await page.locator('#modal .spot').count()) === 9);
check('nothing can be made from an empty table', !(await canMake()));
await page.screenshot({ path: path.join(OUTPUT, 'crafting-table.png') });
await lay('Spark ore', [1, 4, 7]);
check('three in a line show the sword', /Sparkstone sword/.test(await page.innerText('#modal #result')));
await make();
check('the sword is made', await state("P.inv['w:sparksword'] === 1 && P.inv[item('Spark ore')] === 6"));
check('the table is empty after making a tool', (await page.locator('#modal .spot canvas').count()) === 0);
await lay('Spark ore', [1, 4, 7]);
for (const spot of [1, 4, 7]) await click(`[data-spot="${spot}"]`);
check('clicking a filled spot empties it', !(await canMake()));
await lay('Spark ore', [2, 4, 6]);
await make();
check(
  'three on a diagonal make the spear',
  await state("P.inv['w:sparkspear'] === 1 && P.inv[item('Spark ore')] === 3"),
);
await lay('Spark ore', [0, 1, 2]);
check(
  'three across the top alone are not a pickaxe',
  !/pickaxe/.test(await page.innerText('#modal #result')),
);
await lay('Trunk', [4, 7]);
await page.screenshot({ path: path.join(OUTPUT, 'crafting-pickaxe.png') });
await make();
check(
  'with wood down the middle they make the pickaxe',
  await state("P.inv['w:sparkpick'] === 1 && !P.inv[item('Spark ore')] && !P.inv[item('Trunk')]"),
  await state('P.inv'),
);
check('the table is empty when the ore is gone', (await page.locator('#modal .spot canvas').count()) === 0);

await table({ 'Spark ore': 3, Planks: 2 });
await click('.recipe:has-text("Sparkstone spear")');
check('a shape in the list fills the table', await canMake());
await click('.recipe:has-text("Sparkstone pickaxe")');
await make();
check('planks work as a handle too', await state("P.inv['w:sparkpick'] === 1 && !P.inv[item('Planks')]"));
await click('.recipe:has-text("Star suit"), .recipe:has-text("tar") >> nth=0');
check(
  'a shape you can\u2019t pay for is only shown',
  !(await canMake()) && (await page.locator('.spot.faint canvas').count()) > 0,
);
check('and says what is missing', /You need .* more/.test(await page.innerText('#modal #result')));
await page.screenshot({ path: path.join(OUTPUT, 'crafting-missing.png') });

await table({ Trunk: 3 });
await lay('Trunk', [8]);
await make();
check(
  'one wood in any spot makes four planks',
  await state("P.inv[item('Planks')] === 4 && P.inv[item('Trunk')] === 2"),
);

const everything = {};
for (const name of [
  'Trunk',
  'Planks',
  'Slate',
  'Coral leaves',
  'Crystal',
  'Gold',
  'Sand',
  'Soil',
  'Spark ore',
  'Chest',
])
  everything[name] = 200;
await table(everything);
const names = await page.locator('#modal .recipe').count();
for (let i = 0; i < names; i++) {
  await click(`.recipe >> nth=${i}`);
  await make();
}
const made = await inPage(`const { RECIPES } = await import('/js/data/recipes.js');
  return RECIPES.filter((r) => !(P.inv[r.key] >= r.amount)).map((r) => r.key);`);
check('everything in the list can be made', names === 21 && made.length === 0, [names, made]);
await page.setViewportSize({ width: 390, height: 780 });
await page.screenshot({ path: path.join(OUTPUT, 'crafting-phone.png') });
check(
  'it fits on a phone',
  await page.evaluate(() => {
    const panel = document.querySelector('#modal .panel');
    return panel.scrollWidth <= panel.clientWidth + 1;
  }),
);
await page.setViewportSize({ width: 960, height: 600 });
await click('button:has-text("Back to game")');

await page.keyboard.press('KeyE');
await click('#mychest');
await page.waitForSelector('#modal #grid');
check(
  'the Craft list is gone from the bag',
  (await page.locator('#modal #rec').count()) === 0 && /crafting table/.test(await page.innerText('#modal')),
);
await click('button:has-text("Back to game")');

// ---- creative mode ----
await inPage("G.mode = 'creative';");
await table({ 'Spark ore': 4 });
check('blocks are endless in creative mode', (await page.locator('.materials .ct').count()) === 1);
await click('.recipe:has-text("Sparkstone pickaxe")');
await make();
check(
  'spark ore is used up in creative mode too',
  await state("P.inv[item('Spark ore')] === 1 && P.inv['w:sparkpick'] === 1"),
  await state('P.inv'),
);
check('and then there is not enough', !(await canMake()));
await click('button:has-text("Back to game")');

// ---- ranks and modes ----
await inPage("G.mode = 'adventure';");
await table({ 'Spark ore': 4 });
check(
  'nobody crafts in adventure mode',
  !(await page.isVisible('#modal')) && /craft/.test(await said()),
  await said(),
);
await inPage("G.mode = 'survival'; G.role = 'visitor';");
await use();
check(
  'visitors can\u2019t use the table',
  !(await page.isVisible('#modal')) && /only open doors/.test(await said()),
);
await inPage("G.role = 'headmaster';");

// ---- Sparkstone gives ore, and nobody gives it away ----
await arena({});
await inPage("setBlocks([[voxelIndex(200, 61, 202), id('Sparkstone')]]);");
await use();
check(
  'Sparkstone gives one spark ore',
  await state("P.inv[item('Spark ore')] === 1 && !P.inv['w:sparkpick']"),
);
await inPage('P.inv = {}; P.bar.fill(null);');
for (const wish of [
  'give me a spark sword',
  'give me a sparkstone spear',
  'give me the spark pickax',
  'give me spark ore',
]) {
  await page.evaluate((text) => window.__nlc.runCommand(text), wish);
  await tick();
}
check(
  'commands don\u2019t give spark things',
  await state('Object.keys(P.inv).length === 0'),
  await state('P.inv'),
);

// ---- the pickaxe ----
await arena({ 'w:sparkpick': 1 }, ['w:sparkpick']);
await inPage(
  "setBlocks([201, 202, 203, 204].map((z) => [voxelIndex(200, 61, z), id('Gold')])); P.pitch = -0.35;",
);
await tick(1, 0.01);
await page.keyboard.press('KeyQ');
await tick(1, 0.01);
check('one hit breaks gold in survival', await state("P.inv[item('Gold')] === 1"), await state('P.inv'));
await page.keyboard.press('KeyQ');
check('the next one has to wait a moment', await state("P.inv[item('Gold')] === 1"));
await arena({ 'w:sparksword': 1 }, ['w:sparksword']);
await inPage("setBlocks([[voxelIndex(200, 61, 202), id('Gold')]]);");
await tick(1, 0.01);
await page.keyboard.press('KeyQ');
await tick(1, 0.01);
check('the sword doesn\u2019t', (await ahead()) === 'Gold');

// ---- how much the pickaxe mines ----
/** A wall of gold right ahead, three blocks thick, from the floor up. */
const wall = async () => {
  await arena({ 'w:sparkpick': 1 }, ['w:sparkpick']);
  await inPage(`const edits = [];
    for (let x = 192; x < 209; x++) for (let y = 58; y < 74; y++) for (let z = 203; z < 206; z++)
      edits.push([voxelIndex(x, y, z), id('Gold')]);
    setBlocks(edits); P.pitch = 0; window.__nlc.step(0.01);`);
};
const mineOnce = async () => {
  await inPage('P.cool = 0;');
  await page.keyboard.press('KeyQ');
  await tick(1, 0.01);
};
/** What is gone from the wall: [how many, wide, high, deep, lowest y]. */
const hole = () =>
  inPage(`const gone = [];
    for (let x = 192; x < 209; x++) for (let y = 58; y < 74; y++) for (let z = 203; z < 206; z++)
      if (!at(x, y, z)) gone.push([x, y, z]);
    const span = (i) => new Set(gone.map((c) => c[i])).size;
    return [gone.length, span(0), span(1), span(2), Math.min(...gone.map((c) => c[1]))].join();`);
const sayIt = async (text) => {
  await page.evaluate((words) => window.__nlc.runCommand(words), text);
  await tick(1, 0.01);
};
await wall();
await mineOnce();
check('the pickaxe starts at one block', /^1,1,1,1,/.test(await hole()), await hole());
await use();
check('right click with it opens the sizes', (await page.locator('#minesizes button').count()) === 8);
await page.screenshot({ path: path.join(OUTPUT, 'mining-sizes.png') });
await click('#minesizes button:has-text("4 x 4")');
await tick(1, 0.01);
check('the hotbar says the size', /4 x 4/.test(await page.innerText('#held')), await page.innerText('#held'));
await wall();
await mineOnce();
check('4 x 4 takes a flat square and keeps the floor', (await hole()) === '16,4,4,1,61', await hole());
check(
  'in survival you get all of it and keep the pickaxe in hand',
  await state("P.inv[item('Gold')] === 16 && P.bar[P.sel] === 'w:sparkpick'"),
  await state('P.inv'),
);
await use();
await page.fill('#minesize', '11 x 2');
await page.keyboard.press('Enter');
check('more than 10 is refused', /up to 10 x 10/.test(await page.innerText('#modal [role=status]')));
await page.fill('#minesize', '3 x 5');
await page.keyboard.press('Enter');
await wall();
await mineOnce();
check('any size can be typed', (await hole()) === '15,3,5,1,61', await hole());
for (const [words, expected] of [
  ['mine 2 x 2', '4,2,2,1,'],
  ['mine 8x8', '64,8,8,1,61'],
  ['set my pickaxe to 10 by 10', '100,10,10,1,61'],
]) {
  await sayIt(words);
  await wall();
  await mineOnce();
  check(`"${words}" works`, (await hole()).startsWith(expected), await hole());
}
await sayIt('mine 20 x 20');
check('a command can\u2019t go over 10 either', await state("G.set.mine.join() === '10,10'"), await said());
await wall();
await inPage(
  "P.bar = ['Soil','Sand','Slate','Trunk','Planks','Crystal','Turf','Glass'].map(item); P.bar.unshift('w:sparkpick');",
);
await mineOnce();
check(
  'a full hotbar doesn\u2019t push the pickaxe out',
  await state("P.bar[0] === 'w:sparkpick' && P.sel === 0 && P.inv[item('Gold')] === 100"),
);
await wall();
await inPage(`const gloom = await import('/js/data/blocks.js');
  setBlocks([[voxelIndex(201, 62, 203), id('Chest')], [voxelIndex(199, 62, 203), id('Crafting table')], [voxelIndex(199, 63, 203), id('Water')], [voxelIndex(202, 63, 203), gloom.GLOOMROOT], [voxelIndex(202, 64, 203), gloom.GLOOMGLOW]]);
  G.chests[voxelIndex(201, 62, 203)] = [['b:3', 5]];`);
await mineOnce();
check(
  'chests, tables and water around it stay',
  await state(
    "at(201, 62, 203) === id('Chest') && at(199, 62, 203) === id('Crafting table') && at(199, 63, 203) === id('Water') && !!G.chests[voxelIndex(201, 62, 203)] && !at(200, 62, 203)",
  ),
);
check(
  'Gloomroot blocks stay as well, and give nothing',
  await inPage(`const { GLOOMROOT, GLOOMGLOW } = await import('/js/data/blocks.js');
    return at(202, 63, 203) === GLOOMROOT && at(202, 64, 203) === GLOOMGLOW && !P.inv['b:' + GLOOMROOT] && !P.inv['b:' + GLOOMGLOW];`),
);
await sayIt('give me gloomroot powers level 1');
await wall();
await inPage(`const gloom = await import('/js/data/blocks.js');
  setBlocks([[voxelIndex(202, 63, 203), gloom.GLOOMROOT], [voxelIndex(202, 64, 203), gloom.GLOOMGLOW]]);`);
await mineOnce();
check(
  'with the Gloomroot power they go along',
  await inPage(`const { GLOOMROOT, GLOOMGLOW } = await import('/js/data/blocks.js');
    return !at(202, 63, 203) && !at(202, 64, 203) && P.inv['b:' + GLOOMROOT] === 1 && P.inv['b:' + GLOOMGLOW] === 1;`),
  await inPage('return [at(202, 63, 203), at(202, 64, 203), P.powers.map((p) => p.key), G.log?.slice(-3)];'),
);
await inPage(`P.powers = P.powers.filter((p) => p.key !== 'gloomroot');
  (await import('/js/ui/power-hud.js')).drawPowerHud();`);
await sayIt('mine 4 x 4');
await wall();
await inPage('P.pitch = -1.4; window.__nlc.step(0.01);');
await mineOnce();
check(
  'looking down it digs a flat square too',
  (await inPage(
    `let n = 0; for (let x = 190; x < 211; x++) for (let z = 190; z < 203; z++) n += !at(x, 60, z); return n;`,
  )) === 16,
);
await inPage("G.mode = 'creative';");
await wall();
await mineOnce();
check('it works in creative mode', (await hole()) === '16,4,4,1,61', await hole());
await wall();
await inPage("P.sel = 1; P.bar[1] = 'w:sword'; window.__nlc.step(0.01);");
await mineOnce();
check('other tools still take one block', /^1,1,1,1,/.test(await hole()), await hole());
await inPage("G.mode = 'survival'; G.role = 'visitor';");
await wall();
await mineOnce();
check('visitors can\u2019t mine with it', /^0,/.test(await hole()));
await inPage("G.role = 'headmaster';");
await wall();
await page.screenshot({ path: path.join(OUTPUT, 'mining-frame.png') });
await sayIt('mine 1 x 1');

// ---- fighting ----
const fight = async (tool, kind, distance, times = 1) => {
  await arena({ [tool]: 1 }, [tool]);
  await inPage(`const m = window.__nlc.spawn('${kind}', 200.5, 61, ${200.5 + distance}); m.order = { do: 'stay' };
    if (m.t.owned) { m.owner = 12345; m.jobs = [{ do: 'stay' }]; } else m.hp = 5000; P.pitch = -0.05;`);
  await tick(1, 0.01);
  for (let i = 0; i < times; i++) {
    await inPage('P.cool = 0;');
    await page.keyboard.press('KeyQ');
    await tick(1, 0.01);
  }
  return state('E.mobs.filter((m) => m.hp > 0).length');
};
for (const tool of ['w:sparksword', 'w:sparkspear', 'w:sparkpick']) {
  check(`${tool} beats a cow with 5,000 health in one hit`, (await fight(tool, 'cow', 2.5)) === 0);
}
check('the spear reaches eight blocks', (await fight('w:sparkspear', 'cow', 8)) === 0);
check(
  'the sword and pickaxe don\u2019t',
  (await fight('w:sparksword', 'cow', 8)) + (await fight('w:sparkpick', 'cow', 8)) === 2,
);
for (const tool of ['w:sparksword', 'w:sparkspear']) {
  check(`${tool} doesn\u2019t break a golem`, (await fight(tool, 'cairnroot', 2.5, 8)) === 1);
}
check('the pickaxe does, in five hits', (await fight('w:sparkpick', 'cairnroot', 2.5, 5)) === 0);
check(
  'the sword is the quickest',
  await state('WEAPONS.sparksword.cd < Math.min(WEAPONS.sparkpick.cd, WEAPONS.sparkspear.cd)'),
);

// ---- saving ----
await arena({ 'Spark ore': 2, 'w:sparksword': 1, 'w:sparkpick': 1 }, ['w:sparksword']);
await inPage("setBlocks([[voxelIndex(200, 61, 202), id('Crafting table')]]); window.__nlc.quitToMenu();");
await page.reload();
await page.locator('#menu button:has-text("Play")').first().click();
await tick();
check(
  'the table and the tools are still there after a reload',
  (await ahead()) === 'Crafting table' &&
    (await state("P.inv['w:sparksword'] === 1 && P.inv[item('Spark ore')] === 2")),
  [await ahead(), await state('P.inv')],
);

// ---- looks ----
for (const look of [0, 1]) {
  await page.evaluate(async (mode) => {
    const { setGraphics } = await import('/js/world/graphics.js');
    setGraphics(mode);
  }, look);
  for (const [name, tool] of [
    ['sword', 'w:sparksword'],
    ['spear', 'w:sparkspear'],
  ]) {
    await arena({}, [tool]);
    await inPage(
      "setBlocks([[voxelIndex(200, 61, 202), id('Crafting table')], [voxelIndex(201, 61, 203), id('Spark ore')], [voxelIndex(199, 61, 203), id('Sparkstone')], [voxelIndex(198, 61, 203), id('Trunk')]]); P.pitch = -0.55; (await import('/js/ui/hud.js')).drawHud();",
    );
    await tick(12);
    await page.screenshot({ path: path.join(OUTPUT, `crafting-${look ? 'real' : 'pixel'}-${name}.png`) });
  }
}

check('no errors on the page', game.errors.length === 0, game.errors);
await game.close();
const failed = results.filter((result) => !result.passed).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
