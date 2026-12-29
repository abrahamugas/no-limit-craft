/*
 * Gloomroot blocks test: only players with the Gloomroot power can break the ones from the land or the Items screen.
 *
 * What: by hand, with the Sparkstone pickaxe, in creative mode, with an explosion, a command, golems or alchemy they
 *   stay, unless the player has the power and isn't trapped. Moss from the power still breaks for its maker, and what goes away by itself or by "undo" still does.
 * How: see tests/snow-arena.mjs. A friend's try is in tests/multiplayer.mjs. Run with
 *   `node tests/gloomroot-blocks.mjs`. Prints one line per check and exits with code 1 if any failed.
 */
import { arena, check, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('make me headmaster');
const id = (name) => `BLOCKS.findIndex((b) => b?.n === '${name}')`;
const ROOT = id('Gloomroot');
const GLOW = id('Glowing Gloomroot');
const spot = 'at(200, 61, 203)';
/** A wall in front of the player, of Gloomroot with stone beside it. */
const wall = async (block = ROOT) => {
  await arena(0);
  await run(
    `for (let y = 61; y < 64; y++) for (let x = 198; x < 203; x++) W.vox[at(x, y, 203)] = x < 200 ? 3 : ${block};`,
  );
  await tick(1);
};
const whole = (block = ROOT) =>
  state(`[61, 62, 63].every((y) => [200, 201, 202].every((x) => W.vox[at(x, y, 203)] === ${block}))`);
const hold = async (ticks) => {
  await page.keyboard.down('KeyQ');
  await tick(ticks);
  await page.keyboard.up('KeyQ');
  await tick(1);
};

for (const [name, block] of [
  ['Gloomroot', ROOT],
  ['Glowing Gloomroot', GLOW],
]) {
  await say('survival mode');
  await wall(block);
  await run('P.inv = {}; P.fx.mossNote = 0;');
  await hold(60);
  check(`${name} can\u2019t be mined`, await whole(block), await said());
  check('it says so', /only a player with the gloomroot power/i.test(await said(2)), await said(2));
  check('and gives nothing', await state(`!P.inv['b:' + ${block}]`), await state('P.inv'));
}
await wall();
await run("P.inv['w:sparkpick'] = 1; P.bar[0] = 'w:sparkpick'; P.sel = 0;");
await hold(40);
check('not with the Sparkstone pickaxe', await whole());
await run(`W.vox[at(200, 62, 203)] = 3;`);
await tick(8);
await hold(10);
check(
  'which does break stone',
  await state('W.vox[at(200, 62, 203)] === 0'),
  await state('[P.bar[0], P.cool]'),
);
await say('creative mode');
await wall();
await hold(40);
check('not in creative mode', await whole());
await run(
  `(async () => { (await import('/js/world/craters.js')).digCrater(new THREE.Vector3(200.5, 62, 203.5), 4); })();`,
);
await page.waitForTimeout(200);
await tick(2);
check('an explosion leaves it', await whole());
check('and takes the stone beside it', await state('W.vox[at(199, 62, 203)] === 0'));
await say('replace all gloomroot with gold');
check('a command can\u2019t replace it', await whole(), await said());
check('and doesn\u2019t say that it did', /Changed 0 blocks/.test(await said()), await said());

// ---- golems ----
await say('give me gloomroot powers level 10');
await wall();
await key('KeyX');
await tick(40);
await say('golems, get me 3 gloomroot', 40);
check(
  'golems don\u2019t fetch it',
  (await whole()) && /golems can.t break/i.test(await said(3)),
  await said(3),
);

// ---- with the power ----
await say('survival mode');
await wall();
await run(
  "P.inv = {}; P.moss = { cell: 0, trap: 0, pin: P.p.clone(), name: 'Sam', seen: false, waited: 0 };",
);
await hold(30);
check('somebody with the power can\u2019t while trapped', await whole(), await said());
await run('P.moss = null; P.fx = {};');
await hold(30);
check('and can when free', !(await whole()), await said());
check(
  'they get the block',
  await state(`Object.keys(P.inv).some((k) => k === 'b:' + ${ROOT})`),
  await state('P.inv'),
);

// ---- moss over it ----
await wall();
await run(`(async () => {
  const { placeMoss, breakMoss } = await import('/js/world/moss.js');
  const { playerId } = await import('/js/core/identity.js');
  placeMoss(playerId(), [${spot}, at(199, 61, 203)]);
  breakMoss(${spot}, playerId());
  breakMoss(at(199, 61, 203), playerId());
})();`);
await page.waitForTimeout(200);
check('breaking your moss on it leaves the block', await state(`W.vox[${spot}] === ${ROOT} && !W.moss.size`));
check('and takes other blocks as before', await state('W.vox[at(199, 61, 203)] === 0'));

// ---- what still goes away ----
await arena(-0.6);
await say('turn the ground into gloomroot', 6);
const covered = `W.vox[at(200, 60, 203)] === ${ROOT}`;
check('the ground can become Gloomroot', await state(covered), await said());
await say('undo', 6);
check('"undo" takes it back', await state('W.vox[at(200, 60, 203)] === 3'), await said());
await arena();
const before = await state('hash()');
await run(
  `(async () => { (await import('/js/world/temp-blocks.js')).raiseBlocks([[200, 61, 205], [201, 61, 205]], 'moss', 1); })();`,
);
await page.waitForTimeout(200);
check('a power can raise a wall of it', await state(`W.vox[at(200, 61, 205)] === ${ROOT}`));
await tick(40);
check('which goes away', (await state('hash()')) === before);
await finish();
