/*
 * What you can do while you are made of your domain.
 *
 * What: Gloomroot, ice and plants: walking through their blocks, looking like one, moving through the ground, half damage,
 *   sliding, freezing whoever hits, healing on grass, going from flower to flower, and the same in a private dimension.
 * How: see tests/snow-arena.mjs. Run with `node tests/domain-powers.mjs`. Prints one line per check and exits with
 *   code 1 if any failed. SHOTS=folder also takes pictures there.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, spawn, state, tick } from './snow-arena.mjs';

const shot = async (name) => {
  if (process.env.SHOTS) {
    await page.addStyleTag({ content: '#log{display:none}' });
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  }
};
const id = (name) => `BLOCKS.findIndex((b) => b?.n === '${name}')`;
const hold = async (code, ticks) => {
  await page.keyboard.down(code);
  await tick(ticks);
  await page.keyboard.up(code);
};
/** The heart of a domain stays, because the domain ends without it. Back to the middle, with a clean floor around, no creatures and nothing running. */
const clean = (more = '') =>
  run(`E.mobs.length = 0;
    for (let x = 185; x < 217; x++) for (let z = 190; z < 232; z++) for (let y = 60; y < 80; y++) if (at(x, y, z) !== W.realms[0]?.heart) W.vox[at(x, y, z)] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.1; P.fx = {}; P.hp = 20; P.cool = 0; P.still = 0; P.blend = ''; ${more}`);
/** A wall three high and two thick across the way. */
const wall = (block) =>
  `for (let x = 185; x < 217; x++) for (let y = 61; y < 64; y++) for (const z of [204, 205]) W.vox[at(x, y, z)] = ${block};`;
const open = async (power, move) => {
  await say('take away my powers');
  await say(`give me ${power} powers level 10`);
  await arena(-0.1);
  await key(move);
  await tick(60);
  await clean();
  await key('KeyQ');
  await tick(3);
};
const close = async (move) => {
  await key('KeyQ');
  await run('P.fx = {};');
  await key(move);
  await tick(5);
};
const passesWall = async (block) => {
  await clean(wall(block));
  await hold('KeyW', 45);
  return state('P.p.z > 206.4 && Math.abs(P.p.y - 61) < 0.1');
};
const blends = async (name) => {
  await clean();
  await tick(30);
  const early = await state('P.blend');
  await tick(20);
  check(`${name}: after two seconds you look like a block`, !early && (await state('/^b:/.test(P.blend)')));
};

// ---- mining from inside of blocks, and in the ground ----
const mine = async (ticks) => {
  await run('P.cool = 0;');
  await page.evaluate(async (n) => {
    const { buttonsDown } = await import('/js/player/input.js');
    buttonsDown[0] = true;
    for (let i = 0; i < n; i++) window.__nlc.step(0.05);
    delete buttonsDown[0];
  }, ticks);
};
const have = (block) => state(`P.inv['b:' + ${block}] || 0`);
const mines = async (name, block) => {
  await clean(`${wall(block)} for (let x = 185; x < 217; x++) for (let y = 61; y < 64; y++) W.vox[at(x, y, 206)] = 3;
    P.p.set(200.5, 61, 205.5); P.pitch = 0; G.mode = 'survival';`);
  await tick(2);
  const before = [await have(block), await have(3)];
  await mine(10);
  const own = await state('W.vox[at(200, 62, 205)] === 0 && W.vox[at(200, 62, 206)] === 3');
  await mine(25);
  check(
    `${name}: inside a wall you mine the block around you`,
    own && (await have(block)) > before[0],
    before,
  );
  check(
    `${name}: and then the stone behind it`,
    (await state('W.vox[at(200, 62, 206)] === 0')) && (await have(3)) > before[1],
  );
  check(
    `${name}: you are still made of it, in the same place`,
    await state('!!P.domainBody && Math.abs(P.p.z - 205.5) < 0.1'),
  );
};

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await say('no mobs at night');

// ---- Gloomroot ----
await open('gloomroot', 'KeyH');
check('turning says what you can do', /hold Shift/i.test(await said(2)), await said(2));
check('you walk through Gloomroot', await passesWall(id('Gloomroot')), await state('P.p.toArray()'));
check('but not through stone', !(await passesWall(3)), await state('P.p.toArray()'));
await clean(
  `for (let x = 196; x < 206; x++) for (let z = 196; z < 206; z++) W.vox[at(x, 60, z)] = ${id('Gloomroot')};
   for (let x = 196; x < 206; x++) for (let z = 196; z < 206; z++) W.vox[at(x, 59, z)] = 0;`,
);
await tick(20);
check('a floor of it still carries you', await state('Math.abs(P.p.y - 61) < 0.1'), await state('P.p.y'));
const hurt = async (more) => {
  await clean(more);
  await tick(1);
  await page.evaluate(async () => (await import('/js/player/status.js')).hurtPlayer(6, 'a test'));
  return 20 - (await state('P.hp'));
};
const full = await hurt('');
const half = await hurt(`W.vox[at(201, 61, 200)] = ${id('Gloomroot')};`);
check('touching it halves what hurts you', Math.abs(full - 6) < 0.2 && Math.abs(half - 3) < 0.2, [
  full,
  half,
]);
await blends('gloom');
await shot('blend');
await page.evaluate(async () => (await import('/js/player/tools.js')).hit());
await tick(3);
check('hitting does not end it', await state("P.blend !== ''"));
await spawn('zombie', 200.5, 203);
await tick(30);
check('creatures don\u2019t notice you', await state('P.hp === 20 && P.blend !== ""'), await state('P.hp'));
await hold('KeyD', 4);
check('moving does', await state("P.blend === ''"));

await clean(wall(3));
await hold('ShiftLeft', 2);
await tick(2);
check('a tap of Shift does not sink you', await state('!P.sunk'));
await hold('ShiftLeft', 8);
await tick(2);
check('holding it does, and you stay below', await state('!!P.sunk'));
await hold('KeyW', 20);
await shot('below');
const rushed = (await state('P.p.z')) - 200.5;
check('three times as fast as running', Math.abs(rushed - 22.5) < 1.8, rushed);
const below = await state('[P.p.x, P.p.y, P.p.z, !!P.sunk]');
check(
  'you move around below, past a stone wall',
  below[2] > 207 && below[3] && Math.abs(below[1] - 61) < 0.2,
  below,
);
await page.evaluate(async () => (await import('/js/player/status.js')).hurtPlayer(6, 'a test'));
check('nothing hurts you there', await state('P.hp === 20'));
await key('ShiftLeft');
check('friends would not see you', await state('!!P.sunk'));
await page.keyboard.down('ShiftLeft');
await tick(12);
await page.keyboard.up('ShiftLeft');
await tick(2);
check(
  'Shift again brings you out there',
  await state('!P.sunk && P.p.z > 207'),
  await state('P.p.toArray()'),
);
await hold('ShiftLeft', 8);
await run('P.p.set(200.5, 61, 200.5 + 311);');
await run('P.p.copy(W.realms[0].p); P.p.z += 309;');
await run('P.yaw = 0;');
await hold('KeyW', 30);
check(
  'not out of your domain',
  await state('P.p.distanceTo(W.realms[0].p) < 312 && P.domainBody === "gloom"'),
);

await run('P.sunk = null;');
await mines('gloom', id('Gloomroot'));
await clean(
  `${wall(id('Gloomroot'))} P.p.set(200.5, 61, 205.5); P.pitch = 0; P.bar[0] = 'w:rootsword'; P.sel = 0;`,
);
await spawn('zombie', 200.5, 207.3);
await run('E.mobs[0].hp = 500;');
await mine(10);
check(
  'from inside a wall you hit a creature and the wall stays',
  await state('W.vox[at(200, 62, 205)] !== 0 && E.mobs[0].hp < 500'),
);
await clean(
  'for (let x = 196; x < 206; x++) for (let z = 196; z < 206; z++) for (let y = 55; y < 60; y++) W.vox[at(x, y, z)] = 3; P.pitch = -1.5; P.bar[0] = null;',
);
await tick(2);
await hold('ShiftLeft', 8);
const stones = await have(3);
await mine(65);
check(
  'in the ground you mine down and go down with it',
  await state('!!P.sunk && P.p.y < 60 && W.vox[at(200, 60, 200)] === 0'),
  await state('[!!P.sunk, P.p.toArray()]'),
);
check('and get the stone', (await have(3)) > stones);
const ground = (more) =>
  clean(`for (let x = 190; x < 212; x++) for (let z = 190; z < 212; z++) for (let y = 52; y < 61; y++) W.vox[at(x, y, z)] = 3;
    G.mode = 'creative'; ${more}`);
await ground('P.pitch = 0;');
await tick(1);
await mine(1);
check(
  'sideways the block you are in goes first',
  await state('W.vox[at(200, 60, 200)] === 0 && W.vox[at(200, 60, 201)] === 3'),
);
await mine(1);
check(
  'and then the one next to it, not the one below',
  await state('!!P.sunk && W.vox[at(200, 60, 201)] === 0 && W.vox[at(200, 59, 200)] === 3 && P.p.y > 60.9'),
);
await ground(`${wall(3)} P.p.z = 201.5; P.pitch = 0;`);
await tick(1);
await mine(12);
check(
  'never one further away',
  await state('W.vox[at(200, 61, 204)] === 3 && W.vox[at(200, 60, 206)] === 3'),
);
await say('mine 3 x 3');
const holes = (cells) => state(`${JSON.stringify(cells)}.every(([x, y, z]) => W.vox[at(x, y, z)] === 0)`);
await ground("P.bar[0] = 'w:sparkpick'; P.inv['w:sparkpick'] = 1; P.sel = 0; P.pitch = -1.5;");
await tick(1);
await mine(1);
check(
  'the Sparkstone pickaxe takes its whole size down',
  (await holes([
    [199, 60, 199],
    [201, 60, 201],
    [200, 60, 200],
  ])) && (await state('W.vox[at(200, 59, 200)] === 3')),
);
await ground('P.pitch = 0;');
await tick(1);
await mine(1);
check(
  'and sideways',
  (await holes([
    [199, 59, 200],
    [201, 60, 200],
    [200, 59, 200],
  ])) && (await state('W.vox[at(200, 60, 201)] === 3')),
);
await ground('P.pitch = 1.5;');
await tick(1);
await mine(1);
check(
  'and up from the ground, starting with the block you are in',
  (await holes([
    [199, 60, 199],
    [201, 60, 201],
    [200, 60, 200],
  ])) && (await state('!!P.sunk && P.p.y > 60.9 && W.vox[at(200, 59, 200)] === 3')),
);
const tower = `for (let x = 196; x < 206; x++) for (let z = 202; z < 209; z++) for (let y = 61; y < 70; y++)
    W.vox[at(x, y, z)] = y < 64 ? ${id('Gloomroot')} : 3;
  P.p.set(200.5, 61, 205.5); P.pitch = 1.5; P.sunk = null;`;
await ground(tower);
await tick(1);
await mine(1);
check(
  'inside a wall it takes its whole size up',
  (await holes([
    [199, 62, 204],
    [200, 62, 205],
    [201, 62, 206],
  ])) && (await state('W.vox[at(200, 63, 205)] !== 0 && W.vox[at(200, 61, 205)] !== 0')),
);
await say('mine 1 x 1');
await ground(`${tower} P.bar[0] = null; G.mode = 'survival';`);
await tick(1);
const stonesBefore = await have(3);
await mine(45);
check(
  'by hand you mine up block after block, into the stone above',
  (await holes([
    [200, 62, 205],
    [200, 63, 205],
    [200, 64, 205],
  ])) &&
    (await have(3)) > stonesBefore &&
    (await state('W.vox[at(201, 62, 205)] !== 0 && P.domainBody === "gloom"')),
  await state('[62, 63, 64, 65].map((y) => W.vox[at(200, y, 205)])'),
);
await run('P.bar[0] = null; P.sunk = null;');
await run("G.mode = 'survival'; P.sunk = null;");

// ---- tunnels: C from inside what it turned into moss ----
await say('clear my moss');
const hill = `for (let x = 190; x < 212; x++) for (let y = 61; y < 74; y++) for (let z = 203; z < 218; z++) W.vox[at(x, y, z)] = 3;`;
await clean(hill + 'P.pitch = 0; P.sunk = null;');
await tick(2);
await hold('KeyC', 6);
check(
  'C covers the outside of a hill, one block deep',
  await state(`W.vox[at(200, 62, 203)] !== 3 && W.vox[at(200, 62, 205)] === 3`),
);
await page.keyboard.down('KeyC');
await page.keyboard.down('KeyW');
await tick(40);
await shot('tunnel');
for (let i = 0; i < 70 && !(await state('P.p.z > 218.4')); i++) {
  await tick(1);
}
await page.keyboard.up('KeyW');
await page.keyboard.up('KeyC');
check(
  'from inside it you tunnel through the whole hill',
  await state('P.p.z > 218.4 && Math.abs(P.p.y - 61) < 0.1'),
  await state('P.p.toArray()'),
);
check(
  'the rest of the hill stays',
  await state('W.vox[at(200, 70, 210)] === 3 && W.vox[at(206, 62, 210)] === 3'),
);
await say('clear my moss');
await clean(
  'P.pitch = -1.5; for (let x = 196; x < 206; x++) for (let z = 196; z < 206; z++) for (let y = 40; y < 60; y++) W.vox[at(x, y, z)] = 3;',
);
await tick(2);
await hold('KeyC', 50);
const deep = await state('P.p.y');
check('looking down you tunnel down', deep < 58, deep);
await tick(20);
check(
  'and it carries you when you stop',
  Math.abs((await state('P.p.y')) - deep) < 1.1,
  await state('P.p.y'),
);
await run('P.pitch = 1.3;');
await page.keyboard.down('KeyC');
await page.keyboard.down('Space');
await tick(120);
await page.keyboard.up('Space');
await page.keyboard.up('KeyC');
check('looking up and jumping you come up again', (await state('P.p.y')) > deep + 2, [
  deep,
  await state('P.p.y'),
]);
await say('clear my moss');
await clean();
await key('KeyQ');
await tick(2);
check('turning back ends it all', await state('!P.sunk && !P.blend && !P.passes'));
await key('KeyQ');
await run(wall(id('Gloomroot')) + 'P.p.set(200.5, 61, 205);');
await tick(2);
await key('KeyQ');
await tick(3);
check(
  'turning back inside a wall puts you next to it',
  await state('Math.abs(P.p.y - 61) < 0.1 && (P.p.z < 204 || P.p.z > 206) && Math.abs(P.p.z - 205) < 2.5'),
  await state('P.p.toArray()'),
);
await close('KeyH');

// ---- the private dimension ----
await key('KeyH');
await tick(60);
await clean('const { x, y, z } = W.realms[0].door; P.p.set(x + 0.5, y, z + 0.5);');
await tick(6);
check('in your private dimension', await state('P.p.x > 4000'), await said());
await key('KeyQ');
await tick(2);
check('Q works there too', await state("P.domainBody === 'gloom'"), await said());
const start = await state('P.p.toArray()');
await hold('ShiftLeft', 8);
await hold('KeyS', 20);
const there = await state('[...P.p.toArray(), !!P.sunk]');
check('and so does the ground', there[3] && Math.hypot(there[0] - start[0], there[2] - start[2]) > 6, there);
await page.keyboard.down('ShiftLeft');
await tick(12);
await page.keyboard.up('ShiftLeft');
await tick(3);
await say('go home', 10);
await tick(20);
if (await state('!!P.domainBody')) {
  await key('KeyQ');
}
await run('P.fx = {};');
if (await state('W.realms.length')) {
  await key('KeyH');
}
await tick(5);
const left = '[P.domainBody, W.realms.length, P.p.x < 384, !!P.sunk]';
check('home again, and all is closed', (await state(left)).join() === ',0,true,false', [
  await state(left),
  await said(4),
]);

// ---- ice ----
await open('snowcrown', 'KeyC');
check('you walk through ice', await passesWall(id('Ice')), await state('P.p.toArray()'));
check('and through snow', await passesWall(id('Snow')), await state('P.p.toArray()'));
check('but not through stone', !(await passesWall(3)));
await mines('ice', id('Ice'));
await clean();
await hold('KeyW', 30);
const slid = await state('P.p.z');
check('you slide faster than anybody runs', slid > 200.5 + 11.5, slid);
await tick(4);
check('and go on sliding', (await state('P.p.z')) > slid + 0.8);
await clean();
await run("G.mode = 'survival'; P.p.set(200.5, 61, 200.5);");
await spawn('zombie', 200.5, 201.3);
let frozen = false;
for (let i = 0; i < 40 && !frozen; i++) {
  await tick(1);
  frozen = await state('E.mobs.some((m) => m.st.freeze > 0.5)');
}
check('whoever hits you freezes', frozen && (await state('P.hp < 20')), await state('[P.hp, E.mobs.length]'));
await blends('ice');
await close('KeyC');

// ---- plants ----
await open('plant', 'KeyH');
check('you walk through leaves', await passesWall(id('Living hedge')), await state('P.p.toArray()'));
await mines('plants', id('Living hedge'));
const healed = async (floor) => {
  await clean(
    `for (let x = 185; x < 217; x++) for (let z = 190; z < 232; z++) W.vox[at(x, 60, z)] = ${floor};`,
  );
  await run('P.hp = 5; P.fx.drained = 10;');
  await tick(40);
  return (await state('P.hp')) - 5;
};
const [grass, stone] = [await healed(id('Turf')), await healed(3)];
check('grass heals you slowly', grass > 0.8 && grass < 1.2 && stone < 0.1, [grass, stone]);
const flowers = `W.vox[at(202, 61, 200)] = ${id('Rose petals')};
  for (let x = 199; x < 202; x++) for (let y = 61; y < 64; y++) W.vox[at(x, y, 220)] = ${id('Sun petals')};`;
await clean(flowers + 'P.pitch = 0;');
await tick(1);
await page.keyboard.down('ShiftLeft');
await tick(12);
check('Shift next to a flower goes in', await state('!!P.sunk?.spot'), await state('P.sunk'));
await page.keyboard.up('ShiftLeft');
await tick(12);
check(
  'you come out of the other one',
  await state('!P.sunk && Math.abs(P.p.z - 220.5) < 1 && P.p.y > 63'),
  await state('P.p.toArray()'),
);
await clean();
await hold('ShiftLeft', 12);
check('without a flower Shift sinks nobody', await state('!P.sunk'));
await blends('plants');
await close('KeyH');
check('nothing is left when it closes', await state('!P.domainBody && !P.passes && !P.blend && !P.sunk'));
await finish();
