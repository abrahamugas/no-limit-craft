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
const stays = await inPage(`const all = E.mobs.filter((m) => m.t.part === 'friend'); const places = new Set();
  let nearest = 0; for (let i = 0; i < 300; i++) { step(0.05); all.forEach((m) => places.add(m.id + ':' + Math.round(m.p.x) + ',' + Math.round(m.p.z))); }
  return { places: places.size - all.length, owner: all.some((m) => m.owner), task: all.some((m) => natives.hasTask(m)) };`);
check(
  'they wander by themselves and belong to nobody',
  stays.places > 0 && !stays.owner && !stays.task,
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
    return { hall, lair, hallFoes, boss: bosses.map((m) => [m.k, m.p.distanceTo(P.p) < 14]), wanted: natives.bossOf(own, lair), name: CREATURES[natives.bossOf(own, lair)].n,
      turns: new Set(land.pocketLairs(own).slice(0, 40).map((place) => natives.bossOf(own, place))).size,
      bar: !document.getElementById('boss').hidden && document.querySelector('#boss b').textContent };`);
  const { hallFoes, boss, wanted, bar } = caves[kind];
  check(
    `${kind}: its hostile creatures are in the caves`,
    hallFoes?.n >= 2 && hallFoes.n <= 7 && hallFoes.own && hallFoes.deep && !hallFoes.friends,
    caves[kind],
  );
  check(
    `${kind}: one boss is at the bottom, with a health bar`,
    boss?.length === 1 && boss[0][0] === wanted && boss[0][1] && bar === caves[kind].name,
    caves[kind],
  );
}
const bodies =
  await inPage(`const { buildCreatureModel } = await import('/js/entities/creature-models.js'); const { removeModel } = await import('/js/entities/models.js');
  const keys = Object.values(NATIVES).flatMap(({ friends, foes, bosses }) => [...friends, ...foes, ...bosses]);
  const shapes = keys.map((key) => { const model = buildCreatureModel(key); const boxes = []; model.updateMatrixWorld(true); const v = new THREE.Vector3();
    model.traverse((o) => o.isMesh && boxes.push([...o.getWorldPosition(v).toArray(), ...o.scale.toArray()].map((n) => (n / CREATURES[key].s).toFixed(1)).join())); removeModel(model); return boxes.sort().join('|'); });
  return { kinds: Object.values(NATIVES).map(({ friends, foes }) => friends.length + '+' + foes.length), all: keys.length, different: new Set(shapes).size, known: keys.every((key) => CREATURES[key]) };`);
check(
  'ten kinds live in each dimension, and all of them and the bosses have a different body',
  bodies.kinds.join() === '5+5,5+5,5+5' && bodies.different === 39 && bodies.all === 39 && bodies.known,
  bodies,
);

check(
  'all three bosses of a dimension can be met in its caves',
  Object.values(caves).every(({ turns }) => turns === 3),
  Object.values(caves).map(({ turns }) => turns),
);

// ---- what the hostile ones can do ----
const tricks =
  await inPage(`G.mode = 'survival'; G.set.mobsBite = true; const [x, y, z] = land.pocketMiddle(pocket('frost')); const out = {};
  for (const [key, far] of [['icefang', 7], ['rimewalker', 9], ['stingbloom', 6], ['rotwing', 6]]) { E.mobs.length = 0; E.shots.length = 0; go(x, y, z); steps(4); const py = P.p.y;
    const m = creatures.spawnCreature(key, x + 0.5, P.p.y, z + 0.5 + far); let air = 0, fast = 0, shots = 0, near = 99;
    for (let i = 0; i < 60; i++) { E.mobs = [m]; step(0.05); P.hp = 20; air = Math.max(air, m.p.y - py); fast = Math.max(fast, Math.hypot(m.v.x, m.v.z)); shots = Math.max(shots, E.shots.length); near = Math.min(near, m.p.distanceTo(P.p)); }
    out[key] = { air, fast, shots, near }; }
  E.mobs.length = 0; const ball = creatures.spawnCreature('burrball', x, y, z); creatures.hitCreature(ball, 99, null, null); out.halves = E.mobs.map((m) => m.s);
  creatures.hitCreature(E.mobs[0], 99, null, null); out.after = E.mobs.length; return out;`);
check(
  'an Icefang jumps at you, a Rimewalker runs, and a Stingbloom throws three at once',
  tricks.icefang.air > 0.8 && tricks.rimewalker.fast > 5 && tricks.stingbloom.shots === 3,
  tricks,
);
check('a Rotwing flies up to you', tricks.rotwing.near < 1.6, tricks);
check(
  'a Burrball falls into two small ones, and those don\u2019t split again',
  tricks.halves.join() === '0.55,0.55' && tricks.after === 1,
  tricks,
);

// ---- the bosses ----
/** Stand `far` blocks in front of the boss of this kind for some seconds and write down what it does. */
const watch = (kind, key, far, seconds, extra = '') =>
  inPage(`E.mobs.length = 0; E.shots.length = 0; const { lair } = ${JSON.stringify(caves[kind])}; G.mode = 'survival'; P.armor = ''; P.bar[0] = null; P.sel = 0;
  const moves = [];
  go(lair.x, lair.y, lair.z - ${far}); const boss = creatures.spawnCreature('${key}', lair.x + 0.5, lair.y + 0.05, lair.z + 0.5, { wild: 1 }); boss.cd = 1;
  let least = 20, jumped = 0, thrown = 0, walked = 0, pulled = 0; ${extra}
  for (let i = 0; i < ${seconds} * 20; i++) { E.mobs = E.mobs.filter((m) => m === boss); const before = P.p.distanceTo(boss.p); step(0.05); if (boss.move && boss.move !== moves[moves.length - 1]) moves.push(boss.move);
    least = Math.min(least, P.hp); jumped = Math.max(jumped, boss.p.y - lair.y); thrown = Math.max(thrown, E.shots.length); pulled = Math.max(pulled, before - P.p.distanceTo(boss.p));
    walked = Math.max(walked, boss.p.distanceTo(new THREE.Vector3(lair.x + 0.5, lair.y, lair.z + 0.5))); P.hp = 20;
    if (P.p.distanceTo(boss.p) < 5 || P.p.y > lair.y + 12) go(lair.x, lair.y, lair.z + (boss.p.z > lair.z ? -${far} : ${far})); }
  window.__boss = boss; return { moves: [...new Set(moves)].sort().join(), least, jumped, thrown, walked, pulled };`);
const ape = await watch('frost', 'frosttyrant', 9, 14);
check(
  'the Glacier Gorilla jumps at you and throws boulders',
  ape.moves === 'boulder,jump' && ape.jumped > 2 && ape.thrown === 1 && ape.least < 20,
  ape,
);
const wave =
  await inPage(`const { playBossMove } = await import('/js/entities/boss-moves.js'); const boss = window.__boss; const { lair } = ${JSON.stringify(caves.frost)};
  const at = new THREE.Vector3(lair.x + 0.5, lair.y, lair.z + 0.5); const hit = (up) => { go(lair.x + 4, lair.y + up, lair.z); playBossMove(boss, 'slam', at, new THREE.Vector3(0, 0, 1), []); return 20 - P.hp; };
  return { standing: hit(0), jumping: hit(1.2) };`);
check('you can jump over its shock wave', wave.standing >= 6 && wave.jumping === 0, wave);
const knight = await watch('gloom', 'gloomtyrant', 9, 14);
check(
  'the Gloom Knight runs at you, swings its sword and makes roots break out',
  /charge/.test(knight.moves) && /rift/.test(knight.moves) && knight.walked > 3 && knight.least < 20,
  knight,
);
const shield =
  await inPage(`const boss = window.__boss; boss.hp = boss.t.hp; boss.st = {}; boss.yaw = 0; const hit = (z) => { const hp = boss.hp; creatures.hurtCreature(boss, 20, null, new THREE.Vector3(0, 0, z), 1); return +(hp - boss.hp).toFixed(1); };
  const front = hit(-1), back = hit(1); boss.st.rise = 1; const open = hit(-1); boss.st = {}; boss.hp = boss.t.hp * 0.4; const broken = hit(-1); return { front, back, open, broken };`);
check(
  'its shield stops hits from the front, but not from behind, after a strike, or when it is half beaten',
  shield.front === 3 && shield.back === 20 && shield.open === 20 && shield.broken === 20,
  shield,
);
const plant = await watch('garden', 'thorntyrant', 12, 16);
check(
  'Thornmaw stays where it is, and uses vines, a pull and seeds',
  plant.moves === 'pull,seeds,vines' && plant.walked < 6 && plant.thrown >= 5 && plant.least < 20,
  plant,
);
const pull =
  await inPage(`const { playBossMove } = await import('/js/entities/boss-moves.js'); const boss = window.__boss; const { lair } = ${JSON.stringify(caves.garden)}; E.mobs = [boss]; boss.st = {}; boss.move = ''; boss.cd = 9;
  boss.p.set(lair.x + 0.5, lair.y + 0.05, lair.z + 0.5); go(lair.x, lair.y, lair.z - 14); P.fx = {}; steps(2); const far = P.p.distanceTo(boss.p); playBossMove(boss, 'pull', boss.p.clone(), new THREE.Vector3(0, 0, 1), [P.p.clone()]); steps(20); return [far, P.p.distanceTo(boss.p)];`);
check('its pull drags you most of the way to its mouth', pull[0] > 13 && pull[1] < 8 && pull[1] > 0.5, pull);
for (const [kind, key, name, far, moves] of [
  ['gloom', 'gloomape', 'the Rotback Gorilla', 9, 'jump,spores'],
  ['garden', 'thornape', 'the Bramble Gorilla', 9, 'jump,punches'],
  ['frost', 'frostknight', 'the Rime Knight', 10, 'charge,hail'],
  ['garden', 'thornknight', 'the Rose Knight', 12, 'charge,thrust'],
  ['frost', 'frostmaw', 'Frostmaw', 9, 'breath,seeds,vines'],
  ['gloom', 'gloommaw', 'Gloommaw', 12, 'dive,pull,spores'],
]) {
  const seen = await watch(kind, key, far, 16);
  const all = moves.split(',').every((move) => seen.moves.split(',').includes(move));
  check(`${name} fights in its own way (${moves}) and hurts`, all && seen.least < 20, seen);
}
const dive =
  await inPage(`const { lair } = ${JSON.stringify(caves.gloom)}; go(lair.x + 9, lair.y, lair.z); const boss = creatures.spawnCreature('gloommaw', lair.x - 6, lair.y + 0.05, lair.z, { wild: 1 }); E.mobs = [boss]; boss.cd = 0;
  const far = P.p.distanceTo(boss.p); P.fx = {}; let near = 99, least = 20; for (let i = 0; i < 40; i++) { step(0.05); near = Math.min(near, boss.p.distanceTo(new THREE.Vector3(lair.x + 9.5, lair.y, lair.z + 0.5))); least = Math.min(least, P.hp); } return { far, near, taken: 20 - least };`);
check(
  'Gloommaw dives and comes up right where you stood',
  dive.far > 13 && dive.near < 3 && dive.taken >= 8,
  dive,
);
const cold =
  await inPage(`const { playBossMove } = await import('/js/entities/boss-moves.js'); const { lair } = ${JSON.stringify(caves.frost)}; E.mobs.length = 0; const out = [];
  for (const side of [1, -1]) { go(lair.x, lair.y, lair.z + 6); const boss = creatures.spawnCreature('frostmaw', lair.x + 0.5, lair.y, lair.z + 0.5); E.mobs = [boss]; G.set.mobsBite = false; playBossMove(boss, 'breath', boss.p.clone(), new THREE.Vector3(0, 0, side), []); steps(8); out.push([20 - P.hp > 3.5, P.fx.freeze > 0]); E.mobs.length = 0; }
  G.set.mobsBite = true; return out;`);
check(
  'the breath of Frostmaw hurts and freezes who is in front of it, and nobody behind',
  JSON.stringify(cold) === '[[true,true],[false,false]]',
  cold,
);
const half =
  await inPage(`const out = {}; for (const kind of ['frost', 'gloom', 'garden']) for (const key of NATIVES[kind].bosses) { const { lair } = ${JSON.stringify(caves)}[kind]; E.mobs.length = 0; go(lair.x + 9, lair.y, lair.z);
    const boss = creatures.spawnCreature(key, lair.x, lair.y, lair.z, { wild: 1 }); boss.cd = 5; creatures.applyEffect(boss, 'freeze'); creatures.applyEffect(boss, 'shrink');
    const steady = !(boss.st.freeze > 0) && boss.s === 1; const before = count('foe'); boss.hp = boss.t.hp / 2 - 1; G.mode = 'survival'; step(0.05); out[key] = [steady, count('foe') - before >= 3, (boss.fast || 1) > 1]; }
  return out;`);
check(
  'no boss can be frozen or shrunk. Half beaten, gorillas and knights get faster and plants grow helpers',
  Object.keys(half).length === 9 &&
    Object.entries(half).every(([key, [steady, helpers, faster]]) => {
      const isPlant = ['frostmaw', 'gloommaw', 'thorntyrant'].includes(key);
      return steady && helpers === isPlant && faster === !isPlant;
    }),
  half,
);
await inPage(
  `const { lair } = ${JSON.stringify(caves.frost)}; E.mobs.length = 0; go(lair.x + 9, lair.y, lair.z); steps(25);`,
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
  drops.got.join() === '1,2,3' && /Glacier Gorilla dropped/.test(await said()),
  [drops, await said()],
);
check('and doesn\u2019t come back at once', drops.back === 0, drops);
const luck =
  await inPage(`const { gear } = NATIVES.gloom; let got = 0; const all = () => gear.reduce((n, key) => n + (P.inv[key] || 0), 0);
  for (let i = 0; i < 600; i++) { const m = creatures.spawnCreature('gloomcrawler', P.p.x, P.p.y, P.p.z); creatures.hitCreature(m, 999, null, null); }
  return all();`);
check('the others only sometimes', luck > 60 && luck < 145, luck);

const prizes =
  await inPage(`const out = {}; const { PRIZES } = await import('/js/data/natives.js'); for (const [boss, prize] of Object.entries(PRIZES)) { delete P.inv[prize]; for (let i = 0; i < 2; i++) { const m = creatures.spawnCreature(boss, P.p.x, P.p.y, P.p.z); creatures.hitCreature(m, 9999, null, null); } out[prize] = P.inv[prize]; }
  E.mobs.length = 0; return out;`);
check(
  'each boss also drops one thing that no other boss has',
  Object.keys(prizes).length === 9 && Object.values(prizes).every((many) => many === 1),
  prizes,
);
const powers =
  await inPage(`E.mobs.length = 0; const [x, y, z] = land.pocketMiddle(pocket('frost')); G.mode = 'survival'; G.set.mobsBite = false; go(x, y, z); P.yaw = 0; P.pitch = 0; P.armor = ''; P.sel = 0;
  const { hit } = await import('/js/player/tools.js'); const { hurtPlayer } = await import('/js/player/status.js');
  const row = (z2) => { const m = creatures.spawnCreature('gloomcrawler', x + 0.5, P.p.y, z + z2); m.hp = 200; return m; };
  P.bar[0] = 'w:apemaul'; let a = row(3), b = row(6); const cow = creatures.spawnCreature('cow', x + 2, P.p.y, z + 4); const cowHp = cow.hp; P.pitch = -0.2; step(0.01); hit(); const quake = [200 - a.hp, 200 - b.hp, b.v.y > 5, cowHp - cow.hp];
  E.mobs.length = 0; steps(30); P.bar[0] = 'w:snapjaw'; a = row(8); P.hp = 10; P.fx = {}; P.pitch = -0.05; step(0.01); const hp = P.hp; hit(); const bite = [200 - a.hp, a.v.z < 0, P.hp - hp];
  const hurt = (key) => { P.bar[0] = key; P.hp = 20; P.fx = {}; hurtPlayer(10, 'a test'); return 20 - P.hp; }; const guard = [hurt(null), hurt('w:knightshield')]; G.set.mobsBite = true; P.bar[0] = null; return { quake, bite, guard };`);
check(
  'the Avalanche maul also hits monsters around, and leaves a cow alone',
  powers.quake[0] >= 15 && powers.quake[1] >= 8 && powers.quake[2] && powers.quake[3] === 0,
  powers,
);
check(
  'the Snapjaw bites from far away, drags to you and heals you',
  powers.bite[0] >= 9 && powers.bite[1] && powers.bite[2] >= 1.4,
  powers,
);
check(
  'the Knight\u2019s shield stops most of a hit',
  powers.guard[0] === 10 && Math.abs(powers.guard[1] - 3) < 0.01,
  powers,
);

const spread =
  await inPage(`const [x, y, z] = land.pocketMiddle(pocket('frost')); G.mode = 'survival'; G.set.mobsBite = false; P.armor = ''; P.sel = 0; const { hit } = await import('/js/player/tools.js'); const out = {};
  for (const [key, first, second] of [['halberdice', [0, 4], [2, 7]], ['rotfist', [0, 3], [2, 4]], ['bramblefists', [0, 3], [0, 8]], ['roselance', [0, 6], [-2, -2]], ['breathbloom', [1, 6], [-1, 8]], ['mawbulb', [1, 9], [-2, 15]]]) {
    E.mobs.length = 0; go(x, y, z); P.yaw = 0; P.pitch = -0.15; steps(5); const put = ([dx, dz], kind = 'gloomcrawler') => { const m = creatures.spawnCreature(kind, x + 0.5 + dx, P.p.y, z + 0.5 + dz); m.hp = 200; m.order = { do: 'stay' }; return m; };
    const a = put(first), b = put(second), cow = put([-1, 5], 'cow'); P.bar[0] = 'w:' + key; P.cool = 0; step(0.01); hit(); for (let i = 0; i < 90; i++) { step(0.05); P.hp = 20; } out[key] = [200 - a.hp, 200 - b.hp, 200 - cow.hp].map((n) => Math.round(n)); }
  G.set.mobsBite = true; P.bar[0] = null; E.mobs.length = 0; return out;`);
check(
  'the prizes of the six others reach a second monster too, each in its own way, and never a cow',
  Object.values(spread).every(([a, b, cow]) => a >= 7 && b >= 5 && cow === 0),
  spread,
);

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
