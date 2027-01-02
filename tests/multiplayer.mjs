/*
 * Multiplayer test: a host and a friend in two browser pages.
 *
 * What: checks that a friend can join, sees the host's world and creatures, and that the rank rules
 *   hold between players: members need permission for commands, visitors can only open doors.
 * How: the two pages are connected through tests/fake-room.mjs instead of the real room service.
 *   Unlike the other tests this one runs in real time, because the network code is driven by timers,
 *   so it waits for conditions rather than stepping. Run with
 *     node tests/multiplayer.mjs src src
 * Careful: the published build keeps its state in script globals and names a few things differently;
 *   API below is the only place that knows. Software rendering is slow, so waits are generous.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const hostBuild = process.argv[2] || 'src';
const friendBuild = process.argv[3] || 'src';

const API = {
  _released: `({
    G, P, run: (t) => runCommand(t), vox: () => vox, mobs: () => mobs,
    me: () => NET.me, hosting: () => NET.hosting, friends: () => NET.list().map((o) => o.name),
    queue: (m) => NET.q.push(m),
  })`,
  src: `(() => { const n = window.__nlc; return {
    G: n.G, P: n.P, run: (t) => n.runCommand(t), vox: () => n.W.vox, mobs: () => n.E.mobs,
    me: () => n.NET.me, hosting: () => n.NET.hosting, friends: () => [...n.NET.others.values()].map((o) => o.name),
    queue: (m) => n.NET.queue.push(m),
  }; })()`,
};

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed || !detail ? '' : ' -> ' + detail}`);
}

const bus = createBus();
async function open(build, peerId) {
  const game = await openGame(build, {
    realTime: true,
    width: 480,
    height: 320,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
  await game.page.evaluate(`window.__m = ${API[build]}`);
  return game;
}
const host = await open(hostBuild, 'host-1');
const friend = await open(friendBuild, 'friend-2');

const WAIT = { timeout: 60000, polling: 100 };
/** Wait until `expression` (page-side, with m = the build's API) is true. Returns false on timeout. */
const until = (game, expression) =>
  game.page
    .waitForFunction(`(() => { const m = window.__m; return ${expression}; })()`, null, WAIT)
    .then(() => true)
    .catch(() => false);
/** The same for 5 seconds only, before something is tried again. */
const soon = (game, expression) =>
  game.page
    .waitForFunction(`(() => { const m = window.__m; return ${expression}; })()`, null, { timeout: 5000 })
    .catch(() => false);
const value = (game, expression) =>
  game.page.evaluate(`(() => { const m = window.__m; return ${expression}; })()`);
const say = (game, text) => game.page.evaluate((t) => window.__m.run(t), text);
const said = (game, pattern) => until(game, `window.__said.some((line) => ${pattern}.test(line))`);
const voxHash = (game) =>
  value(
    game,
    `(() => { let h = 2166136261; const v = m.vox(); for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v[i], 16777619); return h >>> 0; })()`,
  );
/** Only creatures that somebody spawned: wild ones may wander in at any time. */
const count = (game, key) => value(game, `m.mobs().filter((c) => c.k === '${key}' && !c.wild).length`);
/** The blocks of a world come after the world itself, in many messages, so the lands may differ for a moment. */
async function sameLand() {
  let lands;
  const end = Date.now() + WAIT.timeout;
  do {
    lands = [await voxHash(host), await voxHash(friend)];
  } while (lands[0] !== lands[1] && Date.now() < end && (await host.page.waitForTimeout(200), true));
  return lands[0] === lands[1];
}
const index = (x, y, z) => x + z * 384 + y * 384 * 384;

// ---- the host opens a world ----
await host.page.click('#quick');
await until(host, 'm.G.on');
await host.page.click('#modal button:has-text("PowerSchool")');
await say(host, 'remove all mobs');
await say(host, 'build a tower');
await host.page.keyboard.press('KeyM');
await host.page.click('#modal button:has-text("Open this world to friends")');
check('host can open the world to friends', await until(host, 'm.hosting()'));
await host.page.keyboard.press('Escape');

// ---- the friend joins ----
await friend.page.click('[data-tab="join"]');
await friend.page.fill('#nick', 'Sam');
await friend.page.dispatchEvent('#nick', 'change');
const joinButton = friend.page.locator('#hosts button');
await joinButton.waitFor(WAIT).catch(() => {});
check(
  'friend sees the open world in the Join tab',
  /Join .* in My world/.test(await joinButton.innerText().catch(() => '')),
);
await joinButton.click();
check(
  'friend enters the world as a member',
  (await until(friend, 'm.G.on')) && (await value(friend, 'm.G.role === "member" && m.G.owner === false')),
);
check(
  'the friend chooses their own start',
  await friend.page.isVisible('#modal button:has-text("Giant camp")'),
);
await friend.page.click('#modal button:has-text("Giant camp")');
check('host is told that the friend joined', await said(host, '/Sam joined as a member/'));
check(
  "friend receives the host's blocks",
  await until(
    friend,
    `m.vox().reduce((t, b) => t + (b ? 1 : 0), 0) === ${await value(host, 'm.vox().reduce((t, b) => t + (b ? 1 : 0), 0)')}`,
  ),
);
check('both worlds are identical', (await voxHash(host)) === (await voxHash(friend)));

// ---- shared edits and creatures ----
await say(host, 'build a red platform');
const hostCells = await value(host, 'm.vox().reduce((t, b) => t + (b ? 1 : 0), 0)');
check(
  'a build by the host reaches the friend',
  (await until(friend, `m.vox().reduce((t, b) => t + (b ? 1 : 0), 0) === ${hostCells}`)) &&
    (await voxHash(host)) === (await voxHash(friend)),
);
await say(host, 'spawn 2 foxes');
check(
  "the host's creatures appear for the friend",
  await until(friend, `m.mobs().filter((c) => c.k === 'fox').length === 2`),
);

// ---- members need permission to use commands ----
await say(friend, 'spawn 3 cows');
check(
  'a member without permission is refused',
  await said(friend, '/until the headmaster or operator allows it/'),
);
await host.page.waitForTimeout(600);
check('and nothing was spawned', (await count(host, 'cow')) === 0);
await say(host, 'let sam use commands');
check(
  'the host can allow a member',
  (await said(host, '/They can use commands now/')) && (await until(friend, 'm.G.allow[m.me()] === true')),
);
await say(friend, 'spawn 3 cows');
check(
  "an allowed member's command runs on the host",
  await until(host, `m.mobs().filter((c) => c.k === 'cow').length === 3`),
);
check('the member gets the answer back', await said(friend, '/3 Moofles appeared/'));

// ---- powers between players ----
const powersOf = `m.P.powers.map((p) => p.key).join(' ')`;
await say(friend, 'give me fire powers');
check('a member cannot give powers', await said(friend, '/Only a headmaster can give or take powers/'));
await say(host, 'make me headmaster');
await say(host, 'give sam ice powers');
check('the headmaster can give a friend a power', await until(friend, `${powersOf} === 'ice'`));
await say(host, "take away sam's powers");
check('and take it away again', await until(friend, `${powersOf} === ''`));

// ---- Gloomroot between players ----
// Nobody can stand still in a real-time test on hilly ground, so the friend sends what the keys would send.
const floor = (game) =>
  value(
    game,
    `(() => { for (let x = 190; x < 215; x++) for (let z = 190; z < 215; z++) for (let y = 60; y < 72; y++)
      m.vox()[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0; return 1; })()`,
  );
await floor(host);
await floor(friend);
await say(host, 'remove all mobs');
await value(host, 'm.P.p.set(212.5, 61, 212.5) && 1');
await value(friend, 'm.P.p.set(200.5, 61, 200.5) && 1');
await until(
  host,
  `[...window.__nlc.NET.others.values()][0].p.distanceTo({ x: 200.5, y: 61, z: 200.5 }) < 1.5`,
);
const mossAt = (x, z) => `window.__nlc.W.moss.get(${index(x, 60, z)})`;
await value(friend, `m.queue({ k: 'grow', i: ${index(200, 60, 205)}, r: 1.5 })`);
await value(friend, `m.queue({ k: 'raise' })`);
// Wait for both answers: a request that is still on its way would count once the power is given.
check(
  'without Gloomroot the host refuses moss and guardians',
  (await until(
    friend,
    'window.__said.filter((line) => /Ask a headmaster of this world/.test(line)).length === 2',
  )) && (await value(host, `!${mossAt(200, 205)} && !m.mobs().some((c) => c.owner)`)),
);
await say(host, 'give sam gloomroot powers');
check('a headmaster can share Gloomroot with a friend', await until(friend, `${powersOf} === 'gloomroot'`));
await value(friend, `m.queue({ k: 'grow', i: ${index(200, 60, 205)}, r: 1.5 })`);
check(
  "the friend's moss grows for both",
  (await until(host, `!!${mossAt(200, 205)}`)) && (await until(friend, `!!${mossAt(200, 205)}`)),
);
check(
  'and belongs to the friend',
  await value(friend, `${mossAt(200, 205)}.o === window.__nlc.store.player`),
);
const breakAs = (game, x, z) =>
  game.page.evaluate(
    async ([bx, bz]) => (await import('/js/player/gloomroot.js')).breakOwnMoss({ x: bx, y: 60, z: bz }),
    [x, z],
  );
await value(host, 'm.P.powers.length = 0');
await breakAs(host, 200, 205);
check('the host cannot break it without the power', await value(host, `!!${mossAt(200, 205)}`));
await breakAs(friend, 200, 205);
check(
  'the friend can',
  (await until(host, `!${mossAt(200, 205)}`)) && (await until(friend, `!${mossAt(200, 205)}`)),
);
await host.page.evaluate(async () => {
  const { growForPlayer, localWho } = await import('/js/player/gloomroot.js');
  growForPlayer(localWho(), { index: 208 + 208 * 384 + 60 * 384 * 384 }, 1.5);
});
await until(friend, `!!${mossAt(208, 208)}`);
await value(friend, `m.queue({ k: 'set', e: [[${index(208, 60, 208)}, 14]] })`);
await value(friend, `m.queue({ k: 'unmoss', all: 1 })`);
await said(friend, '/Your moss is gone/');
check(
  "a friend's block change and 'clear my moss' leave the host's moss alone",
  await value(
    host,
    `!!${mossAt(208, 208)} && /Gloomroot/.test(window.__nlc.BLOCKS[m.vox()[${index(208, 60, 208)}]].n)`,
  ),
);
await value(friend, `m.queue({ k: 'raise' })`);
const guards = `m.mobs().filter((c) => c.k === 'cairnroot')`;
check(
  'the friend raises two guardians of their own',
  (await until(
    friend,
    `${guards}.length === 2 && ${guards}.every((c) => c.owner === window.__nlc.store.player)`,
  )) && (await until(host, `${guards}.length === 2`)),
);
await value(friend, `m.queue({ k: 'task', i: ${guards}[0].id, t: 'dance', b: 1 })`);
check('and gives them a task', await until(friend, `${guards}.some((c) => c.flags & 8)`));
await value(friend, `m.queue({ k: 'raise' })`);
check('raising again adds two', await until(friend, `${guards}.length === 4`));
await value(host, `${guards}.forEach((c) => c.p.set(192, 61, 192)) || 1`);
await say(friend, 'golems come back');
check(
  'a friend without command permission can call them back',
  (await said(friend, '/Your 4 Cairnroots are back/')) &&
    (await until(host, `${guards}.every((c) => Math.hypot(c.p.x - 200.5, c.p.z - 200.5) < 9)`)),
);
const hitAs = (effect) =>
  value(friend, `m.queue({ k: 'hit', i: window.__hostGolem, d: 1, f: '${effect}', v: 0 }) || 1`);
const hostGolem = await host.page.evaluate(async () => {
  const { spawnCreature } = await import('/js/entities/creatures.js');
  const golem = spawnCreature('cairnroot', 208, 61, 208, { owner: window.__nlc.store.player });
  golem.jobs = [{ do: 'stay' }];
  return golem.id;
});
await value(friend, `(window.__hostGolem = ${hostGolem})`);
const golemHp = `(m.mobs().find((c) => c.id === ${hostGolem})?.hp ?? 0)`;
await hitAs('launch');
await hitAs('spark');
check(
  "a friend's Sparkstone pickaxe hurts the host's golem, other weapons don't",
  (await until(host, `${golemHp} < 100`)) && (await value(host, `${golemHp} > 90`)),
  await value(host, golemHp),
);
for (let i = 0; i < 4; i++) await hitAs('spark');
check('five hits break it for everybody', await until(host, `${golemHp} === 0`));
await host.page.evaluate(
  async (cells) =>
    (await import('/js/world/moss.js')).placeMoss([...window.__nlc.NET.others.values()][0].uid, cells),
  [...Array(25)].map((_, i) => 195 + (i % 5) + (195 + Math.floor(i / 5)) * 384 + 60 * 384 * 384),
);
check(
  "a golem climbs out of a friend's moss, and the friend hears it",
  (await until(friend, `${guards}.length === 5`, 15000)) &&
    (await said(friend, '/climbed out of your moss/')),
);
// Hits on players: nothing without a burst, then stronger, and Sparkstone always.
await say(host, 'survival mode');
await value(host, '(m.P.hp = 20) && (m.P.fx.safe = 0, 1)');
const hostId = await value(friend, `[...window.__nlc.NET.others.values()][0].id`);
await until(friend, `[...window.__nlc.NET.others.values()][0].mode === 'survival'`);
await value(host, 'm.P.p.set(203.5, 61, 200.5) && 1');
await until(friend, `[...window.__nlc.NET.others.values()][0].p.x < 205`);
const strike = (effect) =>
  value(friend, `m.queue({ k: 'strike', p: '${hostId}', d: 2, f: '${effect}' }) || 1`);
await strike('');
await host.page.waitForTimeout(500);
check(
  'a hit on a player does nothing by itself',
  await value(host, 'm.P.hp === 20'),
  await value(host, 'm.P.hp'),
);
await value(
  host,
  `${guards}.filter((c) => c.owner !== window.__nlc.store.player).forEach((c) => c.p.set(204, 61, 201)) || 1`,
);
// Each golem does more than an ordinary player's full health.
await value(host, '(m.P.hp = 5000) && (m.P.fx.safe = 0, 1)');
await say(friend, 'golems, burst');
check(
  'bursting golems hurt the other player and are gone',
  (await until(host, 'm.P.hp <= 4970')) &&
    (await until(friend, `!${guards}.some((c) => c.owner === window.__nlc.store.player)`)),
  await value(host, 'm.P.hp'),
);
check('the friend hears about the stronger hits', await said(friend, '/extra damage/'));
check('and has them', await until(friend, 'window.__nlc.P.fx.thorns > 0'));
await value(host, '(m.P.hp = 20) && (m.P.fx.safe = 0, 1)');
await strike('');
check('after the burst a hit hurts', await until(host, 'm.P.hp < 20'));
await host.page.waitForTimeout(700);
await value(host, '(m.P.fx.safe = 0, 1)');
await strike('rawspark');
check('Sparkstone knocks a player out in one hit', await said(host, '/You were bonked by Sam/'));
await say(host, 'creative mode');
await until(friend, `[...window.__nlc.NET.others.values()][0].mode === 'creative'`);
await value(host, '(m.P.hp = 20) && (m.P.fx.safe = 0, 1)');
await strike('spark');
await host.page.waitForTimeout(500);
check('but nobody is hurt in creative mode', await value(host, 'm.P.hp === 20'));
await value(host, 'm.P.p.set(212.5, 61, 212.5) && 1');
await say(friend, 'stop growing golems');
check('a friend can stop that', await said(friend, '/No more golems will climb/'));
await say(host, "take away sam's gloomroot powers");
check(
  'taking the power away sends the guardians off',
  (await until(friend, `${powersOf} === ''`)) && (await until(friend, `${guards}.length === 0`)),
);
await say(host, 'clear my moss');

// ---- a crafting table made by a friend ----
await friend.page.evaluate(async () => {
  const { setBlocks } = await import('/js/world/edits.js');
  const { voxelIndex } = await import('/js/world/voxels.js');
  const { makeTable } = await import('/js/player/crafting.js');
  const { LOG } = await import('/js/data/blocks.js');
  setBlocks([[voxelIndex(206, 66, 206), LOG]]);
  makeTable({ x: 206, y: 66, z: 206, b: LOG }, 'b:' + LOG);
});
check(
  'a crafting table a friend makes stands there for everybody',
  await until(host, `window.__nlc.BLOCKS[m.vox()[${index(206, 66, 206)}]]?.act === 'craft'`),
);

// ---- Mimic between players ----
const seen = () => `[...window.__nlc.NET.others.values()][0]`;
await say(friend, 'turn me into a fox');
check('without Mimic a friend cannot change shape', await said(friend, '/You need the Mimic power/'));
await say(host, 'give sam mimic powers');
check('a headmaster can share Mimic with a friend', await until(friend, `${powersOf} === 'mimic'`));
await say(friend, 'turn me into a fox');
check(
  'the host sees the friend as a fox',
  (await until(host, `${seen()}.look === 'm:fox' && !!${seen()}.body`)) &&
    (await until(host, `${seen()}.name === 'Sam'`)),
);
await say(host, 'give me fire powers');
await say(host, 'give me gloomroot powers');
await until(friend, `${seen()}.powers.some((p) => p.key === 'fire')`);
const hostName = await value(friend, `${seen()}.name`);
await friend.page.evaluate((name) => window.__m.run('turn me into ' + name), hostName);
check(
  'the friend can pretend to be the host',
  await until(host, `${seen()}.look === ${JSON.stringify('p::' + hostName)}`),
  await value(friend, 'window.__said.slice(-2).join(" | ")'),
);
check(
  'with the powers of the host, but not Gloomroot',
  await value(friend, `${powersOf} === 'mimic fire'`),
  await value(friend, powersOf),
);
check('and never the rank', await value(friend, `m.G.role === 'member'`));
check('the host still knows who it is', await value(host, `${seen()}.name === 'Sam'`));
// Nobody walks through somebody who changed shape. Both stand on the floor, the friend 3 blocks ahead.
const place = (player, z, yaw) =>
  value(
    player,
    `(window.__nlc.G.g = 1, m.P.fly = false, m.P.fx = {}, m.P.p.set(200.5, 61, ${z}), m.P.v.set(0, 0, 0), m.P.yaw = ${yaw}, m.P.pitch = -0.1, 1)`,
  );
const walkInto = async (walker) => {
  await floor(host);
  await floor(friend);
  await place(host, 200.5, 0);
  await place(friend, 203.5, Math.PI);
  await host.page.waitForTimeout(600);
  await walker.page.keyboard.down('KeyW');
  await walker.page.waitForTimeout(1800);
  await walker.page.keyboard.up('KeyW');
  return value(
    walker,
    `Math.abs(m.P.p.z - ${seen()}.p.z) * Math.sign((m.P.p.z - ${seen()}.p.z) * ${walker === host ? -1 : 1})`,
  );
};
let gap = await walkInto(host);
check('a player bumps into a friend who changed shape', gap > 0.5 && gap < 1.5, gap);
gap = await walkInto(friend);
check('and the friend bumps into them', gap > 0.5 && gap < 1.5, gap);
await say(friend, 'change back');
check(
  'changing back is seen too, and gives the powers back',
  (await until(host, `${seen()}.look === '' && !${seen()}.body`)) &&
    (await value(friend, `${powersOf} === 'mimic'`)),
);
await say(host, 'give me mimic powers');
await value(
  host,
  `(window.__nlc.G.g = 1, m.P.p.set(${seen()}.p.x, ${seen()}.p.y, ${seen()}.p.z - 5), m.P.v.set(0, 0, 0), (m.P.yaw = 0), (m.P.pitch = -0.1), 1)`,
);
// The friend may still be moving in the host's game. Standing in front of them again is what a player would do.
for (let i = 0; i < 4 && !(await value(host, `m.P.form?.key === 'p::Sam'`)); i++) {
  await value(
    host,
    `(m.P.p.set(${seen()}.p.x, ${seen()}.p.y, ${seen()}.p.z - 5), m.P.v.set(0, 0, 0), (m.P.yaw = 0), (m.P.pitch = -0.1), (m.P.fx = {}), 1)`,
  );
  await host.page.waitForTimeout(400);
  await host.page.keyboard.press('KeyZ');
  await soon(host, `m.P.form?.key === 'p::Sam'`);
}
check(
  'looking at a friend and pressing Z copies them',
  await until(host, `m.P.form?.key === 'p::Sam'`),
  await value(host, 'window.__said.slice(-2).join(" | ")'),
);
await say(host, 'change back');
await say(host, "take away sam's mimic powers");
await until(friend, `${powersOf} === ''`);

// ---- Snowcrown between players ----
const realms = 'window.__nlc.W.realms';
const press = (game, code) =>
  value(game, `(m.P.fx['move1:snowcrown'] = m.P.fx['move2:snowcrown'] = 0, 1)`).then(() =>
    game.page.keyboard.press(code),
  );
await say(host, 'remove all mobs');
await say(host, 'survival mode');
await value(friend, `m.queue({ k: 'realm' })`);
await friend.page.waitForTimeout(500);
check('without Snowcrown the host opens no realm', await value(host, `${realms}.length === 0`));
await say(host, 'give sam snowcrown powers');
check(
  'everybody sees who wears the crown',
  await until(host, `${seen()}.crown > 0 && !!${seen()}.g.userData.crown`),
);
await value(host, '(m.P.p.set(206.5, 61, 200.5), m.P.v.set(0, 0, 0), 1)');
await value(friend, '(m.P.p.set(200.5, 61, 200.5), m.P.v.set(0, 0, 0), 1)');
await until(host, `Math.abs(${seen()}.p.x - 200.5) < 0.5 && Math.abs(${seen()}.p.z - 200.5) < 0.5`);
await value(
  host,
  `(window.__nlc.spawn('cow', 200.5, 61, 211.5), window.__nlc.spawn('zombie', 195.5, 61, 200.5), 1)`,
);
const beforeRealm = await voxHash(host);
await until(friend, 'm.mobs().length === 2');
await press(friend, 'KeyC');
check(
  "the friend's realm stands in both games",
  (await until(friend, `${realms}.length === 1 && ${realms}[0].uid === window.__nlc.store.player`)) &&
    (await until(host, `${realms}.length === 1 && ${realms}[0].queue.length === 0`)),
);
check(
  'with the same castle',
  await until(
    friend,
    `m.vox().indexOf(m.vox().find((b) => /Realm heart/.test(window.__nlc.BLOCKS[b]?.n))) >= 0`,
  ),
);
check(
  'the host is caught in it and loses health',
  await until(host, 'm.P.caught > 0 && m.P.hp < 19.5'),
  await value(host, 'm.P.hp'),
);
check('the friend is not', await value(friend, 'm.P.caught === 0'));
const orderIce = (text) =>
  friend.page.evaluate(async (words) => {
    window.__m.P.fx.ice = 0;
    await (await import('/js/commands/ice-orders.js')).runIceOrder(words);
  }, text);
await orderIce('grab the zombie');
check(
  "the friend's ice grabs a creature",
  await until(host, `m.mobs().find((c) => c.k === 'zombie')?.st.freeze > 0`),
);
await friend.page.waitForTimeout(900);
await orderIce(`throw ${hostName}`);
check(
  'and throws the host',
  await said(host, '/ice threw you/'),
  await value(friend, 'window.__said.slice(-2).join(" | ")'),
);
await friend.page.waitForTimeout(1100);
await orderIce(`freeze ${hostName}`);
check(
  'and freezes the host from the inside',
  await until(host, 'm.P.fx.core > 0'),
  await value(friend, 'window.__said.slice(-2).join(" | ")'),
);
check(
  'the friend sees that and gets the boost',
  (await until(friend, `${seen()}.frost > 0 && !!${seen()}.g.userData.ice`)) &&
    (await value(friend, 'm.P.rush.length === 1')),
);
// The freeze and the realm drain the host together, so either can be the last bit.
check('until the host is knocked out', await said(host, '/bonked by (Sam|a Frost Realm)/'));
check('and is out of the realm', await until(host, 'm.P.caught === 0 && !(m.P.fx.core > 0)'));
await value(friend, `m.queue({ k: 'core', i: 'x', l: [1e99, null], p: 'nobody' })`);
await value(friend, `m.queue({ k: 'ice', a: 'constructor', l: m.mobs().map((c) => c.id) })`);
await value(friend, `m.queue({ k: 'crownfall', p: [1, 'x'], s: 1e9 })`);
await orderIce('close the realm');
check(
  'closing it puts everything back',
  (await until(host, `${realms}.length === 0`)) && (await until(friend, `${realms}.length === 0`)),
);
await host.page.waitForTimeout(9000);
check('in both games', (await voxHash(host)) === beforeRealm && (await voxHash(friend)) === beforeRealm, [
  beforeRealm,
  await voxHash(host),
  await voxHash(friend),
]);
await say(host, "take away sam's snowcrown powers");
check(
  'the crown goes with the power',
  await until(host, `!(${seen()}.crown > 0) && !${seen()}.g.userData.crown`),
);

// ---- Thornbloom between players ----
// The zombie from before is angry, and what it does to the host is not what the plants do.
await host.page.evaluate(async () => {
  const { removeCreatures } = await import('/js/entities/creatures.js');
  removeCreatures(window.__nlc.E.mobs.filter(({ k }) => k === 'zombie'));
});
await say(host, 'give sam thornbloom powers');
await until(friend, `m.P.powers.some((p) => p.key === 'plant')`);
const plantSay = 'window.__said.slice(-3).join(" | ")';
await value(
  host,
  '(m.P.p.set(200.5, 61, 206.5), m.P.v.set(0, 0, 0), (m.P.hp = 20), (m.P.fx.core = 0), (m.P.freed = 0), 1)',
);
await value(
  friend,
  '(m.P.p.set(200.5, 61, 200.5), m.P.v.set(0, 0, 0), (m.P.yaw = 0), (m.P.pitch = -0.1), 1)',
);
await until(host, `Math.abs(${seen()}.p.z - 200.5) < 0.5 && ${seen()}.plants > 0`);
await until(friend, `Math.abs(${seen()}.p.z - 206.5) < 0.5 && Math.abs(${seen()}.p.x - 200.5) < 0.5`);
// It can miss while the two games don't agree yet where everybody stands.
for (let i = 0; i < 4 && !(await value(host, 'm.P.fx.core > 0')); i++) {
  await value(host, '(m.P.fx.safe = 0, 1)');
  await value(friend, '(m.P.fx["move0:plant"] = 0, 1)');
  await friend.page.keyboard.press('KeyZ');
  await soon(host, 'm.P.fx.core > 0');
}
check(
  "a friend's poison ivy hurts the host",
  await until(host, 'm.P.fx.core > 0 && m.P.coreIvy && m.P.hp < 19'),
  [await value(host, plantSay), await value(friend, plantSay)],
);
check('everybody sees the ivy', await until(friend, `${seen()}.ivy && !!${seen()}.g.userData.vines`));
await value(friend, '(m.P.fx["move2:plant"] = 0, 1)');
await friend.page.keyboard.press('KeyC');
check(
  "the friend's medicine ends it and heals",
  await until(host, '!(m.P.fx.core > 0) && m.P.fx.herbs > 0'),
  await value(host, plantSay),
);
await value(friend, `m.queue({ k: 'realm', v: 1 })`);
await friend.page.waitForTimeout(900);
check('below level 10 the host opens no domain', await value(host, `${realms}.length === 0`));
await say(host, "make sam's thornbloom level 10");
await value(
  friend,
  `(m.P.powers.forEach((p) => (p.level = 10)), (m.P.fx['move3:plant'] = 0), (m.P.fx['rest:garden'] = 0), 1)`,
);
await until(host, `${seen()}.plants === 10`);
await friend.page.waitForTimeout(1600);
await friend.page.keyboard.press('KeyH');
check(
  "the friend's garden stands in both games",
  (await until(friend, `${realms}[0]?.kind === 'garden'`)) &&
    (await until(host, `${realms}[0]?.kind === 'garden' && ${realms}[0].queue.length < 2`)),
  await value(friend, plantSay),
);
await value(host, '(m.P.hp = 20, 1)');
await host.page.waitForTimeout(4000);
check('somebody just healed is not bitten', await value(host, 'm.P.caught > 0 && m.P.hp === 20'));
await host.page.evaluate(async () => {
  const { markAlly } = await import('/js/entities/garden-plants.js');
  const { NET } = await import('/js/core/state.js');
  const { playerId } = await import('/js/core/identity.js');
  // As if the two minutes were over.
  markAlly([...NET.others.values()][0].uid, playerId(), -1);
});
check('anybody else is', await until(host, 'm.P.hp < 19'), await value(host, plantSay));
await value(friend, `m.queue({ k: 'herbs', l: 'nobody' })`);
await value(friend, `m.queue({ k: 'realm', v: 1 })`);
check('and the garden can be closed', await until(host, `${realms}.length === 0`));
await say(host, "take away sam's thornbloom powers");
await say(host, 'creative mode');

// ---- power moves between players ----
await floor(host);
await floor(friend);
await say(host, 'remove all mobs');
await say(host, 'give sam ice powers level 10');
await until(friend, `${powersOf} === 'ice'`);
await until(friend, '!m.mobs().length');
const bears = `m.mobs().filter((c) => c.k === 'bear')`;
await value(
  host,
  `[[200.5, 205], [202, 206], [199, 206]].map(([x, z]) => {
    const c = window.__nlc.spawn('bear', x, 61, z, { hp: 400 }); c.order = { do: 'stay' }; return 1; })`,
);
await until(friend, `${bears}.length === 3`);
/** Put the friend back on the floor and press a move key. */
const cast = async (key) => {
  await value(
    friend,
    `(window.__nlc.G.g = 1, m.P.fx = {}, m.P.p.set(200.5, 61, 200.5), m.P.v.set(0, 0, 0), m.P.yaw = 0, m.P.pitch = -0.16, 1)`,
  );
  await friend.page.waitForTimeout(300);
  await friend.page.keyboard.press(key);
};
const lookShown = until(
  host,
  `window.__nlc.scene.children.some((c) => c.isInstancedMesh && c.material.toneMapped === false && c.visible)`,
);
await cast('KeyZ');
check("a friend's move reaches the host's creatures", await until(host, `${bears}.some((c) => c.hp < 400)`));
check('and the host sees it', await lookShown);
const iceBlocks = `(() => { let n = 0; for (let x = 190; x < 215; x++) for (let z = 190; z < 215; z++) for (let y = 61; y < 72; y++)
  if (m.vox()[x + z * 384 + y * 384 * 384]) n++; return n; })()`;
await cast('KeyX');
check(
  "a friend's ice cage stands in both worlds",
  (await until(host, `${iceBlocks} > 3`)) && (await until(friend, `${iceBlocks} > 3`)),
);
check(
  'and is gone from both when the time is up',
  (await until(host, `${iceBlocks} === 0`)) && (await until(friend, `${iceBlocks} === 0`)),
);
await cast('KeyH');
check(
  'the huge move works for a friend',
  await until(friend, 'm.P.fx["move3:ice"] > 1'),
  await value(friend, 'window.__said.slice(-2).join(" | ")'),
);
await say(host, 'give sam dragon powers');
check(
  'a headmaster can give a friend a power made from a word',
  await until(friend, `m.P.powers.some((p) => p.key === 'own' && p.n === 'Dragon' && p.m.length === 4)`),
);
await say(host, "take away sam's powers");
await until(friend, `${powersOf} === ''`);
await say(host, 'remove all mobs');

// ---- everybody travels together ----
await say(host, 'travel to frosthold');
check(
  'the friend travels along to the same place',
  (await until(friend, `window.__nlc.W.dimension === 'frosthold'`)) && (await sameLand()),
);
await say(host, 'go home');
check(
  'and comes home too',
  (await until(friend, `window.__nlc.W.dimension === 'home'`)) && (await sameLand()),
);

// ---- visitors can only open doors ----
await say(host, 'make sam visitor');
check(
  'the host can make the friend a visitor',
  (await until(friend, 'm.G.role === "visitor"')) && (await said(friend, '/Your rank is now visitor/')),
);
await say(friend, 'spawn 3 cows');
check('a visitor cannot use commands', await said(friend, '/Visitors can only open doors/'));
const doorIndex = await value(host, 'm.vox().indexOf(32)');
const freeIndex = index(40, 40, 40);
await value(friend, `m.queue({ k: 'set', e: [[${freeIndex}, 14]] })`);
await value(friend, `m.queue({ k: 'cmd', t: 'spawn 5 pigs' })`);
await value(friend, `m.queue({ k: 'door', e: [[${freeIndex}, 33]] })`);
await value(friend, `m.queue({ k: 'door', e: [[${doorIndex}, 14]] })`);
await value(friend, `m.queue({ k: 'door', e: [[${doorIndex}, 33]] })`);
check('a visitor can open a door', doorIndex > 0 && (await until(host, `m.vox()[${doorIndex}] === 33`)));
check(
  'a visitor cannot place blocks, even by sending the message directly',
  (await value(host, `m.vox()[${freeIndex}]`)) === 0,
);
check(
  'a visitor cannot run commands by sending the message directly',
  await value(host, `!m.mobs().some((c) => c.k === 'pig' && !c.wild)`),
);

// ---- promotion, and leaving ----
await say(host, 'make sam operator');
check(
  'an operator friend can use commands',
  (await until(friend, 'm.G.role === "operator"')) &&
    (await say(friend, 'spawn 2 pigs'),
    await until(host, `m.mobs().filter((c) => c.k === 'pig' && !c.wild).length === 2`)),
);
// ---- the land around the middle, and a Gloom Domain ----
if (hostBuild === 'src' && friendBuild === 'src') {
  const farBlock = `(async () => { const v = await import('/js/world/voxels.js'); return v.getBlock(1200, 70, -900); })()`;
  await host.page.evaluate(async () => {
    const { setBlocks } = await import('/js/world/edits.js');
    const { voxelIndex } = await import('/js/world/voxels.js');
    setBlocks([[voxelIndex(1200, 70, -900), 14]]);
  });
  check(
    'a friend sees what is built far out',
    await friend.page
      .waitForFunction(`${farBlock}.then((block) => block === 14)`, null, WAIT)
      .then(() => true)
      .catch(() => false),
  );
  const landOf = (game) =>
    game.page.evaluate(async () => {
      const { groundY } = await import('/js/world/voxels.js');
      return [600, 700, 800, 900].map((x) => groundY(x, -1000 + x));
    });
  check('both have the same land there', String(await landOf(host)) === String(await landOf(friend)));
  await say(host, 'give me gloomroot powers level 10');
  await host.page.keyboard.press('KeyH');
  check('a friend is caught in the host\u2019s domain', await until(friend, 'm.P.caught > 0'));
  await friend.page.evaluate(() => window.__nlc.P.p.set(1500, 70, 1500));
  check(
    'and can\u2019t teleport out of it',
    await until(friend, 'm.P.p.x < 1000 && m.P.caught > 0'),
    await value(friend, 'String(m.P.p.toArray())'),
  );
  // Golems leave players in creative mode alone, so there it would depend on a wild creature coming by.
  // The friend was put back right at the wall, where there can be too little ground to climb out of.
  const beside = await value(host, 'm.P.p.toArray()');
  await friend.page.evaluate(([x, y, z]) => {
    window.__nlc.P.p.set(x + 3, y, z);
    window.__nlc.G.mode = 'survival';
  }, beside);
  check(
    'golems rise next to them',
    await until(host, `m.mobs().some((c) => c.domain)`),
    await value(friend, 'JSON.stringify([m.P.p.toArray(), m.P.hp, m.P.caught])'),
  );
  await friend.page.evaluate(() => {
    window.__nlc.G.mode = 'creative';
  });
  await host.page.keyboard.press('KeyH');
  check('until the host closes it', await until(friend, 'm.P.caught === 0'));
}

await friend.page.keyboard.press('KeyM');
await friend.page.click('#modal button:has-text("Leave")');
check('the friend can leave', (await until(friend, '!m.G.on')) && (await said(host, '/Sam left/')));

for (const [name, game] of [
  ['host', host],
  ['friend', friend],
]) {
  check(`no page errors (${name})`, game.errors.length === 0, game.errors.join('; '));
  await game.close();
}
const failed = results.filter((result) => !result.passed);
console.log(
  `\nhost ${hostBuild}, friend ${friendBuild}: ${results.length - failed.length} of ${results.length} checks passed`,
);
process.exit(failed.length ? 1 : 0);
