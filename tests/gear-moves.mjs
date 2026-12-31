/*
 * The powers of the ice, Gloomroot and Thornbloom gear, alone: infection, vines, pickaxes and the G moves.
 *
 * What: the G move of each suit traps the creature you look at, and K or 0 kills or spares it. No answer spares it. Bosses
 *   are too strong. The infection hurts and spreads once. Each pickaxe breaks its own kind of block at once.
 * How: see tests/snow-arena.mjs. Run with `node tests/gear-moves.mjs`. Exits with code 1 if any check failed. With
 *   friends: tests/gear-moves-friends.mjs.
 */
import { arena, check, choose, finish, key, page, run, said, state, tick } from './snow-arena.mjs';

await choose();
await run('G.set.nightMobs = false; G.time = 0.3;');

/** A creature 10 blocks ahead, and the player looking at it in this suit. */
async function face(suit, kind = 'zombie', far = 10) {
  await arena(-0.05);
  await run(`P.armor = '${suit}'; G.mode = 'survival'; window.__said.length = 0;
    const m = window.__m = window.__nlc.spawn('${kind}', 200.5, 61, ${200.5 + far}); m.wt = 99; m.hp = m.t.hp;`);
  await tick(1, 0.01);
}
const cardOpen = () => page.isVisible('#judge');

for (const [suit, name] of [
  ['icearmor', 'ice'],
  ['rootarmor', 'Gloomroot'],
  ['thornarmor', 'Thornbloom'],
]) {
  await face(suit);
  await key('KeyG');
  await tick(2);
  const start = await state('({ grip: window.__m.st.grip > 0, wait: P.fx.pw })');
  check(`${name}: G traps whoever you look at`, start.grip && start.wait > 25, [start, await said(2)]);
  check(`${name}: the choice comes when it has closed`, !(await cardOpen()));
  await tick(50);
  const later = await state('({ x: window.__m.p.x, y: window.__m.p.y, z: window.__m.p.z, hp: P.hp })');
  check(
    `${name}: it can't get away`,
    Math.abs(later.z - 210.5) < 0.1 && (suit === 'rootarmor' ? later.y < 60.7 : later.y > 60.9),
    later,
  );
  check(`${name}: then you can choose`, await cardOpen());
  if (suit === 'rootarmor') {
    await key('Digit0');
    await tick(3);
    const free = await state(
      '({ gone: !!window.__m.gone, y: window.__m.p.y, grip: window.__m.st.grip > 0 })',
    );
    check('0 spares it', !free.gone && free.y > 60.9 && !free.grip, [free, await said()]);
  } else {
    await key('KeyK');
    await tick(3);
    check(`${name}: K kills it`, await state('!!window.__m.gone'), await said());
  }
  check(`${name}: the card is gone`, !(await cardOpen()));
  if (suit === 'icearmor') {
    await run("window.__m = window.__nlc.spawn('zombie', 200.5, 61, 210.5); window.__m.wt = 99;");
    await key('KeyG');
    await tick(2);
    check(
      'not again for half a minute',
      !(await state('window.__m.st.grip > 0')) && /more seconds/.test(await said()),
      await said(),
    );
  }
  // The host remembers the wait in real time, so move its clock on.
  await page.evaluate(() => {
    const now = performance.now.bind(performance);
    performance.now = () => now() + 40000;
  });
}

await face('thornarmor');
await key('KeyG');
await tick(330);
check('without an answer it is spared', !(await state('!!window.__m.gone')) && !(await cardOpen()), [
  await said(2),
  await cardOpen(),
]);
await page.evaluate(() => {
  const now = performance.now.bind(performance);
  performance.now = () => now() + 40000;
});
await face('icearmor', 'frosttyrant');
await key('KeyG');
await tick(2);
check(
  'a boss is too strong',
  !(await state('window.__m.st.grip > 0')) && /too strong/.test(await said()),
  await said(),
);
await face('icearmor', 'zombie', 10);
await run('P.yaw = Math.PI;');
await tick(1, 0.01);
await key('KeyG');
await tick(2);
check('it needs somebody to look at', /Look at a player or a creature/.test(await said()), await said());

// ---- infection and vines ----
await face('', 'zombie', 12);
const ill = await page.evaluate(async () => {
  const { E, P, step, spawn } = window.__nlc;
  const { hitCreature } = await import('/js/entities/creatures.js');
  P.hp = 20;
  const [a, b, c] = [0, 1.5, 3].map((x) => spawn('zombie', 190 + x, 61, 225));
  [a, b, c].forEach((m) => Object.assign(m, { wt: 99, hp: 40, order: { do: 'stay' } }));
  hitCreature(a, 1, 'infect', null);
  a.order = { do: 'stay' };
  step(0.05);
  const spread = [b.st.infect > 0, c.st.infect > 0];
  const flags = a.flags & 8192;
  for (let i = 0; i < 160; i++) step(0.05);
  return {
    hp: a.hp,
    spread,
    flags,
    later: c.st.sick !== undefined,
    over: !(a.st.infect > 0),
    n: E.mobs.length,
  };
});
check('the infection hurts for a while', ill.hp < 33 && ill.hp > 25 && ill.over && ill.flags, ill);
check('and jumps to one other monster, no further', ill.spread[0] && !ill.spread[1] && !ill.later, ill);
const vines = await page.evaluate(async () => {
  const { step, spawn, P } = window.__nlc;
  const { hurtPlayer } = await import('/js/player/status.js');
  P.armor = 'thornarmor';
  P.fx = {};
  const m = spawn('zombie', 200.5, 61, 203.5);
  m.hp = 100;
  m.mad = 8;
  hurtPlayer(1, 'a zombie', 'hit', m);
  step(0.05);
  const from = m.p.clone();
  for (let i = 0; i < 40; i++) step(0.05);
  return { flag: m.flags & 4096, moved: Math.hypot(m.p.x - from.x, m.p.z - from.z) };
});
check('Thornbloom armor wraps whoever hits you, who then stays there', vines.flag && vines.moved < 2, vines);
const sip = await page.evaluate(async () => {
  const { P, spawn } = window.__nlc;
  const { hit } = await import('/js/player/tools.js');
  P.bar[0] = 'w:thornsword';
  P.sel = 0;
  P.hp = 10;
  P.cool = 0;
  P.pitch = -0.1;
  window.__nlc.E.mobs.length = 0;
  spawn('cow', 200.5, 61, 203);
  window.__nlc.step(0.001);
  P.cool = 0;
  hit();
  return P.hp;
});
check('the Thornbloom sword heals you when you hit', sip >= 11, sip);

// ---- pickaxes ----
for (const [pick, block, other] of [
  ['icepick', 'Ice', 'Slate'],
  ['rootpick', 'Raw duskstone', 'Slate'],
  ['thornpick', 'Trunk', 'Slate'],
]) {
  const seconds = await page.evaluate(
    async ([pick, names]) => {
      const { P, W, G, BLOCKS, step } = window.__nlc;
      const { buttonsDown } = await import('/js/player/input.js');
      window.__nlc.E.mobs.length = 0;
      const took = [];
      for (const name of names) {
        const cell = 200 + 203 * 384 + 62 * 384 * 384;
        Object.assign(P, { yaw: 0, pitch: 0, sel: 0, cool: 0, fx: {} });
        P.p.set(200.5, 61, 200.5);
        P.v.set(0, 0, 0);
        P.bar[0] = 'w:' + pick;
        P.inv['w:' + pick] = 1;
        G.mode = 'survival';
        W.vox[cell] = BLOCKS.findIndex((b) => b?.n === name);
        for (let i = 0; i < 20; i++) step(0.01);
        P.cool = 0;
        buttonsDown[0] = 1;
        let steps = 0;
        while (W.vox[cell] && steps++ < 200) step(0.01);
        delete buttonsDown[0];
        took.push(steps / 100);
      }
      return took;
    },
    [pick, [block, other]],
  );
  check(`${pick} breaks ${block} at once, and ${other} not`, seconds[0] < 0.05 && seconds[1] > 0.1, seconds);
}
await finish();
