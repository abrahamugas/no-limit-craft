/*
 * Alchemy for one player: making things out of the ground, the fists, the mending circle and the golden circle.
 *
 * How: keys and boxes are used for real on the stone floor of tests/snow-arena.mjs, made thicker so that there is
 *   ground to use. Run with `node tests/alchemy.mjs`. What happens between players is in tests/alchemy-friends.mjs.
 * Careful: checks build on each other.
 */
import { page, check, tick, state, run, say, said, key, arena, spawn, finish } from './snow-arena.mjs';

const mod = (path) => `(await import('/js/${path}'))`;
const inside = (code) => page.evaluate(`(async () => { const { G, P, W, E, S } = window.__nlc; ${code} })()`);
const ready = () =>
  run(
    'P.fx["move0:alchemy"] = P.fx["move1:alchemy"] = P.fx["move2:alchemy"] = P.fx["move3:alchemy"] = 0; P.v.set(0, 0, 0);',
  );
const make = async (text) => {
  await ready();
  await key('KeyZ');
  await page.fill('#snow', text);
  await page.click('#modal button:has-text("Make it")');
  await tick(2);
};
/** Right click. The first one can go into catching the mouse. */
const place = async () => {
  for (let i = 0; i < 4 && /is ready/.test(await said()); i++) {
    await page.mouse.click(240, 150, { button: 'right' });
    await page.waitForTimeout(60);
    await tick(1);
    if (await page.isVisible('#build-it')) {
      await page.click('#build-it');
      break;
    }
  }
};
/** Ground of stone and soil from y 50 to 60 that nobody has changed. */
const ground = async () => {
  await arena(-0.35);
  await run(`for (let x = 160; x < 241; x++) for (let z = 160; z < 241; z++) for (let y = 50; y < 61; y++) {
    const i = at(x, y, z); W.vox[i] = y > 57 ? 2 : 3; }
    for (const i of [...W.edits.keys()]) W.edits.delete(i);`);
};
const count = () =>
  run(`const c = {}; for (let x = 160; x < 241; x++) for (let z = 160; z < 241; z++) for (let y = 50; y < 90; y++) {
    const b = window.__nlc.getB(x, y, z); if (b) c[b] = (c[b] || 0) + 1; } return c;`);
const total = (counts) => Object.values(counts).reduce((sum, n) => sum + n, 0);
const picture = () =>
  run(`let h = 7; for (let x = 150; x < 251; x++) for (let z = 150; z < 251; z++)
  for (let y = 40; y < 90; y++) h = Math.imul(h ^ W.vox[at(x, y, z)], 16777619); return h >>> 0;`);

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await say('survival mode');
await run('G.set.nightMobs = false; G.time = 0.2;');

// ---- getting it ----
await say('make me operator');
await say('give me alchemy');
check(
  'only a headmaster can give it',
  !(await state('P.powers.length')) && /headmaster/i.test(await said()),
  await said(),
);
await say('make me headmaster');
await say('give me alchemy');
check('"give me alchemy" gives it', (await state('P.powers[0]?.key')) === 'alchemy', await said());

// ---- words ----
const words = await inside(`const { realItem } = ${mod('player/alchemy-ground.js')};
  const { isClearAlchemy } = ${mod('player/snow-building.js')};
  const { isFreeCommand } = ${mod('player/golden.js')};
  return { items: ['a sword', 'make me a bow', 'axe', 'battle axe', 'wooden club', 'a suit of armor', 'slate suit',
      'giant sword', 'spark sword', 'castle', 'a stone bridge', 'comet suit'].map(realItem).join(),
    clear: ['clear my alchemy', 'undo all my alchemy', 'remove my alchemy builds', 'take away my alchemy'].map(isClearAlchemy).join(),
    free: ['free everyone', 'free me', 'free the statues', 'free cookies'].map(isFreeCommand).join() };`);
check(
  'words for a real weapon or suit are told from words for a building',
  words.items === 'w:sword,w:bow,w:axe,w:axe,w:club,a:max,a:slate,,,,,',
  words,
);
check(
  '"clear my alchemy" and "free everyone" are understood',
  words.clear === 'true,true,true,false' && words.free === 'true,true,true,false',
  words,
);

// ---- Z ----
await ground();
const before = await count();
const drawn = await picture();
await make('castle');
check('Z holds a design ready', /ready/i.test(await said()), await said());
await place();
await tick(4);
check('the circle says what it takes', /takes \d+ blocks/.test(await said(3)), await said(3));
await tick(260);
const after = await count();
check('it is finished', /finished/.test(await said()), await said());
check('nothing comes from nothing: there are as many blocks as before', total(before) === total(after), [
  before,
  after,
]);
check(
  'and only of the kinds that were there',
  Object.keys(after).every((id) => before[id]),
  after,
);
const high =
  await run(`let n = 0; for (let x = 160; x < 241; x++) for (let z = 160; z < 241; z++) for (let y = 61; y < 90; y++)
  n += !!W.vox[at(x, y, z)]; return n;`);
check('the castle stands on the ground', high > 200, high);
const floating =
  await run(`let n = 0; for (let x = 161; x < 240; x++) for (let z = 161; z < 240; z++) for (let y = 51; y < 60; y++)
  if (!W.vox[at(x, y, z)] && W.vox[at(x, y + 1, z)] && y < 59) n++; return n;`);
check('the hole is open at the top', floating === 0, floating);
await say('clear my alchemy', 3);
check('"clear my alchemy" puts everything back', (await picture()) === drawn, await said());
check('and the power is still there', (await state('P.powers[0]?.key')) === 'alchemy');
// Further away: blocks next to somebody are left out, and the tower would stand right in front of the player.
await run('P.pitch = -0.2;');
await make('tower');
await place();
await tick(260);
check(
  'the same ground can be used again',
  total(await count()) === total(before) && (await picture()) !== drawn,
  await said(),
);
await say('undo', 3);
check('"undo" fills the hole again', (await picture()) === drawn, await said());

// Ground that somebody built.
await run(`for (let x = 160; x < 241; x++) for (let z = 160; z < 241; z++) {
  W.vox[at(x, 60, z)] = 4; W.edits.set(at(x, 60, z), 4); }`);
const built = await count();
await make('castle');
await place();
await tick(4);
check(
  'what somebody built is never taken',
  /isn.t enough/.test(await said()) && total(await count()) === total(built),
  await said(),
);
await run('for (const i of [...W.edits.keys()]) W.edits.delete(i);');
await ground();
await make('sword');
check(
  'a sword is a real one',
  (await state(`P.inv['w:sword']`)) >= 1 && /Sword/.test(await said()),
  await said(),
);
check('and costs eight blocks', total(before) - total(await count()) === 8, total(await count()));
await tick(60);

// ---- X ----
await ground();
await run('P.pitch = 0;');
await spawn('zombie', 200.5, 208.5);
await spawn('zombie', 200.5, 204);
await spawn('zombie', 212.5, 200.5);
await tick(3);
const land = await picture();
const hp = () => run('return E.mobs.map((m) => m.hp / m.t.hp);');
const full = await hp();
await ready();
await key('KeyX');
await tick(3);
const hurt = await hp();
check('X hurts whoever you aim at', hurt[1] < full[1], [full, hurt]);
check('but nobody at the side', await run(`return E.mobs.some((m) => m.p.x > 208 && m.hp === m.t.hp);`));
check('there is a fist', (await inside(`return ${mod('entities/ground-fists.js')}.fistCount();`)) > 0);
await tick(80);
check(
  'it goes back into the ground',
  (await inside(`return ${mod('entities/ground-fists.js')}.fistCount();`)) === 0,
);
check('and leaves the land as it was', (await picture()) === land);

// ---- C ----
await ground();
await run(`P.hp = 5; G.set.regen = false;`);
await inside(`const { setBlocks } = ${mod('world/edits.js')};
  const at = (x, y, z) => x + z * 384 + y * 147456;
  const list = []; for (let x = 202; x < 206; x++) for (let z = 199; z < 203; z++) list.push([at(x, 60, z), 0]);
  setBlocks(list, 0, true);`);
const broken = total(await count());
await ready();
await key('KeyC');
await tick(130);
check('C puts back what was broken', total(await count()) === broken + 16, [broken, total(await count())]);
check('and heals', (await state('P.hp')) > 13, await state('P.hp'));

// ---- H ----
await ground();
await run(`P.powers[0].level = 10; P.pitch = 0;`);
await spawn('zombie', 204.5, 208.5);
await spawn('zombie', 200.5, 218.5);
await spawn('zombie', 200.5, 236.5);
await tick(3);
await ready();
await key('KeyH');
await tick(60);
const golds = await run('return E.mobs.slice(0, 3).map((m) => m.gold);');
check('H turns creatures in the circle to gold, and none outside', golds.join() === '3,3,0', golds);
const spots = await run('return E.mobs.slice(0, 2).map((m) => m.p.toArray().join());');
await tick(60);
check(
  'statues stay where they are',
  (await run('return E.mobs.slice(0, 2).map((m) => m.p.toArray().join());')).join() === spots.join(),
);
const looksGold =
  await run(`const g = E.mobs[0].g; let n = 0, all = 0; g.traverse((o) => { if (o.isMesh) { all++;
  n += o.material.specular ? 1 : 0; } }); return [n, all];`);
check('they look like gold', looksGold[0] > 0 && looksGold[0] === looksGold[1], looksGold);
await inside(
  `const { hitCreature } = ${mod('entities/creatures.js')}; E.mobs[0].st.chip = 0; hitCreature(E.mobs[0], 50);`,
);
await tick(8);
check(
  'one hit only cracks the gold',
  (await run('return E.mobs[0].gold;')) === 2 && (await run('return E.mobs[0].hp === E.mobs[0].t.hp;')),
);
await inside(`const { hitCreature } = ${mod('entities/creatures.js')}; hitCreature(E.mobs[0], 50);`);
await tick(8);
await inside(`const { hitCreature } = ${mod('entities/creatures.js')}; hitCreature(E.mobs[0], 50);`);
await tick(2);
check(
  'three hits free it, unhurt',
  await run('return E.mobs[0].gold === 0 && E.mobs[0].hp === E.mobs[0].t.hp;'),
);
check(
  'and it looks as before',
  await run(
    `let n = 0; E.mobs[0].g.traverse((o) => { n += o.isMesh && o.material.specular && o.material.emissiveIntensity === 0.5 ? 1 : 0; }); return n === 0;`,
  ),
);
await say('free everyone', 3);
check('"free everyone" frees the others', await run('return E.mobs.every((m) => !m.gold);'), await said());

// ---- yourself ----
await run('E.mobs.length = 0;');
await inside(`${mod('player/golden.js')}.turnMeToGold('Sam');`);
await page.keyboard.down('KeyW');
await tick(20);
const spot = await state('[P.p.x, P.p.z, !!P.gold]');
await page.keyboard.up('KeyW');
check('a golden player can\u2019t walk', spot.join() === '200.5,200.5,true', spot);
await inside(`${mod('player/status.js')}.hurtPlayer(9, 'a test');`);
check('and can\u2019t be hurt', await state('P.hp >= 20'), await state('P.hp'));
await say('free me', 2);
check('the headmaster can say "free me"', !(await state('!!P.gold')), await said());
await inside(`${mod('player/golden.js')}.turnMeToGold('Sam');`);
await tick(80);
check('alone in the world the gold lets go by itself', !(await state('!!P.gold')), await said());

// ---- saved with the world ----
await run('P.gold = null; P.p.set(200.5, 61, 200.5);');
await spawn('cow', 204.5, 206.5);
const saved = await inside(`const { turnToGold } = ${mod('entities/gold.js')};
  turnToGold(E.mobs.at(-1)); window.__nlc.saveWorld(); const world = JSON.parse(JSON.stringify(G.world));
  window.__nlc.quitToMenu(); window.__nlc.playWorld(world); for (let i = 0; i < 5; i++) window.__nlc.step(0.05);
  return E.mobs.filter((m) => m.gold > 0).map((m) => m.k + m.gold + m.owner);`);
check('a statue is still one after the world is opened again', saved.join() === 'cow30', saved);

// ---- a big thing ----
const slow = await inside(`const { takeGround } = ${mod('player/alchemy-ground.js')};
  const start = performance.now(); const got = takeGround([185, 185, 215, 215], P.p.y | 0, 9000);
  return { ms: performance.now() - start, got: got?.length };`);
check('finding the ground for the biggest build takes no time', slow.ms < 400, slow);

// ---- H while the energy eye slows down time ----
await ground();
await say('give me the energy eye');
await spawn('zombie', 204.5, 208.5);
await tick(3);
await ready();
await key('KeyJ');
await tick(2);
await key('KeyH');
await tick(60);
check('slow motion with J holds the golden circle back', await run('return !E.mobs[0].gold;'));
await key('KeyJ');
await tick(60);
check(
  'and it goes on afterwards',
  await run('return E.mobs[0].gold === 3;'),
  await run('return E.mobs[0].gold;'),
);

await finish();
