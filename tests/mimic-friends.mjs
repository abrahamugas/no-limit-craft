/*
 * Mimic between players: copies of yourself, and suits that are alive.
 *
 * What: blocks, weapons and suits that somebody leaves of themselves with M, who gets them, and what a living suit
 *   and its wearer can do to each other.
 * How: a host and a friend, two browser pages in real time, connected through tests/fake-room.mjs. Both stand on a
 *   stone floor high above the land. Run with `node tests/mimic-friends.mjs`. Prints one line per check and exits
 *   with code 1 if any failed.
 * Careful: checks build on each other. Mimic itself is in tests/mimic.mjs.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}
const bus = createBus();
const open = (peerId) =>
  openGame('src', {
    realTime: true,
    width: 480,
    height: 320,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const [host, sam] = await Promise.all(['host-1', 'sam-2'].map(open));
const NAMES = `const { G, P, W, E, S, NET, BLOCKS } = window.__nlc; const other = [...NET.others.values()][0];
  const at = (x, y, z) => W.vox[x + z * 384 + y * 147456]; const gold = BLOCKS.findIndex((b) => b?.n === 'Gold');
  const lying = window.__lying;`;
const run = (game, code) => game.page.evaluate(`(() => { ${NAMES} ${code} })()`);
const value = (game, expression) => run(game, `return ${expression};`);
const until = (game, expression, timeout = 10000) =>
  game.page
    .waitForFunction(`(() => { ${NAMES} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const say = (game, text) => game.page.evaluate((t) => window.__nlc.runCommand(t), text);
const said = (game, pattern) => until(game, `window.__said.some((line) => ${pattern}.test(line))`);
const last = (game) => value(game, 'window.__said.slice(-3)');
const send = (game, message) => run(game, `NET.queue.push(${JSON.stringify(message)});`);
const pause = (ms) => host.page.waitForTimeout(ms);
const both = (code) => Promise.all([host, sam].map((game) => run(game, code)));
const press = (game, code) => game.page.keyboard.press(code);
const other = (game) => (game === host ? sam : host);
/** Put somebody somewhere, and wait until the other one has seen it. */
const stand = async (game, x, z, yaw = 0, pitch = -0.1) => {
  await run(
    game,
    `P.p.set(${x}, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = ${pitch}; P.fly = false; P.fx = {}; P.cool = 0;`,
  );
  await until(other(game), `Math.hypot(other.p.x - ${x}, other.p.z - ${z}) < 0.2`);
};
const floor = () =>
  both(`E.mobs.length = 0; window.__said.length = 0;
    for (let x = 160; x < 260; x++) for (let z = 160; z < 260; z++) for (let y = 60; y < 79; y++)
      W.vox[x + z * 384 + y * 147456] = y === 60 ? 3 : 0;`);

await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await say(host, 'remove all mobs');
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await sam.page.click('[data-tab="join"]');
await sam.page.fill('#nick', 'Sam');
await sam.page.dispatchEvent('#nick', 'change');
await sam.page.locator('#hosts button').click({ timeout: 40000 });
await until(sam, 'G.on', 60000);
await sam.page.click('#modal button:has-text("Giant camp")').catch(() => {});
await until(host, `other?.uid`);
for (const { page } of [host, sam]) {
  await page.evaluate(async () => {
    window.__lying = (await import('/js/entities/lying-items.js')).lyingItems;
  });
}
await both(`G.set.nightMobs = false; G.time = 0.2;`);
await floor();
await say(host, 'give sam mimic powers');
await until(sam, `P.powers.some((p) => p.key === 'mimic')`);

// ---- blocks ----
await stand(host, 230.5, 230.5);
await stand(sam, 200.5, 200.5);
await press(sam, 'KeyM');
check('without a shape M opens the menu', await until(sam, `!document.getElementById('modal').hidden`));
await press(sam, 'Escape');
await say(sam, 'turn me into gold');
await until(sam, `P.form?.key === 'b:' + gold`);
await press(sam, 'KeyM');
check('M leaves a block behind you', await until(sam, `at(200, 61, 199) === gold`), await last(sam));
check('others see it', await until(host, `at(200, 61, 199) === gold`));
check('M does not open the menu then', await value(sam, `document.getElementById('modal').hidden`));
await sam.page.keyboard.down('KeyM');
await sam.page.keyboard.down('KeyW');
await until(sam, 'P.p.z > 205.5');
await sam.page.keyboard.up('KeyW');
await sam.page.keyboard.up('KeyM');
const row = `[200, 201, 202, 203, 204].every((z) => at(200, 61, z) === gold)`;
check('holding M leaves them wherever you walk', await until(host, row), await value(sam, 'P.p.toArray()'));
const free = `(() => { const { x, y, z } = P.p; return !at(Math.floor(x), Math.floor(y), Math.floor(z)); })()`;
check('you are never inside one', await value(sam, free));
await say(sam, 'change back');
await say(sam, 'turn me into water');
await press(sam, 'KeyM');
check('water can not be copied', await said(sam, '/You can.t make more of Water/'));
await say(sam, 'change back');

// ---- weapons ----
await floor();
await stand(sam, 200.5, 200.5);
await say(sam, 'turn me into a sword');
await press(sam, 'KeyM');
check('a weapon leaves one more of itself', await until(host, 'lying.size === 1'), await last(sam));
await until(sam, 'lying.size === 1');
const copy = '[...lying.values()][0]';
check(
  'which looks just like the player',
  await value(host, `${copy}.key === other.look && !!${copy}.body && ${copy}.p.distanceTo(other.p) > 1`),
);
await stand(host, 200.5, 195.5, 0, -0.18);
await run(host, 'P.bar[0] = null; P.sel = 0;');
await press(host, 'KeyR');
check(
  'anybody can pick the copy up',
  await until(host, `lying.size === 0 && P.bar.includes('w:sword') && P.inv['w:sword'] > 0`),
  await last(host),
);
check('and then it is gone for all', await until(sam, 'lying.size === 0'));
// The player among them goes along too.
await run(host, `P.bar = []; P.inv = {}; P.sel = 0; window.__said.length = 0;`);
await stand(host, 200.5, 197, 0, -0.18);
await press(host, 'KeyR');
check(
  'the player is picked up like any other',
  await until(host, `P.inv['w:sword'] === 1 && P.worn?.bound`),
  await last(host),
);
check(
  'and nothing tells who it is',
  await value(
    host,
    `!window.__said.some((line) => /Sam/.test(line)) && !/hits left/.test(document.getElementById('info').textContent)`,
  ),
);
check('they go along in the inventory', await until(sam, `P.wearer && !P.wearer.control`));
check('and are not seen', await until(host, '!other.g.visible'));
await press(sam, 'KeyO');
await sam.page.click('#modal button:has-text("Speed")');
check('they can give an effect', await until(host, 'P.effects.speed > 50'), await last(host));
await pause(1700);
await press(sam, 'KeyO');
await sam.page.click('#modal button:has-text("Dizziness")');
check('good and bad ones', await until(host, 'P.effects.dizzy > 50'));
await press(host, 'KeyL');
await pause(400);
check('the holder can not get rid of them', await value(host, '!!P.worn'));
await run(host, 'P.worn.hits = 1; P.cool = 0; P.sel = P.bar.indexOf("w:sword"); P.pitch = -1;');
// The view follows in the next frame.
await pause(300);
await press(host, 'KeyQ');
await pause(400);
check('hitting with them does not wear them down', await value(host, 'P.worn.hits === 1'));
await send(sam, { k: 'wear', to: 'host-1', a: 'bash' });
check('a hit by another player does', await until(host, 'P.worn.free > 0'));
await press(host, 'KeyL');
check(
  'then L gets rid of them',
  await until(host, `!P.worn && !P.inv['w:sword'] && !P.bar.includes('w:sword')`),
);
await until(sam, '!P.wearer');
await run(host, 'P.effects = {};');
await say(sam, 'change back');
await until(host, `!other.look`);
await send(sam, { k: 'copy', f: 'w:sword', p: [200, 61, 200], y: 0 });
await pause(1500);
check('nobody gets copies without the shape', (await value(host, 'lying.size')) === 0);
// The other way round, so that a friend picks something up from the host.
await stand(host, 200.5, 200.5);
await stand(sam, 200.5, 195.5, 0, -0.18);
await say(host, 'give me mimic powers');
await say(host, 'turn me into a max suit');
await press(host, 'KeyM');
await until(sam, 'lying.size === 1');
await press(sam, 'KeyR');
check('a friend picks up a suit', await until(sam, `P.inv['a:max'] > 0 && !P.armor`), await last(sam));
await say(host, 'change back');
await until(sam, `!other.look`);

// ---- a suit that gets onto somebody ----
const suit = await value(
  host,
  `Object.entries(window.__nlc.SUITS).find(([, s]) => s.sp > 1 && s.pw === 'shield' || s.fly)[0]`,
);
await stand(host, 200.5, 205.5);
await stand(sam, 200.5, 200.5, 0, -0.1);
await run(sam, `window.__nlc.runCommand('turn me into a ' + window.__nlc.SUITS['${suit}'].n)`);
check('the friend is a suit', await until(host, `other.look === 'a:${suit}'`), await last(sam));
await press(sam, 'KeyR');
check('a suit gets onto a friend', await until(sam, `P.wearer && !P.wearer.control`), await last(sam));
const wears = `P.worn?.suit === '${suit}'`;
check('who wears it now', await until(host, wears));
check('the suit itself is not seen any more', await until(host, `other.on === NET.me && !other.g.visible`));
check('others see the wearer in it', await until(sam, `other.a === '${suit}'`));
check(
  'the wearer has its abilities',
  await host.page.evaluate(
    async (key) => (await import('/js/player/body.js')).wornSuit() === window.__nlc.SUITS[key],
    suit,
  ),
);
await sam.page.keyboard.down('KeyW');
await pause(700);
await sam.page.keyboard.up('KeyW');
check('but is not controlled', await value(host, 'Math.abs(P.p.z - 205.5) < 0.1'));
await run(host, 'P.p.set(215.5, 61, 215.5);');
check('the suit goes along', await until(sam, 'Math.hypot(P.p.x - 215.5, P.p.z - 215.5) < 0.3'));
await press(host, 'KeyL');
check('the wearer takes it off', await until(sam, '!P.wearer'));
check(
  'and is as before',
  (await until(host, '!P.worn && other.g.visible')) && (await value(host, '!P.armor')),
);
await stand(sam, 200.5, 200.5);
await stand(host, 200.5, 205.5);
await run(host, 'P.fx.unworn = 9;');
await press(sam, 'KeyR');
check('it can not get on again at once', await said(sam, '/doesn.t work with/'), await last(sam));

// ---- a suit that somebody puts on ----
await stand(sam, 200.5, 200.5);
await stand(host, 200.5, 196.5, 0, -0.1);
await press(host, 'KeyR');
check('whoever puts it on is controlled', await until(host, 'P.worn?.control'), await last(host));
await until(sam, 'P.wearer?.control');
await run(sam, 'P.yaw = Math.PI / 2; P.pitch = -0.6;');
check(
  'the suit turns their view',
  await until(host, 'Math.abs(P.yaw - Math.PI / 2) < 0.1 && P.pitch < -0.5'),
);
const from = await value(host, 'P.p.x');
await sam.page.keyboard.down('KeyW');
check('and walks them', await until(host, `P.p.x > ${from + 3}`));
await sam.page.keyboard.up('KeyW');
await until(host, 'Math.abs(P.v.x) < 0.1');
const there = await value(host, 'P.p.z');
await host.page.keyboard.down('KeyA');
await pause(700);
await host.page.keyboard.up('KeyA');
check('their own keys do nothing', Math.abs((await value(host, 'P.p.z')) - there) < 0.1);
await sam.page.keyboard.down('Space');
check('the suit makes them jump', await until(host, 'P.p.y > 61.3'));
await sam.page.keyboard.up('Space');
await until(host, 'P.ground');
await run(host, 'P.cool = 0; P.bar[0] = null; P.sel = 0; W.edits.clear(); P.pitch = -0.6;');
await press(sam, 'KeyQ');
check('and hit', await until(host, `W.edits.size > 0`), await last(host));
await press(host, 'KeyL');
check(
  'it can not be taken off',
  (await said(host, '/It holds on tight/')) && (await value(host, '!!P.worn')),
);
await say(host, 'spectator mode');
await say(host, 'turn me into a fox');
check(
  'nor by turning into a ghost or a fox',
  await value(host, `G.mode !== 'spectator' && !P.form && !!P.worn`),
);
check('it starts with 200 hits', await until(host, 'P.worn.hits === 200'));
for (let i = 0; i < 3; i++) {
  await press(host, 'KeyQ');
  await pause(250);
}
check('the wearer can not wear it down', await value(host, 'P.worn.hits === 200'));
await send(sam, { k: 'wear', to: 'host-1', a: 'bash' });
check('but others can', await until(host, 'P.worn.hits === 199'));
check(
  'the suit sees that',
  await until(sam, `/199 of 200 hits left/.test(document.getElementById('info').textContent)`),
);
await run(host, 'P.worn.hits = 1; P.worn.pause = 0;');
await send(sam, { k: 'wear', to: 'host-1', a: 'bash' });
check('at none left it breaks', await until(host, 'P.worn.free > 0'));
check('and tells the suit', await said(sam, '/You broke!/'));
const standing = await value(host, 'P.p.toArray()');
await sam.page.keyboard.down('KeyW');
await pause(700);
await sam.page.keyboard.up('KeyW');
check(
  'it has no control then',
  await value(host, `P.p.distanceTo({ x: ${standing[0]}, y: ${standing[1]}, z: ${standing[2]} }) < 0.2`),
);
await run(host, 'P.worn.free = 0.05;');
check(
  'without L it is whole again and in control',
  await until(host, 'P.worn.hits === 200 && !(P.worn.free > 0)'),
);
await run(sam, 'P.yaw = 0;');
check('really in control', await until(host, 'Math.abs(Math.sin(P.yaw)) < 0.1'));

// ---- giving back control with T ----
await stand(host, 200.5, 200.5, 0, -0.1);
await run(host, 'P.fx.safe = 9; P.cool = 0; P.ground = true;');
await press(sam, 'KeyT');
check('T gives the wearer control', await until(host, 'P.worn?.control && P.worn.lent'), await last(sam));
check(
  'the suit is still on them',
  await value(host, `P.worn.id === 'sam-2' && P.worn.suit === '${suit}' && P.worn.bound`),
);
check('T does not open the command bar', await value(sam, `document.getElementById('say').hidden`));
check('both are told', (await said(host, '/you are in control/')) && (await said(sam, '/in control now/')));
await sam.page.keyboard.down('KeyW');
await run(sam, 'P.yaw = 2; P.pitch = 0.4;');
await pause(700);
await sam.page.keyboard.up('KeyW');
check(
  'the keys and the view of the suit do nothing then',
  await value(host, 'Math.hypot(P.p.x - 200.5, P.p.z - 200.5) < 0.1 && Math.abs(P.yaw) < 0.01'),
  await value(host, '[P.p.toArray(), P.yaw]'),
);
await run(host, 'P.cool = 0; P.bar[0] = null; P.sel = 0; W.edits.clear(); P.pitch = -0.6;');
await press(sam, 'KeyQ');
await pause(400);
check('nor do its hits', await value(host, 'W.edits.size === 0'));
await press(host, 'KeyQ');
check('the wearer hits', await until(host, 'W.edits.size > 0'), await last(host));
await host.page.keyboard.down('KeyW');
check('and walks', await until(host, 'Math.hypot(P.p.x - 200.5, P.p.z - 200.5) > 2'));
await host.page.keyboard.up('KeyW');
check('the suit goes along', await until(sam, 'P.wearer && P.p.distanceTo(other.p) < 0.5'));
await run(host, 'window.__said.length = 0;');
await press(host, 'KeyL');
check(
  'they still can not take it off',
  (await said(host, '/It holds on tight/')) && (await value(host, '!!P.worn')),
);
await run(host, `G.mode = 'survival'; P.hp = 5; P.fx.safe = 0;`);
await host.page.evaluate(async () => (await import('/js/player/status.js')).hurtPlayer(5, 'a test', 'hit'));
check('it still takes hits', await value(host, 'P.hp >= 5'));
await run(host, `G.mode = 'creative';`);
await press(sam, 'KeyO');
check('it can still give effects', await until(sam, `!document.getElementById('modal').hidden`));
await press(sam, 'Escape');
await press(host, 'KeyT');
await pause(300);
check(
  'T of the wearer changes nothing',
  await value(host, `P.worn.lent && document.getElementById('say').hidden`),
);
await host.page.keyboard.down('KeyW');
await press(sam, 'KeyT');
check('T again takes control back', await until(host, 'P.worn.control && !P.worn.lent'), await last(sam));
await run(sam, 'P.yaw = Math.PI / 2;');
check('the suit turns them again', await until(host, 'Math.abs(P.yaw - Math.PI / 2) < 0.1'));
const held = await value(host, 'P.p.toArray()');
await pause(500);
check(
  'a key the wearer still held no longer walks them',
  await value(host, `Math.hypot(P.p.x - ${held[0]}, P.p.z - ${held[2]}) < 0.5`),
);
await host.page.keyboard.up('KeyW');
await host.page.keyboard.press('Slash');
check(
  'a controlled wearer can still type commands',
  await value(host, `!document.getElementById('say').hidden`),
);
await press(host, 'Escape');

// An iPad has a button for it.
await sam.page.evaluate(async () => {
  document.body.classList.add('touch');
  (await import('/js/ui/power-hud.js')).drawPowerHud();
});
const button = `document.querySelector('#pow .lend')`;
check(
  'on a touch screen it is a button',
  await until(sam, `${button} && !${button}.hidden && ${button}.textContent === 'Give control'`),
);
await sam.page.evaluate(`${button}.click()`);
check('which gives control', await until(host, 'P.worn.lent'));
check('and then says Take control', await until(sam, `${button}.textContent === 'Take control'`));
await sam.page.evaluate(`${button}.click()`);
await until(host, '!P.worn.lent');
await sam.page.evaluate(() => document.body.classList.remove('touch'));

// ---- breaking it again ----
await run(host, 'P.worn.hits = 1; P.worn.pause = 0;');
await send(sam, { k: 'wear', to: 'host-1', a: 'bash' });
await until(host, 'P.worn.free > 0');
await press(host, 'KeyL');
check('with L the wearer is rid of it', (await until(host, '!P.worn')) && (await until(sam, '!P.wearer')));

// ---- being knocked out ----
await stand(sam, 200.5, 200.5);
await stand(host, 200.5, 196.5);
await press(host, 'KeyR');
await until(sam, 'P.wearer?.control');
await run(host, `G.mode = 'survival'; P.hp = 1; P.fx.safe = 0;`);
const hurt = (from) =>
  host.page.evaluate(async (kind) => {
    const { hurtPlayer } = await import('/js/player/status.js');
    window.__nlc.P.fx.safe = 0;
    hurtPlayer(5, 'a test', kind);
  }, from);
await hurt('hit');
check('the suit takes the hits of creatures', await value(host, 'P.hp >= 1 && P.worn.hits === 200'));
await hurt('player');
check('and those of players, which wear it down', await value(host, 'P.hp >= 1 && P.worn.hits === 199'));
await run(host, 'P.worn.hits = 1; P.worn.pause = 0;');
await hurt('player');
check('up to the last one', await value(host, 'P.hp >= 1 && P.worn.free > 0'));
await hurt('player');
check(
  'then a hit can knock them out, which frees them',
  (await until(host, '!P.worn')) && (await until(sam, '!P.wearer')),
  await last(host),
);
await run(host, `G.mode = 'creative'; P.effects = {};`);

await stand(sam, 200.5, 200.5);
await stand(host, 200.5, 196.5);
await press(host, 'KeyR');
await until(sam, 'P.wearer?.control');
await say(sam, 'change back');
check('changing back lets go', (await until(host, '!P.worn')) && (await until(sam, '!P.wearer && !P.form')));
await send(sam, { k: 'steer', to: 'host-1', a: 'fly' });
await send(sam, { k: 'wear', to: 'host-1', a: 'on' });
await send(sam, { k: 'wear', to: 'host-1', a: 'fx', e: 'slow' });
await pause(700);
check('nobody is worn without being a suit', await value(host, '!P.worn && !P.fly && !P.effects.slow'));

await say(sam, 'turn me into a max suit');
await until(host, `other.look === 'a:max'`);
await stand(sam, 200.5, 200.5);
await stand(host, 200.5, 196.5);
await press(host, 'KeyR');
await until(host, 'P.worn?.control');
await say(host, "take away sam's mimic powers");
check('losing Mimic ends it too', (await until(host, '!P.worn')) && (await until(sam, '!P.wearer')));

for (const [name, game] of Object.entries({ host, sam })) {
  check(`no errors for ${name}`, !game.errors.length, game.errors);
}
await Promise.all([host, sam].map((game) => game.close()));
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
