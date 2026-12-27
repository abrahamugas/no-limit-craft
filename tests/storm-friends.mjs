/*
 * Stormcaller between players: a host and two friends.
 *
 * What: what a friend's tornado, lightning and fear do to others, who is immune, and that somebody without the
 *   power can't use it by sending its messages.
 * How: three browser pages in real time, connected through tests/fake-room.mjs. Everybody stands on a stone floor
 *   high above the land. Run with `node tests/storm-friends.mjs`. Prints one line per check and exits with
 *   code 1 if any failed.
 * Careful: checks build on each other.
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
    width: 240,
    height: 160,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const [host, sam, alex] = await Promise.all(['host-1', 'sam-2', 'alex-3'].map(open));
const NAMES = 'const { G, P, W, E, S, NET } = window.__nlc;';
const run = (game, code) => game.page.evaluate(`(() => { ${NAMES} ${code} })()`);
const value = (game, expression) => run(game, `return ${expression};`);
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(`(() => { ${NAMES} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const say = (game, text) => game.page.evaluate((t) => window.__nlc.runCommand(t), text);
const said = (game, pattern) => until(game, `window.__said.some((line) => ${pattern}.test(line))`);
const send = (game, message) => run(game, `NET.queue.push(${JSON.stringify(message)});`);
const pause = (ms) => host.page.waitForTimeout(ms);
const everybody = (code) => Promise.all([host, sam, alex].map((game) => run(game, code)));
/** Put somebody somewhere, and wait until the host has seen it. */
const stand = async (game, x, z, yaw = 0) => {
  await run(
    game,
    `P.p.set(${x}, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = 0; P.hp = 20; P.fly = false; P.fx = {}; P.cool = 0;`,
  );
  if (game !== host) {
    const me = await value(game, 'NET.me');
    await until(
      host,
      `Math.hypot(NET.others.get('${me}').p.x - ${x}, NET.others.get('${me}').p.z - ${z}) < 0.5`,
    );
  }
};
const clean = () => everybody('W.tornadoes = []; window.__said.length = 0;');

async function join(game, name) {
  await game.page.click('[data-tab="join"]');
  await game.page.fill('#nick', name);
  await game.page.dispatchEvent('#nick', 'change');
  await game.page.locator('#hosts button').click({ timeout: 40000 });
  await until(game, 'G.on', 60000);
  await game.page.click('#modal button:has-text("Giant camp")').catch(() => {});
  await until(host, `[...NET.others.values()].some((o) => o.name === '${name}' && o.uid)`);
}
await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await say(host, 'remove all mobs');
await say(host, 'survival mode');
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await join(sam, 'Sam');
await join(alex, 'Alex');
await everybody(`G.mode = 'survival'; G.set.nightMobs = false; G.time = 0.2;
  for (let x = 160; x < 260; x++) for (let z = 160; z < 260; z++) for (let y = 60; y < 79; y++)
    W.vox[x + z * 384 + y * 147456] = y === 60 ? 3 : 0;`);
await stand(host, 230.5, 240.5);
await stand(alex, 200.5, 212.5, Math.PI);
await stand(sam, 200.5, 200.5);
const alexId = await value(alex, 'NET.me');
const samId = await value(sam, 'NET.me');

// ---- without the power ----
await clean();
await send(sam, { k: 'dread' });
await send(sam, { k: 'twist', p: [200, 61, 205], v: [0, 1], b: 0 });
await send(sam, { k: 'zap', t: alexId });
await pause(900);
check(
  'without the power its messages do nothing',
  (await value(host, 'W.tornadoes.length')) === 0 &&
    (await value(alex, 'P.hp')) === 20 &&
    !(await value(alex, 'P.fx.dread > 0')),
);

await say(host, 'give sam storm powers level 10');
await until(sam, `P.powers.some((p) => p.key === 'storm')`);
await until(host, `NET.others.get('${samId}').storm === 10`);
await say(host, 'give alex storm powers');
check('only one friend can have it', await said(host, '/can.t have Stormcaller, because Sam has it/'));

// ---- the tornado ----
await clean();
await sam.page.keyboard.press('KeyZ');
check('everybody sees the tornado', await until(alex, 'W.tornadoes.length === 1'));
check('it sucks up the other player', await until(alex, 'P.p.y > 62.5'));
check('and has grown on the host', await until(host, 'W.tornadoes[0]?.r > 2.2'));
await stand(alex, 200.5, 212.5, Math.PI);

// ---- shock and fear ----
await clean();
await run(alex, 'W.tornadoes = [];');
await pause(300);
await run(sam, `P.bar[0] = 'w:sword'; P.sel = 0;`);
await stand(alex, 200.5, 203, Math.PI);
await stand(sam, 200.5, 200.5);
await run(sam, 'P.cool = 0');
await sam.page.keyboard.press('KeyQ');
await pause(500);
check('an ordinary hit does nothing to a player', (await value(alex, 'P.hp')) === 20);
// Fear lasts five seconds, too short to follow from out here on a slow computer. So the hits come from inside.
await sam.page.evaluate(() => {
  window.__hitting = setInterval(() => {
    window.__nlc.P.cool = 0;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q', bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ', key: 'q', bubbles: true }));
  }, 700);
});
await alex.page.evaluate(() => {
  setInterval(() => (window.__scared ||= window.__nlc.P.fx.dread > 0), 30);
});
await sam.page.keyboard.press('KeyC');
check('Shock and fear reaches the other player', await until(alex, 'window.__scared'));
// On a slow computer the five seconds can be over before everybody has heard of them. Then it is done again.
let hurt = await until(alex, 'P.hp < 19', 8000);
for (let i = 0; i < 4 && !hurt; i++) {
  await stand(alex, 200.5, 203, Math.PI);
  await stand(sam, 200.5, 200.5);
  await sam.page.keyboard.press('KeyC');
  hurt = await until(alex, 'P.hp < 19', 8000);
}
check('and now the same hit hurts', hurt, await value(alex, 'P.hp'));
await sam.page.evaluate(() => clearInterval(window.__hitting));

// ---- the serpent ----
await pause(5200);
await clean();
await stand(alex, 200.5, 214.5, Math.PI);
await stand(sam, 200.5, 200.5);
await sam.page.keyboard.press('KeyX');
check('others see the serpent', await until(alex, `NET.others.get('${samId}')?.riding === 1`));
await until(host, `NET.others.get('${samId}')?.riding === 1`);
// The serpent has to last until all of this is checked, also on a slow computer.
await run(sam, 'P.storm.left = 200;');
await run(sam, 'P.pitch = 0; P.cool = 0');
await pause(150);
let struck = false;
for (let i = 0; i < 10 && !struck; i++) {
  await run(sam, 'P.cool = 0');
  await sam.page.keyboard.press('KeyQ');
  struck = await until(alex, 'P.hp < 17', 3000);
}
check('its lightning hurts a player', struck, await value(alex, 'P.hp'));
await say(host, 'give alex mimic powers');
await until(alex, `P.powers.some((p) => p.key === 'mimic')`);
await say(alex, 'turn me into gold');
await until(sam, `NET.others.get('${alexId}')?.look?.startsWith('b:')`);
await until(host, `NET.others.get('${alexId}')?.look?.startsWith('b:')`);
await run(alex, 'P.form.hp = 40');
await run(sam, 'P.cool = 0; P.fx.coldNote = 0; window.__said.length = 0');
await sam.page.keyboard.press('KeyQ');
check('a player who looks like gold gives off no heat', await said(sam, '/feels no heat/'));
await send(sam, { k: 'zap', t: alexId });
await pause(600);
check(
  'and the host checks that too',
  (await value(alex, 'P.form.hp')) === 40,
  await value(alex, 'P.form?.hp'),
);
await sam.page.keyboard.press('KeyX');

// ---- immune ----
await clean();
await run(sam, 'P.fx = {}');
await stand(sam, 200.5, 206.5);
await send(sam, { k: 'dread' });
check(
  'Mimic is not scared',
  (await said(alex, '/tried to scare you, but Mimic/')) && !(await value(alex, 'P.fx.dread > 0')),
);

// ---- the eye of the storm ----
await clean();
await say(alex, 'change back');
await run(alex, 'P.hp = 20');
await say(host, "take away alex's mimic powers");
await say(host, 'give alex the energy eye');
await until(alex, `P.powers.some((p) => p.key === 'eye')`);
await until(host, `G.world.claims.eye`);
await stand(alex, 200.5, 220.5);
await run(sam, 'P.fx = {}');
await sam.page.keyboard.press('KeyH');
check(
  'others see the cloud, not the player',
  await until(
    alex,
    `(() => { const o = NET.others.get('${samId}');
  return o?.riding === 2 && !o.g.visible; })()`,
  ),
);
await until(sam, 'P.p.y > 84', 20000);
await until(host, `NET.others.get('${samId}')?.riding === 2`);
await send(sam, { k: 'twist', p: [200.5, 61, 206], v: [0, 1], b: 1 });
check('the energy eye sees its tornado coming', await said(alex, '/energy eye sees a tornado/'));
check('others see the roots', await until(host, `NET.others.get('${alexId}')?.riding === 3`));
await until(alex, 'W.tornadoes.some((t) => t.p.z > 224)');
check(
  'and it can’t carry the eye’s owner off',
  (await value(alex, 'P.p.y')) < 61.5,
  await value(alex, 'P.p.y'),
);
// A tornado of its own: on a slow computer the first one may have passed here already.
await clean();
await stand(host, 200.5, 245.5);
await pause(2100);
await send(sam, { k: 'twist', p: [200.5, 61, 236], v: [0, 1], b: 1 });
check('but it takes somebody else', await until(host, 'P.p.y > 63'));

// ---- lightning and slow motion ----
await clean();
await stand(host, 230.5, 240.5);
await stand(alex, 200.5, 220.5);
const zapAlex = () => send(sam, { k: 'zap', p: [200.5, 61, 220.5] });
await zapAlex();
check('the energy eye sees lightning coming', await until(alex, "S.danger?.n === 'Sam!'", 4000));
await run(alex, 'P.p.x += 4;');
await until(alex, '!S.danger', 40000);
await pause(500);
check('and stepping aside dodges it', (await value(alex, 'P.hp')) === 20, await value(alex, 'P.hp'));
await stand(alex, 200.5, 220.5);
// The two slow motions take longer than the cloud lasts.
await run(sam, 'if (P.storm) P.storm.left = 45;');
await zapAlex();
check('standing still does not', await until(alex, 'P.hp < 16', 40000), await value(alex, 'P.hp'));
await run(sam, 'if (P.storm) P.storm.left = 45;');
await stand(alex, 200.5, 220.5);
await send(sam, { k: 'twist', p: [195.5, 61, 200], v: [1, 0], b: 1 });
await until(host, 'W.tornadoes.length > 0');
// It has to be there still when a slow computer gets to the clocks.
await run(host, 'W.tornadoes.forEach((t) => { t.left = 90; t.v.set(0, 0, 0); });');
await zapAlex();
await until(host, `NET.others.get('${alexId}').slows`);
const clocks = () => value(host, '[W.tornadoes[0].left, G.time * 600]');
const before = await clocks();
await pause(500);
const after = await clocks();
const pace = (before[0] - after[0]) / (after[1] - before[1]);
check('its slow motion slows tornadoes down', pace >= 0 && pace < 0.05, pace);

for (const [name, game] of Object.entries({ host, sam, alex })) {
  check(`no errors for ${name}`, !game.errors.length, game.errors);
}
await Promise.all([host, sam, alex].map((game) => game.close()));
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
