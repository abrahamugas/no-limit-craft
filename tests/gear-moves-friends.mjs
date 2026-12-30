/*
 * The G moves of ice, Gloomroot and Thornbloom armor between two real players.
 *
 * What: a friend traps the host and the other way round. Whoever is trapped can't walk away, and is killed or spared by
 *   the other one. The headmaster can be trapped too, but not in creative mode. Nobody can end somebody else's trap or trap without the suit.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/natives-friends.mjs. Run with
 *   `node tests/gear-moves-friends.mjs`. Exits with code 1 if any check failed.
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
const IN_GAME = `const { G, P, W, E, NET } = window.__nlc; const other = [...NET.others.values()][0];`;
const until = (game, expression, timeout = 8000) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const there = (game, code) =>
  game.page.evaluate(
    `(async () => { ${IN_GAME} const { netSend } = await import('/js/net/link.js'); ${code} })()`,
  );
const said = (game) => game.page.evaluate(() => window.__said.slice(-4).join(' | '));
const wait = (ms) => host.page.waitForTimeout(ms);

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
await until(host, '!!other?.uid');
await there(host, 'G.set.nightMobs = false; G.set.mobsBite = false; E.mobs.length = 0;');

/** Both on a floor in the sky, facing each other 8 blocks apart, in these suits. */
async function meet(hostSuit, friendSuit) {
  for (const [game, z, yaw, suit] of [
    [host, 200.5, 0, hostSuit],
    [friend, 208.5, Math.PI, friendSuit],
  ]) {
    await there(
      game,
      `for (let x = 180; x < 221; x++) for (let z = 180; z < 230; z++) for (let y = 70; y < 78; y++)
        W.vox[x + z * 384 + y * 384 * 384] = y === 70 ? 3 : 0;
      P.fly = false; P.fx = {}; P.hp = 20; P.powers = []; G.mode = 'survival'; P.armor = '${suit}'; P.p.set(200.5, 71, ${z}); P.v.set(0, 0, 0);
      P.yaw = ${yaw}; P.pitch = -0.05; window.__said.length = 0;`,
    );
  }
  const near = `other.p.distanceTo(P.p) < 8.3 && Math.abs(other.p.y - 71) < 0.2 && other.mode === 'survival'`;
  await until(host, near + ` && other.a === ${friendSuit ? `'${friendSuit}'` : 'null'}`);
  await until(friend, near);
  await wait(300);
}
/** Forget that somebody has just done it. */
const rested = () =>
  host.page.evaluate(() => {
    const now = performance.now.bind(performance);
    performance.now = () => now() + 40000;
  });

// ---- the headmaster ----
await meet('', 'icearmor');
await there(host, "G.role = 'headmaster'; G.mode = 'creative';");
await until(friend, "other.mode === 'creative'");
await friend.page.keyboard.press('KeyG');
check(
  'a headmaster in creative mode can\u2019t be trapped',
  await until(friend, 'window.__said.some((text) => /be trapped now/.test(text))'),
  await said(friend),
);
await there(host, "G.mode = 'survival';");
await until(friend, "other.mode === 'survival'");
await friend.page.waitForTimeout(1200);
await friend.page.keyboard.press('KeyG');
check(
  'but in survival a friend traps them',
  await until(host, "G.role === 'headmaster' && P.fx.freeze > 0"),
  [await said(host), await said(friend)],
);
await host.page.keyboard.down('KeyW');
await wait(1500);
const stuck = await there(host, 'return P.p.toArray();');
await host.page.keyboard.up('KeyW');
check('and you can\u2019t walk away', Math.abs(stuck[2] - 200.5) < 0.2, stuck);
check('they get the choice', await until(friend, "!document.getElementById('judge').hidden"));
check('and you don\u2019t', await there(host, "return document.getElementById('judge').hidden;"));
await friend.page.keyboard.press('KeyK');
check(
  'K kills: you are back at the start',
  await until(
    host,
    'window.__said.some((text) => /bonked by Sam/.test(text)) && Math.hypot(P.p.x - 200.5, P.p.z - 200.5) > 5',
  ),
  await said(host),
);
check('and the friend is told', await until(friend, 'window.__said.some((text) => /You killed/.test(text))'));

// ---- the host traps the friend ----
await rested();
await meet('rootarmor', '');
await host.page.keyboard.press('KeyG');
check(
  'you trap a friend, who sinks into the ground',
  await until(friend, 'P.p.y < 70.6 && P.fx.freeze > 0'),
  [await said(host), await said(friend)],
);
await there(friend, "netSend({ k: 'gearend', i: 2, v: 0 });");
await wait(600);
check('they can\u2019t end it themselves', await there(friend, 'return P.p.y < 70.6;'));
await until(host, "!document.getElementById('judge').hidden");
// The mouse is captured by the game, so it can't be clicked with it here.
await there(host, "document.querySelector('#judge button.go').click();");
check('spared: they stand on the ground again', await until(friend, 'P.p.y > 70.9 && !(P.fx.freeze > 0)'), [
  await said(friend),
]);
check('with their health', (await there(friend, 'return P.hp')) > 19);

// ---- cheating ----
await rested();
await meet('', '');
await there(friend, "netSend({ k: 'gear', p: 'host-1' });");
await wait(700);
check('without the suit the host refuses', !(await there(host, 'return P.fx.freeze > 0;')));

for (const [name, game] of [
  ['host', host],
  ['friend', friend],
]) {
  check(`no errors in the ${name}'s page`, !game.errors.length, game.errors);
}
await Promise.all([host.close(), friend.close()]);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
