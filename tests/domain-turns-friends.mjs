/*
 * A Gloom Domain turns everybody, between two players.
 *
 * What: whoever is caught in somebody else's Gloom Domain is a servant after 10 seconds: an ordinary player whom its
 *   golems knock out again and again, a Demon, somebody unseen, in creative mode, or a gold statue. Not its maker, a
 *   headmaster or a ghost. Nobody dodges a trap from C, not with the energy eye or Future Sight, and it turns them too.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/servants-friends.mjs. Run with
 *   `node tests/domain-turns-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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

const place = (game, z, yaw) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 180; z < 230; z++) for (let y = 60; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = -0.03; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;`,
  );
const setDemon = (on) =>
  host.page.evaluate(async (demon) => {
    const { setDemon: set } = await import('/js/player/demon.js');
    set([...window.__nlc.NET.others.values()][0].uid, 'Sam', demon, 'Host');
  }, on);

/** Everybody as at the start, with this mode for the friend and this code run in their game. */
async function start(mode, code = '') {
  await setDemon(false);
  // Wild animals that the domain turned would stand around the host.
  await there(host, 'E.mobs = [];');
  await place(host, 209.5, Math.PI);
  await place(friend, 200.5, 0);
  await there(
    friend,
    `G.mode = '${mode}'; P.effects = {}; P.gold = null; P.rot = 0;
     ${code}`,
  );
  await until(host, `other.mode === '${mode}' && Math.abs(other.p.z - 200.5) < 0.5`);
}
const toggle = async (count) => {
  await there(host, 'P.fx = {}; P.cool = 0;');
  await host.page.keyboard.press('KeyH');
  return until(host, `W.realms.length === ${count}`, 10000);
};
const knockOutFriend = () =>
  friend.page.evaluate(async () => (await import('/js/player/status.js')).drainPlayer(1000, 'a friend'));
/** Opens a domain around both, and says whether the friend turns and after how long. */
async function caught(knockOut = false) {
  await toggle(1);
  await until(friend, '!!P.caught');
  const from = Date.now();
  if (knockOut) {
    // The golems do this too, but on a slow computer they may not get here in time.
    await friend.page.waitForTimeout(4000);
    await knockOutFriend();
  }
  const turned = await until(friend, '!!P.turned', 20000);
  return { turned, seconds: (Date.now() - from) / 1000 };
}
async function end() {
  await toggle(0);
  if (await there(friend, 'return !!P.turned')) {
    await tell(host, 'let sam go');
    await until(friend, '!P.turned');
  }
  await until(friend, '!W.realms.length && !P.caught');
}
const story = () =>
  there(
    friend,
    'return { rot: P.rot, breath: P.fx.breath, mode: G.mode, outs: window.__said.filter((line) => /bonked/.test(line)).length };',
  );

await start('survival');
const plain = await caught(true);
check('an ordinary player turns, although they are knocked out in between', plain.turned, await story());
// Not earlier either: tests/servants.mjs counts that in game time.
check('without starting the 10 seconds again', plain.seconds < 13.5, plain.seconds);
check('they were knocked out', (await story()).outs > 0, await story());
check('its maker never turns', await there(host, 'return !P.turned && !P.rot'));
await host.page.evaluate(async () => {
  const { hurtCreature } = await import('/js/entities/creatures.js');
  const body = window.__nlc.E.mobs.find((creature) => creature.k === 'mossbody');
  for (let i = 0; body && i < 5; i++) hurtCreature(body, 1, 'spark');
});
const free = await until(friend, '!P.turned', 10000);
check(
  'whoever breaks out of the body turns again',
  free && (await until(friend, '!!P.turned', 20000)),
  await story(),
);
await end();

await start('survival');
await setDemon(true);
await until(host, 'other.cloaked', 5000);
check('a Demon turns', (await caught()).turned, await story());
await end();

const EYE = "P.powers = [{ key: 'eye', level: 1, xp: 0, from: 'school', at: 0 }];";
await start('survival', `P.effects = { hidden: 900 }; ${EYE}`);
await until(host, 'other.cloaked', 5000);
check('somebody unseen with the energy eye turns', (await caught()).turned, await story());
await end();

await start('creative', 'P.powers = [];');
check('somebody in creative mode turns', (await caught()).turned, await story());
await end();

await start('survival', "P.gold = { left: 3, by: 'somebody' };");
await until(host, 'other.gold', 5000);
check('a gold statue turns', (await caught()).turned, await story());
check('and is no statue any more', await there(friend, 'return !P.gold'));
await end();

await start('spectator');
await toggle(1);
await friend.page.waitForTimeout(12000);
check('a ghost does not', await there(friend, 'return !P.turned && !P.caught'), await story());
await end();

const rank = async (role) => {
  await there(host, `G.roles[other.id] = '${role}';`);
  await there(friend, `G.role = '${role}';`);
};
await start('survival');
await rank('headmaster');
check('a headmaster in survival turns', (await caught()).turned, await story());
await end();
await start('creative');
check('a headmaster in creative mode does not', !(await caught()).turned, await story());
await end();
await rank('member');

// ---- a trap from C, without a domain ----
async function trapped() {
  await tell(host, 'remove my moss');
  await host.page.keyboard.down('KeyC');
  const held = await until(friend, '!!P.moss', 15000);
  await host.page.keyboard.up('KeyC');
  return held;
}
async function trapTurns(name, mode, code = '', prepare = null) {
  await start(mode, code);
  await prepare?.();
  check(`C traps ${name}`, await trapped(), [await said(host), await story()]);
  check('who turns', await until(friend, '!!P.turned', 20000), await story());
  await tell(host, 'let sam go');
  await until(friend, '!P.turned');
}
await trapTurns('a Demon', 'survival', '', async () => {
  await setDemon(true);
  await until(host, 'other.cloaked', 5000);
});
await trapTurns('somebody in creative mode', 'creative');
await trapTurns('a gold statue', 'survival', "P.gold = { left: 3, by: 'somebody' };");
await trapTurns('somebody with Future Sight', 'survival', 'P.fx.foresight = 60;');
await trapTurns('somebody with the energy eye', 'survival', EYE);
await start('survival', 'P.powers = [];');
// One of the host's own servants stands in between, and 5 seconds of messages wait to be sent.
await there(
  host,
  `const sheep = window.__nlc.spawn('sheep', 200.5, 61, 206); sheep.owner = G.world.gloom[0]; sheep.jobs = [{ do: 'stay' }];
   for (let i = 0; i < 70; i++) NET.queue.push({ k: 'env', t: 0.3, r: 0, g: 1 });`,
);
check('C traps past an own servant and with a slow connection', await trapped(), await said(host));
await knockOutFriend();
check(
  'being knocked out in a trap doesn\u2019t save them',
  await until(friend, '!!P.turned', 20000),
  await story(),
);

check('no errors in the page', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close().catch(() => {})]);
process.exit(results.every(Boolean) ? 0 : 1);
