/*
 * Alchemy between players: a host and two friends.
 *
 * What: fists, the mending circle and the golden circle when a friend uses them on the others, breaking somebody out
 *   of the gold, and that nobody can use them without the power by sending the messages.
 * How: three pages in real time on a stone floor, like tests/singularity-friends.mjs. Run with
 *   `node tests/alchemy-friends.mjs`.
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
const stand = async (game, x, z, yaw = 0) => {
  await run(
    game,
    `P.p.set(${x}, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = 0; P.hp = 20; P.fly = false; P.fx = {}; P.cool = 0; P.effects = {};`,
  );
  const me = await value(game, 'NET.me');
  for (const other of [host, sam, alex].filter((one) => one !== game)) {
    await until(
      other,
      `Math.hypot(NET.others.get('${me}').p.x - ${x}, NET.others.get('${me}').p.z - ${z}) < 0.4`,
    );
  }
};
const clean = () => everybody('window.__said.length = 0;');
const press = async (game, key) => {
  await run(
    game,
    'P.fx["move0:alchemy"] = P.fx["move1:alchemy"] = P.fx["move2:alchemy"] = P.fx["move3:alchemy"] = 0',
  );
  // The host also refuses moves that follow each other too soon, in real time.
  await run(host, 'NET.others.forEach((other) => (other.asked = {}));');
  await game.page.keyboard.press(key);
};
/** Seen from another game: is this player a statue? */
const isStatue = (seer, id, wanted = true) => until(seer, `!!NET.others.get('${id}')?.gold === ${wanted}`);
const statueParts = (seer, id) =>
  run(
    seer,
    `let n = 0; NET.others.get('${id}').g.traverse((o) => { n += o.isMesh && o.material.emissiveIntensity === 0.5 ? 1 : 0; }); return n;`,
  );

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
const hostId = await value(host, 'NET.me');

// ---- without the power ----
await clean();
await send(sam, { k: 'pound', l: [alexId, hostId] });
await send(sam, { k: 'gild', p: [200.5, 61, 200.5] });
await send(sam, { k: 'mend', p: [200.5, 61, 200.5] });
// Only the host may answer.
await send(sam, { k: 'pounded', to: alexId, n: 'Host', d: 9 });
await send(sam, { k: 'gilded', to: alexId, n: 'Host', p: [200.5, 61, 200.5] });
await pause(1500);
check(
  'without the power its messages do nothing',
  (await value(alex, 'P.hp === 20 && !P.gold')) && (await value(host, 'P.hp === 20 && !P.gold')),
);

await say(host, 'give sam alchemy');
check('the headmaster gives it by command', await until(sam, `P.powers.some((p) => p.key === 'alchemy')`));
await until(host, `NET.others.get('${samId}').alchemy === 1`);
await send(sam, { k: 'gild', p: [200.5, 61, 200.5] });
await pause(1200);
check('the golden circle needs level 10', await value(alex, '!P.gold'));

// ---- X ----
await stand(alex, 200.5, 208.5, Math.PI);
await stand(sam, 200.5, 200.5);
await press(sam, 'KeyX');
check('fists hurt the friend you aim at', await until(alex, 'P.hp < 17'), await value(alex, 'P.hp'));
check('and hit nobody else', await value(host, 'P.hp === 20'));

// ---- C ----
await stand(alex, 203.5, 200.5);
await run(alex, 'P.hp = 6; G.set.regen = false;');
const cell = (x, y, z) => x + z * 384 + y * 147456;
const hole = [cell(202, 60, 203), cell(203, 60, 203), cell(204, 60, 203)];
await alex.page.evaluate(async (list) => {
  const { setBlocks } = await import('/js/world/edits.js');
  setBlocks(
    list.map((index) => [index, 0]),
    0,
    true,
  );
}, hole);
await until(sam, `!W.vox[${hole[2]}]`);
await press(sam, 'KeyC');
check(
  'the mending circle heals a friend who stands in it',
  await until(alex, 'P.hp > 13'),
  await value(alex, 'P.hp'),
);
check(
  'and puts back what a friend broke, for everybody',
  (await until(alex, hole.map((i) => `W.vox[${i}] === 3`).join(' && '))) &&
    (await until(host, hole.map((i) => `W.vox[${i}] === 3`).join(' && '))),
);

// ---- Z ----
await run(sam, `P.fx["move0:alchemy"] = 0;`);
const ground = `for (let x = 160; x < 260; x++) for (let z = 160; z < 260; z++) for (let y = 54; y < 61; y++) W.vox[x + z * 384 + y * 147456] = 3;`;
await everybody(ground);
const blocks = (game) =>
  run(
    game,
    `let n = 0; for (let x = 160; x < 260; x++) for (let z = 160; z < 260; z++)
  for (let y = 54; y < 79; y++) n += !!W.vox[x + z * 384 + y * 147456]; return n;`,
  );
const had = await blocks(host);
await clean();
await run(sam, 'P.pitch = -0.3; P.yaw = Math.PI;');
await sam.page.keyboard.press('KeyZ');
await sam.page.fill('#snow', 'tower');
await sam.page.click('#modal button:has-text("Make it")');
await said(sam, '/ready/');
for (let i = 0; i < 4 && !(await value(sam, `window.__said.some((line) => /takes/.test(line))`)); i++) {
  await sam.page.mouse.click(120, 80, { button: 'right' });
  await pause(150);
  if (await sam.page.isVisible('#build-it')) {
    await sam.page.click('#build-it');
    await pause(150);
  }
}
check(
  'a friend can make something',
  await until(sam, `window.__said.some((line) => /finished/.test(line))`, 40000),
  await value(sam, 'window.__said.slice(-3)'),
);
await pause(800);
const high = await run(
  host,
  `let n = 0; for (let x = 160; x < 260; x++) for (let z = 160; z < 260; z++) n += !!W.vox[x + z * 384 + 62 * 147456]; return n;`,
);
check('the host sees it, with the hole', high > 0 && (await blocks(host)) === had, [
  high,
  had,
  await blocks(host),
]);

// ---- H ----
await everybody(ground);
await run(sam, 'P.powers[0].level = 10;');
await until(host, `NET.others.get('${samId}').alchemy === 10`);
await stand(alex, 200.5, 210.5, Math.PI);
await stand(sam, 200.5, 200.5);
await clean();
await press(sam, 'KeyH');
check('the golden circle turns a friend to gold', await until(alex, '!!P.gold'));
check('and says who did it and how to get out', await said(alex, '/Sam turned you into gold.*three times/'));
check(
  'whoever drew it stays free, and so does everybody outside',
  (await value(sam, '!P.gold')) && (await value(host, '!P.gold')),
);
check('everybody sees the statue', (await isStatue(host, alexId)) && (await isStatue(sam, alexId)));
await pause(300);
check('made of gold', (await statueParts(sam, alexId)) > 3, await statueParts(sam, alexId));
await run(alex, 'P.hp = 20;');
await stand(sam, 200.5, 207.5);
await run(sam, 'P.bar[0] = null; P.sel = 0;');
await press(sam, 'KeyX');
await pause(700);
check('nothing hurts them', await value(alex, 'P.hp === 20 && !!P.gold'));
await pause(4000);
check('they stay gold while somebody could help', await value(alex, '!!P.gold'));
// The host walks over and hits the statue.
await stand(host, 200.5, 213.5, Math.PI);
await stand(sam, 190.5, 190.5);
await until(alex, `Math.abs(NET.others.get('host-1')?.p.z - 213.5) < 0.5`);
for (let i = 0; i < 2; i++) {
  await until(host, 'P.cool <= 0');
  await host.page.evaluate(async () => (await import('/js/player/tools.js')).hit());
  await until(alex, `P.gold?.left === ${2 - i}`);
}
await until(host, 'P.cool <= 0');
check('two hits are not enough', await value(alex, 'P.gold?.left === 1'), await value(alex, 'P.gold'));
await host.page.evaluate(async () => (await import('/js/player/tools.js')).hit());
check('the third one frees them', await until(alex, '!P.gold'));
check('unhurt', await value(alex, 'P.hp === 20'), await value(alex, 'P.hp'));
check('and others see them as they were', await isStatue(sam, alexId, false));
await pause(300);
check('without the gold', (await statueParts(sam, alexId)) === 0);

// ---- H against the energy eye ----
await say(host, 'give alex the energy eye');
await until(alex, `P.powers.some((p) => p.key === 'eye')`);
await until(host, `NET.others.get('${alexId}').slows === false`);
const isSlow = (game, wanted, timeout = 60000) =>
  game.page
    .waitForFunction(
      async (want) => {
        const { speedAt } = await import('/js/player/slow-time.js');
        return speedAt(window.__nlc.P.p) < 1 === want;
      },
      wanted,
      { timeout, polling: 50 },
    )
    .then(
      () => true,
      () => false,
    );
// The host has no eye and stands further out, where the gold comes later.
await stand(host, 200.5, 178.5);
await stand(alex, 200.5, 204.5);
await stand(sam, 200.5, 200.5);
await clean();
// Slow motion can be over before a word from here reaches a slow computer's pages. So Alex's own page starts to walk
// when time slows down and stops outside, and every page writes down when things happened, by the same clock.
await Promise.all(
  [host, sam, alex].map((game) =>
    game.page.evaluate(async (walks) => {
      const { ownSpeed, speedAt } = await import('/js/player/slow-time.js');
      const { P } = window.__nlc;
      const seen = (window.__seen = {});
      const press = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW' }));
      const look = () => {
        const now = performance.timeOrigin + performance.now();
        if (!seen.slow && speedAt(P.p) < 1) {
          seen.slow = now;
          seen.speeds = [ownSpeed(), speedAt(P.p)];
          walks && press('keydown');
        }
        if (walks && !seen.out && P.p.z > 226) {
          seen.out = now;
          press('keyup');
        }
        if (P.gold) {
          seen.gold ??= now;
        }
        requestAnimationFrame(look);
      };
      look();
    }, game === alex),
  ),
);
await press(sam, 'KeyH');
check(
  'time slows down when the circle is about to touch the eye\u2019s owner',
  await until(alex, 'window.__seen.slow'),
);
check('they walk out of it', await until(alex, 'window.__seen.out', 90000), await value(alex, 'P.p.z'));
await until(sam, 'window.__seen.slow');
const [fast, held] = [await value(alex, '__seen.speeds'), await value(sam, '__seen.speeds')];
check('only they keep moving', fast[0] === 1 && fast[1] < 0.01 && held?.[0] < 0.01, [fast, held]);
check('then the gold reaches whoever has no eye', await until(host, '!!P.gold', 60000));
const [out, late] = [await value(alex, '__seen.out'), await value(host, '__seen.gold')];
check('and waited until its owner was out', late > out, [out, late]);
await isSlow(alex, false);
await pause(2500);
check('but not whoever got out', await value(alex, '!P.gold'));
await say(host, 'free me');
await stand(host, 230.5, 240.5);
await stand(alex, 200.5, 210.5);
await press(sam, 'KeyH');
await isSlow(alex, true);
check('whoever stays in it turns to gold after that', await until(alex, '!!P.gold', 60000));
await say(host, 'free everyone');
await until(alex, '!P.gold');

// ---- the host in gold, and in words ----
await alex.page.evaluate(async () => (await import('/js/player/golden.js')).turnMeToGold('Sam'));
await host.page.evaluate(async () => (await import('/js/player/golden.js')).turnMeToGold('Sam'));
await isStatue(host, alexId);
await say(alex, 'free me');
await pause(500);
check('a golden member can\u2019t free themselves', await value(alex, '!!P.gold'));
await say(sam, 'free alex');
check(
  'whoever has the power can free one player in words',
  (await until(alex, '!P.gold')) && (await value(host, '!!P.gold')),
);
await say(host, 'free everyone');
check('and the headmaster everybody', await until(host, '!P.gold'));

check(
  'no errors in the pages',
  [host, sam, alex].every((game) => !game.errors.length),
  [host, sam, alex].map((game) => game.errors),
);
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
await Promise.all([host, sam, alex].map((game) => game.close()));
process.exit(failed.length ? 1 : 0);
