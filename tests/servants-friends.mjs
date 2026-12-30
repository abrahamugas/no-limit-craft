/*
 * Servants between two players.
 *
 * What: a friend is trapped with C, turns, watches from their moss body and comes back when they are let go or
 *   the body is broken; a friend with Gloomroot turns the headmaster in survival, who can still run the world.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/rocket-friends.mjs. Run with
 *   `node tests/servants-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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
const holdC = async (game, done) => {
  await game.page.keyboard.down('KeyC');
  const worked = await done();
  await game.page.keyboard.up('KeyC');
  return worked;
};
await tell(host, 'give me gloomroot powers level 10');
await until(host, "P.powers.some((p) => p.key === 'gloomroot')");

// ---- the friend turns ----
await together();
check('C traps a friend', await holdC(host, () => until(friend, '!!P.moss', 15000)), await said(friend));
const held = await there(friend, 'return P.p.toArray()');
await friend.page.keyboard.down('KeyW');
await friend.page.waitForTimeout(1200);
await friend.page.keyboard.up('KeyW');
const still = await there(friend, 'return P.p.toArray()');
check('they can\u2019t walk away', Math.hypot(held[0] - still[0], held[2] - still[2]) < 0.6, [held, still]);
check('the host sees moss on them', await until(host, 'other.moss > 0.1', 15000));
check('they turn', await until(friend, '!!P.turned', 40000), await said(friend));
const body = "E.mobs.find((m) => m.k === 'mossbody')";
check('the body has their name', await until(host, `${body}?.soul === 'Sam'`));
check('the host does not see them twice', await until(host, "other.mode === 'spectator'", 15000));
check('they look through its eyes', await until(friend, `${body} && P.p.distanceTo(${body}.p) < 0.6`));
await there(host, 'P.p.set(214.5, 61, 214.5);');
check(
  'it follows its master and they come along',
  await until(friend, 'P.p.x > 205', 40000),
  await there(friend, 'return P.p.toArray()'),
);
await there(friend, "NET.queue.push({ k: 'raise', c: 'free' }); NET.queue.push({ k: 'grow', p: 'host-1' });");
await friend.page.waitForTimeout(800);
check('they can\u2019t do anything', await there(host, `return !!${body} && !P.moss`));
await tell(host, 'let sam go');
check('the host lets them go', await until(friend, '!P.turned && P.hp === 20', 15000), [
  await said(host),
  await said(friend),
]);
check('the body is gone', await until(host, `!${body}`));
check('everybody sees them again', await until(host, "other.mode === 'survival'", 15000));

// ---- breaking the body ----
await tell(host, 'remove my moss');
await together();
check(
  'they are trapped again',
  await holdC(host, () => until(friend, '!!P.moss', 15000)),
  await said(friend),
);
await until(friend, '!!P.turned', 40000);
await until(host, `!!${body}`);
await host.page.evaluate(async () => {
  const { hurtCreature } = await import('/js/entities/creatures.js');
  const target = window.__nlc.E.mobs.find((creature) => creature.k === 'mossbody');
  for (let i = 0; i < 5; i++) hurtCreature(target, 1, 'spark');
});
check(
  'breaking the body frees them',
  await until(friend, '!P.turned && P.hp === 20', 15000),
  await said(friend),
);

// ---- the headmaster ----
await tell(host, 'give sam gloomroot powers level 10');
const shared = await until(friend, "P.powers.some((p) => p.key === 'gloomroot')", 15000);
check('the headmaster shares Gloomroot', shared, await said(host));
await tell(host, 'remove my moss');
await together();
check(
  'a friend can trap the headmaster',
  await holdC(friend, () => until(host, '!!P.moss', 15000)),
  await said(friend),
);
check('who turns in survival', await until(host, '!!P.turned', 40000), await said(host));
await tell(host, 'make it night');
check(
  'they can still use their commands',
  await until(host, 'G.time > 0.7 || G.time < 0.2', 5000),
  await said(host),
);
await tell(host, 'make sam operator');
check('and choose ranks', await there(host, "return G.roles[other.id] === 'operator'"), await said(host));
await host.page.keyboard.press('KeyM');
check('and open the menu', await host.page.locator('#modal').isVisible());
await host.page.keyboard.press('Escape');
await tell(host, 'give me mimic powers');
await tell(host, 'turn me into a fox');
check(
  'but not slip out as something else',
  await there(host, 'return !P.form && !!P.turned'),
  await said(host),
);
await until(friend, `${body}?.owner && G.role === 'operator'`, 15000);
await tell(friend, `let ${await there(friend, 'return other.name')} go`);
check(
  'until their master lets them go',
  await until(host, '!P.turned && P.hp === 20', 15000),
  await said(friend),
);
await tell(host, 'creative mode');
await until(friend, "other.mode === 'creative'");
await tell(friend, 'remove my moss');
await together();
check('in creative mode a trap still holds them', await holdC(friend, () => until(host, '!!P.moss', 15000)));
await host.page.waitForTimeout(12000);
check('but they never turn', await there(host, 'return !P.turned'), await said(host));
await there(host, `NET.queue.length = 0;`);
await friend.page.close();
check('no errors in the page', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close().catch(() => {})]);
process.exit(results.every(Boolean) ? 0 : 1);
