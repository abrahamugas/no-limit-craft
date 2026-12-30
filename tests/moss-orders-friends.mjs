/*
 * Moss orders between two players.
 *
 * What: what the moss does to a friend who is in somebody's Gloom Domain, that it leaves a headmaster in creative mode alone,
 *   and that a friend can't give orders without a domain.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/servants-friends.mjs. Run with
 *   `node tests/moss-orders-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other.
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
const until = (game, expression, timeout = 60000) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout, polling: 100 })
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
await there(friend, "G.mode = 'survival'");
const place = (game, z, yaw) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 180; z < 230; z++) for (let y = 60; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = -0.03; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;`,
  );
const together = async () => {
  await place(host, 209.5, Math.PI);
  await place(friend, 200.5, 0);
  await until(host, 'Math.abs(other.p.z - 200.5) < 0.5');
  await until(friend, 'Math.abs(other.p.z - 209.5) < 0.5');
};
const order = async (game, text) => {
  await there(game, 'P.fx.ice = 0; P.fx.iceHeal = 0;');
  await game.page.evaluate(
    async (words) => (await import('/js/commands/ice-orders.js')).runIceOrder(words),
    text,
  );
  await game.page.waitForTimeout(800);
};
const rest = () => there(friend, 'P.hp = 20; P.fx = {};');

// ---- the headmaster's domain ----
await tell(host, 'give me gloomroot powers level 10');
await until(host, "P.powers.some((p) => p.key === 'gloomroot')");
await together();
await host.page.keyboard.press('KeyH');
check('the friend is caught', await until(friend, 'P.caught > 0', 20000), await said(friend));
await rest();
await order(host, 'throw sam');
check(
  'the moss throws a friend',
  (await until(friend, 'P.p.y > 63', 8000)) || /moss threw you/.test(await said(friend)),
  await said(friend),
);
await rest();
// It takes ten times as much from a player as from a creature, so an ordinary player is knocked out.
await there(friend, 'P.hp = 500;');
await order(host, 'drain sam');
check(
  'it drains them',
  /moss drained you/.test(await said(friend)) && (await there(friend, 'return P.hp')) < 430,
  await said(friend),
);
await rest();
const was = await there(friend, 'return P.p.toArray()');
await order(host, 'swallow sam');
check(
  'it swallows them and spits them out elsewhere',
  await until(friend, `Math.hypot(P.p.x - ${was[0]}, P.p.z - ${was[2]}) > 25 && P.caught > 0`, 10000),
  await said(friend),
);
await there(friend, 'P.items = P.items || {}; P.fx = {}; P.hp = 20;');
await order(host, 'corrupt sam');
check('it corrupts them at once', await until(friend, '!!P.turned', 6000), await said(friend));
await order(host, 'let sam go');
check('and lets them go', await until(friend, '!P.turned', 10000), await said(host));
await order(host, 'close the domain');
await until(host, '!W.realms.length');

// ---- the friend's domain ----
await tell(host, 'give sam gloomroot powers level 10');
await until(friend, "P.powers.some((p) => p.key === 'gloomroot')", 15000);
await together();
await there(friend, "NET.queue.push({ k: 'ice', a: 'throw', l: [], p: ['host-1'] });");
await friend.page.waitForTimeout(800);
check('without a domain the moss does nothing', !/threw you/.test(await said(host)), await said(host));
await friend.page.keyboard.press('KeyH');
check('the headmaster is held like anybody', await until(host, 'P.caught > 0', 20000), await said(host));
// In creative mode the headmaster is safe.
const boss = (await there(friend, 'return other.name')).toLowerCase();
await there(host, "G.mode = 'creative'; P.hp = 20; P.fx = {};");
await until(friend, "other.mode === 'creative'");
await order(friend, 'throw everyone');
await order(friend, `throw ${boss}`);
check(
  'the moss says that a headmaster in creative mode is safe',
  /never touches the headmaster in creative mode/.test(await said(friend)),
  await said(friend),
);
await there(
  friend,
  `for (const a of ['swallow', 'drain', 'corrupt', 'crush', 'grab']) NET.queue.push({ k: 'ice', a, l: [], p: ['host-1'] });
  NET.queue.push({ k: 'steal', p: 'host-1', t: 'sword' });`,
);
await friend.page.waitForTimeout(3500);
const heard = await host.page.evaluate(() => window.__said.slice(-12).join(' | '));
check(
  'no order touches a headmaster in creative mode',
  !/moss (threw|drained|swallowed|hit|grabbed|is taking|stole)/.test(heard) &&
    (await there(host, 'return !P.turned && P.p.y < 64')),
  heard,
);
// In survival they are a player like any other.
const again = () =>
  there(host, 'P.hp = 500; P.rot = 0; P.fx = {}; P.v.set(0, 0, 0); window.__said.length = 0;');
await tell(host, 'survival mode');
await until(friend, "other.mode === 'survival'");
for (const [words, heard] of [
  [`throw ${boss}`, /moss threw you/],
  [`drain ${boss}`, /moss drained you/],
  [`swallow ${boss}`, /moss swallowed you/],
]) {
  await again();
  await order(friend, words);
  check(`in survival it works on them: ${words}`, heard.test(await said(host)), [
    await said(host),
    await said(friend),
  ]);
}
await again();
await order(friend, `corrupt ${boss}`);
check('and it corrupts them', await until(host, '!!P.turned', 6000), await said(host));
await order(friend, `let ${boss} go`);
check('until they are let go', await until(host, '!P.turned', 10000), await said(friend));
// Rooms: the friend's own game digs and builds, and the host sees the same.
await again();
await there(friend, 'P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.25;');
await order(friend, 'make a chest room and a library');
await friend.page.evaluate(async () => (await import('/js/player/tools.js')).hit());
await friend.page.waitForSelector('#describe', { state: 'visible', timeout: 20000 });
await friend.page.click('#build-it');
const built = await until(friend, 'window.__said.some((line) => /A moss house is finished/.test(line))');
const ROOMS = `(() => { const c = {}; for (const b of W.edits.values()) { const n = window.__nlc.BLOCKS[b]?.n;
  if (/Storage chest|Bookshelf|Walnut|Ebony/.test(n)) c[n] = (c[n] || 0) + 1; }
  return JSON.stringify(Object.entries(c).sort()); })()`;
const rooms = await there(friend, `return ${ROOMS}`);
check(
  'a friend can make rooms in their domain, and the host sees the same',
  built &&
    /Storage chest/.test(rooms) &&
    /Bookshelf/.test(rooms) &&
    (await until(host, `${ROOMS} === ${JSON.stringify(rooms)}`, 15000)),
  [rooms, await there(host, `return ${ROOMS}`), await said(friend)],
);
await order(friend, 'clear my moss');
await tell(host, 'spawn a cow');
await until(friend, "E.mobs.some((m) => m.k === 'cow')", 10000);
await order(friend, 'corrupt the cow');
check(
  'a friend\u2019s order reaches creatures',
  await until(host, "E.mobs.some((m) => m.k === 'cow' && m.owner === other.uid)", 8000),
  await said(friend),
);
await order(friend, 'grow a giant golem');
check(
  'and grows a giant golem',
  await until(host, "E.mobs.some((m) => m.k === 'cairnroot' && m.s > 2 && m.owner === other.uid)", 8000),
  await said(friend),
);
check('no errors in the page', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close()]);
process.exit(results.every(Boolean) ? 0 : 1);
