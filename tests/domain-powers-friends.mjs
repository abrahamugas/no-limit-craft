/*
 * What you can do while you are made of your domain, between two players.
 *
 * What: a friend looks like a block without a name, nobody sees them or their trail in the ground, and whoever hits somebody
 *   made of ice freezes, in both directions.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/domain-body-friends.mjs. Run with
 *   `node tests/domain-powers-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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
const IN_GAME =
  'const { G, P, W, E, S, NET, BLOCKS } = window.__nlc; const other = [...NET.others.values()][0];';
const until = (game, expression, timeout = 20000) =>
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
for (const order of [
  'make me headmaster',
  'survival mode',
  'no mobs at night',
  'remove all mobs',
  'make sam headmaster',
  'give sam gloomroot powers level 10',
  'give me snowcrown powers level 10',
]) {
  await tell(host, order);
}
await until(friend, "P.powers.some((p) => p.key === 'gloomroot')");
// The host stands in the friend's Gloom Domain for longer than it takes to turn, which is not what this is about.
await there(host, 'setInterval(() => (P.rot = 0), 100);');

/** A clean stone floor, but the heart of a domain stays, because it ends without it. */
const place = (game, z) =>
  there(
    game,
    `const heart = W.realms[0]?.heart;
    for (let x = 180; x < 221; x++) for (let z = 170; z < 230; z++) for (let y = 60; y < 85; y++) {
      const i = x + z * 384 + y * 384 * 384;
      if (i !== heart && !(y > 60 && /heart/i.test(BLOCKS[W.vox[i]]?.n || ''))) W.vox[i] = y === 60 ? 3 : 0;
    }
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;
    G.mode = 'survival';`,
  );
const hitThere = (game) =>
  game.page.evaluate(async () => {
    window.__nlc.P.cool = 0;
    (await import('/js/player/tools.js')).hit();
  });

await place(host, 180.5);
await place(friend, 200.5);
await friend.page.keyboard.press('KeyH');
await until(friend, "W.realms[0]?.kind === 'gloom'");
await until(host, 'W.realms[0]?.queue.length === 0');
await place(host, 180.5);
await place(friend, 200.5);
await friend.page.keyboard.press('KeyQ');
check('the friend turns', await until(friend, "P.domainBody === 'gloom'"), await said(friend));
await until(host, "other.domain === 'gloom'");
const tagged = 'other.g.children.some((part) => part.isSprite && part.visible)';
check('and has a name', await until(host, tagged));
check('they look like a block to the host', await until(host, '/^b:/.test(other.look) && !other.domain'));
check('without a name', await until(host, `!(${tagged})`, 3000));

await friend.page.keyboard.down('ShiftLeft');
check('the friend sinks', await until(friend, '!!P.sunk'));
await friend.page.waitForTimeout(150);
await friend.page.keyboard.up('ShiftLeft');
check(
  'the host can\u2019t see them',
  await until(host, "other.mode === 'spectator' && !other.g.visible"),
  await there(host, 'return [other.mode, other.g.visible];'),
);
const before = await there(friend, 'return P.p.toArray();');
await friend.page.keyboard.down('KeyD');
await until(friend, `Math.hypot(P.p.x - ${before[0]}, P.p.z - ${before[2]}) > 6`);
await friend.page.keyboard.up('KeyD');
const mounds = (game) =>
  game.page.evaluate(async () => {
    const { scene } = await import('/js/core/renderer.js');
    const { pieceMaterial } = await import('/js/entities/domain-body.js');
    return scene.children.filter((mesh) => mesh.visible && mesh.material === pieceMaterial('gloom')).length;
  });
const trail = [await mounds(friend), await mounds(host)];
check('only they see their trail', trail[0] > 3 && trail[1] === 0, trail);
await friend.page.keyboard.down('ShiftLeft');
check('they come out', await until(friend, '!P.sunk'));
await friend.page.keyboard.up('ShiftLeft');
check(
  'and the host sees them there',
  await until(host, `other.g.visible && Math.hypot(other.p.x - ${before[0]}, other.p.z - ${before[2]}) > 5`),
);

// ---- the friend tunnels through a hill, and it is still solid for the host ----
const hill = `for (let x = 194; x < 208; x++) for (let y = 61; y < 70; y++) for (let z = 190; z < 200; z++)
  W.vox[x + z * 384 + y * 384 * 384] = 3;`;
await place(host, 170.5);
await place(friend, 187.5);
await Promise.all([there(host, hill), there(friend, hill)]);
await until(host, 'Math.abs(other.p.z - 187.5) < 0.3');
await friend.page.keyboard.down('KeyC');
await friend.page.keyboard.down('KeyW');
check(
  'a friend tunnels through a hill',
  await until(friend, 'P.p.z > 200.5', 25000),
  await there(friend, 'return P.p.toArray();'),
);
await friend.page.keyboard.up('KeyW');
await friend.page.keyboard.up('KeyC');
check(
  'the host sees Gloomroot all the way through',
  await until(
    host,
    '[191, 193, 195, 197, 199].every((z) => /Gloomroot/.test(BLOCKS[W.vox[200 + z * 384 + 62 * 384 * 384]]?.n))',
    5000,
  ),
);
const solid = await host.page.evaluate(async () => {
  const { collides } = await import('/js/entities/physics.js');
  const { P } = window.__nlc;
  return collides(new THREE.Vector3(200.5, 61, 195.5), 0.3, 1.7, P.passes);
});
check('and it is still solid for them', solid);

await friend.page.keyboard.press('KeyH');
await Promise.all([host, friend].map((game) => until(game, '!W.realms.length')));

// ---- ice, the host's and then the friend's ----
await tell(host, 'give sam snowcrown powers level 10');
await until(friend, "P.powers.some((p) => p.key === 'snowcrown')");
for (const [name, icy, puncher] of [
  ['host', host, friend],
  ['friend', friend, host],
]) {
  await place(icy, 200.5);
  await place(puncher, 170.5);
  await there(icy, "P.active = P.powers.findIndex((p) => p.key === 'snowcrown');");
  await icy.page.keyboard.press('KeyC');
  await until(icy, "W.realms[0]?.kind === 'frost'");
  await until(host, 'W.realms[0]?.queue.length === 0');
  await place(icy, 200.5);
  await place(puncher, 198.7);
  await icy.page.keyboard.press('KeyQ');
  await until(icy, "P.domainBody === 'frost'");
  await until(puncher, "other.domain === 'frost' && Math.abs(other.p.z - 200.5) < 0.5");
  // On ice they may have been pushed a little, so aim again for every punch.
  let froze = false;
  for (let i = 0; i < 8 && !froze; i++) {
    await there(puncher, 'P.p.copy(other.p); P.p.z -= 1.8; P.v.set(0, 0, 0); P.yaw = 0; P.pitch = 0;');
    await puncher.page.waitForTimeout(100);
    await hitThere(puncher);
    froze = await until(puncher, 'P.fx.freeze > 0', 700);
  }
  check(`whoever hits the ${name} made of ice freezes`, froze, [
    await said(puncher),
    await there(icy, 'return P.hp;'),
  ]);
  check('for about a second', await until(puncher, '!(P.fx.freeze > 0)', 5000));
  check('and the ice does not', await there(icy, 'return !(P.fx.freeze > 0);'));
  await icy.page.keyboard.press('KeyC');
  await until(puncher, '!W.realms.length');
  await until(icy, "!W.realms.length && P.domainBody === ''");
}
check('no errors in the pages', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close()]);
process.exit(failed ? 1 : 0);
