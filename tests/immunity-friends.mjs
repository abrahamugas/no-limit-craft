/*
 * K on a player makes them immune to your next domain, between two players.
 *
 * What: K works from afar, also outside any domain. The Gloom Domain then neither catches, drains nor turns the friend, its
 *   golems and its orders leave them alone, and they walk out and back in. K again ends that at once, inside too. It is
 *   used up when a domain ends in which they were, and kept when they never went in. The same between a friend and the
 *   host, with a Frost Realm.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/domain-turns-friends.mjs. Run with
 *   `node tests/immunity-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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

await tell(host, 'give sam snowcrown powers level 10');
await until(friend, "P.powers.some((p) => p.key === 'snowcrown')");
const wait = (ms) => host.page.waitForTimeout(ms);

const place = (game, z, yaw = 0) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 170; z < 230; z++) for (let y = 60; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = 0; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false; G.mode = 'survival';`,
  );
/** Both on the flat ground, `game` looking at the other one, who is 30 blocks away. */
async function faceEachOther() {
  await place(host, 190.5);
  await place(friend, 220.5, Math.PI);
  await until(host, 'Math.abs(other.p.z - 220.5) < 0.5 && Math.abs(other.p.y - 61) < 0.5');
  await until(friend, 'Math.abs(other.p.z - 190.5) < 0.5 && Math.abs(other.p.y - 61) < 0.5');
}
const heard = async (game, pattern, timeout = 5000) =>
  until(game, `window.__said.slice(-6).some((text) => ${pattern}.test(text))`, timeout);
const forget = async () => {
  for (const game of [host, friend]) {
    await there(game, 'window.__said.length = 0;');
  }
};
const pressK = (game) => game.page.keyboard.press('KeyK');

// ---- the host's Gloom Domain ----
await faceEachOther();
await there(host, 'P.yaw = Math.PI;');
await wait(200);
await pressK(host);
await wait(400);
check('K does nothing when you look at nobody', !/immune/.test(await said(host)), await said(host));
await there(host, 'P.yaw = 0;');
await wait(200);
await pressK(host);
check(
  'K makes somebody immune from 30 blocks away, without a domain',
  await heard(friend, '/made you immune/'),
  [await said(host), await said(friend)],
);
check('its maker reads it too', /Sam is immune/.test(await said(host)), await said(host));
await pressK(host);
check('K again takes it back', await heard(friend, '/not immune to .* any more/'), await said(friend));
await wait(200);
await forget();
await pressK(host);
await heard(friend, '/made you immune/');
await host.page.keyboard.press('KeyH');
await until(friend, 'W.realms.length === 1');
await until(friend, 'W.realms[0].immune.length === 1');
await wait(12000);
const inside = await there(friend, 'return { caught: P.caught, turned: !!P.turned, rot: P.rot, hp: P.hp };');
check(
  'after 12 seconds inside they are not caught, hurt or turned',
  !inside.caught && !inside.turned && !inside.rot && inside.hp > 19,
  [inside, await said(friend)],
);
check(
  'no golem hunts them',
  !(await there(
    host,
    'return E.mobs.some((mob) => mob.jobs?.some((job) => job.do === "hunt" && job.player));',
  )),
);
await host.page.evaluate(async () => (await import('/js/commands/ice-orders.js')).runIceOrder('grab sam'));
check('the moss refuses an order against them', /Sam is immune/.test(await said(host)), await said(host));
await there(
  friend,
  'const { p, r } = W.realms[0]; P.p.set(p.x + r + 20, 120, p.z); P.v.set(0, 0, 0); P.fly = true;',
);
await wait(1500);
check('they get out', await there(friend, 'return P.p.distanceTo(W.realms[0].p) > W.realms[0].r;'));
await there(friend, 'P.p.set(200.5, 61, 220.5); P.v.set(0, 0, 0); P.fly = false; P.hp = 20;');
await wait(1500);
check('and back in, still immune', !(await there(friend, 'return P.caught;')));
await until(host, 'Math.abs(other.p.z - 220.5) < 1 && Math.abs(other.p.y - 61) < 1');
await there(host, 'P.p.set(other.p.x, other.p.y, other.p.z - 6); P.yaw = 0; P.pitch = 0;');
await wait(200);
await pressK(host);
check('K inside the domain ends it, and the domain catches them', await until(friend, '!!P.caught', 5000), [
  await said(host),
  await said(friend),
]);
await until(host, 'Math.abs(other.p.z - P.p.z) < 40');
await there(host, 'P.p.set(other.p.x, other.p.y, other.p.z - 6); P.yaw = 0; P.pitch = 0;');
await wait(200);
await pressK(host);
check('and K once more frees them', await until(friend, '!P.caught && !P.turned', 5000), [
  await said(host),
  await said(friend),
]);
await wait(300);
await host.page.keyboard.press('KeyH');
await until(friend, '!W.realms.length');
check(
  'it is used up when the domain closes',
  await heard(friend, '/so is your immunity/'),
  await said(friend),
);
await faceEachOther();
await host.page.keyboard.press('KeyH');
check('the next domain catches them', await until(friend, '!!P.caught', 8000), await said(friend));
await host.page.keyboard.press('KeyH');
await until(friend, '!W.realms.length && !P.caught');

// ---- the friend's Frost Realm ----
await until(friend, '!P.turned && !P.moss');
await there(host, 'E.mobs = [];');
await faceEachOther();
await forget();
await wait(200);
await pressK(friend);
check('a friend can do it to the host', await heard(host, '/Sam made you immune/'), [
  await said(host),
  await said(friend),
]);
await there(host, 'P.p.set(200.5, 61, 900.5); P.fly = true;');
await until(friend, 'other.p.z > 600');
await friend.page.keyboard.press('KeyC');
await until(host, "W.realms[0]?.kind === 'frost'", 10000);
await wait(500);
await friend.page.keyboard.press('KeyC');
await until(host, '!W.realms.length');
await wait(300);
check('who never went in keeps it', !/so is your immunity/.test(await said(host)), await said(host));
await faceEachOther();
await there(friend, 'P.fx = {}; P.cool = 0; P.powers.forEach((power) => (power.wait = 0));');
await friend.page.keyboard.press('KeyC');
check(
  'the next Frost Realm is open to them',
  await until(host, "W.realms[0]?.kind === 'frost' && W.realms[0].immune.length === 1", 10000),
  [await said(friend), await there(host, 'return W.realms.length;')],
);
await wait(4000);
check(
  'and doesn\u2019t catch them',
  await there(host, 'return !P.caught && P.hp > 19 && P.p.distanceTo(W.realms[0].p) < W.realms[0].r;'),
  [await there(host, 'return [P.caught, P.hp];'), await said(host)],
);

const errors = [...host.errors, ...friend.errors];
check('no errors in either game', !errors.length, errors);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close()]);
process.exit(results.every(Boolean) ? 0 : 1);
