/*
 * Getting out of the water: hold Space and swim against the edge.
 *
 * What: pools of different depths with banks of different heights, at a fast and at a slow frame rate.
 * How: see tests/snow-arena.mjs. Run with `node tests/swimming.mjs`. Prints one line per check and exits with
 *   code 1 if any failed.
 */
import { arena, check, finish, page, run, say, state, tick } from './snow-arena.mjs';

/** The top layer of the water is always y 64, so a bank level with it is stood on at y 65. */
const LEVEL = 65;

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await run('G.set.mobsBite = false');

/**
 * A pool in the middle of a stone bank: `bank` blocks above the water, `depth` deep, `size` blocks to each side.
 * `roof` puts stone that many blocks above the water.
 */
async function pool({ depth = 1, bank = 0, size = 0, liquid = 'Water', roof = 0 }) {
  await arena(0);
  await run(`const liquid = BLOCKS.findIndex((block) => block && block.n === '${liquid}');
    for (let x = 190; x < 212; x++) for (let z = 190; z < 212; z++) for (let y = 61; y < 75; y++) {
      const inside = Math.abs(x - 200) <= ${size} && Math.abs(z - 200) <= ${size};
      W.vox[at(x, y, z)] = y === 64 + ${roof} && ${roof} ? 3
        : inside ? (y <= 64 && y > 64 - ${depth} ? liquid : y <= 64 ? 3 : 0)
        : y <= 64 + ${bank} ? 3 : 0;
    }
    P.p.set(200.5, ${65 - depth}, 200.5); P.v.set(0, 0, 0); P.hp = 20;`);
}

/** Hold keys for some seconds. Returns the highest the feet came and whether they ever stood that high. */
async function hold(keys, seconds, dt) {
  for (const code of keys) await page.keyboard.down(code);
  const reached = await page.evaluate(
    ([count, step]) => {
      const { P } = window.__nlc;
      const seen = { top: 0, stood: 0 };
      for (let i = 0; i < count; i++) {
        window.__nlc.step(step);
        seen.top = Math.max(seen.top, P.p.y);
        if (P.ground) seen.stood = Math.max(seen.stood, P.p.y);
      }
      return seen;
    },
    [Math.round(seconds / dt), dt],
  );
  for (const code of keys) await page.keyboard.up(code);
  return reached;
}
const outside = () => state('Math.abs(P.p.z - 200.5) > 0.5 || Math.abs(P.p.x - 200.5) > 0.5');

for (const dt of [1 / 60, 0.05]) {
  const rate = `${Math.round(1 / dt)} frames a second`;
  for (const depth of [1, 3]) {
    for (const bank of [0, 1]) {
      await pool({ depth, bank });
      const { stood } = await hold(['Space', 'KeyW'], 2, dt);
      check(
        `out of water ${depth} deep onto a bank ${bank ? 'one block higher' : 'level with it'}, ${rate}`,
        stood >= LEVEL + bank - 0.01 && (await outside()),
        { stood, at: await state('P.p') },
      );
    }
  }
  await pool({ depth: 3, size: 3 });
  const wide = await hold(['Space', 'KeyD'], 3, dt);
  check(`out of a wide pool, sideways, ${rate}`, wide.stood >= LEVEL - 0.01, wide);

  await pool({ depth: 3, bank: 2 });
  const high = await hold(['Space', 'KeyW'], 3, dt);
  check(
    `a wall two blocks above the water stays too high, ${rate}`,
    high.stood < LEVEL && high.top < 66,
    high,
  );
}

await pool({ depth: 3 });
const still = await hold(['Space'], 2, 1 / 60);
check('only Space keeps you floating in the water', still.top < LEVEL, still);
await pool({ depth: 3 });
const push = await hold(['KeyW'], 2, 1 / 60);
check('only walking does not lift you out', push.top < LEVEL, push);

await pool({ depth: 3, size: 3 });
await run('P.p.set(203.69, 63.5, 198)');
const along = await hold(['Space', 'KeyW'], 0.5, 1 / 60);
check('swimming along the edge does not lift you out', along.top < LEVEL, along);

await pool({ depth: 3, roof: 2 });
const low = await hold(['Space', 'KeyW'], 2, 1 / 60);
check('nor does a gap too low to stand in', low.stood < LEVEL, low);

await finish();
