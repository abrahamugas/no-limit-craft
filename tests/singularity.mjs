/*
 * Singularity for one player: potions, marks, Future Sight and being a Demon.
 *
 * How: keys and boxes are used for real on the stone floor of tests/snow-arena.mjs. Run with
 *   `node tests/singularity.mjs`. What happens between players is in tests/singularity-friends.mjs.
 * Careful: checks build on each other.
 */
import { page, check, tick, state, run, say, said, key, arena, spawn, finish } from './snow-arena.mjs';

const mod = (path) => `(await import('/js/${path}'))`;
const inside = (code) => page.evaluate(`(async () => { const { G, P, W, E, S } = window.__nlc; ${code} })()`);
const near = (a, b, by = 0.6) => Math.abs(a - b) < by;
const press = (text) => page.click(`#modal button:has-text("${text}")`);
const closed = () => page.evaluate(() => document.querySelector('#modal').hidden);
const box = async (code) => {
  await run(
    'P.fx["move0:singularity"] = P.fx["move1:singularity"] = P.fx["move2:singularity"] = P.fx["move3:singularity"] = 0',
  );
  await key(code);
};
const drink = async (potion, who = '') => {
  await box('KeyZ');
  await page.fill('#potion', potion);
  await page.fill('#potion-who', who);
  await press('Brew it');
  await tick(1);
};

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await say('survival mode');
await run('G.set.nightMobs = false; G.time = 0.2;');
await arena();

// ---- getting it ----
await say('make me operator');
await say('give me singularity');
check('only a headmaster can give it', !(await state('P.powers.length')) && /headmaster/i.test(await said()));
await say('make me headmaster');
await say('give me singularity');
check(
  '"give me singularity" gives it, at level 1',
  (await state('P.powers[0]?.key + P.powers[0]?.level')) === 'singularity1',
);
const words = await inside(`const { readPower } = ${mod('data/powers.js')};
  return [readPower('singularity').power.key, readPower('black hole')?.power?.key];`);
check(
  'its name is understood, and others stay ordinary words',
  words[0] === 'singularity' && words[1] !== 'singularity',
  words,
);

// ---- reading potions ----
const read = await inside(`const { readPotion, POTION_IDEAS } = ${mod('data/potions.js')};
  const { EFFECTS, GOOD, BAD, cleanEffects, limitPotion } = ${mod('data/effects.js')};
  const of = (text) => (readPotion(text)?.effects || []).slice().sort().join();
  return { speed: of('a potion of speed'), fire: of('fire resistance'), two: of('jump and poison'),
    bad: of('all the bad effects') === BAD.slice().sort().join(),
    all: ['God Potion', 'super', 'a super potion', 'ultimate', 'everything good', 'all good effects', 'the best potion', 'luck', 'op',
      'speed jump strength'].filter((text) => !readPotion(text)?.tooMuch),
    superSpeed: of('super speed'), limited: limitPotion([...GOOD, 'poison']).join(),
    unknown: readPotion('zorble'), empty: readPotion('a potion of'), strange: readPotion('constructor'),
    ideas: POTION_IDEAS.filter((idea) => !readPotion(idea) || readPotion(idea).unknown),
    keys: Object.keys(EFFECTS).filter((key) => !readPotion(key)?.effects.includes(key)),
    clean: cleanEffects(['speed', 'speed', 'toString', 4, 'nope']).join() };`);
check(
  'potions are read from plain words',
  read.speed === 'speed' && read.fire === 'fireproof' && read.two === 'jump,poison' && read.bad,
  read,
);
check(
  'no potion does everything, whatever it is called',
  !read.all.length && read.superSpeed === 'speed' && read.limited === 'speed,jump,poison',
  read,
);
check('every idea and every effect is understood', !read.ideas.length && !read.keys.length, read);
check(
  'unknown words are left for Claude',
  read.unknown?.unknown &&
    read.empty === null &&
    read.strange?.unknown &&
    !read.strange.effects.length &&
    read.clean === 'speed',
  read,
);

// ---- the Potion Table ----
await drink('speed');
check('Z brews a potion for yourself', await state('P.effects.speed > 55'), await state('P.effects'));
check('and the box closes', await closed());
check(
  'the screen lists it',
  /Speed \d+ s/.test(await state(`document.querySelector('#effects').textContent`)),
);
const distance = async () => {
  // Two presses of W soon after each other are a sprint.
  await page.waitForTimeout(400);
  const from = await state('P.p.z');
  await page.keyboard.down('KeyW');
  await tick(20);
  await page.keyboard.up('KeyW');
  const gone = (await state('P.p.z')) - from;
  await arena();
  return gone;
};
const fast = await distance();
await run('P.effects = {}');
const usual = await distance();
await drink('slowness', 'me');
const slow = await distance();
check('speed and slowness change how fast you walk', fast > usual * 1.4 && slow < usual * 0.7, [
  fast,
  usual,
  slow,
]);
await run('P.effects = {}');
await drink('dizziness');
check('dizziness turns the keys around', (await distance()) < -1);
await run('P.effects = {}');
await drink('zorble');
check(
  'a word it can’t read says so and stays open',
  !(await closed()) && /doesn.t know|couldn.t look/.test(await page.textContent('#modal')),
);
await page.fill('#potion-who', 'nobody');
await page.fill('#potion', 'speed');
await press('Brew it');
check(
  'so does a player who isn’t here',
  !(await closed()) && /no “nobody”/.test(await page.textContent('#modal')),
);
await press('Back to game');
await run('P.hp = 9');
await drink('full health');
check('healing works at once', await state('P.hp === 20 && !Object.keys(P.effects).length'));
await drink('flight');
check(
  'no potion makes anybody fly',
  !(await closed()) &&
    /can make anybody fly/.test(await page.textContent('#modal')) &&
    !(await state('Object.keys(P.effects).length')),
);
await press('Back to game');
await arena();
await drink('strength');
await spawn('sheep', 200.5, 203);
const loss = async () =>
  inside(`const { hitCreature } = ${mod('entities/creatures.js')};
    const sheep = E.mobs[0]; sheep.hp = 100; hitCreature(sheep, 5, null, null); return 100 - sheep.hp;`);
const strong = await loss();
await run('P.effects = { weak: 9 }');
check('strength and weakness change your hits', near(strong, 9, 0.1) && near(await loss(), 2.5, 0.1), strong);
const wound = (effects) =>
  inside(`const { hurtPlayer } = ${mod('player/status.js')};
    P.effects = ${effects}; P.hp = 20; P.fx.safe = 0; hurtPlayer(4, 'a test'); return 20 - P.hp;`);
check(
  'stone skin and glass skin change what hits do to you',
  near(await wound('{ guard: 9 }'), 2, 0.1) && near(await wound('{ fragile: 9 }'), 6.4, 0.1),
);
await arena();
await run('P.effects = {}');
await drink('super');
check(
  'the Potion Table refuses them',
  !(await closed()) &&
    /No potion does everything/.test(await page.textContent('#modal')) &&
    !(await state('Object.keys(P.effects).length')),
);
await press('Back to game');
await drink('freezing');
const held = await state('P.fx.freeze');
await run('P.fx.freeze = 0');
await drink('freezing');
check('freezing holds you, but not again and again', held > 3 && !(await state('P.fx.freeze > 0')), held);
await arena();
await drink('poison');
await tick(1);
const poisoned = await state('P.hp');
await tick(200);
check('poison takes health', (await state('P.hp')) < poisoned - 7, await state('P.hp'));
await tick(300);
check(
  'and can knock you out, which ends it',
  /bonked by your own potion/.test((await state('window.__said')).join()) &&
    (await state('!P.effects.poison && P.hp > 19')),
  await state('[P.hp, P.effects]'),
);
await arena();
const night =
  await inside(`G.time = 0.75; window.__nlc.step(0.05); const { sunLight } = ${mod('world/sky.js')};
  const dark = sunLight.intensity; P.effects.sight = 5; window.__nlc.step(0.05); window.__nlc.step(0.05);
  const lit = sunLight.intensity; P.effects = {}; G.time = 0.2; window.__nlc.step(0.05); return [dark, lit];`);
check('night sight lights up the night', night[1] > night[0] * 2, night);

// ---- the Marked Teleporter ----
await arena();
await box('KeyX');
await page.fill('#mark-name', 'Tower');
await press('Mark it');
await run('P.p.set(230.5, 61, 210.5)');
await tick(2);
await box('KeyX');
await page.fill('#mark-name', 'Farm');
await press('Mark it');
check('X marks spots with names', (await state('P.marks.map((m) => m.n).join()')) === 'Tower,Farm');
await box('KeyX');
await page.fill('#mark-where', 'tow');
await press('Send');
await tick(2);
check(
  'X sends you to a spot',
  near(await state('P.p.x'), 200.5) && near(await state('P.p.z'), 200.5),
  await state('P.p'),
);
await box('KeyX');
await page.fill('#mark-where', 'moon');
await press('Send');
check(
  'an unknown spot says so',
  !(await closed()) && /no spot called/.test(await page.textContent('#modal')),
);
await page.locator('#modal button:text-is("Farm")').first().click();
await tick(2);
check('tapping a spot is enough', near(await state('P.p.x'), 230.5), await state('P.p'));
// Far out, where the land is made in pieces.
await say('teleport to -900 70 1500');
await box('KeyX');
await page.fill('#mark-name', 'Edge');
await press('Mark it');
const edge = await state('P.marks.at(-1).p');
await run('P.p.set(200.5, 61, 200.5)');
await tick(2);
await box('KeyX');
await page.fill('#mark-where', 'edge');
await press('Send');
check(
  'a spot far out in the big world works too',
  near(edge[0], -900, 2) && near(await state('P.p.x'), edge[0]) && near(await state('P.p.z'), edge[2]),
  [edge, await state('P.p')],
);
await tick(2);
await run('P.marks.pop(); P.p.set(230.5, 61, 210.5)');
const saved =
  await run(`window.__nlc.saveWorld(); const { world } = G; window.__nlc.quitToMenu(); window.__nlc.playWorld(world);
  return P.marks.map((m) => m.n).join();`);
check('spots are saved with the world', saved === 'Tower,Farm', saved);
await arena();
await box('KeyX');
await page.locator('#modal button:text-is("Farm")').nth(1).click();
check(
  'a spot can be forgotten',
  (await state('P.marks.map((m) => m.n).join()')) === 'Tower',
  // Fails about once in fifty runs, as if the click went nowhere. This says what the page looked like.
  await state(`[P.marks.map((m) => m.n).join(), document.querySelector('#modal').hidden, document.hasFocus(),
    document.activeElement?.outerHTML.slice(0, 80), document.pointerLockElement?.id, document.querySelector('#modal').textContent]`),
);
await press('Back to game');

// ---- Future Sight ----
const bite = `const { foresee, stepEye } = ${mod('player/eye.js')}; const foe = E.mobs[0];`;
await arena();
await spawn('zombie', 200.5, 202.5);
await run('E.mobs[0].yaw = Math.PI;');
await box('KeyC');
check('C starts Future Sight for a minute', (await state('P.fx.foresight')) > 59);
const dodge = await inside(`${bite}
  const hits = foresee(foe, { p: foe.p, n: 'Mumbler', stays: () => true });
  const to = Math.atan2(foe.p.x - P.p.x, foe.p.z - P.p.z);
  return { hits, z: P.p.z, frozen: foe.st.freeze > 0, facing: Math.abs(Math.sin(P.yaw - to)) < 0.05 && Math.cos(P.yaw - to) > 0.9,
    slow: S.danger };`);
check('a hit misses and you are behind them', !dodge.hits && dodge.z > 203.5, dodge);
check('looking at them, and they can’t move', dodge.facing && dodge.frozen, dodge);
const blow = await inside(
  `const { aimCreature } = window; const foe = E.mobs[0]; const hp = foe.hp; P.cool = 0; return hp;`,
);
await run('P.cool = 0');
await key('KeyQ');
await tick(3);
check('your next click hits them', (await state('E.mobs[0] ? E.mobs[0].hp : 0')) < blow, blow);
const nobody = await inside(`const { seeComing } = ${mod('player/eye.js')}; P.fx.dodged = 0; let landed = 0;
  seeComing('Explosion', () => landed++, { p: P.p.clone(), isHit: () => true });
  P.fx.dodged = 0; seeComing('Frost Realm', () => (landed += 10), { p: P.p, isHit: () => true, key: 'realm 4' });
  return landed;`);
check('an explosion only misses, and a realm is no hit', nobody === 10, nobody);
const wall = await inside(`${bite} E.mobs[0] || window.__nlc.spawn('zombie', 200.5, 61, 202.5);
  const it = E.mobs[0]; it.p.set(200.5, 61, 202.5); it.yaw = Math.PI; P.p.set(200.5, 61, 200.5); P.fx.dodged = 0;
  for (let x = 190; x < 212; x++) for (let y = 61; y < 66; y++) W.vox[x + 203 * 384 + y * 147456] = 3;
  foresee(it, { p: it.p, n: 'x', stays: () => true });
  const z = P.p.z; for (let x = 190; x < 212; x++) for (let y = 61; y < 66; y++) W.vox[x + 203 * 384 + y * 147456] = 0;
  return z;`);
check('nobody ends up inside or behind a wall', wall < 203, wall);

// with the energy eye
await say('give me the energy eye');
await arena();
await spawn('zombie', 200.5, 202.5);
const both =
  await inside(`${bite} E.mobs[0].yaw = Math.PI; P.fx.foresight = 60; const { slowText, clearDanger } = ${mod('player/eye.js')};
  clearDanger(); window.__nlc.step(0.05); const before = slowText();
  P.p.set(200.5, 61, 200.5); P.fx.dodged = 0;
  const hits = foresee(E.mobs[0], { p: E.mobs[0].p, n: 'x', stays: () => true }); window.__nlc.step(0.05);
  return { before, hits, z: P.p.z, after: slowText() };`);
check(
  'with the energy eye, slow motion starts in the same moment',
  !both.hits && both.z > 203 && !both.before && /Slow motion/.test(both.after),
  both,
);
await say('take away my energy eye power');
const off = await inside(
  `${bite} P.fx.foresight = 0; P.fx.dodged = 0; return foresee(E.mobs[0], { p: E.mobs[0].p, n: 'x', stays: () => true });`,
);
check('without Future Sight hits land again', off === true);

// ---- a teacher ----
await say('take me to the singularity class');
check(
  '"take me to the singularity class" goes there and takes no power away',
  await state('P.p.y < 12 && P.powers.length > 0'),
);
const lesson =
  await inside(`const { goToClass } = ${mod('player/class-travel.js')}; const { startDuel } = ${mod('player/duel.js')};
  const teacher = E.teachers.find(({ entry }) => entry.key === 'singularity'); goToClass(teacher.entry); window.__nlc.step(0.05);
  const door = { y: P.p.y, z: P.p.z, yaw: P.yaw, tz: teacher.p.z, sees: !!teacher.g };
  startDuel(teacher); for (let i = 0; i < 70; i++) window.__nlc.step(0.05);
  P.fx.foresight = 60; let low = 20; for (let i = 0; i < 500 && E.duel; i++) { window.__nlc.step(0.05); low = Math.min(low, E.duel?.hp ?? 0); }
  const going = !!E.duel; const { stopDuel } = ${mod('player/duel.js')}; stopDuel();
  return { door, low, going };`);
check(
  'the class is in the basement, and you come in looking at the teacher',
  lesson.door.y < 12 &&
    lesson.door.z > lesson.door.tz &&
    Math.cos(lesson.door.yaw) < -0.9 &&
    lesson.door.sees,
  lesson,
);
check('Future Sight works against a teacher too', lesson.low === 20 && lesson.going, lesson);
await arena();

// ---- Demon ----
await box('KeyH');
check('H waits for level 10', (await closed()) && /level 10/.test(await said()));
await say('set my singularity power to level 10');
await box('KeyH');
await press('Make a Demon');
check('a name is needed', !(await closed()));
await page.fill('#demon-who', 'me');
await press('Make a Demon');
await tick(2);
check(
  'H makes a Demon with every good effect',
  await inside(`const { hasEffect } = ${mod('player/effects.js')}; const { GOOD, BAD } = ${mod('data/effects.js')};
    return GOOD.every(hasEffect) && !BAD.some(hasEffect);`),
);
const flies = await inside(`const { mayFly } = ${mod('player/status.js')}; const { mode } = G;
  G.mode = 'survival'; const may = !!mayFly(); G.mode = mode; return may;`);
check('but a Demon can’t fly', !flies);
check(
  'its waiting time is about 36 seconds',
  near(await state('P.fx["move3:singularity"]'), 36, 1),
  await state('P.fx["move3:singularity"]'),
);
await tick(1300);
check(
  'it goes on, and the screen shows the time left',
  /Demon 8:5\d/.test(await state(`document.querySelector('#effects').textContent`)),
);
await arena();
await spawn('sheep', 200.5, 203);
await run('E.mobs[0].hp = 60');
await loss();
check('a creature that a Demon hits is cursed', await state('E.mobs[0].st.core > 0 && E.mobs[0].ivy'));
await say('stop being a demon');
check(
  '"stop being a demon" ends it',
  !(await state('G.world.demons.length')) && /not a Demon any more/.test(await said()),
);
await box('KeyH');
await page.fill('#demon-who', 'me');
await press('Make a Demon');
await inside(`const { drainPlayer } = ${mod('player/status.js')}; drainPlayer(50, 'a test');`);
await tick(2);
check('being knocked out ends it', !(await state('G.world.demons.length')));
// From a world of an older version, without seconds.
await run('G.world.demons = [[window.__nlc.store.player, "x"]]');
await tick(1);
check('ten minutes are the most', near(await state('G.world.demons[0][2]'), 600, 3));
await run('G.world.demons[0][2] = 1');
await tick(10);
check('it is not over early', await state('G.world.demons.length === 1'));
await tick(12);
check(
  'it ends by itself',
  !(await state('G.world.demons.length')) && /not a Demon any more/.test(await said()),
);

// ---- how it looks ----
const looks =
  await inside(`const { drawEffects } = ${mod('entities/singularity-look.js')}; const { modelParts } = ${mod('entities/models.js')};
  const model = new THREE.Group(); const before = modelParts.size;
  drawEffects(model, true, ['speed', 'poison'], 1); const on = model.children.length; const parts = modelParts.size;
  drawEffects(model, false, [], 2);
  return { on, parts: parts - before, off: model.children.length, left: modelParts.size - before };`);
check('horns and cubes come and go', looks.on === 2 && looks.parts > 10 && !looks.off && !looks.left, looks);
await say('realistic mode');
await run(
  'S.third = true; P.effects = { speed: 9, blind: 9 }; G.world.demons = [[window.__nlc.store.player, "x"]];',
);
await tick(3);
check('it draws in realistic graphics as well', (await state('S.me.children.length')) > 10);
await finish();
