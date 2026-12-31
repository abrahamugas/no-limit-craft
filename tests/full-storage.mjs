/*
 * More worlds than fit in the browser.
 *
 * What: somebody with an account has big worlds that don't fit in one browser together. All of them open, what is
 *   built in them is kept, nothing that is only here is ever dropped, and a full browser without an account keeps
 *   what it had.
 * How: runs the real server like tests/accounts.mjs. Every openGame() is a computer of its own. A browser stores
 *   about 5 million letters for one address; each world here takes about 1.6 million.
 *   Run with `node tests/full-storage.mjs`. Exits with code 1 if a check failed.
 * Careful: checks build on each other.
 */
import fs from 'node:fs';
import { logIn, openGame, signUp } from './harness.mjs';
import { startCloud } from './cloud-server.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const cloud = await startCloud();
const site = { url: cloud.url, close: async () => {} };
const games = [];
async function open() {
  const game = await openGame('', {
    ...{ site, realTime: true, width: 900, height: 700 },
    beforeLoad: (page) =>
      page.addInitScript(() => {
        const begin = 1700000000000 + Math.floor(performance.timeOrigin % 1e9);
        Date.now = () => begin + Math.floor(performance.now());
      }),
  });
  games.push(game);
  return game;
}
const inPage = (expression) =>
  `(() => { const { G, P, W, NET, store } = window.__nlc; return ${expression}; })()`;
const value = (game, expression) => game.page.evaluate(inPage(expression));
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(inPage(expression), null, { timeout, polling: 80 })
    .then(() => true)
    .catch(() => false);
const sync = (game) => game.page.evaluate(async () => (await import('/js/net/own-worlds.js')).syncOwn());
const put = (game, index, block = 1) =>
  game.page.evaluate(
    async ([i, b]) => (await import('/js/world/edits.js')).setBlocks([[i, b]]),
    [index, block],
  );
const quit = (game) => value(game, '(window.__nlc.quitToMenu(), 1)');
/** Names of the worlds that are written in the browser. */
const written = (game) =>
  game.page.evaluate(() =>
    JSON.parse(localStorage.getItem('wobblewild'))
      .worlds.map(({ name }) => name)
      .sort(),
  );
const FIRST = 384 * 384 * 60;
const BIG = 130000;
/** A world as earlier versions of the game saved it, with many blocks. */
const makeWorld = (game, number, blocks = BIG) =>
  game.page.evaluate(
    ([n, count, first]) => {
      const { store, persist } = window.__nlc;
      store.worlds.unshift({
        ...{ id: 1690000000000 + n, name: `World ${n}`, terrain: 'isles', mode: 'creative', seed: n },
        ...{ size: [384, 80], school: 1, ranked: 1, role: 'headmaster', time: 0.3, pos: [200.5, 90, 200.5] },
        edits: Array.from({ length: count }, (_, i) => [first + i, 1 + (n % 3)]),
      });
      return persist();
    },
    [number, blocks, FIRST],
  );
const row = (name) => `#worlds .w > button:has-text("${name}")`;
async function play(game, name) {
  await game.page.click(row(name), { timeout: 15000 });
  const isOpen = await until(game, `G.on && G.world.name === '${name}'`, 20000);
  return isOpen || game.page.innerText('#menusay');
}
const NAMES = [1, 2, 3, 4].map((n) => `World ${n}`);
const PASSWORD = 'green blocks 7';

try {
  // ---- four worlds, room for three ----
  const home = await open();
  await signUp(home.page, 'Robin', PASSWORD);
  for (const n of [1, 2, 3]) {
    check(`world ${n} fits`, await makeWorld(home, n));
  }
  check('the fourth does not, while none of them is online', !(await makeWorld(home, 4)));
  check(
    'and what was written stays',
    (await written(home)).join() === NAMES.slice(0, 3).join(),
    await written(home),
  );
  const missing = await sync(home);
  check('all four are saved in the account', !missing.length, missing);
  const kept = await written(home);
  check('then the browser keeps as many as fit', kept.length === 3, kept);

  // ---- loading the page again ----
  await home.page.reload();
  await sync(home);
  check(
    'all four are in the list after loading the page again',
    await until(
      home,
      NAMES.map((name) => `document.querySelector('#worlds').innerText.includes('${name}')`).join('&&'),
    ),
  );
  for (const [i, name] of NAMES.entries()) {
    const opened = await play(home, name);
    check(`${name} opens`, opened === true, opened);
    if (opened === true) {
      const blocks = await value(home, 'G.world.edits.length');
      check('with every block', blocks === BIG, blocks);
      await put(home, 40 + 40 * 384 + (50 + i) * 147456, 3);
      await quit(home);
    }
  }
  check('everything is sent', !(await sync(home)).length);

  // ---- another computer ----
  const other = await open();
  await logIn(other.page, 'Robin', PASSWORD);
  await sync(other);
  for (const [i, name] of NAMES.entries()) {
    const opened = await play(other, name);
    check(`${name} opens on another computer`, opened === true, opened);
    if (opened === true) {
      const isThere = await value(other, `W.vox[${40 + 40 * 384 + (50 + i) * 147456}] === 3`);
      check('with what was built last', isThere && (await value(other, 'G.world.edits.length')) === BIG + 1);
      await quit(other);
    }
  }
  await sync(other);

  // ---- a world that is only here is never left out ----
  await other.page.evaluate(() => {
    window.__online = window.WebSocket.prototype.send;
    window.WebSocket.prototype.send = () => {};
  });
  await makeWorld(other, 5);
  check(
    'a new world pushes out one that is online',
    (await written(other)).includes('World 5'),
    await written(other),
  );
  await makeWorld(other, 6);
  await makeWorld(other, 7);
  const onlyHere = await written(other);
  check(
    'until only worlds are left that are not online',
    onlyHere.join() === 'World 5,World 6,World 7',
    onlyHere,
  );
  check('the next one is refused', !(await makeWorld(other, 8, BIG)));
  check('and those stay', (await written(other)).join() === onlyHere.join(), await written(other));
  await other.page.evaluate(() => {
    window.__nlc.store.worlds.shift();
  });
  await other.page.reload();
  check('once the server answers, they are sent too', !(await sync(other)).length);
  await sync(home);
  const known = await home.page.evaluate(async () => {
    const { elsewhere } = await import('/js/net/own-worlds.js');
    return [...window.__nlc.store.worlds.map(({ name }) => name), ...elsewhere().map(({ n }) => n)].sort();
  });
  check(
    'and seven worlds are in the account',
    known.join() === [...NAMES, 'World 5', 'World 6', 'World 7'].join(),
    known,
  );

  // ---- a world that is too big for a browser alone ----
  await makeWorld(home, 9, 450000);
  check('a world too big for any browser is sent', !(await sync(home)).length);
  await home.page.reload();
  await sync(home);
  const huge = await play(home, 'World 9');
  check('and opens', huge === true && (await value(home, 'G.world.edits.length')) === 450000, huge);
  await put(home, 40 + 40 * 384 + 50 * 147456, 3);
  await quit(home);
  check('and is saved', !(await sync(home)).length);
  await home.page.reload();
  await sync(home);
  await play(home, 'World 9');
  check('with what was built', await value(home, `W.vox[${40 + 40 * 384 + 50 * 147456}] === 3`));
  await quit(home);
  await sync(home);
  check(
    'no world was made twice',
    await value(home, "!document.querySelector('#worlds').innerText.includes('copy')"),
    await home.page.innerText('#worlds'),
  );
  const errors = games.flatMap((game) => game.errors);
  check('no errors in any page', !errors.length, errors.slice(0, 5));
} catch (error) {
  check('the test ran to its end', false, String(error.stack).slice(0, 900));
} finally {
  await Promise.all(games.map((game) => game.close()));
  await cloud.stop();
  fs.rmSync(cloud.data, { recursive: true, force: true });
}
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
