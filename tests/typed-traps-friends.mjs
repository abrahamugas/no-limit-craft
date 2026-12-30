/*
 * Typed traps between two players.
 *
 * What: that a trap sucks a friend in, throws them out and burns them in that order, that only its maker sees where it is,
 *   that a friend's trap works on the host, and not on a headmaster in creative mode or on whoever is immune with K.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/moss-orders-friends.mjs. Run with
 *   `node tests/typed-traps-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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

const FULL = 'make a trap that sucks them in and then explodes them out and starts burning them';
/** How many traps this game shows to its player. */
const shown = (game) =>
  game.page.evaluate(async () => {
    const { scene } = window.__nlc;
    const rings = scene.children.filter(
      (thing) => thing.isInstancedMesh && thing.material.color.getHexString() === window.__ring,
    );
    return rings.reduce((sum, ring) => sum + (ring.visible ? ring.count / 12 : 0), 0);
  });
for (const game of [host, friend]) {
  await there(game, "window.__ring = new THREE.Color('#ffb84a').getHexString();");
}
/** Remembers what happens to this player: how close to the trap, how far out afterwards, and when they burn. */
const watch = (game, [x, z]) =>
  there(
    game,
    `P.hp = 20; P.effects = {}; P.fx = {}; clearInterval(window.__watch);
    const w = window.__seen = { near: 99, out: 0, burnAt: 0, hp: 20 };
    window.__watch = setInterval(() => {
      const far = Math.hypot(P.p.x - ${x}, P.p.z - ${z});
      if (!w.burnAt && far < w.near) { w.near = far; w.out = 0; }
      if (w.near < 0.8) w.out = Math.max(w.out, far);
      if (P.effects.burn > 0 && !w.burnAt) w.burnAt = w.out || 0.01;
      w.hp = Math.min(w.hp, P.hp);
    }, 15);`,
  );
const seen = (game) => there(game, 'return window.__seen');
const setTrap = async (game, text) => {
  await there(game, 'P.pitch = -0.35; window.__said.length = 0;');
  await game.page.waitForTimeout(300);
  await order(game, text);
};
const spotOf = (game) =>
  game.page.evaluate(async () => {
    const { P } = window.__nlc;
    P.pitch = -0.35;
    await new Promise((done) => setTimeout(done, 300));
    const { x, z } = (await import('/js/player/casting.js')).spotAhead(40);
    return [x, z];
  });

// ---- the host's trap ----
await tell(host, 'give me gloomroot powers level 10');
await until(host, "P.powers.some((p) => p.key === 'gloomroot')");
await together();
await host.page.keyboard.press('KeyH');
await until(friend, 'P.caught > 0', 20000);
await there(host, 'E.mobs = E.mobs.filter((m) => m.owner);');
// Out of the way first, so that the maker looks at the ground.
await place(friend, 185.5, 0);
await until(host, 'Math.abs(other.p.z - 185.5) < 0.5');
const at = await spotOf(host);
await setTrap(host, FULL);
check(
  'the host puts down a trap',
  /suck in, then explode, then burn/.test(await said(host)),
  await said(host),
);
check('its maker sees where it is', (await shown(host)) === 1, await shown(host));
check(
  'the friend does not',
  (await shown(friend)) === 0 && !/trap/.test(await said(friend)),
  await said(friend),
);
await host.page.waitForTimeout(1200);
await watch(friend, at);
await there(friend, `P.p.set(${at[0]} + 1, 61, ${at[1]}); P.v.set(0, 0, 0);`);
check(
  'the friend steps into it',
  await until(friend, 'window.__said.some((t) => /stepped into .* trap/.test(t))', 8000),
  await said(friend),
);
check('it burns them in the end', await until(friend, 'window.__seen.burnAt > 0', 8000), await seen(friend));
const story = await seen(friend);
check('after sucking them in and throwing them out', story.near < 0.8 && story.burnAt > 1.5, story);
check(
  'its maker reads whom it caught',
  await until(host, 'window.__said.some((t) => /Your trap caught Sam/.test(t))', 5000),
  await said(host),
);
check('the ring is gone', (await shown(host)) === 0, await shown(host));
await friend.page.waitForTimeout(1500);
check(
  'it hurts, but not enough to be knocked out',
  story.hp <= 20 && (await seen(friend)).hp < 18 && (await seen(friend)).hp > 0,
  await seen(friend),
);

// ---- somebody who is immune ----
await place(friend, 185.5, 0);
await until(host, 'Math.abs(other.p.z - 185.5) < 0.5');
await setTrap(host, 'make a trap that burns');
await host.page.evaluate(async () => {
  const { switchImmunity } = await import('/js/world/immunity.js');
  const { playerId } = await import('/js/core/identity.js');
  switchImmunity(playerId(), [...window.__nlc.NET.others.values()][0].uid);
});
await host.page.waitForTimeout(1200);
await watch(friend, at);
await there(friend, `P.p.set(${at[0]}, 61, ${at[1]}); P.v.set(0, 0, 0); window.__said.length = 0;`);
await friend.page.waitForTimeout(2000);
check(
  'whoever is immune sets off nothing',
  !(await seen(friend)).burnAt && (await shown(host)) === 1,
  await seen(friend),
);
await order(host, 'close the domain');
await until(host, '!W.realms.length');
await host.page.waitForTimeout(400);
check('the traps go with the domain', (await shown(host)) === 0, await shown(host));

// ---- the friend's trap ----
await tell(host, 'give sam gloomroot powers level 10');
await until(friend, "P.powers.some((p) => p.key === 'gloomroot')", 15000);
await together();
await there(friend, "NET.queue.push({ k: 'settrap', p: [200.5, 61, 205.5], l: [['burn', 5]] });");
await friend.page.waitForTimeout(800);
check(
  'without a domain there is no trap',
  !/trap is hidden/.test(await said(friend)) && (await shown(friend)) === 0,
  await said(friend),
);
await friend.page.keyboard.press('KeyH');
check(
  'the friend opens a domain',
  (await until(friend, 'W.realms.length === 1', 20000)) && (await until(host, 'P.caught > 0', 20000)),
  await said(friend),
);
await place(host, 185.5, 0);
await until(friend, 'Math.abs(other.p.z - 185.5) < 0.5');
const there2 = await spotOf(friend);
await setTrap(friend, FULL);
check(
  'a friend puts down a trap and sees it',
  (await until(friend, 'window.__said.some((t) => /trap is hidden/.test(t))', 8000)) &&
    (await shown(friend)) === 1,
  await said(friend),
);
check('the host doesn\u2019t see it', (await shown(host)) === 0, await shown(host));
await there(host, "G.mode = 'creative';");
await until(friend, "other.mode === 'creative'");
await friend.page.waitForTimeout(1000);
await there(host, `P.p.set(${there2[0]}, 61, ${there2[1]}); P.v.set(0, 0, 0); window.__said.length = 0;`);
await host.page.waitForTimeout(1500);
check(
  'a headmaster in creative mode sets off nothing',
  !/trap/.test(await said(host)) && (await shown(friend)) === 1,
  await said(host),
);
await watch(host, there2);
await there(host, "G.mode = 'survival';");
check('in survival mode it works on them', await until(host, 'window.__seen.burnAt > 0', 9000), [
  await seen(host),
  await said(host),
]);
check(
  'its maker reads it',
  await until(friend, 'window.__said.some((t) => /Your trap caught/.test(t))', 6000),
  await said(friend),
);

check('no errors in the page', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close()]);
process.exit(results.every(Boolean) ? 0 : 1);
