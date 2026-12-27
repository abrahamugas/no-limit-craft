/*
 * Accounts at the game's own web address: signing up, logging in, and worlds that follow the player.
 *
 * What: runs the real server like tests/server.mjs, with one player on two computers and a stranger.
 * How: see tests/server.mjs for WRANGLER. Every openGame() is a computer of its own, with nothing saved on it.
 *   Run with `node tests/accounts.mjs`. Exits with code 1 if a check failed.
 * Careful: checks build on each other.
 */
import fs from 'node:fs';
import path from 'node:path';
import { logIn, openGame, openMore, openTab, signUp } from './harness.mjs';
import { startCloud } from './cloud-server.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const cloud = await startCloud();
const site = { url: cloud.url, close: async () => {} };
const games = [];
async function open(start = '', saved = null) {
  const game = await openGame('', {
    ...{ site, path: start, realTime: true, width: 900, height: 700 },
    beforeLoad: (page) =>
      page.addInitScript((before) => {
        const begin = 1700000000000 + Math.floor(performance.timeOrigin % 1e9);
        Date.now = () => begin + Math.floor(performance.now());
        if (before && !localStorage.getItem('wobblewild')) {
          localStorage.setItem('wobblewild', JSON.stringify(before));
        }
      }, saved),
  });
  games.push(game);
  return game;
}
const inPage = (expression) =>
  `(() => { const { G, P, W, E, NET, store } = window.__nlc; return ${expression}; })()`;
const value = (game, expression) => game.page.evaluate(inPage(expression));
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(inPage(expression), null, { timeout, polling: 80 })
    .then(() => true)
    .catch(() => false);
const shows = (game, selector, pattern) =>
  until(game, `${pattern}.test(document.querySelector('${selector}')?.innerText || '')`);
const picture = (game, name) => game.page.screenshot({ path: path.join(cloud.data, name + '.png') });
const put = (game, index, block = 1) =>
  game.page.evaluate(
    async ([i, b]) => (await import('/js/world/edits.js')).setBlocks([[i, b]]),
    [index, block],
  );
const cell = (x, y, z) => x + z * 384 + y * 384 * 384;
const at = (index) => `W.vox[${index}]`;
const [A, B, C, D] = [40, 44, 48, 52].map((x) => cell(x, 50, 40));
const closePicker = (game) =>
  game.page.click('#modal button:has-text("Giant camp")', { timeout: 6000 }).catch(() => {});
const quit = (game) => value(game, '(window.__nlc.quitToMenu(), 1)');
const sync = (game) => game.page.evaluate(async () => (await import('/js/net/own-worlds.js')).syncOwn());
const service = (game, what, ...rest) =>
  game.page.evaluate(
    async ([name, all]) => {
      const { askServer } = await import('/js/net/account.js');
      return askServer(name, ...all).then(
        (result) => ({ result }),
        (error) => ({ error: error.message }),
      );
    },
    [what, rest],
  );
const problem = (game, pattern) => shows(game, '#t-login .problem', pattern);
const PASSWORD = 'green blocks 7';

try {
  // ---- signing up ----
  // This browser has a world from before there were accounts.
  const old = {
    id: 1699999999000,
    name: 'Old world',
    terrain: 'isles',
    mode: 'creative',
    seed: 5,
    size: [384, 80],
  };
  const home = await open('', { worlds: [old], nick: 'Player 5', player: 111 });
  check('the login page comes first', await home.page.isVisible('#t-login'));
  check('and nothing else', !(await home.page.isVisible('#t-play')));
  check('worlds from before are promised to stay', await shows(home, '#t-login', '/1 world on this/'));
  await picture(home, 'sign-up');
  await home.page.fill('[name="username"]', 'Robin');
  await home.page.fill('[name="password"]', 'short');
  await home.page.click('#t-login button.go');
  check('a short password is refused', await problem(home, '/at least 8/'));
  await home.page.fill('[name="username"]', 'a b');
  await home.page.fill('[name="password"]', PASSWORD);
  await home.page.click('#t-login button.go');
  check('and so is a name with a space', await problem(home, '/3 to 16/'));
  const keyBefore = await home.page.evaluate(() => localStorage.getItem('no-limit-craft-key'));
  await signUp(home.page, 'Robin', PASSWORD);
  check('signing up opens the start page', await home.page.isVisible('#t-play'));
  check('with the name', (await home.page.innerText('#who b')) === 'Robin');
  check('and the world from before', await shows(home, '#worlds', '/Old world/'));
  check(
    'the password is not kept in the browser',
    !(await home.page.evaluate((word) => JSON.stringify(localStorage).includes(word), PASSWORD)),
  );
  await sync(home);
  await picture(home, 'start');
  await home.page.reload();
  check('the player stays logged in', await home.page.isVisible('#who b'));

  // ---- the first computer plays ----
  await home.page.click('#quick');
  check('the big button plays the world', await until(home, `G.on && G.world.name === 'Old world'`));
  await closePicker(home);
  await put(home, A);
  await value(home, `(P.inv = { 'b:1': 7 }, 1)`);
  await quit(home);
  const missing = await sync(home);
  check('leaving a world saves it online', missing.length === 0, missing);

  // ---- a stranger ----
  const eve = await open();
  await eve.page.click('#t-login button.plain');
  await eve.page.fill('[name="username"]', 'robin');
  await eve.page.fill('[name="password"]', 'something else');
  await eve.page.click('#t-login button.go');
  check('a name can only be taken once', await problem(eve, '/has that name/'));
  await eve.page.click('#t-login button.plain');
  await eve.page.fill('[name="username"]', 'Robin');
  await eve.page.fill('[name="password"]', 'something else');
  await eve.page.click('#t-login button.go');
  check('a wrong password is refused', await problem(eve, '/don.t go together/'));
  const nobody = await service(eve, 'logIn', 'Nobody', 'something else');
  check('with the same answer as a wrong name', nobody.error === 'wrong', nobody);
  const account = await value(home, 'store.account.a');
  const spying = await eve.page.evaluate(
    async ([owner, id]) => {
      const { useService } = await import('/js/core/service.js');
      const card = (await useService('db')).doc(`own/${owner}/list/${id}`);
      const fails = (promise) =>
        promise.then(
          () => false,
          () => true,
        );
      return [
        (await card.get()).exists,
        await fails(card.set({ v: 99 })),
        await fails(card.collection('pieces').doc('x-0').set({ d: 'x' })),
      ];
    },
    [account, String(old.id)],
  );
  check("nobody else can read or change a player's worlds", !spying[0] && spying[1] && spying[2], spying);
  check(
    'not even as somebody without an account',
    (await service(eve, 'saveOwn', '5', { n: 'x' }, 0)).error === 'permission_denied',
  );
  const oldKey = await eve.page.evaluate(
    ([key, url]) =>
      new Promise((resolve) => {
        const socket = new WebSocket(url.replace(/^http/, 'ws') + 'live');
        socket.onopen = () => socket.send(JSON.stringify({ t: 'hi', secret: key, tab: 'abcdef12' }));
        socket.onmessage = () => resolve('let in');
        socket.onclose = ({ code }) => resolve(code);
      }),
    [keyBefore, cloud.url],
  );
  check('the key from before signing up is worth nothing', oldKey === 4005, oldKey);

  // ---- the second computer ----
  const away = await open();
  await logIn(away.page, 'robin', PASSWORD);
  check('logging in shows the same world', await shows(away, '#worlds', '/Old world/'));
  await away.page.click('#quick');
  await until(away, 'G.on');
  check('with what was built, and the backpack', await value(away, `${at(A)} === 1 && P.inv['b:1'] === 7`));
  check('and things belong to the same player', await value(away, 'store.player === 111'));
  await put(away, B);

  // ---- the same world on both at once ----
  await home.page.click('#quick');
  check('opening it on the first computer stops the second', await until(away, '!G.on'));
  check('which says why', await shows(away, '#menusay', '/somewhere else/'));
  check('and the first goes on with everything', await until(home, `G.on && ${at(B)} === 1`));

  // ---- changes on two computers ----
  await away.page.waitForTimeout(500);
  await away.page.evaluate(async () => {
    // As if this computer had been offline: built, but not sent.
    const { store, persist } = window.__nlc;
    const [world] = store.worlds;
    world.edits = [...world.edits, [48 + 40 * 384 + 50 * 384 * 384, 1]];
    store.saved[world.id].d = 1;
    persist();
  });
  await put(home, D);
  await quit(home);
  await sync(home);
  await sync(away);
  check('changes on two computers are both kept', await shows(away, '#menusay', '/Old world was changed on two[^]*\\(copy\\)/'));
  const both = await value(
    away,
    `store.worlds.map(({ name, edits }) => [name, ...[${C}, ${D}].map((i) => edits.some(([cell]) => cell === i))])`,
  );
  check(
    'each in its own world',
    JSON.stringify(both.find(([name]) => name === 'Old world')) === '["Old world",false,true]' &&
      JSON.stringify(both.find(([name]) => name !== 'Old world')) === '["Old world (copy)",true,false]',
    both,
  );
  await sync(home);
  check('on both computers', (await value(home, 'store.worlds.length')) === 2);

  // ---- a world with friends, then the other computer ----
  await openTab(home.page, 'invite');
  await home.page.click('#share button.go');
  await shows(home, '#invsay', '/link is (ready|copied)/');
  const link = await home.page.$eval('#share .link input', (input) => new URL(input.value).pathname.slice(1));
  const sam = await open(link);
  check('a friend with a link needs no account', await shows(sam, '#hosts', '/Type your name above/'));
  await picture(sam, 'link');
  await sam.page.fill('#nick', 'Sam');
  await sam.page.click('#hosts button');
  check('and comes in', await until(sam, 'G.on', 60000));
  await quit(sam);
  check('afterwards they see the login page', await until(sam, `!document.querySelector('#t-login').hidden`));
  await openTab(sam.page, 'join');
  check('with a way back to the world', await shows(sam, '#hosts', '/by Robin/'));
  await openTab(home.page, 'play');
  await sync(home);
  await sync(away);
  check(
    'the invitation is on the other computer too',
    await value(away, 'store.worlds.some((world) => world.access?.links.length === 1 && world.online)'),
    await value(away, 'store.worlds.map(({ name, access, online }) => [name, access, online])'),
  );
  await sam.page.click('[data-tab="play"]');
  await signUp(sam.page, 'Sam', 'sam likes blocks');
  await openTab(sam.page, 'join');
  check('a friend who signs up keeps the invitation', await shows(sam, '#hosts', '/by Robin/'));

  // ---- deleting ----
  await openTab(away.page, 'play');
  await openMore(away.page);
  await away.page.click('#worlds >> text=Delete');
  await away.page.click('#worlds >> text=Really delete?');
  await sync(away);
  await sync(home);
  check('a deleted world is gone on both', (await value(home, 'store.worlds.length')) === 1);

  // ---- logging out ----
  await home.page.click('#who button');
  await home.page.waitForSelector('#t-login:visible');
  check(
    'logging out leaves nothing on the computer',
    await value(home, '!store.worlds.length && !store.account && !store.nick'),
  );
  check('the other computer stays logged in', await until(away, `!!store.account`));
  await logIn(home.page, 'Robin', PASSWORD);
  check('and logging in brings the world back', await until(home, 'store.worlds.length === 1'));

  // ---- guessing ----
  let last = {};
  for (let i = 0; i < 45 && last.error !== 'too_many'; i++) {
    last = await service(eve, 'logIn', 'Robin', 'guess ' + i);
  }
  check('guessing passwords is stopped', last.error === 'too_many', last);
  const errors = games.flatMap((game) => game.errors);
  check('no errors in any page', !errors.length, errors.slice(0, 5));
} catch (error) {
  check('the test ran to its end', false, String(error.stack).slice(0, 900));
  for (const [index, game] of games.entries()) {
    console.log(await game.page.innerText('#menu').catch(() => ''), game.errors.slice(0, 3));
    await picture(game, 'broken-' + index).catch(() => {});
  }
} finally {
  await Promise.all(games.map((game) => game.close()));
  await cloud.stop();
  if (process.env.KEEP) {
    console.log('pictures in ' + cloud.data);
  } else {
    fs.rmSync(cloud.data, { recursive: true, force: true });
  }
}
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
