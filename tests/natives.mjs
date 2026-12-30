/*
 * The creatures of the private dimensions, alone: friendly ones, hostile ones in the real caves, bosses and their gear.
 *
 * What: friendly creatures appear on the surface and do what their owner types, without a block being placed. Hostile ones
 *   appear only in deep natural caves. The boss waits in the nearest lair, and drops gear that works.
 * How: see tests/snow-arena.mjs. The three dimensions are made by hand for the player. Run with `node tests/natives.mjs`.
 *   Exits with code 1 if any check failed. With friends: tests/natives-friends.mjs.
 * Careful: checks build on each other.
 */
import { arena, check, choose, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

/** Code with modules, the player's three dimensions in `pocket(kind)`, and `go(position)`. */
const inPage = (code) =>
  page.evaluate(`(async () => {
    const { G, P, W, E, NET, BLOCKS, step, getB, spawn } = window.__nlc;
    const land = await import('/js/world/pocket-land.js');
    const pockets = await import('/js/world/pockets.js');
    const { playerId } = await import('/js/core/identity.js');
    const { pocketAt } = await import('/js/core/state.js');
    const natives = await import('/js/entities/natives.js');
    const creatures = await import('/js/entities/creatures.js');
    const { CREATURES } = await import('/js/data/creatures.js');
    const { NATIVES } = await import('/js/data/natives.js');
    const pocket = (kind) => pockets.openPocket(playerId(), kind, 'Test');
    const steps = (count) => { for (let i = 0; i < count; i++) step(0.05); };
    const go = (x, y, z) => { P.p.set(x + 0.5, y + 0.05, z + 0.5); P.v.set(0, 0, 0); P.fly = false; P.hp = 20; P.fx = {}; };
    const count = (part) => E.mobs.filter((m) => m.t.part === part).length;
    ${code}
  })()`);

await choose();
await arena();
await run('G.set.nightMobs = false; G.time = 0.3;');

// ---- the friendly ones ----
for (const kind of ['frost', 'gloom', 'garden']) {
  const seen =
    await inPage(`E.mobs.length = 0; const own = pocket('${kind}'); const [x, y, z] = land.pocketMiddle(own); go(x, y, z);
    steps(400); const friends = E.mobs.filter((m) => m.t.part === 'friend');
    return { friends: friends.length, foes: count('foe') + count('boss'), kinds: friends.every((m) => m.t.native === '${kind}'),
      onTop: friends.every((m) => Math.abs(m.p.y - land.pocketSurface(own, Math.floor(m.p.x), Math.floor(m.p.z)) - 1) < 4) };`);
  check(
    `${kind}: a few friendly creatures of its own walk around on the surface, and no hostile ones`,
    seen.friends >= 2 && seen.friends <= 5 && !seen.foes && seen.kinds && seen.onTop,
    seen,
  );
}
const stays = await inPage(`const m = E.mobs.find((m) => m.t.part === 'friend'); const places = new Set();
  let nearest = 0; for (let i = 0; i < 300; i++) { step(0.05); places.add(Math.round(m.p.x) + ',' + Math.round(m.p.z)); }
  return { places: places.size, owner: m.owner, task: natives.hasTask(m) };`);
check(
  'they wander by themselves and belong to nobody',
  stays.places > 1 && !stays.owner && !stays.task,
  stays,
);

/** Stand right in front of a new friendly creature on a flat piece of land, with a block in the hand. */
const meet = (item) =>
  inPage(`E.mobs.length = 0; const [x, y, z] = land.pocketMiddle(pocket('frost')); go(x, y, z + 6); P.yaw = 0; P.pitch = -0.05;
    const c = window.__c = creatures.spawnCreature('rimeling', x + 0.5, y + 0.05, z + 8.8); c.wt = 99; c.yaw = Math.PI;
    P.bar[0] = '${item}'; P.inv['${item}'] = 5; P.sel = 0; step(0.01);
    window.__edits = W.edits.size; (await import('/js/player/tools.js')).use(); step(0.01); return W.edits.size;`);
await run('G.mode = "survival"');
await meet('b:3');
check('using a block on one opens the box', await page.isVisible('#native-task'), await said(2));
check(
  'and doesn\u2019t place the block',
  (await state('W.edits.size === window.__edits && P.inv["b:3"] === 5')) === true,
);
await page.fill('#native-task', 'follow me');
await page.click('#modal button:has-text("Do it")');
check('it answers', /Rimeling is on it/.test(await said()), await said());
const follow =
  await inPage(`const c = window.__c; P.p.x += 25; P.p.y = land.pocketSurface(pocketAt(P.p), Math.floor(P.p.x), Math.floor(P.p.z)) + 1.1; steps(200);
  const near = c.p.distanceTo(P.p); steps(2400); return { near, task: natives.hasTask(c), gone: !!c.gone, wild: c.wild };`);
check('"follow me" makes it follow you', follow.near < 9, follow);
check(
  'for two minutes, and then it wanders again',
  !follow.task && !follow.gone && follow.wild === 1,
  follow,
);
await meet('w:sword');
await page.fill('#native-task', 'build a tower');
await page.keyboard.press('Enter');
await tick(60);
const built = await inPage(
  `return { edits: W.edits.size - window.__edits, task: natives.hasTask(window.__c) };`,
);
check('"build a tower" builds one, and then it is free again', built.edits > 20 && !built.task, [
  built,
  await said(2),
]);
await say('undo', 2);
await meet('b:3');
await inPage(
  `const [x, y, z] = land.pocketMiddle(pocket('frost')); window.__z = spawn('zombie', x + 6, y + 0.1, z + 12);`,
);
await page.click('#modal button:has-text("attack all monsters")');
await tick(200);
check('"attack all monsters" beats a monster', await state('!!window.__z.gone'), await said(2));
await meet('b:3');
await page.fill('#native-task', 'get me 1000 sparkstone');
await page.click('#modal button:has-text("Do it")');
check('looking for Sparkstone is only for golems', /Only golems/.test(await said()), await said());
const other =
  await inPage(`const own = pocket('frost'); const uid = own.uid; own.uid = 12345; own.n = 'Sam'; const c = window.__c;
  const { localWho } = await import('/js/player/gloomroot.js');
  const answer = natives.tellHelpers({ ...localWho(), role: 'headmaster' }, c.id, 'dance', false); own.uid = uid; return answer;`);
check(
  'in somebody else\u2019s dimension even the headmaster can\u2019t tell them',
  /Only Sam/.test(other),
  other,
);

// ---- the hostile ones ----
const caves = {};
for (const kind of ['frost', 'gloom', 'garden']) {
  caves[kind] =
    await inPage(`E.mobs.length = 0; const own = pocket('${kind}'); const [mx, , mz] = land.pocketMiddle(own);
    const { halls, lair } = land.pocketCaves(own, mx + 240, mz + 80)[0] || {};
    const hall = (halls || []).reduce((a, b) => (!a || b.y > a.y ? b : a), null);
    if (!hall || !lair) return { hall, lair };
    G.mode = 'creative'; go(hall.x, hall.y, hall.z); steps(300);
    const foes = E.mobs.filter((m) => m.t.part === 'foe');
    const hallFoes = { n: foes.length, own: foes.every((m) => m.t.native === '${kind}'), kinds: new Set(foes.map((m) => m.k)).size,
      deep: foes.every((m) => m.p.y < land.pocketSurface(own, Math.floor(m.p.x), Math.floor(m.p.z)) - 5), friends: count('friend') };
    E.mobs.length = 0; go(lair.x + 8, lair.y, lair.z); steps(40);
    const bosses = E.mobs.filter((m) => m.t.part === 'boss');
    return { hall, lair, hallFoes, boss: bosses.map((m) => [m.k, m.p.distanceTo(P.p) < 14]), wanted: NATIVES['${kind}'].boss,
      bar: !document.getElementById('boss').hidden && document.querySelector('#boss b').textContent };`);
  const { hallFoes, boss, wanted, bar } = caves[kind];
  check(
    `${kind}: its hostile creatures are in the caves`,
    hallFoes?.n >= 2 && hallFoes.n <= 7 && hallFoes.own && hallFoes.deep && !hallFoes.friends,
    caves[kind],
  );
  check(
    `${kind}: one boss is at the bottom, with a health bar`,
    boss?.length === 1 && boss[0][0] === wanted && boss[0][1] && /Tyrant/.test(bar),
    caves[kind],
  );
}
const fight =
  await inPage(`E.mobs.length = 0; const own = pocket('frost'); const { lair } = ${JSON.stringify(caves.frost)};
  G.mode = 'survival'; P.armor = ''; go(lair.x + 9, lair.y, lair.z); steps(10); const boss = E.mobs.find((m) => m.t.part === 'boss');
  let least = 20; let shots = 0; for (let i = 0; i < 160; i++) { step(0.05); least = Math.min(least, P.hp); shots = Math.max(shots, E.shots.length); if (P.hp < 8) P.hp = 20; if (P.p.y > lair.y + 20) go(lair.x + 9, lair.y, lair.z); }
  return { least, shots, cd: boss?.cd };`);
check('the boss attacks: it throws ice and hurts', fight.least < 20 && fight.shots >= 5, fight);
const steady =
  await inPage(`const boss = E.mobs.find((m) => m.t.part === 'boss'); creatures.applyEffect(boss, 'freeze'); creatures.applyEffect(boss, 'shrink');
  const size = boss.s; E.mobs.filter((m) => m !== boss).forEach((m) => creatures.removeCreature(m)); boss.called = false; P.p.x += 0; P.hp = 20;
  boss.hp = boss.t.hp / 2 - 1; const before = count('foe'); G.mode = 'creative'; step(0.05); return { frozen: boss.st.freeze > 0, size, helpers: count('foe') - before };`);
check(
  'it can\u2019t be frozen or shrunk, and calls three others when half beaten',
  !steady.frozen && steady.size === 1 && steady.helpers >= 3,
  steady,
);
const drops =
  await inPage(`const boss = E.mobs.find((m) => m.t.part === 'boss'); P.bar[0] = null; P.sel = 0; const { gear } = NATIVES.frost; const got = [];
  gear.forEach((key) => delete P.inv[key]);
  const { lair } = ${JSON.stringify(caves.frost)}; creatures.hitCreature(boss, 999, null, null); got.push(gear.filter((key) => P.inv[key]).length);
  E.mobs.length = 0; go(lair.x + 8, lair.y, lair.z); steps(60); const back = count('boss');
  for (let i = 0; i < 2; i++) { const b = creatures.spawnCreature('frosttyrant', lair.x, lair.y, lair.z); creatures.hitCreature(b, 999, null, null); got.push(gear.filter((key) => P.inv[key]).length); }
  return { got, back };`);
check(
  'the boss always drops a piece, first the ones you miss',
  drops.got.join() === '1,2,3' && /Frost Tyrant dropped/.test(await said()),
  [drops, await said()],
);
check('and doesn\u2019t come back at once', drops.back === 0, drops);
const luck =
  await inPage(`const { gear } = NATIVES.gloom; let got = 0; const all = () => gear.reduce((n, key) => n + (P.inv[key] || 0), 0);
  for (let i = 0; i < 600; i++) { const m = creatures.spawnCreature('gloomcrawler', P.p.x, P.p.y, P.p.z); creatures.hitCreature(m, 999, null, null); }
  return all();`);
check('the others only sometimes', luck > 60 && luck < 145, luck);

// ---- the gear ----
const gear =
  await inPage(`E.mobs.length = 0; const [x, y, z] = land.pocketMiddle(pocket('frost')); G.mode = 'survival'; go(x, y, z);
  const cow = creatures.spawnCreature('cow', x + 3, y, z); cow.hp = 500;
  const { WEAPONS } = await import('/js/data/weapons.js'); const { hurtPlayer } = await import('/js/player/status.js');
  creatures.hitCreature(cow, 1, WEAPONS.icesword.fx, null); const frozen = cow.st.freeze > 0;
  creatures.hitCreature(cow, 1, WEAPONS.rootsword.fx, null); const slowed = cow.st.slow > 0 && cow.st.infect > 0;
  const bitten = {}; for (const suit of ['icearmor', 'rootarmor', 'thornarmor']) { const m = creatures.spawnCreature('zombie', x + 2, y, z); P.armor = suit; P.fx = {}; P.hp = 20; const hp = m.hp;
    hurtPlayer(3, 'a zombie', 'hit', m); bitten[suit] = [m.st.freeze > 0, m.st.snare > 0, hp - m.hp, m.st.wrap > 0]; }
  P.armor = ''; const m = creatures.spawnCreature('zombie', x + 2, y, z); P.bar[0] = 'w:thornsword'; P.sel = 0; P.fx = {}; const hp = m.hp; hurtPlayer(3, 'a zombie', 'hit', m);
  return { frozen, slowed, bitten, sword: hp - m.hp };`);
check('the ice sword freezes and the Gloomroot sword infects', gear.frozen && gear.slowed, gear);
check(
  'ice armor freezes, Gloomroot armor traps, and Thornbloom armor hurts and wraps whoever hits you',
  gear.bitten.icearmor[0] &&
    gear.bitten.rootarmor[1] &&
    gear.bitten.thornarmor[2] >= 5 &&
    gear.bitten.thornarmor[3],
  gear,
);
check('so does holding the Thornbloom sword', gear.sword >= 5, gear);
await inPage(
  `G.mode = 'survival'; P.armor = ''; P.bar[0] = null; delete P.inv['a:thornarmor']; P.inv['a:icearmor'] = 1;`,
);
await say('give me thornbloom armor');
check(
  'nobody can just ask for it',
  /Nobody can give you that/.test(await said()) && !(await state('P.inv["a:thornarmor"]')),
  await said(),
);
await say('wear ice armor');
check(
  'but you can put on what you have, also in another place',
  (await state('P.armor')) === 'icearmor',
  await said(),
);
await run('G.mode = "creative"');
await key('KeyE');
check(
  'and the creative list doesn\u2019t offer it',
  !(await page.evaluate(() =>
    /Thornbloom sword|Ice armor/.test(
      document.querySelector('#modal')?.textContent +
        [...document.querySelectorAll('#modal [title],#modal [aria-label]')]
          .map((n) => n.title + n.ariaLabel)
          .join(),
    ),
  )),
);
await key('Escape');
const dig = await inPage(
  `const { BLOCKS: B } = window.__nlc; return (await import('/js/data/weapons.js')).WEAPONS.icepick.digs;`,
);
check('the pickaxes dig eight times as fast', dig === 8, dig);
await finish();
