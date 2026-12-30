/*
 * The private space inside a domain, between two real players.
 *
 * What: the host's space in a Gloom Domain keeps the friend out until they are let in, and then shelters them from
 *   the moss. The friend's own space in their Frost Realm keeps the host out until they are let in.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/domain-turns-friends.mjs. Run with
 *   `node tests/private-space-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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
    width: 480,
    height: 300,
    beforeLoad: (view) => installFakeRoom(view, peerId, bus),
  });
const [host, friend] = await Promise.all([open('host-1'), open('friend-2')]);
const IN_GAME = `const { G, P, W, E, NET } = window.__nlc; const other = [...NET.others.values()][0];
  const space = W.realms[0]?.space;
  const isIn = () => ['x', 'y', 'z'].every((axis, i) => P.p[axis] >= space.from[i] && P.p[axis] < space.to[i] + 1);`;
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const there = (game, code) => game.page.evaluate(`(() => { ${IN_GAME} ${code} })()`);
const tell = (game, text) => game.page.evaluate((words) => window.__nlc.runCommand(words), text);
const said = (game) => game.page.evaluate(() => window.__said.slice(-5).join(' | '));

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
await tell(host, 'give sam snowcrown powers level 10');
await until(host, "P.powers.some((p) => p.key === 'gloomroot')");
await until(friend, "P.powers.some((p) => p.key === 'snowcrown')");

const place = (game, z) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 170; z < 230; z++) for (let y = 60; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;`,
  );

/** O at one corner, and O at the opposite one: 19 by 19 blocks around z. */
async function corners(game, z) {
  for (const way of [-9, 9]) {
    await there(game, `P.p.set(${200.5 + way}, 61, ${z + way}); P.v.set(0, 0, 0);`);
    await game.page.keyboard.press('KeyO');
  }
}

// ---- the host's, in a Gloom Domain ----
await place(host, 200.5);
await place(friend, 215.5);
await until(host, 'Math.abs(other.p.z - 215.5) < 0.5');
await host.page.keyboard.press('KeyH');
await until(host, 'W.realms.length === 1');
await corners(host, 200.5);
check(
  'the friend sees the space',
  await until(friend, '!!space && space.to[0] - space.from[0] === 18'),
  await said(host),
);
const walkIn = (game, offset = 1) =>
  there(
    game,
    `P.p.set((space.from[0] + space.to[0]) / 2 + ${offset}, 61, (space.from[2] + space.to[2]) / 2); P.v.set(0, 0, 0); P.rot = 0;`,
  );
await walkIn(friend);
check('the friend can\u2019t go in', await until(friend, '!isIn()', 5000), await said(friend));
check('and reads why', /private space/.test(await said(friend)), await said(friend));
await host.page.keyboard.press('KeyO');
await host.page.click('#modal button:has-text("Sam")');
await host.page.keyboard.press('Escape');
check(
  'the host lets them in with the box',
  await until(friend, 'space?.ok.length === 1', 8000),
  await said(host),
);
check('the friend is told', /lets you into/.test(await said(friend)), await said(friend));
await walkIn(friend);
await there(friend, 'P.hp = 20;');
await friend.page.waitForTimeout(13000);
check(
  'inside they are no servant after 10 seconds, and lose no health',
  await there(friend, 'return !P.turned && P.hp > 19 && isIn();'),
  await there(friend, 'return [!!P.turned, P.hp, P.p.toArray()];'),
);
await tell(host, 'keep sam out');
check('and out again', await until(friend, '!isIn()', 8000), await said(host));
await there(host, 'P.fx = {}; P.cool = 0;');
await host.page.keyboard.press('KeyH');
check('it goes with the domain', await until(friend, '!W.realms.length', 10000));

// ---- the friend's, in a Frost Realm ----
await until(friend, '!P.turned');
await there(host, 'E.mobs = [];');
await place(host, 215.5);
await place(friend, 185.5);
await until(host, 'Math.abs(other.p.z - 185.5) < 0.5');
await friend.page.keyboard.press('KeyC');
check(
  'the friend opens a Frost Realm',
  await until(host, "W.realms[0]?.kind === 'frost'", 10000),
  await said(friend),
);
await until(friend, 'W.realms.length === 1');
await corners(friend, 179.5);
check('and a space in it', await until(host, '!!space', 10000), await said(friend));
await until(friend, '!!space');
await walkIn(host);
check('the host stays out too', await until(host, '!isIn()', 5000), await said(host));
await tell(friend, 'let everyone in');
await until(host, 'space?.ok.length === 1', 8000);
await walkIn(host);
await host.page.waitForTimeout(1500);
check('until the friend lets everyone in', await there(host, 'return isIn();'), await said(friend));

const errors = [...host.errors, ...friend.errors];
check('no errors in either game', !errors.length, errors);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close()]);
process.exit(results.every(Boolean) ? 0 : 1);
