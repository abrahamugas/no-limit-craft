/*
 * The energy eye's slow motion, alone and with a friend.
 *
 * What: what slows down and what doesn't, dodging attacks that hit at once, teacher battles, and that a friend
 *   and the host agree about it, whoever of them has the eye.
 * How: first one page whose time is moved with __nlc.step(dt); then a host and a friend in real time through
 *   tests/fake-room.mjs. Run with `npm run test:eye`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other. Slow motion is measured in the game's own numbers, never by the clock.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

/** Runs in the page: `use(path)` loads a module of the game. */
const run = (game, code) =>
  game.page.evaluate(`(async () => {
    const { G, P, W, E, S, NET, step, spawn, runCommand } = window.__nlc;
    const use = (path) => import('/js/' + path);
    const tick = (count = 1, dt = 0.02) => { for (let i = 0; i < count; i++) step(dt); };
    ${code}
  })()`);

// ---- alone ----
const solo = await openGame('src');
await solo.page.click('#quick');
await solo.page.click('#modal button:has-text("PowerSchool")');
await run(
  solo,
  `['survival mode', 'remove all mobs', 'give me the energy eye'].forEach((text) => runCommand(text));
   window.arena = () => {
     E.mobs.length = 0; E.shots.length = 0;
     P.p.set(192.5, 44, 192.5); P.v.set(0, 0, 0); P.hp = 20; P.fly = true; P.canFly = true; P.fx.safe = 0;
   };
   window.shootAt = async (options) => {
     const { shoot } = await use('entities/projectiles.js');
     const from = P.p.clone(); from.x += 12; from.y += 1.6;
     shoot(from, new THREE.Vector3(-1, 0.1, 0), 15, { dmg: 3, col: '#ffffff', ...options });
     return E.shots.at(-1);
   };`,
);
const shot = await run(
  solo,
  `arena();
   const shot = await shootAt({ mob: 1 });
   tick(2);
   const x = shot.p.x;
   tick(10);
   const speed = (x - shot.p.x) / 0.2;
   const danger = !!S.danger;
   let frames = 0;
   while (E.shots.length && frames++ < 400) tick();
   const hp = P.hp;
   tick(30);
   return { speed, danger, seconds: frames * 0.02, hp, after: !!S.danger };`,
);
check('a shot comes in slow motion', shot.danger && shot.speed > 3 && shot.speed < 6, shot);
check('and stays slow until it is there', shot.seconds > 1.8 && shot.hp < 20 && !shot.after, shot);

const walk = await run(
  solo,
  `const far = async (withShot) => {
     arena();
     if (withShot) await shootAt({ mob: 1 });
     tick(3);
     const from = P.p.z;
     window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
     P.yaw = 0;
     tick(20);
     window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
     return Math.abs(P.p.z - from);
   };
   return { normal: await far(false), slow: await far(true) };`,
);
check(
  'the owner moves at full speed',
  walk.normal > 0.5 && Math.abs(walk.slow / walk.normal - 1) < 0.05,
  walk,
);

const own = await run(
  solo,
  `arena();
   await shootAt({ mob: 1 });
   const mine = await shootAt({});
   mine.p.y += 6;
   tick(2);
   const x = mine.p.x;
   tick(10);
   return (x - mine.p.x) / 0.2;`,
);
check("the owner's own shots keep their speed", own > 13, own);

const twice = await run(
  solo,
  `arena(); await shootAt({ mob: 1 });
   while (E.shots.length) tick();
   tick(40);
   const between = !!S.danger;
   P.hp = 20;
   await shootAt({ mob: 1 });
   tick(3);
   return { between, again: !!S.danger };`,
);
check('the next shot is slow too, without a rest', !twice.between && twice.again, twice);

const strike = await run(
  solo,
  `const { beStruck } = await use('player/golem-burst.js');
   arena(); tick(60);
   beStruck(5, 'Sam');
   const atOnce = P.hp;
   tick(5);
   const slow = (await use('player/slow-time.js')).speedAt(P.p);
   tick(80);
   const stayed = P.hp;
   arena(); tick(60);
   beStruck(5, 'Sam');
   tick(5);
   P.p.x += 3;
   tick(80);
   return { atOnce, slow, stayed, dodged: P.hp };`,
);
check(
  "a player's hit takes a moment and lands when you stay",
  strike.atOnce === 20 && strike.slow < 1 && strike.stayed < 16,
  strike,
);
check('and misses when you step away', strike.dodged === 20, strike);

const cold = await run(
  solo,
  `const { beFrozen } = await use('player/snowcrown.js');
   const { beIced } = await use('player/ice-actions.js');
   arena(); tick(60);
   beFrozen('Sam', 10); beIced('Sam', 'crush', null);
   P.p.x += 3;
   tick(80);
   return { core: P.fx.core || 0, hp: P.hp };`,
);
check('being frozen or hit by ice can be dodged too', cold.core === 0 && cold.hp === 20, cold);

const creature = await run(
  solo,
  `arena(); tick(60);
   const beast = spawn('dragon', P.p.x + 4, P.p.y, P.p.z);
   beast.mad = 60;
   tick(2);
   const first = !!S.danger;
   tick(110);
   const rest = !!S.danger;
   spawn('dragon', P.p.x - 4, P.p.y, P.p.z).mad = 60;
   tick(2);
   return { first, rest, other: !!S.danger };`,
);
check(
  'an angry creature is noticed once, and another one again',
  creature.first && !creature.rest && creature.other,
  creature,
);

const duel = await run(
  solo,
  `runCommand('creative mode'); runCommand('give me fire powers');
   const { startDuel, stopDuel } = await use('player/duel.js');
   const { speedAt } = await use('player/slow-time.js');
   startDuel(E.teachers[0]);
   let calm = 0, slow = 0, unseen = 0;
   for (let i = 0; i < 700 && E.duel; i++) {
     tick();
     E.duel.hp = 20;
     const harmless = ['heal', 'shield'].includes(E.duel.attack?.style);
     const attacked = E.duel.attack && !harmless;
     if (speedAt(P.p) < 1) slow++; else calm++;
     // The eye looks before the teacher moves, so the first frame of an attack may be fast.
     if (attacked && speedAt(P.p) === 1) unseen++;
   }
   stopDuel(); tick(30);
   return { calm, slow, unseen, after: speedAt(P.p) };`,
);
check(
  "a teacher's attacks are slow, also in creative mode",
  duel.slow > 50 && duel.calm > 50 && duel.unseen < 12 && duel.after === 1,
  duel,
);

const without = await run(
  solo,
  `runCommand('survival mode'); runCommand('take away all my powers');
   const { beStruck } = await use('player/golem-burst.js');
   arena(); await shootAt({ mob: 1 });
   tick(3);
   const danger = !!S.danger;
   E.shots.length = 0;
   P.fx.safe = 0;
   beStruck(5, 'Sam');
   return { danger, hp: P.hp };`,
);
check('without the eye nothing is slow and hits land at once', !without.danger && without.hp < 20, without);
check('no page errors', solo.errors.length === 0, solo.errors);
await solo.close();

// ---- a host and two friends ----
const bus = createBus();
const open = (peerId) =>
  openGame('src', {
    realTime: true,
    width: 320,
    height: 220,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const [host, sam, alex] = await Promise.all(['host-1', 'sam-2', 'alex-3'].map(open));
const everybody = [host, sam, alex];
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(`(() => { const { G, P, E, S, NET } = window.__nlc; return ${expression}; })()`, null, {
      timeout,
      polling: 40,
    })
    .then(() => true)
    .catch(() => false);
const say = (game, text) => game.page.evaluate((words) => window.__nlc.runCommand(words), text);
/** [speed of things around, the player's own speed] as each game sees it. */
const speeds = (game) =>
  run(
    game,
    `const { speedAt, ownSpeed } = await use('player/slow-time.js');
     return [speedAt(P.p), ownSpeed()];`,
  );
/** Keep somebody in danger: attacks that never land, until calm() is called. */
const danger = (game) =>
  run(
    game,
    `const { seeComing } = await use('player/eye.js');
     clearInterval(window.__danger);
     const again = () => seeComing('Sam', () => {});
     again();
     window.__danger = setInterval(again, 300);`,
  );
const calm = (game) => run(game, 'clearInterval(window.__danger);');

await host.page.click('#quick');
await until(host, 'G.on');
await host.page.click('#modal button:has-text("PowerSchool")');
await say(host, 'remove all mobs');
await host.page.keyboard.press('KeyM');
await host.page.click('#modal button:has-text("Open this world to friends")');
await until(host, 'NET.hosting');
await host.page.keyboard.press('Escape');
for (const [game, name] of [
  [sam, 'Sam'],
  [alex, 'Alex'],
]) {
  await game.page.click('[data-tab="join"]');
  await game.page.fill('#nick', name);
  await game.page.dispatchEvent('#nick', 'change');
  await game.page.locator('#hosts button').click({ timeout: 30000 });
  await until(game, 'G.on');
  await game.page.click('#modal button:has-text("PowerSchool")');
}
await until(host, 'NET.others.size === 2');
await say(host, 'make me headmaster');
await say(host, 'give sam the energy eye');
check('a friend can get the eye', await until(sam, `P.powers.some((p) => p.key === 'eye')`));
await until(alex, 'NET.claims.eye');

// Pretending: the message without the power does nothing.
await run(alex, `(await use('player/slow-time.js')).setOwnSlow(true);`);
await run(
  alex,
  `const { setOwnSlow } = await use('player/slow-time.js');
   window.__cheat = setInterval(() => setOwnSlow(true), 5);`,
);
const heard = await until(host, `[...NET.others.values()].some((o) => o.name === 'Alex' && o.slows)`);
check('a friend without the eye cannot slow the others down', heard && (await speeds(host))[0] === 1, heard);
await run(alex, 'clearInterval(window.__cheat);');
await until(host, `![...NET.others.values()].some((o) => o.slows)`);

// The others stand 10 blocks from Sam.
const sams = await run(sam, 'P.fly = true; return P.p.toArray();');
const stand = (game, away) =>
  run(game, `P.fly = true; P.v.set(0, 0, 0); P.p.set(${sams[0]}, ${sams[1]}, ${sams[2]} + ${away});`);
await Promise.all([stand(host, 10), stand(alex, -10)]);
await danger(sam);
const slowed = (game) => until(game, `[...NET.others.values()].some((o) => o.slows)`);
await Promise.all([slowed(host), slowed(alex)]);
await host.page.waitForTimeout(300);
const during = await Promise.all(everybody.map(speeds));
check(
  'when a friend with the eye is in danger, everybody else is slow',
  during[0][1] < 1 && during[2][1] < 1,
  during,
);
check('and that friend is not', during[1][0] < 1 && during[1][1] === 1, during);
check(
  'the others are told why',
  await until(alex, `window.__said.some((line) => /Sam\u2019s energy eye slows down time/.test(line))`),
);
const beast = await run(
  host,
  `const { sharedSpeedAt } = await use('player/slow-time.js');
   return sharedSpeedAt(P.p);`,
);
check("the host's creatures are slow", beast < 1, beast);
await stand(alex, -40);
await alex.page.waitForTimeout(400);
const apart = [await speeds(host), await speeds(alex)];
check('more than 30 blocks away time goes on normally', apart[0][1] < 1 && apart[1][1] === 1, apart);
await stand(alex, -10);
check(
  'and it is slow again after coming back',
  await run(
    alex,
    `const { ownSpeed } = await use('player/slow-time.js');
   for (let i = 0; i < 100; i++) {
     if (ownSpeed() < 1) return true;
     await new Promise((done) => setTimeout(done, 40));
   }
   return false;`,
  ),
);
await calm(sam);
check(
  'time goes on normally afterwards',
  (await until(host, `![...NET.others.values()].some((o) => o.slows)`)) &&
    (await host.page.waitForTimeout(200), (await speeds(host))[1] === 1),
);

// The attacker leaves the eye's owner no choice but to move: a real hit over the network.
await run(host, 'P.fx.thorns = 0;');
await say(sam, 'survival mode');
await run(sam, `G.mode = 'survival'; P.hp = 20;`);
await until(host, `[...NET.others.values()].some((o) => o.name === 'Sam' && o.mode === 'survival')`);
const hit = () =>
  run(
    host,
    `const friend = [...NET.others.values()].find((o) => o.name === 'Sam');
     NET.queue.push({ k: 'struck', to: friend.id, d: 6, c: 'Alex' });`,
  );
await hit();
check('a hit by a player is seen coming', await until(sam, `S.danger?.n === 'Alex!'`));
const before = await run(sam, 'return P.hp;');
check('and hurts when you stand still', before === 20 && (await until(sam, 'P.hp < 20')), before);
await run(sam, 'P.hp = 20;');
await until(sam, '!S.danger && !(P.fx.safe > 0)');
await hit();
await until(sam, `S.danger?.n === 'Alex!'`);
await run(sam, 'P.p.z -= 4;');
await until(sam, '!S.danger');
check('and misses when you get away', (await run(sam, 'return P.hp;')) === 20);

// A battle with a teacher stays private, also for the host.
await say(host, 'give me the energy eye');
await run(host, `runCommand('give me fire powers'); (await use('player/duel.js')).startDuel(E.teachers[0]);`);
const priv = await run(
  host,
  `const { sharedSpeedAt, speedAt, isSlowing } = await use('player/slow-time.js');
   for (let i = 0; i < 600; i++) {
     if (E.duel) E.duel.hp = 20;
     if (speedAt(P.p) < 1) return { slow: 1, shared: sharedSpeedAt(P.p), told: isSlowing() };
     await new Promise((done) => setTimeout(done, 40));
   }
   return { slow: 0 };`,
);
check("a teacher battle doesn't slow down anybody else", priv.slow && priv.shared === 1 && !priv.told, priv);
for (const [i, game] of everybody.entries()) {
  check(`no page errors (${['host', 'Sam', 'Alex'][i]})`, game.errors.length === 0, game.errors);
}
await Promise.all(everybody.map((game) => game.close()));

const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
