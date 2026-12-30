/*
 * The creatures of the private dimensions and their gear between two real players.
 *
 * What: only the player whose dimension it is can tell the friendly creatures what to do, also when a friend's game asks the
 *   host directly. A friend sees the boss and its health, is hit by what it throws and gets what it drops. Ice and Gloomroot work on friends.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/private-dimension-friends.mjs. The host makes
 *   the dimensions by hand. Run with `node tests/natives-friends.mjs`. Exits with code 1 if any check failed.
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
const IN_GAME = `const { G, P, W, E, NET, BLOCKS, getB } = window.__nlc; const other = [...NET.others.values()][0];
  const part = (name) => E.mobs.filter((m) => m.t.part === name);`;
const until = (game, expression, timeout = 8000) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const there = (game, code) =>
  game.page.evaluate(`(async () => { ${IN_GAME}
    const land = await import('/js/world/pocket-land.js'); const pockets = await import('/js/world/pockets.js');
    const creatures = await import('/js/entities/creatures.js'); const natives = await import('/js/entities/natives.js');
    const { netSend } = await import('/js/net/link.js'); ${code} })()`);
const tell = (game, text) => game.page.evaluate((words) => window.__nlc.runCommand(words), text);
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
await tell(host, 'make me headmaster');
await tell(host, 'survival mode');
await tell(friend, 'survival mode');
await tell(host, 'remove all mobs');

// The host's Frost Dimension, where Sam is a guest, and Sam's own Plant Dimension.
await there(
  host,
  `const { playerId } = await import('/js/core/identity.js');
   const own = pockets.openPocket(playerId(), 'frost', 'Pat'); own.guests.push(other.uid);
   pockets.openPocket(other.uid, 'garden', 'Sam'); pockets.sendPockets();
   // The host doesn't look through the passes now, so this one never ends (stepPasses() in player/pockets.js).
   own.guests[Symbol.iterator] = () => [].values(); G.set.nightMobs = false;`,
);
await until(friend, 'W.pockets[1]');
const goTo = (game, number, dx, dz) =>
  there(
    game,
    `const [x, y, z] = land.pocketMiddle(W.pockets[${number}]); P.p.set(x + ${dx}, y + 0.1, z + ${dz}); P.v.set(0, 0, 0); P.hp = 20; P.fx = {}; G.mode = 'survival'; P.yaw = 0; P.pitch = 0; P.fly = false;`,
  );
const addMob = (key, number, dz) =>
  there(
    host,
    `const [x, y, z] = land.pocketMiddle(W.pockets[${number}]); const m = window.__m = creatures.spawnCreature('${key}', x + 0.5, y + 0.1, z + ${dz}); m.wt = 99; return m.id;`,
  );

// ---- who may tell them ----
await goTo(friend, 1, 0.5, 4);
await until(host, 'other.p.x > 8000');
const sams = await addMob('petalkin', 1, 7);
await until(friend, `E.mobs.some((m) => m.id === ${sams})`);
await there(
  friend,
  `(await import('/js/ui/native-box.js')).openNativeBox(E.mobs.find((m) => m.id === ${sams}));`,
);
await friend.page.fill('#native-task', 'build a tower');
await friend.page.click('#modal button:has-text("Do it")');
check(
  'a friend tells those of their own dimension what to do, without permission for commands',
  await until(host, '[...W.edits.keys()].length > 20'),
  [await said(friend), await said(host)],
);
await goTo(host, 0, 0.5, 4);
await goTo(friend, 0, 3.5, 4);
await until(host, 'other.p.distanceTo(P.p) < 4');
const mine = await addMob('rimeling', 0, 7);
await until(friend, `E.mobs.some((m) => m.id === ${mine})`);
await there(
  friend,
  `(await import('/js/ui/native-box.js')).openNativeBox(E.mobs.find((m) => m.id === ${mine}));`,
);
check(
  'somebody else\u2019s creature opens no box for a guest',
  !(await friend.page.isVisible('#native-task')) && /Only Pat can tell them/.test(await said(friend)),
  await said(friend),
);
await there(
  friend,
  `window.__said.length = 0; netSend({ k: 'nativejob', i: ${mine}, t: 'follow me', b: 1 });`,
);
check(
  'and the host refuses who asks anyway',
  (await until(friend, 'window.__said.some((text) => /Only Pat can tell them/.test(text))')) &&
    !(await there(host, 'return natives.hasTask(window.__m);')),
  await said(friend),
);

// ---- the boss ----
await there(host, 'E.mobs.length = 0; G.set.mobsBite = true;');
const lairOf = `const [mx, , mz] = land.pocketMiddle(W.pockets[0]); const { lair } = land.pocketCaves(W.pockets[0], mx + 240, mz + 80)[0];`;
await there(
  host,
  `${lairOf} G.mode = 'creative'; P.p.set(lair.x - 12, lair.y + 0.1, lair.z); P.v.set(0, 0, 0);`,
);
await there(
  friend,
  `${lairOf} P.p.set(lair.x + 9, lair.y + 0.1, lair.z); P.v.set(0, 0, 0); P.hp = 20; P.fx = {};
  // Sam has to live until the boss falls, because who is sent back to the start gets nothing.
  window.__least = 20; setInterval(() => { window.__least = Math.min(window.__least, P.hp); P.hp = 20; }, 5);`,
);
check('a friend sees the boss of the host', await until(friend, "part('boss').length === 1"));
check(
  'and its health bar',
  await until(friend, "!document.getElementById('boss').hidden && part('boss')[0]?.share === 1"),
);
check(
  'what it throws flies in the friend\u2019s game too',
  await until(friend, 'E.shots.some((shot) => shot.mob)'),
);
check('and it hurts them', await until(friend, 'window.__least < 20'));
await there(
  friend,
  "const [boss] = part('boss'); for (let i = 0; i < 3; i++) creatures.hitCreature(boss, 20, null, null);",
);
check('hits of a friend show on the bar', await until(friend, "part('boss')[0]?.share < 0.95"));
await there(
  host,
  "part('foe').forEach((m) => creatures.removeCreature(m)); part('boss')[0].hp = 5; part('boss')[0].called = true;",
);
await there(
  friend,
  "const [boss] = part('boss'); window.__bossKey = boss.k; creatures.hitCreature(boss, 20, null, null);",
);
check(
  'whoever beats it gets what it drops',
  await until(friend, "['w:icesword', 'w:icepick', 'a:icearmor'].filter((key) => P.inv[key]).length === 1"),
  await said(friend),
);
check(
  'and the one thing only this boss has',
  await there(
    friend,
    "const { PRIZES } = await import('/js/data/natives.js'); return P.inv[PRIZES[window.__bossKey]] === 1;",
  ),
);
check(
  'and the others only hear of it',
  (await until(host, 'window.__said.some((text) => / is beaten/.test(text))')) &&
    !(await there(host, "return !!(P.inv['w:icesword'] || P.inv['w:icepick'] || P.inv['a:icearmor'])")),
  await said(host),
);

// ---- the gear between players ----
await tell(host, 'survival mode');
await goTo(host, 0, 0.5, 4);
await goTo(friend, 0, 0.5, 6.5);
await until(host, 'other.p.distanceTo(P.p) < 3 && other.p.y > 10');
await until(friend, 'other.p.distanceTo(P.p) < 3 && other.p.y > 10');
const hitWith = (key) =>
  there(
    host,
    `P.bar[0] = '${key}'; P.inv['${key}'] = 1; P.sel = 0; P.cool = 0; P.fx = {}; P.yaw = 0; P.pitch = 0;
     await new Promise((done) => setTimeout(done, 200)); P.cool = 0; (await import('/js/player/tools.js')).hit();`,
  );
await hitWith('w:icesword');
check('the ice sword freezes a friend', await until(friend, 'P.fx.freeze > 0', 5000), await said(friend));
check('without taking health', (await there(friend, 'return P.hp')) > 19);
await there(friend, "P.fx = {}; P.armor = 'rootarmor';");
await until(host, "other.a === 'rootarmor'");
await hitWith('w:rootsword');
check(
  'the Gloomroot sword infects them',
  await until(friend, 'P.fx.infect > 0 && P.fx.slowed > 0', 5000),
  await said(friend),
);
check('and their Gloomroot armor traps you', await until(host, 'P.fx.snare > 0', 5000), await said(host));

for (const [name, game] of [
  ['host', host],
  ['friend', friend],
]) {
  check(`no errors in the ${name}'s page`, !game.errors.length, game.errors);
}
await Promise.all([host.close(), friend.close()]);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
