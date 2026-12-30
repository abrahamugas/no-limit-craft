/*
 * Plant orders between two players.
 *
 * What: what the garden does to a friend, that it leaves a headmaster in creative mode alone, that a friend can give orders in their own
 *   domain and their own Plant Dimension, and nowhere else.
 * How: like tests/moss-orders-friends.mjs. Run with `node tests/plant-orders-friends.mjs`. Exits with code 1 if any
 *   check failed.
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

const ask = (game, message) => there(game, `NET.queue.push(${JSON.stringify(message)});`);
const snaplings = "E.mobs.filter((m) => m.k === 'snapling')";

// ---- the headmaster's garden ----
await tell(host, 'give me plant powers level 10');
await until(host, "P.powers.some((p) => p.key === 'plant')");
await together();
await host.page.keyboard.press('KeyH');
await until(host, "W.realms[0]?.kind === 'garden'", 20000);
await until(friend, 'P.caught > 0', 20000);
await rest();
await order(host, 'grab sam');
check('the garden holds a friend', /garden grabbed you/.test(await said(friend)), await said(friend));
await order(host, 'let sam go');
check('and lets them go', await until(friend, '!(P.fx.freeze > 0)', 5000), await said(friend));
await order(host, 'close the domain');
await until(host, '!W.realms.length');
await tell(host, 'take away my plant powers');
await until(host, "!P.powers.some((p) => p.key === 'plant')", 5000);

// ---- the friend's garden ----
await tell(host, 'give sam plant powers level 10');
check(
  'the friend has the power',
  await until(friend, "P.powers.some((p) => p.key === 'plant')", 15000),
  await said(host),
);
await friend.page.waitForTimeout(1500);
await together();
await ask(friend, { k: 'snapling', n: 3 });
await friend.page.waitForTimeout(800);
check('without a domain nothing grows', await there(host, `return ${snaplings}.length === 0`));
await friend.page.keyboard.press('KeyH');
await until(host, "W.realms[0]?.kind === 'garden'", 20000);
await there(host, "G.mode = 'creative'; P.fx = {}; P.hp = 20;");
await until(friend, "other.mode === 'creative'");
await order(friend, 'grab everyone');
for (const a of ['grab', 'throw', 'crush', 'corrupt']) {
  await ask(friend, { k: 'ice', a, l: [], p: ['host-1'] });
  await friend.page.waitForTimeout(800);
}
await ask(friend, { k: 'steal', p: 'host-1', t: 'sword' });
await friend.page.waitForTimeout(800);
const heard = await host.page.evaluate(() => window.__said.slice(-12).join(' | '));
check(
  'no order touches a headmaster in creative mode',
  !/garden (grabbed|threw|hit|is taking|stole)/.test(heard),
  heard,
);
await tell(host, 'survival mode');
await until(friend, "other.mode === 'survival'");
await order(friend, 'grab everyone');
check('in survival the garden holds them', /garden grabbed you/.test(await said(host)), await said(host));
await order(friend, 'let them go');
await order(friend, 'grow 2 plant fighters');
check(
  'a friend\u2019s garden grows fighters that are theirs',
  await until(host, `${snaplings}.length === 2 && ${snaplings}.every((m) => m.owner === other.uid)`, 8000),
  await said(friend),
);
check('and the friend sees them', await until(friend, `${snaplings}.length === 2`, 8000));
await there(host, `${snaplings}.forEach((m) => (m.life = 0.01));`);
await order(friend, 'close the domain');
await until(host, '!W.realms.length');

// ---- the friend's own dimension ----
await host.page.evaluate(async () => {
  const { openPocket, sendPockets } = await import('/js/world/pockets.js');
  openPocket([...window.__nlc.NET.others.values()][0].uid, 'garden', 'Sam');
  sendPockets();
});
await until(friend, 'W.pockets.some(Boolean)', 8000);
await friend.page.evaluate(async () => {
  const { pocketMiddle } = await import('/js/world/pocket-land.js');
  const { P, W } = window.__nlc;
  const [x, y, z] = pocketMiddle(W.pockets.find(Boolean));
  P.fx = {};
  P.p.set(x + 0.5, y + 0.05, z + 0.5);
  P.v.set(0, 0, 0);
});
await until(host, 'other.p.x > 4000', 8000);
await order(friend, 'grow a plant fighter');
check(
  'the garden of their own dimension listens too',
  await until(host, `${snaplings}.some((m) => m.owner === other.uid && m.p.x > 4000)`, 8000),
  await said(friend),
);

const errors = [...host.errors, ...friend.errors];
check('no errors in either page', !errors.length, errors);
const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close()]);
process.exit(failed ? 1 : 0);
