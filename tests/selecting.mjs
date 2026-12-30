/*
 * "select" and two blocks: picking a space, and building exactly that big in it.
 *
 * How: see tests/snow-arena.mjs. Run with `node tests/selecting.mjs`. Exits with code 1 if a check failed.
 * Careful: checks build on each other.
 */
import { arena, check, choose, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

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

await finish();
