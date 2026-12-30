/*
 * C catches every player you can see, between two players.
 *
 * What: a trap closes around a friend who runs, stands behind grass or glass, in a narrow tunnel or a glass box, behind a creature that
 *   is trapped already, whose answers never arrive, who missed the news about the trap, or whose last trap has only
 *   just opened. Not around somebody behind a wall.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/domain-turns-friends.mjs. Run with
 *   `node tests/gloomroot-traps-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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
await friend.page.click('[data-tab="join"]');
await friend.page.fill('#nick', 'Sam');
await friend.page.dispatchEvent('#nick', 'change');
await friend.page.locator('#hosts button').click({ timeout: 60000 });
await until(friend, 'G.on');
await friend.page.click('#modal button:has-text("Giant camp")');
await until(host, '!!other');
await tell(host, 'make me headmaster');
await tell(host, 'survival mode');
await tell(host, 'remove all mobs');
await tell(host, 'give me gloomroot powers level 10');
await until(host, "P.powers.some((p) => p.key === 'gloomroot')");

const place = (game, z, yaw, blocks) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 180; z < 230; z++) for (let y = 60; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    const put = (x, y, z, b) => { W.vox[x + z * 384 + y * 384 * 384] = b; };
    const named = (name) => window.__nlc.BLOCKS.findIndex((b) => b?.n === name);
    ${blocks}
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = -0.03; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;`,
  );
/** Both on a fresh floor, 9 blocks apart, with these blocks in both games. */
async function start(blocks = '') {
  await tell(host, 'clear my moss');
  await until(friend, '!P.moss && !W.moss.size');
  if (await there(friend, 'return !!P.turned')) {
    await tell(host, 'let sam go');
    await until(friend, '!P.turned');
  }
  await there(host, 'E.mobs = [];');
  await place(host, 209.5, Math.PI, blocks);
  await place(friend, 200.5, 0, blocks);
  await there(friend, "G.mode = 'survival'; P.effects = {}; P.rot = 0;");
  await until(host, "other.mode === 'survival' && other.p.distanceTo({ x: 200.5, y: 61, z: 200.5 }) < 0.3");
}
async function trapped(timeout = 6000) {
  await host.page.keyboard.down('KeyC');
  const held = await until(friend, '!!P.moss', timeout);
  await host.page.keyboard.up('KeyC');
  return held;
}
const story = async () => [
  await said(host),
  await there(friend, 'return { p: P.p.toArray(), moss: P.moss };'),
];

await start();
check('C traps a friend who stands still', await trapped(), await story());

const grass = 'put(200, 61, 203, window.__plant); put(200, 62, 203, window.__plant);';
for (const game of [host, friend]) {
  await there(
    game,
    `window.__plant = window.__nlc.BLOCKS.findIndex((b) => b?.soft && !b.liquid && !b.alpha && !b.trap);`,
  );
}
await start(grass);
check('behind tall plants', await trapped(), await story());

await start("for (const x of [199, 200, 201]) for (const y of [61, 62, 63]) put(x, y, 203, named('Glass'));");
check('behind glass', await trapped(), await story());

await start('for (let x = 190; x < 211; x++) for (const y of [61, 62, 63, 64, 65]) put(x, y, 203, 3);');
check('but not behind a wall', !(await trapped(2500)), await story());

const TUNNEL = `for (let x = 195; x < 206; x++) for (let z = 195; z < 207; z++) for (let y = 61; y < 67; y++)
  if (x !== 200 || y > 62) put(x, y, z, 3);`;
await start(TUNNEL);
check('in a tunnel just big enough for them', await trapped(), await story());
await start(TUNNEL + ' for (let z = 195; z < 199; z++) { put(200, 61, z, 3); put(200, 62, z, 3); }');
check('and at the end of one', await trapped(), await story());

await start(`for (let x = 199; x < 202; x++) for (let z = 199; z < 202; z++) for (let y = 61; y < 64; y++)
  if (x !== 200 || z !== 200 || y > 62) put(x, y, z, named('Glass'));`);
check('in a glass box just big enough for them', await trapped(), await story());

await start();
await there(
  host,
  `const sheep = window.__nlc.spawn('sheep', 200.5, 61, 205.5); sheep.wild = 0; window.__sheep = sheep;`,
);
check('behind a creature', await trapped(), await story());

// ---- moving ----
/** The friend runs past, and the host looks where they were a moment ago, as people do. */
async function running(late, blocks = '') {
  await start(blocks);
  await there(
    friend,
    `clearInterval(window.__run); const from = performance.now();
     window.__run = setInterval(() => { if (P.moss) return clearInterval(window.__run);
       P.p.x = Math.min(218, 185 + (performance.now() - from) / 1000 * 7); }, 16);`,
  );
  await there(
    host,
    `clearInterval(window.__aim); const seen = [];
     window.__aim = setInterval(() => { const now = performance.now(); seen.push([now, other.p.x, other.p.z]);
       while (seen.length > 1 && seen[1][0] < now - ${late}) seen.shift();
       P.yaw = Math.atan2(-(seen[0][1] - P.p.x), -(seen[0][2] - P.p.z)) + (window.__turn || 0); }, 16);`,
  );
  await host.page.waitForTimeout(1200);
  const from = Date.now();
  const held = await trapped(2500);
  await there(host, 'clearInterval(window.__aim);');
  await there(friend, 'clearInterval(window.__run);');
  return { held, ms: Date.now() - from };
}
// Which way the numbers above turn depends on the camera, so find that out first.
await start();
await there(host, `window.__turn = Math.PI - Math.atan2(-(other.p.x - P.p.x), -(other.p.z - P.p.z));`);
for (const late of [0, 150, 250]) {
  const { held, ms } = await running(late);
  check(`somebody who runs, aiming ${late} ms late`, held && ms < 1500, [ms, await story()]);
}

// ---- messages ----
await start();
// Their game never gets to answer.
await there(
  friend,
  `const { push } = Array.prototype; NET.queue.push = function (...all) {
  return push.apply(this, all.filter((m) => m.k !== 'snared')); };`,
);
check('somebody whose answers get lost', await trapped(), await story());
await there(friend, 'delete NET.queue.push;');

await start();
await there(
  host,
  `const { push } = Array.prototype; let left = 1; NET.queue.push = function (...all) {
  return push.apply(this, all.filter((m) => m.k !== 'mossed' && m.k !== 'snare' || left-- <= 0)); };`,
);
check('somebody who missed the message about it', await trapped(8000), await story());
await there(host, 'delete NET.queue.push;');

await start();
await trapped();
await host.page.evaluate(async () => {
  const { clearMoss } = await import('/js/world/moss.js');
  const { playerId } = await import('/js/core/identity.js');
  const { snarePlayer, stepServants } = await import('/js/entities/servants.js');
  const other = [...window.__nlc.NET.others.values()][0];
  clearMoss(playerId());
  stepServants();
  window.__again = snarePlayer({ uid: playerId() }, other.id);
});
await friend.page.waitForTimeout(1500);
check(
  'and again at the very moment that the last trap opens',
  (await there(host, 'return window.__again')) &&
    (await trapped(4000)) &&
    (await there(friend, 'return W.moss.get(P.moss.cell)?.t === P.moss.trap')),
  await story(),
);
check('who then turns', await until(friend, '!!P.turned', 20000), await story());

check('no errors in the page', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close().catch(() => {})]);
process.exit(results.every(Boolean) ? 0 : 1);
