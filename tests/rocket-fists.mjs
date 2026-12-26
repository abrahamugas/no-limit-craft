/*
 * Rocket Fists test: loading, shooting, explosions, holes and the giant rocket.
 *
 * What: checks the power the way a player meets it. tests/rocket-friends.mjs has the part with two players.
 * How: see tests/snow-arena.mjs. Run with `node tests/rocket-fists.mjs`. Prints one line per check and exits with
 *   code 1 if any failed. ROCKET_PICTURES=folder also saves pictures of the fists, rockets and explosions.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, spawn, state, tick } from './snow-arena.mjs';

const pictures = process.env.ROCKET_PICTURES;
const shot = async (name) => pictures && page.screenshot({ path: `${pictures}/${name}.png` });

// ---- choosing it ----
await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
await page.click('.pc:has-text("Rocket Fists")');
await tick();
check(
  'anybody can choose Rocket Fists at the PowerSchool',
  (await state('P.powers[0]?.key + P.powers[0]?.level')) === 'rocketfists1',
);
await say('survival mode');
await say('make me headmaster');
await arena(-0.05);

// ---- loading ----
const flying = () => state('E.rockets.map((r) => r.type).join()');
const reload = async () => {
  await run('P.cool = 0; P.fx = {}; P.fists = null;');
  await page.evaluate(async () => (await import('/js/entities/rockets.js')).clearRockets());
};
/** Blocks of the arena's floor that are gone. */
const holes = () =>
  state(`(() => { let n = 0; for (let x = 170; x < 231; x++) for (let z = 170; z < 235; z++)
    if (!W.vox[at(x, 60, z)]) n++; return n; })()`);
await key('KeyQ');
await tick(1);
check('without a loaded rocket you hit as always', (await flying()) === '');
for (const [code, type, name] of [
  ['KeyZ', 'quick', 'Quick rocket'],
  ['KeyX', 'middle', 'Grenade rocket'],
  ['KeyC', 'heavy', 'Heavy rocket'],
]) {
  await reload();
  await key(code);
  await tick(1);
  check(
    `${code} loads the ${name} and shoots nothing yet`,
    (await flying()) === '' && (await said()).startsWith(name),
  );
  await key('KeyQ');
  await tick(2);
  check('the hit button shoots it', (await flying()) === type, await flying());
  await key('KeyQ');
  await tick(1);
  check('and then it has to reload', (await flying()) === type, await flying());
  await shot(type);
}
check(
  'the panel shows which one is loaded',
  (await page.textContent('#pow .mv.loaded')).includes('Heavy rocket'),
);
await reload();
await key('KeyC');
await tick(1);
await run('P.fx = {}');
await key('KeyC');
await tick(1);
check('the same key again puts the fists down', (await state('P.fists')) === null);
await run('P.fx = {}');
await key('KeyC');
await key('Digit2');
await tick(1);
check('and so does another hotbar slot', (await state('P.fists')) === null);

// ---- explosions ----
const hurtBy = {};
const dug = {};
for (const [code, type] of [
  ['KeyZ', 'quick'],
  ['KeyX', 'middle'],
  ['KeyC', 'heavy'],
]) {
  await arena(-0.05);
  await reload();
  await run(`for (const [x, z] of [[200.5, 214], [203.8, 214], [206.6, 214], [212.5, 214]]) {
    const m = window.__nlc.spawn('bear', x, 61, z, { hp: 400 }); m.order = { do: 'stay' }; }`);
  await key(code);
  await key('KeyQ');
  await tick(30);
  // wild bears walk by now and then; they have far less health than the four above
  hurtBy[type] = await state('E.mobs.filter((m) => m.k === "bear" && m.hp > 300 && m.hp < 400).length');
  check(
    `the ${type} rocket explodes and does not hurt you`,
    (await state('P.hp')) === 20 && !(await flying()),
  );
}
check(
  'bigger rockets reach further, and none reaches everybody',
  hurtBy.quick === 1 && hurtBy.middle === 2 && hurtBy.heavy === 3,
  hurtBy,
);
for (const [code, type] of [
  ['KeyZ', 'quick'],
  ['KeyX', 'middle'],
  ['KeyC', 'heavy'],
]) {
  await arena(-0.05);
  await reload();
  const wall =
    'for (let x = 190; x < 211; x++) for (let y = 61; y < 72; y++) for (let z = 210; z < 216; z++)';
  await run(`${wall} W.vox[at(x, y, z)] = 3;`);
  await key(code);
  await key('KeyQ');
  await tick(16);
  await shot(`hole-${type}`);
  dug[type] = await run(`let n = 0; ${wall} if (!W.vox[at(x, y, z)]) n++; return n;`);
}
console.log(`     blocks blown out of a wall: ${JSON.stringify(dug)}`);
check(
  'bigger rockets dig bigger holes',
  dug.quick > 0 && dug.middle > dug.quick && dug.heavy > dug.middle,
  dug,
);
await arena(-1.5);
await reload();
await key('KeyX');
await key('KeyQ');
await tick(3);
check('shooting at your own feet is safe', (await state('P.hp')) === 20 && !(await flying()));

// ---- what stays whole ----
await arena(-0.5);
await reload();
const things = await run(`const chest = BLOCKS.findIndex((b) => b && /^Chest$/i.test(b.n));
  const door = BLOCKS.findIndex((b) => b && b.door); const portal = BLOCKS.findIndex((b) => b && b.act === 'portal');
  W.vox[at(200, 61, 204)] = chest; W.vox[at(201, 61, 204)] = portal;
  W.vox[at(199, 61, 204)] = door; W.vox[at(199, 62, 204)] = door;
  for (let x = 199; x < 203; x++) W.moss.set(at(x, 60, 203), { o: 987654, b: 3, t: 0 });
  return [chest, portal, door];`);
await key('KeyC');
await key('KeyQ');
await tick(20);
check(
  'rockets don\u2019t break Gloomroot moss, whoever grew it',
  await state('[199, 200, 201, 202].every((x) => W.vox[at(x, 60, 203)] === 3 && W.moss.has(at(x, 60, 203)))'),
);
check('the floor around it is gone', (await holes()) > 8, await holes());
check(
  'a chest and a portal stay, and no half door is left',
  things.every((id) => id > 0) &&
    (await state(`W.vox[at(200, 61, 204)] === ${things[0]} && W.vox[at(201, 61, 204)] === ${things[1]} &&
      !W.vox[at(199, 61, 204)] && !W.vox[at(199, 62, 204)]`)),
  things,
);
await run('W.moss.clear()');
await arena(-0.5);
await reload();
await run("G.mode = 'adventure'");
await key('KeyC');
await key('KeyQ');
await tick(20);
check('no holes in adventure mode', (await holes()) === 0 && !(await flying()));
await run("G.mode = 'survival'");

// ---- the giant rocket ----
// The test floor hangs in the attic of the PowerSchool, which explosions leave whole (tests/school.mjs checks that).
await run('W.rooms = [];');
await arena(-0.05);
await reload();
await key('KeyH');
await tick(1);
check('the giant rocket needs level 10', !(await flying()) && /level 10/.test(await said()), await said());
await run('P.powers[0].level = 10; P.fx = {};');
await run(`for (const x of [193, 200.5, 208]) {
  const m = window.__nlc.spawn('bear', x, 61, 218, { hp: 400 }); m.order = { do: 'stay' }; }`);
await key('KeyH');
await tick(7);
check('H launches it', (await flying()) === 'giant');
await shot('giant');
await tick(7);
await shot('explosion');
await tick(20);
check(
  'it hurts everybody in a wide circle and digs a crater',
  (await state('E.mobs.every((m) => m.k !== "bear" || m.hp < 400)')) && (await holes()) > 60,
  [await state('E.mobs.map((m) => m.hp)'), await holes()],
);
await shot('crater');

// ---- looks, and things that must not go wrong ----
await arena(-0.05);
await reload();
await key('KeyX');
await tick(2);
await shot('fists');
await run('S.third = true');
await tick(2);
check('you wear the gauntlets', await state('S.me.userData.gauntlets?.slot === 1'));
await shot('third-person');
await say('realistic graphics');
await tick(2);
await key('KeyQ');
await tick(3);
check('rockets fly in realistic graphics too', (await flying()) === 'middle');
await shot('realistic');
await run('S.third = false');
await say('pixel graphics');
await reload();
await run("P.powers.push({ key: 'fire', level: 1, xp: 0, from: 'given' })");
await key('KeyX');
await key('KeyB');
await tick(1);
check('another power puts the fists down', (await state('P.fists')) === null);
await spawn('cow', 200.5, 203);

await finish();
