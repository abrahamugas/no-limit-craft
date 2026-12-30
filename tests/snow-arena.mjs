/*
 * What the Snowcrown and plant power tests share.
 *
 * What: one browser page with a player who has Snowcrown, on a flat stone floor high above the land.
 * How: keys are pressed for real; time is moved with __nlc.step(dt) through tick(). state() reads and run()
 *   changes the game inside the page, where the names in HELPERS can be used.
 * Exports: game, page, check, tick, state, run, say, said, key, arena, spawn, order, build, buildIt, choose, finish.
 * Careful: arena() lays a fresh floor and removes creatures and timers.
 */
import { openGame } from './harness.mjs';

const results = [];
export function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

export const game = await openGame('src', { width: 480, height: 300 });
export const { page } = game;
page.setDefaultTimeout(5000);
export const tick = (count = 5, dt = 0.05) =>
  page.evaluate(
    ([n, d]) => {
      for (let i = 0; i < n; i++) window.__nlc.step(d);
    },
    [count, dt],
  );
const HELPERS = `const { G, P, W, E, S, BLOCKS } = window.__nlc;
  const at = (x, y, z) => x + z * 384 + y * 384 * 384;
  const hash = () => { let h = 7; for (const b of W.vox) h = Math.imul(h ^ b, 16777619); return h >>> 0; };
  const names = () => { const c = {}; for (const b of W.vox) if (b) c[b] = (c[b] || 0) + 1;
    return Object.fromEntries(Object.entries(c).map(([b, n]) => [BLOCKS[b].n, n])); };
  const find = (name) => { const b = BLOCKS.findIndex((x) => x && x.n === name); const i = W.vox.indexOf(b);
    return i < 0 ? null : [i % 384, Math.floor(i / 147456), Math.floor(i / 384) % 384]; };`;
export const state = (expression) => page.evaluate(`(() => { ${HELPERS} return ${expression}; })()`);
export const run = (code) => page.evaluate(`(() => { ${HELPERS} ${code} })()`);
export const say = async (text, ticks = 4) => {
  await page.evaluate((command) => window.__nlc.runCommand(command), text);
  await tick(ticks);
};
export const said = (count = 1) => page.evaluate((n) => window.__said.slice(-n).join(' | '), count);
export const key = (code) => page.keyboard.press(code);
/** Fresh stone floor at y 60, player in the middle looking along +z and down by `pitch`. */
export const arena = async (pitch = -0.4) => {
  await run(`E.mobs.length = 0;
    for (let x = 160; x < 241; x++) for (let z = 160; z < 241; z++) for (let y = 60; y < 90; y++)
      W.vox[at(x, y, z)] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = ${pitch}; P.fly = false; P.fx = {}; P.cool = 0;
    P.rush = []; P.hp = 20; P.bar[0] = null; P.sel = 0;`);
  await tick(3);
};
export const spawn = (kind, x, z) => run(`window.__nlc.spawn('${kind}', ${x}, 61, ${z}).yaw = 0;`);
export const order = async (text, ticks = 3) => {
  await run('P.fx.ice = 0');
  await key('KeyJ');
  await page.fill('#ice', text);
  await page.click('#modal button:has-text("Do it")');
  await tick(ticks);
};
export const build = async (text, move = 0) => {
  await run(`for (const name in P.fx) if (name.startsWith('move${move}:')) P.fx[name] = 0;`);
  await key(['KeyZ', 'KeyX'][move]);
  await page.fill('#snow', text);
  await page.click('#modal button:has-text("Make it")');
  await tick(2);
};

/** After a punch: build it the way it is, unless something else was in the way of the box. */
export const buildIt = async () => {
  await tick(2);
  if (await page.isVisible('#build-it')) {
    await page.click('#build-it');
    await tick(1);
  }
};

/** Choose a power at the PowerSchool, in survival mode, and stand on the floor. */
export async function choose(power = 'Snowcrown') {
  await page.click('#quick');
  await page.click('#modal button:has-text("PowerSchool")');
  await page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
  await page.click(`.pc:has-text("${power}")`);
  await tick();
  await say('survival mode');
  await say('make me headmaster');
  await arena();
}

export async function finish() {
  check('no errors in the page', game.errors.length === 0, game.errors);
  const failed = results.filter((result) => !result.passed);
  console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
  await game.close();
  process.exit(failed.length ? 1 : 0);
}
