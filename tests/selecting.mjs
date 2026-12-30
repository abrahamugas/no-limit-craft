/*
 * "select" and two blocks: picking a space, and building exactly that big in it.
 *
 * How: see tests/snow-arena.mjs. Run with `node tests/selecting.mjs`. Exits with code 1 if a check failed.
 * Careful: checks build on each other.
 */
import {
  arena,
  buildIt,
  check,
  choose,
  finish,
  key,
  page,
  run,
  said,
  say,
  state,
  tick,
} from './snow-arena.mjs';

/** Turn to look at a point. */
const aim = async (x, y, z) => {
  await run(`const eye = [P.p.x, P.p.y + 1.62, P.p.z]; const d = [${x} - eye[0], ${y} - eye[1], ${z} - eye[2]];
    P.yaw = Math.atan2(d[0], d[2]); P.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));`);
  await tick(2);
};
const selection = () => page.evaluate(async () => (await import('/js/player/selecting.js')).selection());
/** Punch the floor blocks at two columns. */
const pick = async ([ax, az], [bx, bz]) => {
  for (const [x, z] of [
    [ax, az],
    [bx, bz],
  ]) {
    await aim(x + 0.5, 61, z + 0.5);
    await key('KeyQ');
    await tick(6);
  }
};

await choose('Snowcrown');
await arena();
const empty = await state('hash()');

// ---- picking ----
await say('select');
check('"select" asks for the first block', /first block/.test(await said()), await said());
await pick([190, 206], [209, 217]);
check(
  'two punches select the box between them',
  JSON.stringify(await selection()) === '{"from":[190,60,206],"to":[209,60,217]}',
  [await selection(), await said(3)],
);
check('and break nothing', (await state('hash()')) === empty);
await say('unselect');
check('"unselect" forgets it', (await selection()) === null, await said());
await say('select two blocks');
await aim(200.5, 61, 208.5);
await key('KeyQ');
await tick(6);
await key('KeyQ');
check(
  'the same block twice is refused',
  /same block/.test(await said()) && !(await selection()),
  await said(),
);
await say('unselect');
await key('KeyQ');
await tick(3);
check('after "unselect" a punch is a punch again', !/block/.test(await said()), await said());

// ---- no block in view ----
/** Hover with your feet at a point, look at the sky and punch. */
const punchFrom = async (x, y, z) => {
  await run(`P.fly = true; P.v.set(0, 0, 0); P.p.set(${x} + 0.5, ${y}, ${z} + 0.5); P.pitch = 1.5;`);
  await tick(2);
  await run(`P.v.set(0, 0, 0); P.p.set(${x} + 0.5, ${y}, ${z} + 0.5); P.pitch = 1.5;`);
  await key('KeyQ');
  await tick(6);
};
await arena();
await say('select');
await punchFrom(190, 75, 206);
check('with no block in view the corner is where you are', /where you are/.test(await said()), await said());
await punchFrom(190, 75, 206);
check(
  'the same place twice is refused',
  /same corner/.test(await said()) && !(await selection()),
  await said(),
);
await punchFrom(205, 85, 217);
check(
  'the opposite corner can be where you are too',
  JSON.stringify(await selection()) === '{"from":[190,74,206],"to":[205,84,217]}',
  [await selection(), await said(3)],
);
await say('unselect');
await arena();
await say('select');
await aim(190.5, 61, 206.5);
await key('KeyQ');
await tick(6);
await punchFrom(209, 61, 217);
check(
  'a block and where you stand go together, and a build stands on the ground',
  JSON.stringify(await selection()) === '{"from":[190,60,206],"to":[209,60,217]}',
  [await selection(), await said(3)],
);
await say('unselect');
check('and nothing is broken', (await state('hash()')) === empty);

// ---- building in it ----
/** The box around everything above the floor: { from, to, n }. */
const built = () =>
  run(`const from = [999, 999, 999], to = [-1, -1, -1]; let n = 0;
    for (let x = 160; x < 241; x++) for (let z = 160; z < 241; z++) for (let y = 61; y < 80; y++) if (W.vox[at(x, y, z)]) {
      n++; [x, y, z].forEach((v, i) => { from[i] = Math.min(from[i], v); to[i] = Math.max(to[i], v); }); }
    return { from, to, n };`);
const isAcross = ({ from, to }, [x0, z0], [x1, z1]) =>
  from[0] === x0 && from[2] === z0 && to[0] === x1 && to[2] === z1 && from[1] === 61;
const punch = async (ticks = 230) => {
  await key('KeyQ');
  await buildIt();
  await tick(ticks, 0.1);
};

for (const [text, a, b] of [
  ['build a castle', [188, 206], [213, 221]],
  ['build a house', [195, 206], [200, 212]],
  ['a gold pyramid', [190, 206], [204, 220]],
]) {
  await arena();
  await say('select');
  await pick(a, b);
  await say(text);
  check(
    `"${text}" is shown first`,
    (await state('hash()')) === empty && /fills your space.*punch/.test(await said()),
    await said(),
  );
  // Wherever you look, it stays in the space.
  await run('P.pitch = 0.6; P.yaw = 0.3');
  await punch();
  check(`and then built just as big as the space`, isAcross(await built(), a, b), [
    await built(),
    await said(2),
  ]);
  check('and the space is used up', (await selection()) === null);
  await say('remove my build');
  check('"remove my build" takes it away', (await state('hash()')) === empty, await said());
}

for (const [yaw, a, b] of [
  [Math.PI / 2, [206, 192], [216, 207]],
  [Math.PI, [192, 185], [206, 194]],
  [-Math.PI / 2, [184, 192], [194, 207]],
]) {
  await arena();
  await say('select');
  await pick(a, b);
  await run(`P.yaw = ${yaw}`);
  await say('build a castle');
  await punch();
  check(
    `it fits facing the other ways too (${yaw.toFixed(1)})`,
    isAcross(await built(), a, b),
    await built(),
  );
  await say('remove my build');
}

// A second block higher up says how high.
await arena();
await run('for (let y = 61; y < 71; y++) W.vox[at(210, y, 214)] = 3;');
await say('select');
await aim(195.5, 61, 206.5);
await key('KeyQ');
await tick(6);
await aim(210.5, 70.5, 214);
await key('KeyQ');
await tick(6);
await say('build a wall');
await punch();
{
  const { to } = await built();
  check('a higher second block gives the height', to[1] === 70 && to[0] === 210, [
    await built(),
    await said(3),
  ]);
}

// ---- with a power ----
await arena();
await run('P.fx = {}');
await key('KeyZ');
await page.fill('#snow', 'castle');
await page.click('#sizes button:has-text("Select a space")');
await tick(3);
await pick([186, 206], [215, 219]);
check(
  'the box has a button for it and comes back with your words',
  (await page.inputValue('#snow')) === 'castle' && /30 x 14/.test(await page.textContent('#sizes')),
);
await page.click('#modal button:has-text("Make it")');
await tick(3);
check(
  'the snow castle fills the space',
  /fills your space, 30 blocks wide, 14 deep/.test(await said()),
  await said(),
);
await punch();
check('and is built there', isAcross(await built(), [186, 206], [215, 219]), await built());
await say('melt my snow');
await say('build a castle');
check('without a selection you look where you want it', /is ready/.test(await said()), await said());

await finish();
