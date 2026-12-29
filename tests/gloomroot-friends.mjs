/*
 * Who can break Gloomroot, between two players.
 *
 * What: a friend without the power can't break moss that the host grew with C, nor plain Gloomroot, by hand, with the
 *   Sparkstone pickaxe or in creative mode, also after joining again. With the power they can, but not out of a trap.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/servants-friends.mjs, with real keys.
 *   Alone: tests/gloomroot-blocks.mjs. Run with `node tests/gloomroot-friends.mjs`. Prints one line per check and exits
 *   with code 1 if any failed.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const bus = createBus();
const open = (peerId) =>
  openGame('src', {
    realTime: true,
    width: 320,
    height: 200,
    beforeLoad: (view) => installFakeRoom(view, peerId, bus),
  });
const [host, friend] = await Promise.all([open('host-1'), open('friend-2')]);
const AT = (x, y, z) => x + z * 384 + y * 384 * 384;
const IN_GAME = 'const { G, P, W, E, NET } = window.__nlc; const other = [...NET.others.values()][0];';
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const there = (game, code) => game.page.evaluate(`(() => { ${IN_GAME} ${code} })()`);
const tell = (game, text) => game.page.evaluate((words) => window.__nlc.runCommand(words), text);
const said = (game) => game.page.evaluate(() => window.__said.slice(-4).join(' | '));

await host.page.click('#quick');
await until(host, 'G.on');
await host.page.click('#modal button:has-text("PowerSchool")');
await host.page.keyboard.press('KeyM');
await host.page.click('#modal button:has-text("Open this world to friends")');
await until(host, 'NET.hosting');
await host.page.keyboard.press('Escape');
const join = async (isNew) => {
  await friend.page.click('[data-tab="join"]');
  await friend.page.fill('#nick', 'Sam');
  await friend.page.dispatchEvent('#nick', 'change');
  await friend.page.locator('#hosts button').click({ timeout: 60000 });
  await until(friend, 'G.on');
  if (isNew) {
    await friend.page.click('#modal button:has-text("Giant camp")');
  }
  await until(host, '!!other');
};
await join(true);

await tell(host, 'make me headmaster');
await tell(host, 'survival mode');
await tell(host, 'remove all mobs');
await tell(host, 'give me gloomroot powers level 10');
await until(host, "P.powers.some((p) => p.key === 'gloomroot')");

const place = (game, z, yaw) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 180; z < 230; z++) for (let y = 60; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = -0.03; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;`,
  );

const WALL = [199, 200, 201].flatMap((x) => [61, 62, 63].map((y) => AT(x, y, 203)));
const PLAIN = "window.__nlc.BLOCKS.findIndex((b) => b?.n === 'Gloomroot')";
const count = (game) =>
  there(
    game,
    `return ${JSON.stringify(WALL)}.filter((i) => /Gloomroot/.test(window.__nlc.BLOCKS[W.vox[i]]?.n)).length;`,
  );
/** Both stand on a fresh floor, the friend in front of a wall that the host covers with moss, or of plain Gloomroot. */
async function wall(isMoss) {
  await tell(host, 'remove my moss');
  await until(friend, '!W.moss.size');
  await place(host, 209.5, Math.PI);
  await place(friend, 200.5, 0);
  for (const game of [host, friend]) {
    await there(game, `for (const i of ${JSON.stringify(WALL)}) W.vox[i] = ${isMoss ? 3 : PLAIN};`);
  }
  if (isMoss) {
    await host.page.evaluate(async (cells) => {
      const { placeMoss } = await import('/js/world/moss.js');
      const { playerId } = await import('/js/core/identity.js');
      placeMoss(playerId(), cells);
    }, WALL);
    await until(friend, 'W.moss.size === 9');
  }
}
/** The friend holds the key for hitting for a while. */
async function hit(mode, item = null) {
  await there(
    friend,
    `G.mode = '${mode}'; P.cool = 0; P.sel = 0; P.bar[0] = ${JSON.stringify(item)}; P.inv = {};`,
  );
  if (item) {
    await there(friend, `P.inv['${item}'] = 1;`);
  }
  await friend.page.keyboard.down('KeyQ');
  await friend.page.waitForTimeout(2500);
  await friend.page.keyboard.up('KeyQ');
  await friend.page.waitForTimeout(300);
}
const both = async () => [await count(host), await count(friend)].join();
const WAYS = [
  ['by hand', 'survival'],
  ['with the Sparkstone pickaxe', 'survival', 'w:sparkpick'],
  ['in creative mode', 'creative'],
];
async function holds(what, isMoss) {
  await wall(isMoss);
  for (const [name, mode, item] of WAYS) {
    await hit(mode, item);
    check(`a friend can\u2019t break ${what} ${name}`, (await both()) === '9,9', [
      await both(),
      await said(friend),
    ]);
  }
}
await holds('moss of the host', true);
await holds('plain Gloomroot', false);

// ---- after joining again ----
await wall(true);
await friend.page.reload();
await until(host, '!other');
await join();
await until(friend, 'W.moss.size === 9');
await place(friend, 200.5, 0);
await there(friend, `for (const i of ${JSON.stringify(WALL)}) if (!W.vox[i]) W.vox[i] = ${PLAIN};`);
await hit('creative');
check('nor after joining again', (await both()) === '9,9', [await both(), await said(friend)]);

await there(
  friend,
  `const i = ${WALL[4]}; NET.queue.push({ k: 'unmoss', i }, { k: 'set', e: [[i, 0]], b: 1 }, { k: 'unmoss', all: 1 });`,
);
await friend.page.waitForTimeout(1500);
check('nor by sending the messages themselves', (await count(host)) === 9, await both());

// ---- with the power ----
await tell(host, 'give sam gloomroot powers level 5');
await until(friend, "P.powers.some((p) => p.key === 'gloomroot')");
await wall(true);
await hit('creative');
check(
  'with the power they can break moss of the host',
  (await count(host)) < 9 && (await count(friend)) < 9,
  await both(),
);
await wall(false);
await hit('creative');
check('and plain Gloomroot', (await count(host)) < 9 && (await count(friend)) < 9, await both());
await wall(false);
await there(friend, "G.mode = 'survival'");
await tell(host, 'clear my moss');
await place(host, 209.5, Math.PI);
await place(friend, 200.5, 0);
await until(host, 'Math.abs(other.p.z - 200.5) < 0.5 && other.mode === "survival"');
await host.page.keyboard.down('KeyC');
const held = await until(friend, '!!P.moss', 15000);
await host.page.keyboard.up('KeyC');
await until(friend, 'W.moss.has(P.moss?.cell)');
const cage = await there(host, 'return W.moss.size');
await there(friend, 'P.pitch = -1.5; P.cool = 0;');
await friend.page.keyboard.down('KeyQ');
await there(friend, 'NET.queue.push({ k: "unmoss", i: P.moss.cell });');
await friend.page.waitForTimeout(2500);
await friend.page.keyboard.up('KeyQ');
check(
  'but not the trap that holds them',
  held && (await there(host, 'return W.moss.size')) === cage,
  await said(friend),
);
check('and they turn', await until(friend, '!!P.turned', 20000), await said(friend));

check('no errors in the page', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close().catch(() => {})]);
process.exit(results.every(Boolean) ? 0 : 1);
