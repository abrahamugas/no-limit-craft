/*
 * Mimic test: turning into creatures, blocks and items, and who may have the power.
 *
 * What: checks the Mimic power the way a player meets it, on a flat stone floor high above the land.
 *   Copying another player is in tests/multiplayer.mjs.
 * How: one browser page. Keys are pressed for real; time is moved with __nlc.step(dt). Run with
 *   `node tests/mimic.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other. arena() lays a fresh floor and removes creatures.
 */
import { openGame } from './harness.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const game = await openGame('src', { width: 480, height: 300 });
const { page } = game;
page.setDefaultTimeout(5000);
const tick = (count = 5, dt = 0.05) =>
  page.evaluate(
    ([n, d]) => {
      for (let i = 0; i < n; i++) window.__nlc.step(d);
    },
    [count, dt],
  );
const HELPERS = `const { G, P, W, E, S, BLOCKS, store, scene } = window.__nlc;
  const at = (x, y, z) => x + z * 384 + y * 384 * 384;
  const id = (name) => BLOCKS.findIndex((b) => b && b.n === name);`;
const state = (expression) => page.evaluate(`(() => { ${HELPERS} return ${expression}; })()`);
const run = (code) => page.evaluate(`(() => { ${HELPERS} ${code} })()`);
const say = async (text, ticks = 3) => {
  await page.evaluate((command) => window.__nlc.runCommand(command), text);
  await tick(ticks);
};
const said = () => page.evaluate(() => window.__said.at(-1) || '');
const press = async (code, ticks = 2) => {
  await run('P.fx.move0 = P.fx.move1 = P.fx.move2 = 0;');
  await page.keyboard.press(code);
  await tick(ticks);
};
const form = () => state('P.form && P.form.key');
const powers = () => state('P.powers.map((p) => p.key + p.level).join(" ")');
const arena = async (pitch = -0.1) => {
  await run(`E.mobs.length = 0; E.shots.length = 0;
    for (let x = 180; x < 221; x++) for (let z = 180; z < 221; z++) for (let y = 60; y < 76; y++)
      W.vox[at(x, y, z)] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = ${pitch}; P.fly = false; P.fx = {}; P.cool = 0;
    P.bar[0] = null; P.sel = 0; P.hp = 20; S.third = false;`);
  await tick(3);
};
const spawn = (kind, x, z) =>
  run(`const m = window.__nlc.spawn('${kind}', ${x}, 61, ${z}); m.order = { do: 'stay' };`);

// ---- who may have it ----
await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await say('creative mode');
await say('make me operator');
await arena();
await say('turn me into a cow');
check(
  'without the power you are told how to get it',
  /need the Mimic power/.test(await said()),
  await said(),
);
const register = () => page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
await register();
await page.fill('#modal input', 'mimic');
await page.click('#modal button:has-text("Choose it")');
await tick();
check('others cannot type it at the PowerSchool', (await powers()) === '', await powers());
await say('give me mimic powers');
check('an operator cannot give it', (await powers()) === '', await powers());
await say('make me headmaster');
await say('give me the ability mimic');
check('a headmaster can, and it is the real Mimic', (await powers()) === 'mimic1', await powers());

// ---- copying by looking ----
await spawn('dragon', 200.5, 206);
await press('KeyZ');
check('Z copies the creature you look at', (await form()) === 'm:dragon', [await form(), await said()]);
check('you see yourself from behind', await state('S.third'));
check('the dragon has its own health', await state('P.form.hp === 50 && P.form.max === 50'));
await run('E.mobs.length = 0;');
await say('survival mode');
await page.keyboard.press('KeyF');
await tick();
check('a flying creature lets you fly in survival', await state('P.fly'));
await run('P.fly = false; P.p.set(200.5, 61, 200.5); P.cool = 0;');
await spawn('golem', 200.5, 208);
await run('P.cool = 0; P.pitch = -0.02; P.bar[0] = null;');
await tick(1);
await page.keyboard.press('KeyQ');
await tick(20);
check('a dragon shoots fire when it hits', (await state('E.mobs[0]?.hp')) < 60, await state('E.mobs[0]?.hp'));
await press('KeyC');
check('C changes you back', (await form()) === null && !(await state('S.third')), await form());
check('and takes the flying away', await state('!P.fly'));

// ---- typing ----
await arena();
await press('KeyX', 0);
check('X opens a box without typing an x', (await page.inputValue('#shape')) === '');
await page.fill('#shape', 'a rabbit');
await page.keyboard.press('Enter');
await tick();
check('typing turns you into it', (await form()) === 'm:rabbit', await said());
const top = async () => {
  await page.keyboard.down('Space');
  let best = 0;
  for (let i = 0; i < 12; i++) {
    await tick(1);
    best = Math.max(best, await state('P.p.y - 61'));
  }
  await page.keyboard.up('Space');
  await tick(20);
  return best;
};
const rabbitJump = await top();
await say('change back');
const ownJump = await top();
check('a rabbit jumps higher than you', rabbitJump > ownJump * 1.5, [rabbitJump, ownJump]);
const words = {
  'turn me into a dragon': 'm:dragon',
  'become a boulderback': 'm:golem',
  'mimic a pink cat': 'm:pinkcat',
  'turn into an ice staff': 'w:icestaff',
  'transform into the comet suit': 'a:comet',
  'disguise me as a guardian': 'm:cairnroot',
};
for (const [sentence, wanted] of Object.entries(words)) {
  await say(sentence);
  check(`"${sentence}"`, (await form()) === wanted, [await form(), await said()]);
}
await say('turn me into lava');
check('"turn me into lava"', await state("P.form.kind === 'b' && P.form.n === 'Lava'"), await form());
await say('turn me into gold');
check('"turn me into gold"', await state("P.form.kind === 'b' && /gold/i.test(P.form.n)"), await said());
const before = await form();
await say('turn me into a zorblax the magnificent');
check(
  'unknown names change nothing',
  (await form()) === before && /There is no/.test(await said()),
  await said(),
);
await say('turn me into toString');
check('odd words are safe', (await form()) === before, await form());
await say('change back');
check('"change back" works', (await form()) === null);
await say('make me headmaster');
check('rank commands still work', (await state('G.role')) === 'headmaster' && (await form()) === null);

// ---- health ----
await say('turn me into a chicken');
await run('P.fx = {}; P.hp = 14; P.form.hp = 1;');
await page.evaluate(async () => (await import('/js/player/status.js')).hurtPlayer(5, 'a test'));
check(
  'a shape that runs out of health leaves you unhurt',
  await state('!P.form && P.hp === 14'),
  await said(),
);
await say('turn me into a chicken');
check(
  'then you have to wait a moment',
  (await form()) === null && /more seconds/.test(await said()),
  await said(),
);

// ---- size ----
await arena();
await say('turn me into a cluckle');
await run(`for (let x = 190; x < 211; x++) for (let z = 190; z < 211; z++) W.vox[at(x, 62, z)] = 3;`);
await tick(2);
await press('KeyC');
check('there is no changing back where you do not fit', (await form()) === 'm:chicken', await said());
await say('turn me into an ogre');
check('nor changing into something big', (await form()) === 'm:chicken', await said());
await arena();
await press('KeyC');
check('outside it works', (await form()) === null, await said());

// ---- blocks ----
await arena();
await run('W.vox[at(200, 61, 203)] = 14; W.vox[at(200, 62, 203)] = 14;');
await tick(1);
await press('KeyZ');
check('Z copies a block', (await form()) === 'b:14', [await form(), await said()]);
await run('W.vox[at(200, 61, 203)] = 0; W.vox[at(200, 62, 203)] = 0;');
const hidden = () => page.evaluate(async () => (await import('/js/player/body.js')).isHidden());
await tick(20);
check('a block that keeps still is not noticed', await hidden());
await page.keyboard.down('KeyW');
await tick(4);
check('a moving one is', !(await hidden()));
await page.keyboard.up('KeyW');
await arena();
await run(`const b = BLOCKS.findIndex((x) => x && x.fx?.includes('freeze')); window.__freeze = BLOCKS[b].n;`);
await say('turn me into ' + (await page.evaluate(() => window.__freeze)));
await spawn('cow', 201.2, 200.5);
await tick(4);
check(
  'a freezing block freezes what touches it',
  await state('E.mobs.find((m) => m.k === "cow").st.freeze > 0'),
  await form(),
);

// ---- items ----
await arena();
await say('turn me into a hammer');
await spawn('golem', 200.5, 203);
await run('S.third = false; P.cool = 0;');
await tick(1);
await page.keyboard.press('KeyQ');
await tick(1);
check(
  'a hammer hits as hard as a hammer',
  Math.abs((await state('E.mobs[0].hp')) - 48) < 0.5,
  await state('E.mobs[0].hp'),
);
await say('turn me into the zoom suit');
const suit = await page.evaluate(async () => (await import('/js/player/body.js')).wornSuitKey());
check('a suit gives you what the suit does', suit === 'zoom', suit);
check('and leaves your own suit alone', (await state('P.armor')) === null);

// ---- everything can be drawn, in both graphics modes ----
const drawn = await page.evaluate(async () => {
  const { buildFormBody } = await import('/js/entities/form-model.js');
  const { removeModel, modelParts } = await import('/js/entities/models.js');
  const n = window.__nlc;
  const keys = [
    ...Object.keys(n.CREATURES).map((k) => 'm:' + k),
    ...Object.keys(n.WEAPONS).map((k) => 'w:' + k),
    ...Object.keys(n.SUITS).map((k) => 'a:' + k),
    ...n.BLOCKS.map((b, i) => (b ? 'b:' + i : '')).filter((key, i) => key && (i < 260 || i % 40 === 0)),
    'p:comet:Sam',
  ];
  const state = { p: n.P.p, yaw: 1, speed: 2, still: 0 };
  const parts = modelParts.size;
  const children = n.scene.children.length;
  let count = 0;
  for (const gfx of [0, 1]) {
    n.S.gfx = gfx;
    for (const key of keys) {
      if (gfx && key[0] === 'w') continue;
      const body = buildFormBody(key, true);
      body.draw(state, 0.05, 1);
      body.draw({ ...state, still: 5, speed: 0 }, 0.05, 2);
      removeModel(body.g);
      count++;
    }
  }
  n.S.gfx = 0;
  return { count, left: modelParts.size - parts + n.scene.children.length - children };
});
check('every shape can be drawn and cleaned up', drawn.count > 400 && drawn.left === 0, drawn);
const bad = await page.evaluate(async () => {
  const { readForm } = await import('/js/data/forms.js');
  const odd = [
    null,
    7,
    '',
    'm:nope',
    'b:99999',
    'b:-1',
    'a:__proto__',
    'm:constructor',
    'x:1',
    'p'.repeat(90),
  ];
  return odd.filter((key) => readForm(key) !== null);
});
check('odd shapes from other browsers are refused', bad.length === 0, bad);

// ---- saving, and losing the power ----
await say('turn me into a bee');
await run('window.__nlc.saveWorld();');
check('shapes are not saved', await state('!JSON.stringify(store.worlds).includes(\'"form"\')'));
await say('take away my powers');
check('losing the power changes you back', (await form()) === null, await powers());
const old = await page.evaluate(async () => {
  const { cleanPowers } = await import('/js/player/abilities.js');
  return cleanPowers([
    { key: 'own', n: 'Mimic', base: 'fire', c: '#ffffff', level: 4, from: 'given' },
    { key: 'fire', level: 9, from: 'mimic' },
  ]);
});
check(
  'an old shooting "Mimic" becomes the real one and lent powers are dropped',
  old.length === 1 && old[0].key === 'mimic' && old[0].level === 4 && old[0].ok === 1,
  old,
);
check('no page errors', game.errors.length === 0, game.errors);
await game.close();
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
