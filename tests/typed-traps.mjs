/*
 * Traps that you type: "make a trap that sucks them in and then explodes them out and starts burning them".
 *
 * What: that the words become the right steps in the right order, that a trap waits until a creature steps on it and then
 *   does them, for the moss, the ice and the plants, that the ground is whole afterwards, and that it never makes anything
 *   else out of words it doesn't know.
 * How: see tests/snow-arena.mjs, in your own private dimensions. Run with `node tests/typed-traps.mjs`. Exits with code 1 if
 *   any check failed.
 * Careful: checks build on each other.
 */
import { check, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

// ---- the words ----
const wish = (text, kind = 'gloom') =>
  page.evaluate(
    async ([words, what]) => {
      const { isTrapOrder, trapWish } = await import('/js/commands/trap-words.js');
      const { steps, unknown } = trapWish(words, what);
      return [isTrapOrder(words), steps.map(([step]) => step).join(' '), unknown.join(' ')].join(' / ');
    },
    [text, kind],
  );
for (const [text, wanted, kind] of [
  ['make a trap that sucks them in and then explodes them out and starts burning them', 'suck explode burn'],
  ['a trap that burns people', 'burn'],
  ['make a trap', 'hold'],
  ['make a fire trap', 'burn'],
  ['make an ice trap', 'freeze'],
  ['make an ice trap', 'hold', 'frost'],
  ['make a trap that throws them into the air, freezes them and poisons them', 'throw freeze poison'],
  ['make a trap that pulls them under and squeezes them', 'pit squeeze'],
  ['make a trap that drops them into a pit', 'pit'],
  ['make a trap that explodes without fire', 'explode'],
  ['make a trap that catches them then infects them', 'hold infect'],
  ['make a trap that sets the zombies on fire and makes them dizzy', 'burn dizzy'],
]) {
  const got = await wish(text, kind);
  check(`words: ${text}${kind ? ' (ice)' : ''}`, got === `true / ${wanted} / `, got);
}
for (const text of [
  'trap the cow',
  'make a trap room',
  'grow a fly trap',
  'make a trap around the cow',
  'golems, trap the cow',
]) {
  const got = await wish(text);
  check(`no trap to put down: ${text}`, got.startsWith('false'), got);
}
const seconds = await page.evaluate(async () => {
  const { trapWish } = await import('/js/commands/trap-words.js');
  return JSON.stringify(
    trapWish('make a trap that holds them for 7 seconds and burns them for ten seconds').steps,
  );
});
check('words: for how many seconds', seconds === '[["hold",7],["burn",10]]', seconds);

// ---- in the game ----
await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await run('G.set.mobsBite = false; G.time = 0.3;');
const enter = async (kind) => {
  await page.evaluate(async (what) => {
    const { openPocket } = await import('/js/world/pockets.js');
    const { pocketMiddle } = await import('/js/world/pocket-land.js');
    const { playerId } = await import('/js/core/identity.js');
    const { clearLooks } = await import('/js/entities/power-looks.js');
    clearLooks();
    const [x, y, z] = pocketMiddle(openPocket(playerId(), what, 'Somebody'));
    const { P, E } = window.__nlc;
    P.p.set(x + 0.5, y + 0.05, z + 0.5);
    P.v.set(0, 0, 0);
    P.yaw = 0;
    P.pitch = -0.35;
    P.fx = {};
    P.hp = 20;
    E.mobs = [];
  }, kind);
  await tick(10);
};
const order = async (button, id, text, ticks = 25) => {
  await run('P.fx.ice = 0; window.__said.length = 0;');
  await key(button);
  await page.fill(id, text);
  await page.click('#modal button:has-text("Do it")');
  await page.waitForTimeout(60);
  await tick(ticks);
};
const spot = () =>
  page.evaluate(async () => {
    const { spotAhead } = await import('/js/player/casting.js');
    return spotAhead(40).toArray();
  });
/** A cow that can take a lot, this far beside the trap. */
const cow = ([x, y, z], beside = 0) =>
  run(
    `const m = window.__nlc.spawn('cow', ${x + beside}, ${y}, ${z}); m.hp = 1000; m.order = { do: 'stay' };`,
  );
const COW = "E.mobs.find((m) => m.k === 'cow')";
/** Step until this is true, at most so many steps. Returns the number of the step, or 0. */
const until = async (expression, most = 80) => {
  for (let i = 1; i <= most; i++) {
    await tick(1);
    if (await state(expression)) {
      return i;
    }
  }
  return 0;
};
const FULL = 'make a trap that sucks them in and then explodes them out and starts burning them';

for (const [kind, power, button, id] of [
  ['gloom', 'gloomroot', 'KeyP', '#moss'],
  ['frost', 'snowcrown', 'KeyJ', '#ice'],
  ['garden', 'plant', 'KeyP', '#plants'],
]) {
  await enter(kind);
  await say(`give me ${power} powers level 10`);
  await tick(20);
  const at = await spot();
  await order(button, id, FULL);
  check(
    `${kind}: the trap says what it will do`,
    /suck in, then explode, then burn/.test(await said()),
    await said(3),
  );
  check(`${kind}: it is no statue to build`, !/ready|punch to build/.test(await said(9)), await said(9));
  await tick(40);
  await run('E.mobs = [];');
  // One steps on it, another stands five blocks away.
  await cow(at);
  await cow(at, 5);
  const FAR_ONE = "E.mobs.filter((m) => m.k === 'cow')[1]";
  const middle = `Math.hypot(${FAR_ONE}.p.x - ${at[0]}, ${FAR_ONE}.p.z - ${at[2]})`;
  const pulled = await until(`${middle} < 1`, 40);
  check(`${kind}: it sucks in who is near`, pulled, [await state(middle), await said(3)]);
  check(
    `${kind}: and says whom it caught`,
    /Your trap caught 2 creatures/.test(await said(3)),
    await said(3),
  );
  const before = await state(`${FAR_ONE}.st.fire > 0`);
  const blown = await until(`${middle} > 2.5`, 60);
  check(`${kind}: then it throws them out`, blown && !before, await state(middle));
  check(`${kind}: the explosion hurts`, await state(`${FAR_ONE}.hp < 995`), await state(`${FAR_ONE}.hp`));
  check(`${kind}: then they burn`, await until(`${FAR_ONE}.st.fire > 3`, 40), await state(`${FAR_ONE}.st`));
  await tick(60);
  await run('E.mobs = [];');
  await cow(at);
  await tick(20);
  check(`${kind}: it works once`, await state(`${COW}.hp === 1000 && !(${COW}.st.fire > 0)`));
  await run('E.mobs = [];');
}

// ---- the others, with the moss ----
await enter('gloom');
const at = await spot();
const ground = () =>
  page.evaluate(async ([x, y, z]) => {
    const { getBlock } = await import('/js/world/voxels.js');
    let all = '';
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dy = -7; dy < 4; dy++)
          all += getBlock(Math.floor(x) + dx, Math.floor(y) + dy, Math.floor(z) + dz) + ' ';
    return all;
  }, at);
const whole = await ground();
await order('KeyP', '#moss', 'make a trap that drops them into a pit');
await cow(at);
check('pit: they fall in', await until(`${COW}.p.y < ${at[1] - 3}`, 60), await state(`${COW}.p.y`));
await tick(160);
check('pit: they are out again', await state(`${COW}.p.y > ${at[1] - 1}`), await state(`${COW}.p.y`));
await run('E.mobs = [];');
await tick(20);
check('pit: the ground is whole again', (await ground()) === whole);

await order('KeyP', '#moss', 'make a trap');
await cow(at);
await tick(10);
check('a plain trap holds', await state(`${COW}.st.freeze > 3`), await said(2));
await tick(160);
await run('E.mobs = [];');
check('and its cage goes away', (await ground()) === whole);

await order('KeyP', '#moss', 'make a trap that poisons and infects them');
await cow(at);
check('infect: a servant', await until(`!!${COW}.owner`, 60), await said(2));
await run('E.mobs = [];');
await tick(200);

await order('KeyP', '#moss', FULL);
await run(`P.p.set(${at}); P.hp = 20;`);
await tick(80);
check('it leaves its maker alone', await state('P.hp === 20 && !P.effects.burn'), await said(2));
await order('KeyP', '#moss', 'remove my traps', 5);
check('traps can be taken away', /Your trap is gone/.test(await said()), await said());

// ---- words it doesn't know ----
await order('KeyP', '#moss', 'make a trap that wobblifies');
check(
  'words nobody knows: it says so and makes nothing',
  /don\u2019t know .*wobblifies.*made nothing/.test(await said(2)) && !/hidden|ready/.test(await said(9)),
  await said(9),
);
await order('KeyP', '#moss', 'make a trap that burns and wobblifies');
check(
  'one word it doesn\u2019t know: it says so and makes the rest',
  /didn\u2019t understand .*wobblifies/.test(await said(9)) && /It will burn\./.test(await said(9)),
  await said(9),
);
await say('make a trap that freezes them and then explodes');
check('T works too, with "then" in it', /It will freeze, then explode\./.test(await said()), await said(3));
await finish();
