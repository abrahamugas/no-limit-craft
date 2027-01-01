/*
 * The hotbar in the inventory: moving things between the two.
 *
 * What: moves things with real clicks and keys in survival and creative mode, checks that nothing is lost or copied,
 *   and that a world saved in the old way keeps everything.
 * How: one browser page. Run with `npm run test:inventory`. Exits with code 1 if any check failed.
 *   Pictures go to test-output/.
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
const inPage = (code) =>
  page.evaluate(`(async () => {
    const { G, P, BLOCKS } = window.__nlc;
    const item = (name) => 'b:' + BLOCKS.findIndex((b) => b?.n === name);
    const inventory = await import('/js/player/inventory.js');
    ${code}
  })()`);
const things = () =>
  inPage(
    'return { bar: Array.from({ length: 9 }, (x, i) => P.bar[i] || null), inv: { ...P.inv }, sel: P.sel };',
  );
const open = () => inPage("(await import('/js/ui/inventory-screen.js')).openInventory();");
const slot = (n, options) => page.click(`#mybar .slots button >> nth=${n - 1}`, options);
const inBag = () => page.$$eval('#grid [data-key]', (cards) => cards.map((card) => card.dataset.key));
const card = (key, options) => page.click(`#grid [data-key="${key}"]`, options);
const shift = { modifiers: ['Shift'] };

await page.click('#quick');
await page.click('#modal button >> nth=0');
const [slate, gold, chest] = await inPage("return ['Slate', 'Gold', 'Chest'].map(item);");
const sword = 'w:sword';
const start = (mode = 'survival') =>
  inPage(`G.mode = '${mode}'; G.set.mobs = 0;
    P.inv = { '${slate}': 12, '${gold}': 5, '${chest}': 1, '${sword}': 1 };
    P.bar = ['${slate}', '${sword}']; P.sel = 0; inventory.refreshBody();`);

// ---- survival ----
await start();
const owned = (await things()).inv;
const same = async () => JSON.stringify((await things()).inv) === JSON.stringify(owned);
await page.keyboard.press('KeyE');
await page.click('#mychest');
await page.waitForSelector('#mybar');
check('the inventory shows nine hotbar slots', (await page.locator('#mybar .slots button').count()) === 9);
check(
  'the bag shows only what is not in the hotbar',
  (await inBag()).join() === [gold, chest].join(),
  await inBag(),
);
check(
  'the held slot is marked',
  (await page.getAttribute('#mybar .slots button >> nth=0', 'aria-pressed')) === 'true',
);

await slot(1);
check('a click only picks it up', (await things()).bar[0] === slate && (await page.isVisible('#carried')));
await page.screenshot({ path: path.join(OUTPUT, 'inventory-carrying.png') });
await page.click('#grid .free');
check(
  'it goes from the hotbar to the inventory',
  (await things()).bar[0] === null && (await inBag()).includes(slate),
);
check('and nothing is held then', (await page.innerText('#held')) === '');
check('the amounts stay the same', await same(), (await things()).inv);

await card(gold);
await slot(1);
check(
  'it goes from the inventory to the hotbar',
  (await things()).bar[0] === gold && !(await inBag()).includes(gold),
);
check('and that is what you hold', /Gold/.test(await page.innerText('#held')));
await card(slate);
await slot(1);
check(
  'a full slot swaps with the inventory',
  (await things()).bar[0] === slate && (await inBag()).includes(gold),
);
await slot(1);
await slot(2);
check(
  'two slots swap',
  (await things()).bar.slice(0, 2).join() === [sword, slate].join(),
  (await things()).bar,
);
await slot(1);
await card(gold);
check(
  'a hotbar thing swaps with one in the bag',
  (await things()).bar[0] === gold && (await inBag()).includes(sword),
);

await slot(2, shift);
check(
  'Shift-click sends it to the inventory',
  (await things()).bar[1] === null && (await inBag()).includes(slate),
);
await card(slate, shift);
check('and back to an empty slot', (await things()).bar[1] === slate);
await page.keyboard.press('Digit1');
check('number keys choose what you hold', (await things()).sel === 0);
await card(sword);
await page.keyboard.press('Digit5');
check('or put down what you carry', (await things()).bar[4] === sword);
await slot(5);
await slot(5);
check(
  'putting it back in its slot holds it',
  (await things()).sel === 4 && (await things()).bar[4] === sword,
);
check(
  'still nothing lost or copied',
  JSON.stringify(Object.entries((await things()).inv).sort()) ===
    JSON.stringify(Object.entries(owned).sort()),
);

await slot(1);
await page.keyboard.press('Escape');
check('closing while carrying loses nothing', (await things()).bar[0] === gold && (await same()));
await open();
check('and nothing is carried after opening again', await page.isHidden('#carried'));

// ---- things that change meanwhile ----
await slot(1);
await inPage(`inventory.spendItem('${gold}', 5);`);
check('what is gone is let go of', (await page.isHidden('#carried')) && (await things()).bar[0] === null);
await slot(1);
check('and does not come back', !(await things()).inv[gold] && !(await things()).bar.includes(gold));
await inPage(`inventory.stowItem('${gold}', 3);`);
check(
  'what you get meanwhile shows up at once',
  /Gold/.test(await page.getAttribute('#mybar .slots button >> nth=0', 'aria-label')),
);

await inPage(`delete P.inv['${sword}'];`);
await slot(5, shift);
check(
  'a weapon from creative mode is not lost',
  (await things()).inv[sword] === 1 && (await inBag()).includes(sword),
);

// ---- creative ----
await start('creative');
await open();
await page.screenshot({ path: path.join(OUTPUT, 'inventory-creative.png') });
await page.fill('#seek', 'gold');
await card(gold);
await slot(4);
check('creative: from the catalogue to a slot', (await things()).bar[3] === gold);
await card(gold);
await slot(6);
check(
  'creative: it is never in two slots',
  (await things()).bar[3] === null && (await things()).bar[5] === gold,
);
await slot(6);
await card(gold);
check('creative: a click on the catalogue takes it back', !(await things()).bar.includes(gold));
await page.click('#modal button:text-is("My things")');
check('creative: My things has it', (await inBag()).includes(gold));
await page.fill('#seek', '');
await page.focus('#seek');
await page.keyboard.press('Digit7');
check(
  'numbers can still be typed in the search',
  (await page.inputValue('#seek')) === '7' && (await things()).sel === 0,
);

// ---- gathering ----
await start();
const gathered = await inPage(`
  const { breakBlockAt } = await import('/js/player/tools.js');
  const { voxelIndex } = await import('/js/world/voxels.js');
  const { setBlocks } = await import('/js/world/edits.js');
  const b = +'${gold}'.slice(2);
  const mine = () => {
    setBlocks([[voxelIndex(200, 61, 202), b]]);
    breakBlockAt({ x: 200, y: 61, z: 202, b, n: [0, 1, 0], t: 2 });
  };
  delete P.inv['${gold}'];
  mine();
  const first = [...P.bar];
  P.bar = ['${sword}', ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'b:' + (100 + n))];
  mine();
  return { first, full: [...P.bar], amount: P.inv['${gold}'] };`);
check('what you gather goes to an empty slot first', gathered.first[2] === gold, gathered);
check(
  'and to the inventory when the hotbar is full',
  gathered.amount === 2 && !gathered.full.includes(gold) && gathered.full[0] === sword,
  gathered,
);

// ---- saved worlds ----
const reopened = await inPage(`
  const { saveWorld, quitToMenu, playWorld } = window.__nlc;
  P.inv = { '${slate}': 12, '${gold}': 5, '${sword}': 1 };
  P.bar = ['${slate}', null, '${gold}'];
  inventory.moveToBag(0);
  inventory.moveToSlot('${sword}', 8);
  saveWorld();
  const world = JSON.parse(JSON.stringify(G.world));
  quitToMenu();
  playWorld(world);
  const now = { inv: P.inv, bar: P.bar };
  // As worlds had it before: a short hotbar, and more in the bag than fits in it.
  quitToMenu();
  playWorld({ ...world, id: 'old', bar: ['${gold}'], inv: { '${gold}': 5, '${chest}': 1 } });
  return JSON.parse(JSON.stringify({ now, old: { inv: P.inv, bar: P.bar } }));`);
check(
  'a saved world has everything where you put it',
  reopened.now.bar.join() === [null, null, gold, null, null, null, null, null, sword].join() &&
    reopened.now.inv[slate] === 12 &&
    reopened.now.inv[gold] === 5 &&
    reopened.now.inv[sword] === 1,
  reopened.now,
);
await open();
check(
  'a world from before shows all of its things',
  reopened.old.inv[gold] === 5 && (await things()).bar[0] === gold && (await inBag()).join() === chest,
  reopened.old,
);

// ---- a phone ----
await start();
await page.setViewportSize({ width: 390, height: 780 });
await open();
check(
  'it fits on a phone',
  await page.evaluate(() => {
    const panel = document.querySelector('#modal .panel');
    const last = document.querySelector('#mybar .slots').lastElementChild.getBoundingClientRect();
    return panel.scrollWidth <= panel.clientWidth + 1 && last.right <= innerWidth;
  }),
);
await page.screenshot({ path: path.join(OUTPUT, 'inventory-phone.png') });

check('no page errors', game.errors.length === 0, game.errors);
await game.close();
const failed = results.filter((result) => !result.passed);
console.log(`${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
