/*
 * Stormcaller test: the four moves, and what they do to somebody with Mimic or the energy eye.
 *
 * What: checks the power the way a player meets it. What friends do to each other is in multiplayer.mjs.
 * How: see tests/snow-arena.mjs. Somebody else's tornado is started with startTornado() and another player id.
 *   Run with `node tests/storm.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, spawn, state, tick } from './snow-arena.mjs';

const floorHash = () => state('hash()');
const tornadoes = (what) => state(`W.tornadoes.map((t) => ${what})`);
const strangerTornado = (x, z, vx, vz, big = false) =>
  page.evaluate(
    async ([px, pz, dx, dz, b]) => {
      const { startTornado } = await import('/js/world/tornadoes.js');
      startTornado(999, new THREE.Vector3(px, 61, pz), { x: dx, z: dz }, b);
    },
    [x, z, vx, vz, big],
  );
const call = (file, name, ...args) =>
  page.evaluate(async ([f, n, a]) => (await import(f))[n](...a), [file, name, args]);
const clear = () =>
  run('W.tornadoes = []; P.storm = null; P.fx = {}; P.form = null; P.cool = 0; S.third = false;');
const calm = async (pitch = -0.15) => {
  await clear();
  await arena(pitch);
};
const only = async (list) => {
  await run(`P.powers = ${JSON.stringify(list)}; P.active = 0;`);
  await call('/js/ui/power-hud.js', 'drawPowerHud');
};
const power = (name, level = 10) => ({ key: name, level, xp: 0, from: 'given', ok: 1 });

// ---- choosing it ----
await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
await page.click('.pc:has-text("Stormcaller")');
await tick();
await say('survival mode');
check(
  'anybody can choose it at the PowerSchool',
  (await state('P.powers[0].key + P.powers[0].level')) === 'storm1',
);
await run('P.powers = []');
await say('give me storm powers level 10');
check('"give me storm powers" works', (await state('P.powers[0]?.key + P.powers[0]?.level')) === 'storm10');

// ---- Z ----
await calm();
const before = await floorHash();
for (const [x, z] of [
  [200.5, 208],
  [201.5, 212],
  [199.5, 215],
]) {
  await spawn('bear', x, z);
}
await run('E.mobs.forEach((m) => { m.hp = 300; m.order = { do: "stay" }; })');
await key('KeyZ');
await tick(2);
const [small] = await tornadoes('t.r');
let highest = 61;
let largest = 0;
for (let i = 0; i < 30; i++) {
  await tick(5);
  highest = Math.max(highest, await state('Math.max(...E.mobs.map((m) => m.p.y))'));
  largest = Math.max(largest, ...(await tornadoes('t.r')));
}
check('Z throws a tornado that lifts creatures', highest > 63, highest);
check('it gets bigger with everything it catches', small < 2 && largest > 3.2, [small, largest]);
check('and hurts them', await state('E.mobs.every((m) => m.hp < 300)'));
check('without its thrower', (await state('P.p.y')) < 61.5);
await tick(60);
check('it is over after a while', (await tornadoes('1')).length === 0);
check('and no block has changed', (await floorHash()) === before);

// ---- somebody else's tornado ----
await calm();
await strangerTornado(200.5, 190, 0, 1);
let lifted = 61;
for (let i = 0; i < 30; i++) {
  await tick(3);
  lifted = Math.max(lifted, await state('P.p.y'));
}
check('somebody else’s tornado sucks you up', lifted > 62.5 && /sucks you up/.test(await said(4)), lifted);
check('and takes some health', (await state('P.hp')) < 20 && (await state('P.hp')) > 8, await state('P.hp'));

const standsThrough = async () => {
  await strangerTornado(200.5, 188, 0, 1, true);
  let far = 0;
  let near = false;
  for (let i = 0; i < 40; i++) {
    await tick(3);
    far = Math.max(far, await state('Math.hypot(P.p.x - 200.5, P.p.y - 61, P.p.z - 200.5)'));
    near = near || (await state('W.tornadoes.some((t) => Math.hypot(t.p.x - P.p.x, t.p.z - P.p.z) < 2)'));
  }
  return { far, near };
};
await calm();
await only([power('mimic')]);
await say('turn me into gold');
const block = await standsThrough();
check('a Mimic who is a solid block stays put', block.near && block.far < 0.3, block);
await calm();
await say('turn me into a fox');
const fox = await standsThrough();
check('a Mimic who is a fox does not', fox.far > 2, fox);
await calm();
await only([power('eye')]);
const eye = await standsThrough();
check('with the energy eye roots hold you', eye.near && eye.far < 0.3, eye);
check('and you see it coming', /energy eye sees a tornado/.test(await said(3)), await said(3));
await calm();
await run('P.p.y = 68; P.fly = true;');
await strangerTornado(200.5, 188, 0, 1);
await tick(50);
check('also out of the air', (await state('P.p.y')) < 61.3, await state('P.p.y'));

// ---- X ----
await calm();
await only([power('storm')]);
await spawn('zombie', 200.5, 214);
await spawn('skeleton', 203.5, 214);
await run('E.mobs.forEach((m) => { m.hp = 300; m.order = { do: "stay" }; })');
await key('KeyX');
await tick(4);
check('X puts you on the serpent', (await state('P.storm?.kind')) === 1, await said());
const from = await state('P.p.toArray()');
await page.keyboard.down('KeyW');
await tick(12);
await page.keyboard.up('KeyW');
const to = await state('P.p.toArray()');
check('W flies it where you look', to[2] - from[2] > 4, [from, to]);
await run('P.p.set(200.5, 62, 202); P.v.set(0,0,0); P.yaw = 0; P.pitch = 0; P.cool = 0;');
await tick(1, 0.01);
await run('P.cool = 0');
await key('KeyQ');
check('its lightning hits what is warm', (await state(`E.mobs.find((m) => m.k === 'zombie').hp`)) < 295);
await run(`E.mobs = E.mobs.filter((m) => m.k === 'skeleton'); P.cool = 0; P.fx.coldNote = 0;
  P.yaw = Math.atan2(3, 12);`);
await tick(1, 0.01);
await run('P.cool = 0');
await key('KeyQ');
check(
  'and does not find what is cold',
  (await state('E.mobs[0].hp')) === 300 && /no heat/.test(await said()),
  await said(),
);
const heat = async (form) => call('/js/data/heat.js', 'isWarmForm', form);
check(
  'heat: yourself, a fox and lava are warm; gold, a sword and a skeleton are not',
  (await heat('')) &&
    (await heat('m:fox')) &&
    (await heat('b:' + (await state(`BLOCKS.findIndex((b) => b?.n === 'Lava')`)))) &&
    !(await heat('b:' + (await state(`BLOCKS.findIndex((b) => b?.n === 'Gold')`)))) &&
    !(await heat('w:sword')) &&
    !(await heat('m:skeleton')),
);
await key('KeyX');
await tick(2);
check(
  'X again lets it go, with a wait',
  (await state('P.storm')) === null && (await state('P.fx["move1:storm"]')) > 5 && !(await state('S.third')),
);

// ---- C ----
await calm();
await spawn('bear', 204, 204);
await spawn('bear', 200.5, 225);
await key('KeyC');
await tick(2);
check('C freezes those who are close', await state('E.mobs[0].st.freeze > 4 && !(E.mobs[1].st.freeze > 0)'));
await calm();
await call('/js/player/storm.js', 'beScared', 'Sam', false);
await page.keyboard.down('KeyW');
await key('Space');
await tick(40);
const stuck = await state('Math.hypot(P.p.x - 200.5, P.p.z - 200.5)');
await key('KeyZ');
const threw = (await tornadoes('1')).length;
await tick(80);
await page.keyboard.up('KeyW');
check('somebody scared can’t move or use a move', stuck < 0.1 && threw === 0, [stuck, threw]);
check('for five seconds', (await state('Math.hypot(P.p.x - 200.5, P.p.z - 200.5)')) > 1);
await calm();
for (const name of ['mimic', 'eye']) {
  await only([power(name)]);
  await call('/js/player/storm.js', 'beScared', 'Sam', true);
  check(`${name} is not scared`, !(await state('P.fx.dread > 0')) && /tried to scare/.test(await said()));
}

// ---- H ----
await calm(-0.7);
await only([power('storm')]);
const flat = await floorHash();
await key('KeyH');
await tick(160);
check(
  'H lifts you into the sky as a cloud',
  (await state('P.storm?.kind')) === 2 && (await state('P.p.y')) > 80,
  await state('P.p.y'),
);
await spawn('bear', 200.5, 200.5);
await run('E.mobs[0].hp = 300; E.mobs[0].order = { do: "stay" }; P.pitch = -1.5; P.cool = 0;');
await tick(1, 0.01);
await run('P.cool = 0; E.mobs[0].p.set(P.p.x, 61, P.p.z + 1);');
await key('KeyQ');
check('left click strikes lightning on the ground', (await state('E.mobs[0].hp')) < 290);
await run('P.pitch = -1.1');
await tick(1, 0.01);
await key('KeyR');
await tick(2);
check('right click sends a big tornado', (await tornadoes('t.big')).join() === 'true');
await tick(20);
await key('KeyH');
await tick(120);
check(
  'H brings you gently down',
  (await state('P.storm')) === null &&
    (await state('P.p.y')) < 80 &&
    (await state('P.fx["move3:storm"]')) > 20,
  await state('P.p.y'),
);
await tick(200);
check('no block has changed', (await floorHash()) === flat);
await run('P.powers[0].level = 4; P.fx = {}');
await key('KeyH');
check('H needs level 10', /opens at level 10/.test(await said()) && !(await state('P.storm')));

// ---- leaving in the middle of it ----
await calm();
await only([power('storm')]);
await key('KeyX');
await key('KeyZ');
await tick(3);
await run('window.__nlc.saveWorld(); window.__nlc.quitToMenu();');
await tick(3);
check('nothing is left over after leaving', !(await state('P.storm && G.on')));

await finish();
