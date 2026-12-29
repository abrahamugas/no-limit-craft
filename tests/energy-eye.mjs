/*
 * The energy eye's slow motion, alone and with a friend.
 *
 * What: what slows down and what doesn't, dodging attacks that hit at once, teacher battles, and that a friend
 *   and the host agree about it, whoever of them has the eye.
 * How: first one page whose time is moved with __nlc.step(dt); then a host and a friend in real time through
 *   tests/fake-room.mjs. Run with `npm run test:eye`, or one half with
 *   `node tests/energy-eye.mjs alone` or `friends`. Prints one line per check and exits with code 1 if any failed.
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

const part = process.argv[2];

// ---- alone ----
if (part !== 'friends') {
  const solo = await openGame('src');
  await solo.page.click('#quick');
  await solo.page.click('#modal button:has-text("PowerSchool")');
  await run(
    solo,
    `// Nobody looks at this page, and drawing would take minutes.
   (await use('core/renderer.js')).renderer.render = () => {};
   ['survival mode', 'remove all mobs', 'give me the energy eye'].forEach((text) => runCommand(text));
   window.arena = () => {
     E.mobs.length = 0; E.shots.length = 0;
     P.p.set(192.5, 44, 192.5); P.v.set(0, 0, 0); P.hp = 20; P.fly = true; P.canFly = true; P.fx.safe = 0;
   };
   /** Let slow motion run out, with nothing around. */
   window.rest = () => { arena(); for (let i = 0; i < 520; i++) step(0.02); arena(); };
   window.isSlow = async () => (await use('player/slow-time.js')).speedAt(P.p) < 1;
   window.shootAt = async (options) => {
     const { shoot } = await use('entities/projectiles.js');
     const from = P.p.clone(); from.x += 6.5; from.y += 1.6;
     shoot(from, new THREE.Vector3(-1, 0.1, 0), 15, { dmg: 3, col: '#ffffff', ...options });
     return E.shots.at(-1);
   };`,
  );
  const shot = await run(
    solo,
    `arena();
   const shot = await shootAt({ mob: 1 });
   tick(2);
   const from = shot.p.x;
   tick(100);
   const speed = (from - shot.p.x) / 2;
   const danger = !!S.danger;
   let slow = 102;
   while (await isSlow()) { tick(); slow++; }
   const before = P.hp;
   let rest = 0;
   while (E.shots.length && rest++ < 400) tick();
   const again = await isSlow();
   return { speed, danger, slow: slow * 0.02, before, rest: rest * 0.02, hp: P.hp, again };`,
  );
  check('a shot hangs nearly still', shot.danger && shot.speed > 0 && shot.speed < 0.05, shot);
  check('for 10 seconds', Math.abs(shot.slow - 10) < 0.1, shot);
  check(
    'then it goes on, and hits if you stayed, without starting over',
    shot.before === 20 && shot.rest < 1.2 && shot.hp < 20 && !shot.again,
    shot,
  );

  const walk = await run(
    solo,
    `const far = async (withShot) => {
     rest();
     if (withShot) await shootAt({ mob: 1 });
     tick(3);
     const from = P.p.z;
     window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
     P.yaw = 0;
     tick(20);
     window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
     return Math.abs(P.p.z - from);
   };
   const normal = await far(false);
     // Two quick presses mean running.
     await new Promise((done) => setTimeout(done, 1000));
     return { normal, slow: await far(true) };`,
  );
  check(
    'the owner moves at full speed',
    walk.normal > 0.5 && Math.abs(walk.slow / walk.normal - 1) < 0.05,
    walk,
  );

  const whole = await run(
    solo,
    `const { showLook } = await use('entities/power-looks.js');
   const { showCrownfall } = await use('entities/crownfall.js');
   const all = async (withShot) => {
     rest();
     if (withShot) { const shot = await shootAt({ mob: 1 }); shot.v.multiplyScalar(0.3); shot.p.x = P.p.x + 1.4; }
     tick(3);
     P.fly = false; P.canFly = false; P.cool = 1; P.fx.test = 1; S.swing = 1;
     let landed = 0;
     showCrownfall(P.p.clone(), 4, () => { landed = 1; });
     tick(15);
     const fall = P.v.y;
     tick(60);
     return [P.cool, P.fx.test, S.swing, fall, landed].map((value) => +value.toFixed(3));
   };
   return { normal: await all(false), slow: await all(true), isSlow: await isSlow() };`,
  );
  check(
    "falling, waiting times, the hand and the owner's huge move are at full speed too",
    whole.isSlow && JSON.stringify(whole.normal) === JSON.stringify(whole.slow),
    whole,
  );

  const byHand = await run(
    solo,
    `const { isSlowByHand } = await use('player/eye.js');
   const press = (options) => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', ...options }));
   P.eyeOff = true; // An older world may have been saved with the eye off.
   rest();
   const before = await isSlow();
   press(); tick(1);
   const atOnce = await isSlow();
   // Far longer than the eye's own 10 seconds, with a creature, a shot of the player and the player walking.
   const beast = spawn('zombie', P.p.x + 6, P.p.y, P.p.z);
   const mine = await shootAt({}); mine.p.y += 6;
   const [bx, sx, z] = [beast.p.x, mine.p.x, P.p.z];
   window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
   tick(20);
   window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
   const walked = Math.abs(P.p.z - z);
   for (let i = 0; i < 1500; i++) tick();
   const lasts = await isSlow();
   const moved = [Math.abs(beast.p.x - bx), Math.abs(mine.p.x - sx)];
   // The same button in the panel ends it.
   (await use('ui/power-hud.js')).drawPowerHud(); tick(1);
   const button = document.querySelector('#pow .see');
   const words = [button.textContent];
   button.dispatchEvent(new Event('pointerdown', { cancelable: true }));
   tick(1);
   words.push(document.querySelector('#pow .see').textContent);
   const ended = !(await isSlow());
   tick(5);
   const flies = Math.abs(mine.p.x - sx) > 1;
   // Pressed during the eye's own slow motion it lasts, and the attack goes on after it without another one.
   rest();
   await shootAt({ mob: 1 });
   while (!(await isSlow())) tick();
   press();
   for (let i = 0; i < 700; i++) tick();
   const kept = { slow: await isSlow(), hp: P.hp };
   press();
   let again = false;
   for (let i = 0; i < 60; i++) { tick(); again = again || (await isSlow()); }
   const landed = { again, hp: P.hp };
   // An attack from the last moment before the end gets its own slow motion.
   rest();
   press(); tick(5);
   await shootAt({ mob: 1 });
   tick(5); press(); tick(3);
   const late = { slow: await isSlow(), byHand: isSlowByHand(), hp: P.hp };
   // A hit that was told during it waits, and misses whoever left.
   const { beStruck } = await use('player/golem-burst.js');
   const struck = async (away) => {
     rest(); rest();
     press(); tick(2);
     beStruck(5, 'Sam');
     for (let i = 0; i < 300; i++) tick();
     const held = P.hp;
     P.p.x += away;
     press(); tick(40);
     return [held, P.hp];
   };
   const hits = { stay: await struck(0), go: await struck(3) };
   // In an own Frost Realm J is for the ice. The realm is made up, so it is gone before time goes on.
   rest();
   const { playerId } = await use('core/identity.js');
   P.powers.push({ key: 'snowcrown', name: '', level: 10, xp: 0, at: 0 });
   W.realms.push({ id: 77, uid: playerId(), kind: 'frost', p: P.p.clone(), r: 40, left: 90, queue: [], before: new Map() });
   press();
   const ice = !!document.getElementById('ice') && !isSlowByHand();
   (await use('ui/modal.js')).closeModal();
   press({ shiftKey: true });
   const shifted = isSlowByHand();
   W.realms.length = 0; P.powers.pop();
   press();
   // Shots don't pile up without end.
   press();
   for (let i = 0; i < 260; i++) await shootAt({});
   const pile = E.shots.length;
   press();
   E.shots.slice().forEach((shot) => { shot.l = 0; });
   rest();
   return { before, atOnce, lasts, walked, moved, words, ended, flies, kept, landed, late, hits, ice, shifted, pile };`,
  );
  check('J slows down time at once, without any danger', !byHand.before && byHand.atOnce, byHand);
  check(
    'for as long as you like, for creatures and your own shots, but not for you',
    byHand.lasts && byHand.walked > 0.5 && byHand.moved.every((way) => way < 0.7),
    byHand,
  );
  check(
    'the button shows it and ends it, and everything flies on',
    /End/.test(byHand.words[0]) && /Slow down/.test(byHand.words[1]) && byHand.ended && byHand.flies,
    byHand,
  );
  check(
    "J makes the eye's own slow motion last, and the attack hits after it",
    byHand.kept.slow && byHand.kept.hp === 20 && !byHand.landed.again && byHand.landed.hp < 20,
    byHand,
  );
  check(
    'an attack from the last moment gets slow motion of its own',
    byHand.late.slow && !byHand.late.byHand && byHand.late.hp === 20,
    byHand,
  );
  check(
    'a hit waits until J ends it, and misses whoever left',
    byHand.hits.stay[0] === 20 && byHand.hits.stay[1] < 20 && byHand.hits.go[1] === 20,
    byHand,
  );
  check(
    'in your own Frost Realm J is for the ice, Shift + J for the eye',
    byHand.ice && byHand.shifted,
    byHand,
  );
  check('at most 200 shots hang in the air', byHand.pile <= 200, byHand);

  const own = await run(
    solo,
    `arena();
   await shootAt({ mob: 1 });
   const mine = await shootAt({});
   mine.p.y += 6;
   const { launchRocket } = await use('entities/rockets.js');
   const up = P.p.clone(); up.y += 9;
   launchRocket({ type: 'quick', p: up, v: new THREE.Vector3(1, 0, 0), onBlast() {} });
   const rocket = E.rockets.at(-1);
   tick(2);
   const [x, far] = [mine.p.x, rocket.p.x];
   tick(10);
   const slow = [x - mine.p.x, rocket.p.x - far].map((way) => way / 0.2);
   while (await isSlow()) tick();
   const [x2, far2] = [mine.p.x, rocket.p.x];
   tick(5);
   const after = [x2 - mine.p.x, rocket.p.x - far2].map((way) => way / 0.1);
   E.rockets.forEach((one) => { one.left = 0; });
   tick(1);
   return { slow, after };`,
  );
  check(
    "the owner's own shots and rockets hang in the air too, and fly on afterwards",
    own.slow.every((speed) => speed < 0.05) && own.after.every((speed) => speed > 10),
    own,
  );

  const blast = await run(
    solo,
    `const { explode } = await use('entities/projectiles.js');
   rest();
   const shot = await shootAt({ ghost: 1, threat: true, blast: true, dmg: 0 });
   while (!(await isSlow())) tick();
   const before = P.hp;
   while (await isSlow()) tick();
   while (shot.p.distanceTo(P.p) > 3.5) tick();
   // It goes off where it is, and its explosion is told by the game of the friend.
   shot.l = 0;
   tick(5);
   explode(shot.p.clone(), 4.5, 6);
   tick(3);
   const once = { before, hp: P.hp, slow: await isSlow() };
   rest();
   return once;`,
  );
  check(
    'a rocket that explodes gets one slow motion, not two',
    blast.before === 20 && blast.hp < 20 && !blast.slow,
    blast,
  );

  const twice = await run(
    solo,
    `rest(); await shootAt({ mob: 1 });
   tick(3);
   rest();
   const between = await isSlow();
   await shootAt({ mob: 1 });
   tick(3);
   const again = await isSlow();
   // Danger that is still there after 10 seconds goes on being slow.
   E.shots.length = 0;
   tick(480);
   const late = await shootAt({ mob: 1 });
   let fast = 0;
   for (let i = 0; i < 60; i++) { tick(); fast += (await isSlow()) ? 0 : 1; }
   return { between, again, fast };`,
  );
  check('the next shot is slow too, without a rest', !twice.between && twice.again, twice);
  check('danger at the end of slow motion starts it again', twice.fast === 0, twice);

  const strike = await run(
    solo,
    `const { beStruck } = await use('player/golem-burst.js');
   rest();
   beStruck(5, 'Sam');
   tick(400);
   const atOnce = P.hp;
   const slow = (await use('player/slow-time.js')).speedAt(P.p);
   tick(130);
   const stayed = P.hp;
   rest(); rest();
   beStruck(5, 'Sam');
   tick(5);
   P.p.x += 3;
   tick(530);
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
   rest(); rest();
   beFrozen('Sam', 10); beIced('Sam', 'crush', null);
   P.p.x += 3;
   tick(530);
   return { core: P.fx.core || 0, hp: P.hp };`,
  );
  check('being frozen or hit by ice can be dodged too', cold.core === 0 && cold.hp === 20, cold);

  // Every hit of these goes on while the player stands still, so each one needs its own slow motion.
  const each = await run(
    solo,
    `const { speedAt } = await use('player/slow-time.js');
   /** Play for a while and count hits, and those that came without slow motion just before. */
   const watch = (seconds, every) => {
     let hits = 0, missed = 0, starts = 0, last = -99, was = false;
     for (let i = 0; i < seconds / 0.03; i++) {
       every(i);
       P.hp = 20;
       step(0.03);
       const slow = speedAt(P.p) < 1;
       if (slow && !was) starts++;
       was = slow;
       if (P.hp < 19) { hits++; if (slow || (i - last) * 0.03 > 1) missed++; }
       if (slow) last = i;
     }
     return { hits, missed, starts };
   };
   const thrower = (away, i) => {
     const creature = spawn('skeleton', 0, 0, 0);
     return () => {
       creature.p.set(P.p.x + Math.cos(i * 2) * away, P.p.y, P.p.z + Math.sin(i * 2) * away);
       creature.v.set(0, 0, 0);
       creature.hp = 99; creature.mad = 99;
     };
   };
   rest(); rest();
   const one = thrower(9, 0);
   const balls = watch(70, one);
   rest();
   const three = [0, 1, 2].map((i) => thrower(9, i));
   const many = watch(100, () => three.forEach((move) => move()));
   rest();
   const near = thrower(1.1, 0);
   const contact = watch(70, near);
   rest();
   // Away as soon as time slows down, and never hit.
   const chaser = [0, 1, 2].map((i) => thrower(9, i));
   let was = false;
   const dodging = watch(100, () => {
     chaser.forEach((move) => move());
     const slow = speedAt(P.p) < 1;
     // Across the way of all three.
     if (slow && !was) { P.p.x += 0.4; P.p.z += 3; }
     was = slow;
   });
   rest();
   return { balls, many, contact, dodging };`,
  );
  check('every ball a creature throws is seen', each.balls.hits > 3 && !each.balls.missed, each);
  check('also when several throw at once', each.many.hits > 4 && !each.many.missed, each);
  check(
    'every bite is seen, from the same creature too',
    each.contact.hits > 4 && !each.contact.missed,
    each,
  );
  check('whoever steps aside is never hit', each.dodging.starts > 4 && each.dodging.hits === 0, each);

  const into = await run(
    solo,
    `rest();
   const shot = await shootAt({ mob: 1 });
   while (!(await isSlow())) tick();
   P.p.set(shot.p.x, shot.p.y - 1, shot.p.z);
   tick(60);
   const inside = P.hp;
   P.p.z += 4;
   tick(500);
   return { inside, after: P.hp };`,
  );
  check(
    'a ball that hangs in the air is harmless to walk into',
    into.inside === 20 && into.after === 20,
    into,
  );

  const pops = await run(
    solo,
    `const { explode } = await use('entities/projectiles.js');
   const boom = async (away) => {
     rest();
     explode(P.p.clone(), 4, 5);
     tick(3);
     const slow = await isSlow();
     const first = P.hp;
     P.p.x += away;
     tick(540);
     return { slow, first, hp: P.hp };
   };
   const stay = await boom(0), go = await boom(6);
   rest();
   explode(P.p.clone(), 4, 5, true);
   return { stay, go, mine: P.hp };`,
  );
  check(
    'an explosion is slow, and misses outside its reach',
    pops.stay.slow && pops.stay.first === 20 && pops.stay.hp < 20 && pops.go.hp === 20 && pops.mine < 20,
    pops,
  );

  const finding = await run(
    solo,
    `const { setBlocks } = await use('world/edits.js');
   const { voxelIndex } = await use('world/voxels.js');
   const { BLOCKS, STONE, GOLD, CHEST } = await use('data/blocks.js');
   const put = (x, y, z, block) => setBlocks([[voxelIndex(x, y, z), block]]);
   const look = (wish) => {
     window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
     document.querySelector('#find').value = wish;
     document.querySelector('#find').form.requestSubmit();
     tick();
   };
   const shows = () => !!S.target && !document.querySelector('#mark').hidden;
   const stand = (x) => { P.p.set(x, 44, 192.5); P.v.set(0, 0, 0); tick(); return shows(); };
   const result = {};
   rest();
   // Gold far away, mined from there, so that only mining can be the reason.
   put(200, 45, 192, GOLD);
   look('gold');
   result.gold = [shows()];
   put(200, 45, 192, 0); tick();
   result.gold.push(shows());
   // The same place with something else in it.
   put(200, 45, 192, GOLD);
   look('gold');
   put(200, 45, 192, STONE); tick();
   result.swapped = shows();
   put(200, 45, 192, 0);
   // A chest behind a wall is not found yet. Beside it, it is.
   put(200, 45, 192, CHEST);
   for (const y of [44, 45, 46]) for (const z of [191, 192, 193]) put(199, y, z, STONE);
   look('chest');
   result.chest = [shows(), stand(198.3)];
   for (const y of [44, 45, 46]) for (const z of [191, 192, 193]) put(199, y, z, 0);
   tick();
   result.chest.push(shows());
   put(200, 45, 192, 0);
   // A place, from outside and inside.
   arena();
   look('pink castle');
   const { x, z, r } = S.target.site || { x: 112, z: 196, r: 38 };
   result.castle = [shows()];
   P.p.set(x + r - 2, 60, z); tick();
   result.castle.push(shows());
   // A creature that walks up to the player.
   arena();
   const pig = spawn('dummy', P.p.x + 9, P.p.y, P.p.z);
   look('dummy');
   result.creature = [shows()];
   pig.p.x = P.p.x + 2; pig.p.y = P.p.y; tick();
   result.creature.push(shows());
   S.target = null;
   rest();
   return result;`,
  );
  const cleared = (seen) => seen[0] && !seen.at(-1);
  check('the marker of a block goes when it is mined', cleared(finding.gold), finding);
  check('and when another block is in its place', !finding.swapped, finding);
  check('that of a chest stays behind a wall', finding.chest[1], finding);
  check('and goes once you are beside it and see it', cleared(finding.chest), finding);
  check('that of a place goes when you arrive', cleared(finding.castle), finding);
  check('that of a creature goes when you are beside it', cleared(finding.creature), finding);

  const realm = await run(
    solo,
    `const open = async (away) => {
     rest();
     W.realms.push({ id: 900 + away, uid: 4242, kind: 'frost', p: P.p.clone(), r: 40, left: 90, queue: [], before: new Map(), timer: 0, perStep: 1 });
     const { id } = W.realms.at(-1);
     tick(3);
     const first = { slow: await isSlow(), caught: P.caught, hp: P.hp };
     P.p.x += away;
     tick(540);
     const caught = P.caught === id;
     W.realms.length = 0;
     tick(2);
     return { first, caught };
   };
   // A friend's copy, because the host ends the realm of somebody who isn't there.
   NET.client = true;
   const seen = { stay: await open(0), go: await open(45) };
   NET.client = false;
   return seen;`,
  );
  check(
    'a realm warns before it catches anybody, and not whoever is outside by then',
    realm.stay.first.slow && !realm.stay.first.caught && realm.stay.caught && !realm.go.caught,
    realm,
  );

  const bite = await run(
    solo,
    `rest(); rest();
   const beast = spawn('zombie', P.p.x, P.p.y, P.p.z);
   beast.t = { ...beast.t, hos: 1 }; beast.mad = 60;
   tick(200);
   const held = P.hp;
   for (let i = 0; i < 400; i++) { beast.p.copy(P.p); beast.mad = 60; tick(); }
   return { held, after: P.hp };`,
  );
  check('a creature that is held still cannot bite', bite.held === 20 && bite.after < 20, bite);

  const roots = await run(
    solo,
    `rest(); rest();
   const tornado = { id: 9, uid: 4242, p: P.p.clone(), v: new THREE.Vector3(1, 0, 0), r: 4, left: 60, big: false,
     age: 0, turn: 0, caught: new Set(), told: 0, news: false };
   W.tornadoes.push(tornado);
   P.fx.rooted = 0;
   tick(3);
   const held = P.fx.rooted > 0;
   await shootAt({ mob: 1 });
   tick(40);
   tornado.p.copy(P.p);
   tick(2);
   const slow = { is: await isSlow(), rooted: P.fx.rooted > 0 };
   W.tornadoes.length = 0;
   return { held, slow };`,
  );
  check(
    'roots hold the owner in a tornado, but not while slow motion holds the tornado',
    roots.held && roots.slow.is && !roots.slow.rooted,
    roots,
  );

  const duel = await run(
    solo,
    `rest(); runCommand('creative mode'); runCommand('give me fire powers');
   const { startDuel, stopDuel } = await use('player/duel.js');
   startDuel(E.teachers[0]);
   const { duel } = E;
   const styles = {};
   let rounds = 0, stillGoing = 0;
   let was = false;
   for (let i = 0; i < 6000; i++) {
     tick(1, 0.04);
     duel.hp = 20;
     const slow = await isSlow();
     if (slow && !was) { rounds++; styles[duel.attack?.style || 'thrown'] = 1; }
     was = slow;
   }
   const { left } = duel;
   stopDuel(); rest();
   return { rounds, styles, left, after: await isSlow() };`,
  );
  check(
    "a teacher's attacks hold still too, also in creative mode, and the battle goes on",
    duel.rounds > 5 && duel.left < 235 && !duel.after,
    duel,
  );

  const taught = await run(
    solo,
    `runCommand('survival mode');
   const { startDuel, stopDuel } = await use('player/duel.js');
   const missed = [];
   let hits = 0;
   for (const teacher of [...E.teachers]) {
     rest();
     startDuel(teacher);
     const { duel } = E;
     let last = -99, full = 20;
     for (let i = 0; i < 1500; i++) {
       tick(1, 0.04);
       if (duel.hp < full) { hits++; if ((i - last) * 0.04 > 2.2) missed.push(duel.entry.key); }
       duel.hp = full;
       duel.left = 200;
       if (await isSlow()) last = i;
     }
     stopDuel();
   }
   rest();
   return { hits, missed, teachers: E.teachers.length };`,
  );
  check('no teacher hits without slow motion', taught.hits > 20 && !taught.missed.length, taught);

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
}

// ---- a host and two friends ----
if (part !== 'alone') {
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
  const until = (game, expression, timeout = 60000) =>
    game.page
      .waitForFunction(
        `(() => { const { G, P, E, S, NET } = window.__nlc; return ${expression}; })()`,
        null,
        {
          timeout,
          polling: 40,
        },
      )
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
  /** An attack that does nothing, but starts slow motion. */
  const danger = (game) => run(game, `(await use('player/eye.js')).seeComing('Alex', () => {});`);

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
  check(
    'a friend without the eye cannot slow the others down',
    heard && (await speeds(host))[0] === 1,
    heard,
  );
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

  // By hand: longer than 10 seconds for everybody nearby, and over when Sam says so.
  await stand(alex, -10);
  const calm = await Promise.all([host, alex].map(speeds));
  await sam.page.keyboard.press('KeyJ');
  await Promise.all([slowed(host), slowed(alex)]);
  await host.page.waitForTimeout(13000);
  const long = await Promise.all(everybody.map(speeds));
  check(
    'J slows down friends nearby too, for longer than 10 seconds',
    calm.every(([, speed]) => speed === 1) && long[0][1] < 1 && long[2][1] < 1 && long[1][1] === 1,
    { calm, long },
  );
  await sam.page.keyboard.press('KeyJ');
  const free = await Promise.all(
    [host, alex].map((game) => until(game, `![...NET.others.values()].some((o) => o.slows)`, 5000)),
  );
  check('and lets them go when J is pressed again', free.every(Boolean), free);

  // A friend's party rocket: slow before it explodes, in both games, and only once.
  await run(sam, 'P.hp = 20; P.fx.safe = 0; P.v.set(0, 0, 0);');
  await stand(sam, 0);
  await until(sam, '!S.danger');
  await run(alex, `P.p.set(${sams[0]}, ${sams[1]}, ${sams[2]} - 25);`);
  await alex.page.waitForTimeout(500);
  await run(
    alex,
    `const { hit } = await use('player/tools.js');
   const { WEAPONS } = await use('data/weapons.js');
   P.inv['w:rocket'] = 1; P.bar[0] = 'w:rocket'; P.sel = 0; P.cool = 0; P.yaw = 0; P.pitch = 0;
   await new Promise((done) => setTimeout(done, 200));
   P.cool = 0;
   hit();`,
  );
  const party = await run(
    sam,
    `const { speedAt } = await use('player/slow-time.js');
   for (let i = 0; i < 500; i++) {
     const shot = E.shots.find((one) => one.blast);
     if (shot && speedAt(P.p) < 1) {
       const z = shot.p.z;
       const away = shot.p.distanceTo(P.p);
       await new Promise((done) => setTimeout(done, 1000));
       return { moved: Math.abs(shot.p.z - z), away, hp: P.hp };
     }
     await new Promise((done) => setTimeout(done, 20));
   }
   return { shots: E.shots.length };`,
  );
  const theirs = await run(
    alex,
    `const { shoot } = await use('entities/projectiles.js');
   // A new one, because the first may have flown on before the news of slow motion came.
   shoot(P.p.clone(), new THREE.Vector3(0, 1, 0), 30, { dmg: 0, fx: 'boom', col: '#ffffff' });
   const shot = E.shots.at(-1);
   const z = shot?.p.z;
   await new Promise((done) => setTimeout(done, 1000));
   return shot ? Math.abs(shot.p.z - z) : null;`,
  );
  check(
    "a friend's party rocket hangs still before it explodes",
    party.moved < 0.2 && party.away > 3 && party.hp === 20,
    party,
  );
  check('in the game of the friend too', theirs !== null && theirs < 0.2, theirs);
  await until(sam, '!S.danger && !E.shots.length');

  // A battle with a teacher stays private, also for the host.
  await say(host, 'give me the energy eye');
  await run(
    host,
    `runCommand('give me fire powers'); (await use('player/duel.js')).startDuel(E.teachers[0]);`,
  );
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
  check(
    "a teacher battle doesn't slow down anybody else",
    priv.slow && priv.shared === 1 && !priv.told,
    priv,
  );
  for (const [i, game] of everybody.entries()) {
    check(`no page errors (${['host', 'Sam', 'Alex'][i]})`, game.errors.length === 0, game.errors);
  }
  await Promise.all(everybody.map((game) => game.close()));
}

const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
