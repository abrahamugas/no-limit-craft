/*
 * Shadow, Energy and Gloomroot against players: a host and a friend.
 *
 * What: attacks of these powers do ten times as much to a player as to a creature, C traps whoever is in sight, also
 *   high up and in creative mode, and shadow hands go after players, take orders and do 40 times as much to them as golems.
 * How: two pages in real time through tests/fake-room.mjs, like tests/servants-friends.mjs. Players get a lot of
 *   health, so that the damage can be read. Run with `node tests/strong-attacks-friends.mjs`.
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
const there = (game, code) => game.page.evaluate(`(() => { ${IN_GAME} ${code} })()`);
const value = (game, expression) => there(game, `return ${expression};`);
const until = (game, expression, timeout = 15000) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const tell = (game, text) => game.page.evaluate((words) => window.__nlc.runCommand(words), text);
const said = (game) => game.page.evaluate(() => window.__said.slice(-4).join(' | '));
const send = (game, message) => there(game, `NET.queue.push(${JSON.stringify(message)});`);
const pause = (ms) => host.page.waitForTimeout(ms);

await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await friend.page.click('[data-tab="join"]');
await friend.page.fill('#nick', 'Sam');
await friend.page.dispatchEvent('#nick', 'change');
await friend.page.locator('#hosts button').click({ timeout: 60000 });
await until(friend, 'G.on', 60000);
await friend.page.click('#modal button:has-text("Giant camp")');
await until(host, '!!other?.uid');
await tell(host, 'make me headmaster');
await tell(host, 'survival mode');
await tell(host, 'remove all mobs');
await there(friend, "G.mode = 'survival'");
for (const game of [host, friend]) {
  await there(
    game,
    `G.set.nightMobs = false; G.time = 0.2;
    for (let x = 150; x < 260; x++) for (let z = 150; z < 330; z++) for (let y = 60; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;`,
  );
}
const LOTS = 9000;
/** Stand somewhere, looking along z. Whoever flies keeps their height. */
const stand = async (game, x, y, z, { yaw = 0, pitch = -0.03, fly = false } = {}) => {
  await there(
    game,
    `P.p.set(${x}, ${y}, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = ${pitch}; P.hp = ${LOTS};
     P.fx = {}; P.cool = 0; P.canFly = ${fly}; P.fly = ${fly};`,
  );
  await until(game === host ? friend : host, `other.p.distanceTo(new THREE.Vector3(${x}, ${y}, ${z})) < 0.5`);
};
const use = async (game, power, key) => {
  await there(game, `P.active = P.powers.findIndex((p) => p.key === '${power}'); P.fx = {};`);
  // Moves are aimed with the camera, which turns with the player in the next frame.
  await game.page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  await game.page.keyboard.press(key);
};
const lost = (game) => value(game, `${LOTS} - P.hp`);
const near = (a, b) => Math.abs(a - b) <= b * 0.03;

// ---- without the power ----
await stand(host, 200.5, 61, 206.5, { yaw: Math.PI });
await stand(friend, 200.5, 61, 200.5);
await send(friend, { k: 'smite', l: ['host-1'], d: 20, w: 'shadow' });
await send(friend, { k: 'smite', l: ['host-1'], d: 20, w: 'fire' });
await send(friend, { k: 'hands', p: [200, 61, 205] });
await send(friend, { k: 'struck', to: 'host-1', d: 500, c: 'x' });
await pause(1000);
check(
  'without the power its messages do nothing',
  (await value(host, "P.hp === 9000 && !E.mobs.some((m) => m.k === 'shadowhand')")) === true,
);

for (const power of ['shadow', 'energy', 'gloomroot']) {
  await tell(host, `give sam ${power} powers level 10`);
  await until(friend, `P.powers.some((p) => p.key === '${power}' && p.level === 10)`);
}
await until(host, "['shadow', 'energy', 'gloomroot'].every((key) => G.world.claims[key]?.u === other.uid)");

// ---- ten times ----
/** A bear next to the host takes the same move. Returns [what the host lost, what the bear lost]. */
const compare = async (power, key, wait) => {
  await there(
    host,
    `E.mobs = []; const bear = window.__nlc.spawn('bear', 202, 61, 206.5, { hp: ${LOTS} });
     bear.hp = ${LOTS}; bear.order = { do: 'stay' };`,
  );
  const id = await value(host, 'E.mobs[0].id');
  await until(friend, `E.mobs.some((m) => m.id === ${id})`);
  await stand(host, 200.5, 61, 206.5, { yaw: Math.PI });
  await stand(friend, 200.5, 61, 200.5);
  await use(friend, power, key);
  await until(host, `P.hp < ${LOTS} && E.mobs[0].hp < ${LOTS}`, 8000);
  await pause(wait);
  return [await lost(host), await value(host, `${LOTS} - E.mobs[0].hp`)];
};
/** The friend makes an energy ball in front of somebody at this x and hits with it. */
const strike = async (x) => {
  await stand(friend, x, 61, 203.5);
  await use(friend, 'energy', 'KeyZ');
  const seen = await until(host, 'other.ball');
  await friend.page.keyboard.press('KeyQ');
  await pause(800);
  return seen;
};
await there(
  host,
  `E.mobs = []; const bear = window.__nlc.spawn('bear', 203.5, 61, 206.5, { hp: ${LOTS} });
   bear.hp = ${LOTS}; bear.order = { do: 'stay' };`,
);
await until(friend, "E.mobs.length === 1 && E.mobs[0].k === 'bear'");
await stand(host, 200.5, 61, 206.5, { yaw: Math.PI });
check('everybody sees an energy ball in the hand of who has one', await strike(203.5));
const ballBear = await value(host, `${LOTS} - E.mobs[0].hp`);
check('it hurts only what it touches', ballBear > 0 && (await lost(host)) === 0, [
  ballBear,
  await lost(host),
]);
await strike(200.5);
const ballHost = await lost(host);
check('Energy ball does ten times as much to a player', near(ballHost, ballBear * 10), [ballHost, ballBear]);
// Thrown from further away. The bear next to the host is not in its way.
await stand(host, 200.5, 61, 220.5, { yaw: Math.PI });
await stand(friend, 200.5, 61, 200.5);
await use(friend, 'energy', 'KeyZ');
await until(host, 'other.ball');
await friend.page.keyboard.press('KeyR');
check(
  'everybody sees a ball that is thrown',
  await host.page
    .waitForFunction(async () => (await import('/js/entities/flying-balls.js')).flying().length > 0, null, {
      timeout: 5000,
      polling: 20,
    })
    .then(() => true)
    .catch(() => false),
);
await until(host, `P.hp < ${LOTS}`, 5000);
await pause(300);
check('and it does as much as a punch', near(await lost(host), ballHost), [await lost(host), ballHost]);
check('and hurts whoever threw it not at all', (await lost(friend)) === 0);
await stand(host, 200.5, 61, 206.5, { yaw: Math.PI });
await stand(friend, 200.5, 61, 203.5);
await use(friend, 'energy', 'KeyZ');
await until(host, 'other.ball');
await friend.page.keyboard.press('Digit3');
check('and see it go when another slot is picked', await until(host, 'other.ball === false'));
await friend.page.keyboard.press('Digit1');
const bloom = await compare('gloomroot', 'KeyZ', 500);
check('Bloomburst too', near(bloom[0], bloom[1] * 10), bloom);
const eclipse = await compare('shadow', 'KeyH', 300);
check('Total eclipse too', near(eclipse[0], eclipse[1] * 10), eclipse);
await there(friend, 'P.fx = {};');
await pause(10000);
const beam = await compare('energy', 'KeyH', 0);
check('and Overload', beam[0] > 100, beam);
await pause(6000);
await there(host, "G.mode = 'creative'");
await until(friend, "other.mode === 'creative'");
await stand(host, 200.5, 61, 206.5, { yaw: Math.PI });
await strike(200.5);
check('nobody is hurt in creative mode', (await lost(host)) === 0);
await there(host, "G.mode = 'survival'; E.mobs = [];");
await until(friend, "other.mode === 'survival'");

// ---- C ----
/** The friend looks up at the host, who flies at this place, and holds C. */
const trap = async (y, away) => {
  await tell(friend, 'clear my moss');
  await until(host, '!P.moss');
  await stand(friend, 200.5, 61, 200.5);
  await stand(host, 200.5, y, 200.5 + away, { yaw: Math.PI, fly: true });
  await there(friend, `P.pitch = Math.atan2(${y} + 0.85 - 62.6, ${away}); P.powers.length;`);
  await there(friend, "P.active = P.powers.findIndex((p) => p.key === 'gloomroot');");
  await friend.page.keyboard.down('KeyC');
  const held = await until(host, '!!P.moss', 8000);
  await friend.page.keyboard.up('KeyC');
  return held;
};
check('C traps somebody who flies', await trap(72, 12), await said(friend));
await pause(500);
const pinned = await value(host, 'P.p.y');
check('and holds them up there', Math.abs(pinned - 72) < 1, pinned);
check('far above the land too', await trap(96, 30), await said(friend));
const above = await value(host, 'P.p.y');
check('and holds them there as well', Math.abs(above - 96) < 1, above);
check('a hundred blocks away', await trap(75, 100), await said(friend));
await there(host, "G.mode = 'creative'");
await until(friend, "other.mode === 'creative'");
check('and in creative mode', await trap(70, 15), await said(friend));
await pause(11000);
check(
  'where a headmaster doesn\u2019t turn',
  await value(host, "!!P.moss && !P.turned && G.role === 'headmaster'"),
);
await tell(friend, 'clear my moss');
await until(host, '!P.moss');
await there(host, "G.mode = 'survival'");
await until(friend, "other.mode === 'survival'");
await there(
  host,
  `E.mobs = []; const bat = window.__nlc.spawn('bat', 200.5, 74, 240); bat.order = { do: 'stay' }; window.__bat = bat;`,
);
const batId = await value(host, 'window.__bat.id');
await until(friend, `E.mobs.some((m) => m.id === ${batId})`);
await stand(host, 230.5, 61, 170);
await stand(friend, 200.5, 61, 200.5);
await friend.page.keyboard.down('KeyC');
const look = `const m = E.mobs.find((c) => c.id === ${batId}); if (m) { P.yaw = Math.atan2(m.p.x - P.p.x, m.p.z - P.p.z);
  P.pitch = Math.atan2(m.p.y + 0.4 - P.p.y - 1.6, Math.hypot(m.p.x - P.p.x, m.p.z - P.p.z)); }`;
await friend.page.evaluate(`window.__aim = setInterval(() => { ${IN_GAME} ${look} }, 20)`);
check(
  'a creature in the air is trapped as well',
  await until(host, 'window.__bat.trap > 0'),
  await value(host, '[window.__bat.p, window.__bat.gone]'),
);
await friend.page.keyboard.up('KeyC');
await friend.page.evaluate('clearInterval(window.__aim)');
await tell(friend, 'clear my moss');

// ---- shadow hands ----
/** One hit of a hand is 16,000. */
const PLENTY = 1e6;
const HANDS = "E.mobs.filter((m) => m.k === 'shadowhand')";
await there(
  host,
  `E.mobs = []; const bear = window.__nlc.spawn('bear', 200.5, 61, 212); bear.hp = ${LOTS}; bear.order = { do: 'stay' };`,
);
await there(host, "G.mode = 'creative'");
await until(friend, "other.mode === 'creative'");
await stand(host, 225.5, 61, 212);
await stand(friend, 200.5, 61, 200.5, { pitch: -0.12 });
// The move comes up at what is in the crosshair, so the friend has to see the bear first.
await until(friend, "E.mobs.some((m) => m.k === 'bear' && Math.hypot(m.p.x - 200.5, m.p.z - 212) < 2)");
await use(friend, 'shadow', 'KeyZ');
check('Z raises three hands', await until(host, `${HANDS}.length === 3`), await said(friend));
check('the friend sees them', await until(friend, `${HANDS}.length === 3`));
const BEAR = "E.mobs.find((m) => m.k === 'bear')";
await until(host, `${BEAR}.hp < ${LOTS} - 40`);
const bearLost = await value(host, `${LOTS} - ${BEAR}.hp`);
check('they fight the creature they came up around', bearLost > 40, bearLost);
await there(
  host,
  `E.mobs.filter((m) => m.k === 'bear').forEach((m) => (m.gone = true)); E.mobs = ${HANDS};
  const cow = window.__nlc.spawn('cow', 200.5, 61, 232); cow.hp = ${LOTS}; cow.order = { do: 'stay' };
  window.__golem = window.__nlc.spawn('cairnroot', 202, 61, 214, { owner: other.uid });`,
);
check(
  'then they go for the nearest creature by themselves',
  await until(host, `E.mobs.find((m) => m.k === 'cow').hp < ${LOTS}`),
  await value(host, `${HANDS}.map((m) => [m.p, m.jobs.length])`),
);
check(
  'but not for the golems of their owner',
  await value(host, `${HANDS}.every((m) => m.jobs[0]?.enemy !== window.__golem)`),
);
await there(host, 'E.mobs = E.mobs.filter((m) => m !== window.__golem)');
await tell(friend, 'hands, come back');
check(
  'they come when they are called',
  await until(friend, `${HANDS}.every((m) => m.p.distanceTo(P.p) < 7)`),
);
await pause(1500);
check(
  'and then stay, whatever creature is around',
  await value(friend, `${HANDS}.length === 3 && ${HANDS}.every((m) => m.p.distanceTo(P.p) < 9)`),
);
await tell(friend, 'hands, dance');
check('and do what they are told', await until(host, `${HANDS}.some((m) => m.jobs[0]?.do === 'dance')`), [
  await said(friend),
]);
await there(host, `G.mode = 'survival'; P.hp = ${PLENTY}; P.fx = {};`);
check('but go after a player first', await until(host, `P.hp < ${PLENTY}`), await value(host, 'P.p'));
const taken = await value(host, `${PLENTY} - P.hp`);
check('and do 40 times as much to them as a golem', near(taken, 16000), taken);
check('never after their owner', (await lost(friend)) === 0);
await there(host, `const hand = ${HANDS}[0]; window.__hand = hand.id; P.p.copy(hand.p); hand.p.x += 1;`);
await host.page.evaluate(async () => {
  const { hitCreature } = await import('/js/entities/creatures.js');
  const { E } = window.__nlc;
  hitCreature(
    E.mobs.find((m) => m.id === window.__hand),
    25,
    null,
    null,
  );
});
check('anybody can beat a hand', await value(host, `!E.mobs.some((m) => m.id === window.__hand)`));
await tell(friend, 'send my hands away');
check('they can be sent away', await until(host, `!${HANDS}.length`), await said(friend));

// The other way round: the damage goes over the connection.
await tell(host, 'give me shadow powers level 10');
await until(host, "P.powers.some((p) => p.key === 'shadow')");
await stand(host, 200.5, 61, 200.5, { pitch: -0.12 });
await stand(friend, 200.5, 61, 214.5);
await there(friend, `P.hp = ${PLENTY};`);
await use(host, 'shadow', 'KeyZ');
await until(host, `${HANDS}.length === 3`);
check('a friend feels all of it too', await until(friend, `P.hp < ${PLENTY} - 100`), await said(host));
const felt = await value(friend, `${PLENTY} - P.hp`);
check('which is as much', near(felt, 16000), felt);
const firstHands = await value(host, `${HANDS}.map((m) => m.id)`);
await stand(host, 200.5, 61, 200.5, { pitch: -0.12 });
await pause(5500);
await use(host, 'shadow', 'KeyZ');
check(
  'new hands take the place of the old ones',
  await until(
    host,
    `${HANDS}.length === 3 && ${HANDS}.every((m) => !${JSON.stringify(firstHands)}.includes(m.id))`,
  ),
  [firstHands, await value(host, `${HANDS}.map((m) => m.id)`)],
);
check(
  'and sink back after ten minutes',
  await value(host, `${HANDS}.every((m) => m.life > 580 && m.life <= 600)`),
);

for (const [name, game] of Object.entries({ host, friend })) {
  check(`no errors in the page of the ${name}`, !game.errors.length, game.errors);
}
await Promise.all([host, friend].map((game) => game.close()));
const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
