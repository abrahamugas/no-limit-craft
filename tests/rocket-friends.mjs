/*
 * Rocket Fists between two players.
 *
 * What: checks that a friend's rockets are seen, hurt, dig the same hole for both, and can't be faked.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/multiplayer.mjs. Run with
 *   `node tests/rocket-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

// ---- a host and a friend ----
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
const until = (game, expression) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout: 60000, polling: 100 })
    .then(() => true)
    .catch(() => false);
const there = (game, code) => game.page.evaluate(`(() => { ${IN_GAME} ${code} })()`);
const tell = (game, text) => game.page.evaluate((words) => window.__nlc.runCommand(words), text);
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
await tell(host, 'survival mode');
await tell(host, 'remove all mobs');
// Both stand on a chest, which rockets leave alone. On a slow computer the hole can arrive before the rocket, and
// whoever falls into it is out of the way.
const place = (game, z, yaw) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 180; z < 230; z++) for (let y = 55; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y <= 60 ? 3 : 0;
    for (const z of [200, 212]) W.vox[200 + z * 384 + 60 * 384 * 384] = window.__nlc.BLOCKS.findIndex((block) => block?.n === 'Chest');
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = -0.03; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;`,
  );
const together = async () => {
  await place(host, 212.5, Math.PI);
  await place(friend, 200.5, 0);
  await until(host, 'Math.abs(other.p.z - 200.5) < 0.5');
  await until(friend, 'Math.abs(other.p.z - 212.5) < 0.5');
};
await together();
await there(friend, "G.mode = 'survival'");
const fake = (type) =>
  `NET.queue.push({ k: 'rocket', t: '${type}', p: [200.5, 62.4, 201.5], v: [0, 0, 1] });`;
await there(friend, fake('heavy'));
await friend.page.waitForTimeout(1500);
check(
  'a friend without the power can hurt nobody',
  await there(host, 'return P.hp > 19.5 && !E.rockets.length'),
);
await tell(host, 'give sam rocket fists powers');
await until(friend, "P.powers.some((p) => p.key === 'rocketfists')");
await friend.page.keyboard.press('KeyX');
check(
  'everybody sees the gauntlets and what is loaded',
  await until(host, 'other.rockets === 1 && other.g.userData.gauntlets?.slot === 1'),
);
// Watched inside the page, because the rocket is there only for a moment.
await there(
  host,
  `const look = () => { window.__rocket ||= E.rockets.some((r) => r.type === 'middle'); requestAnimationFrame(look); };
  look();`,
);
await friend.page.keyboard.press('KeyQ');
check('the host sees the rocket', await until(host, 'window.__rocket'));
check('and is hurt by it', await until(host, 'P.hp < 18'), await there(host, 'return P.hp'));
const hole = `(() => { let n = 0; for (let x = 185; x < 216; x++) for (let z = 200; z < 225; z++)
  if (!W.vox[x + z * 384 + 60 * 147456]) n = n * 31 + x * z; return n; })()`;
check(
  'both see the same hole',
  (await until(host, `${hole} > 0`)) &&
    (await until(friend, `${hole} === ${await there(host, `return ${hole}`)}`)),
);
check("the friend isn't", await there(friend, 'return P.hp === 20'));
await together();
await there(host, 'P.hp = 20; P.fx = {};');
await there(
  friend,
  `for (let i = 0; i < 5; i++) { ${fake('giant')} }
  NET.queue.push({ k: 'rocket', t: '__proto__', p: 1, v: null }, { k: 'rocket', t: 'quick', p: [1, 'x', 2], v: [0, 0, 0] },
    { k: 'rocket', t: 'quick', p: [200.5, 62, 90], v: [0, 0, 1] });`,
);
await friend.page.waitForTimeout(1500);
check(
  'a friend can\u2019t claim a giant rocket below level 10, or shoot from somewhere else',
  await there(host, 'return P.hp > 19.5 && !E.rockets.length'),
);
await tell(host, 'give me rocket fists powers level 10');
await until(host, "P.powers.some((p) => p.key === 'rocketfists')");
await together();
await host.page.keyboard.press('KeyH');
check(
  'the host\u2019s giant rocket knocks out the friend',
  await until(friend, 'window.__said.some((t) => /bonked by .*rocket/.test(t))'),
);
// ---- the energy eye sees it coming ----
await together();
await there(
  friend,
  "P.hp = 20; P.powers.push({ key: 'eye', level: 1, xp: 0, from: 'given' }); window.__slow = 0;",
);
await there(
  friend,
  `const watch = () => { if (E.rockets.some((r) => r.threat) && window.__nlc.S.danger) window.__slow++;
  requestAnimationFrame(watch); }; watch();`,
);
await there(host, 'P.fists = { slot: 2, sel: P.sel }; P.cool = 0;');
await host.page.keyboard.press('KeyQ');
check('the energy eye sees a rocket coming', await until(friend, 'window.__slow > 0'));
await there(friend, 'P.p.x += 12;');
await until(friend, '!E.rockets.length');
check(
  'and there is time to get out of its way',
  await there(friend, 'return P.hp === 20'),
  await there(friend, 'return P.hp'),
);
await tell(host, 'creative mode');
await until(friend, "other.mode === 'creative'");
await together();
await there(friend, 'P.fists = { slot: 0, sel: P.sel };');
await friend.page.keyboard.press('KeyQ');
await friend.page.waitForTimeout(1500);
check('nobody is hurt in creative mode', await there(host, 'return P.hp === 20'));
check('no errors with two players', !host.errors.length && !friend.errors.length, [
  host.errors,
  friend.errors,
]);
await Promise.all([host.close(), friend.close()]);
const passed = results.filter(Boolean).length;
console.log(`\n${passed} of ${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
