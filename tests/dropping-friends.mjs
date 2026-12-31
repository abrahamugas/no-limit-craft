/*
 * Dropping things with N between a host and two friends.
 *
 * What: everybody sees what lies there, only one player gets it, lost and doubled messages neither copy nor lose it, and
 *   newcomers and cheaters.
 * How: three browser pages in real time, connected through tests/fake-room.mjs. `lose` drops or doubles chosen messages
 *   on their way. Run with `npm run test:dropping`. Exits with code 1 if any check failed.
 * Careful: checks build on each other.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const relay = createBus();
/** Kind of message -> how many of them still get lost, or "twice". */
const lose = {};
const bus = {
  attach: relay.attach,
  post(from, message) {
    const kind = message.kind === 'emit' ? message.data.k : '';
    if (lose[kind] > 0) {
      lose[kind]--;
      return;
    }
    relay.post(from, message);
    if (lose[kind] === 'twice') {
      relay.post(from, message);
    }
  },
};
const open = (peerId) =>
  openGame('src', {
    realTime: true,
    width: 480,
    height: 320,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const games = await Promise.all(['host-1', 'sam-2', 'alex-3'].map(open));
const [host, sam, alex] = games;
const scope = `const { G, P, W, E, NET, WEAPONS } = window.__nlc; const lying = window.__dropped || new Map();`;
const value = (game, expression) => game.page.evaluate(`(() => { ${scope} return ${expression}; })()`);
const run = (game, code) => game.page.evaluate(`(() => { ${scope} ${code} })()`);
const until = (game, expression, timeout = 20000) =>
  game.page
    .waitForFunction(`(() => { ${scope} return ${expression}; })()`, null, { timeout, polling: 60 })
    .then(() => true)
    .catch(() => false);
const everywhere = (expression) =>
  Promise.all(games.map((game) => until(game, expression))).then((all) => all.every(Boolean));
const send = (game, message) => run(game, `NET.queue.push(${JSON.stringify(message)});`);
const wait = (ms) => host.page.waitForTimeout(ms);
const has = (game, key) => value(game, `P.inv['${key}'] || 0`);
const total = async (key) =>
  (await Promise.all(games.map((game) => has(game, key)))).reduce((a, b) => a + b, 0);
const give = (game, key, amount) =>
  run(
    game,
    `P.inv = { '${key}': ${amount} }; P.bar = Array(9).fill(null); P.bar[0] = '${key}'; P.sel = 0; P.armor = null;`,
  );
const stand = async (game, x, z) => {
  await run(
    game,
    `P.p.set(${x}, 61, ${z}); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.1; P.fly = false; P.fx = {};`,
  );
  const id = await value(game, 'NET.me');
  for (const other of games.filter((one) => one !== game)) {
    await until(
      other,
      `!NET.others.get('${id}') || Math.hypot(NET.others.get('${id}').p.x - ${x}, NET.others.get('${id}').p.z - ${z}) < 0.3`,
    );
  }
};
const join = async (game, name) => {
  await game.page.click('[data-tab="join"]');
  await game.page.fill('#nick', name);
  await game.page.dispatchEvent('#nick', 'change');
  await game.page.locator('#hosts button').click({ timeout: 40000 });
  await until(game, 'G.on', 60000);
  await game.page.click('#modal button:has-text("Giant camp")').catch(() => {});
};
const floor = (game) =>
  run(
    game,
    `for (let x = 160; x < 260; x++) for (let z = 160; z < 260; z++) for (let y = 60; y < 79; y++)
      if (y > 60 || W.vox[x + z * 384 + y * 147456] !== 4) W.vox[x + z * 384 + y * 147456] = y === 60 ? 3 : 0;`,
  );

for (const { page } of games) {
  await page.evaluate(async () => {
    window.__dropped = (await import('/js/entities/dropped-items.js').catch(() => null))?.droppedItems;
  });
}
await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await host.page.evaluate(() => window.__nlc.runCommand('remove all mobs'));
await host.page.evaluate(() => window.__nlc.runCommand('survival mode'));
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await run(host, 'G.set.nightMobs = false; G.time = 0.3;');
await join(sam, 'Sam');
await until(host, '[...NET.others.values()].some((other) => other.uid)');
for (const game of [host, sam]) {
  await floor(game);
}
// Real blocks where things get dropped: a newcomer has to have them before what lies on them, or it falls through.
await host.page.evaluate(async () => {
  const { setBlocks } = await import('/js/world/edits.js');
  const edits = [];
  for (let x = 195; x < 207; x++) for (let z = 197; z < 209; z++) edits.push([x + z * 384 + 60 * 147456, 4]);
  setBlocks(edits);
});
await until(sam, 'W.vox[200 + 202 * 384 + 60 * 147456] === 4');
await stand(host, 230.5, 230.5);
await stand(sam, 200.5, 200.5);
await run(sam, `G.mode = 'survival';`);

// ---- a friend drops, a newcomer sees it ----
await give(sam, 'b:3', 5);
await sam.page.keyboard.press('KeyN');
check('a friend drops one', await until(host, 'lying.size === 1'), await value(sam, 'P.inv'));
check('and has one less', (await has(sam, 'b:3')) === 4);
await join(alex, 'Alex');
await floor(alex);
await run(alex, `G.mode = 'survival'; P.inv = {}; P.bar = Array(9).fill(null);`);
check('a newcomer sees it too', await until(alex, 'lying.size === 1'));
await wait(500);
check('lying on the block it fell on', await value(alex, 'Math.abs([...lying.values()][0].p.y - 61) < 0.2'));
await stand(alex, 200.5, 202.7);
check('somebody else can pick it up', await until(alex, `P.inv['b:3'] === 1`), await value(alex, 'P.inv'));
check('then it is gone for all', await everywhere('lying.size === 0'));

// ---- invented weapons ----
await stand(alex, 210.5, 210.5);
await run(
  sam,
  `WEAPONS.xspoon = { n: 'Thunder spoon', dmg: 9, r: 5, cd: 1, shape: 'sword', col: '#ff0000', fx: 'freeze', shot: false, custom: 1 };`,
);
await give(sam, 'w:xspoon', 1);
await sam.page.keyboard.press('KeyN');
await everywhere('lying.size === 1');
await stand(alex, 200.5, 202.7);
check(
  'an invented weapon works for whoever gets it',
  await until(alex, `P.inv['w:xspoon'] === 1 && WEAPONS.xspoon?.fx === 'freeze'`),
);

// ---- two at once ----
await stand(alex, 210.5, 210.5);
await run(alex, 'P.inv = {}; P.bar = Array(9).fill(null);');
await run(host, 'P.inv = {}; P.bar = Array(9).fill(null);');
await give(sam, 'w:katana', 1);
await sam.page.keyboard.press('KeyN');
await everywhere('lying.size === 1');
await Promise.all([alex, host].map((game) => run(game, 'P.p.set(200.5, 61, 202.7);')));
await until(host, 'lying.size === 0');
await wait(1500);
check('two players at once: only one gets it', (await total('w:katana')) === 1, await total('w:katana'));

// ---- a bad connection ----
for (const [name, plan] of [
  ['lost', { drop: 1, drops: 0, grab: 1, chestgive: 1, chestgot: 1, chestdid: 1 }],
  ['doubled', { drop: 'twice', drops: 'twice', grab: 'twice', chestgive: 'twice', undrop: 'twice' }],
]) {
  await stand(host, 230.5, 230.5);
  await stand(alex, 210.5, 210.5);
  await stand(sam, 200.5, 200.5);
  for (const game of [host, alex]) {
    await run(game, 'P.inv = {}; P.bar = Array(9).fill(null);');
  }
  await give(sam, 'b:3', 5);
  Object.assign(lose, plan);
  await sam.page.keyboard.press('KeyN');
  await until(alex, 'lying.size === 1');
  await stand(alex, 200.5, 202.7);
  await until(alex, `P.inv['b:3'] === 1`);
  await wait(5000);
  check(`${name} messages neither copy nor lose it`, (await total('b:3')) === 5, await total('b:3'));
  Object.keys(lose).forEach((kind) => delete lose[kind]);
}

// ---- cheating ----
await stand(alex, 230.5, 200.5);
await send(alex, { k: 'drop', n: 'far', l: { key: 'b:3', n: 1 }, p: [160, 61, 160], f: [160, 62, 160] });
await send(alex, { k: 'drop', n: 'many', l: { key: 'b:3', n: 99 }, p: [230, 61, 201], f: [230, 62, 200] });
await send(alex, { k: 'drop', n: 'odd', l: { key: 'q:3', n: 1 }, p: [230, 61, null], f: 7 });
await wait(1500);
check('nothing lands far away, in heaps or in odd places', (await value(host, 'lying.size')) === 0);

const errors = games.flatMap((game) => game.errors);
check('no errors in the pages', !errors.length, errors);
await Promise.all(games.map((game) => game.close()));
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
