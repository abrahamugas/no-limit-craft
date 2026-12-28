/*
 * The game at its own web address: links, public worlds, ranks, removing, playing without the owner.
 *
 * What: runs the real server (server/) in Cloudflare's own local runtime, with an owner, a friend with a member
 *   link, one with a visitor link and a stranger from the public list, each in a browser of their own.
 * How: tests/cloud-server.mjs starts the server. The owner and the stranger make accounts (tests/accounts.mjs
 *   has more about those); friends with a link have none. Run with `node tests/server.mjs`. Exits with code 1 if a check failed.
 * Careful: checks build on each other. The page's own saving timer is slow, so tests call saveOnline().
 */
import fs from 'node:fs';
import path from 'node:path';
import { startCloud } from './cloud-server.mjs';
import { openGame, openTab, openMore, signUp } from './harness.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const cloud = await startCloud();
const { url, data, start: startServer, stop: stopServer } = cloud;
const site = { url, close: async () => {} };

// ---- the players ----

const open = (nick, start = '') =>
  openGame('', {
    ...{ site, path: start, realTime: true, width: 460, height: 420 },
    // A pretended microphone that beeps.
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    beforeLoad: (page) =>
      page.addInitScript((name) => {
        const begin = 1700000000000 + Math.floor(performance.timeOrigin % 1e9);
        Date.now = () => begin + Math.floor(performance.now());
        if (name && !localStorage.getItem('wobblewild')) {
          localStorage.setItem('wobblewild', JSON.stringify({ worlds: [], nick: name }));
        }
      }, nick),
  });

const inPage = (expression) =>
  `(() => { const { G, P, W, E, NET, store } = window.__nlc; return ${expression}; })()`;
const value = (game, expression) => game.page.evaluate(inPage(expression));
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(inPage(expression), null, { timeout, polling: 80 })
    .then(() => true)
    .catch(() => false);
const shows = (game, selector, pattern, timeout) =>
  until(game, `${pattern}.test(document.querySelector('${selector}')?.innerText || '')`, timeout);
const tab = (game, name) => openTab(game.page, name);
const quit = (game) => value(game, '(window.__nlc.quitToMenu(), 1)');
const save = (game) => game.page.evaluate(() => window.__nlc.saveOnline());
const put = (game, index, block) =>
  game.page.evaluate(
    async ([i, b]) => (await import('/js/world/edits.js')).setBlocks([[i, b]]),
    [index, block],
  );
const at = (index) => `W.vox[${index}]`;
const cell = (x, y, z) => x + z * 384 + y * 384 * 384;
const closePicker = (game) =>
  game.page.click('#modal button:has-text("Giant camp")', { timeout: 6000 }).catch(() => {});
const pick = (game, label, option) =>
  game.page.selectOption(`#share label:has-text("${label}") select`, option);
const ready = (game) => until(game, `!document.querySelector('#share').inert`);
const links = (game) =>
  game.page.$$eval('#share .link input', (inputs) =>
    inputs.map((input) => new URL(input.value).pathname.slice(1)),
  );
const ask = (game, ...question) =>
  game.page.evaluate(async (all) => {
    const { useService } = await import('/js/core/service.js');
    return (await useService('worlds')).ask(...all).then(
      (result) => ({ result }),
      (error) => ({ error: error.message }),
    );
  }, question);
const [A, B, C, D, F] = [40, 44, 48, 52, 56].map((x) => cell(x, 50, 40));

let games = [];
try {
  const pat = await open('Pat');
  games.push(pat);
  await signUp(pat.page, 'Pat', 'pat likes blocks');

  // ---- making links ----
  await tab(pat, 'invite');
  check('the form starts private', await shows(pat, '#share', '/Private: only people with a link/'));
  await pick(pat, 'Friends with a new link can', 'always');
  await pat.page.click('#share button.go');
  check('a link can be made before playing', await shows(pat, '#invsay', '/link is (ready|copied)/'));
  await pick(pat, 'Friends with a new link can', 'look');
  await pat.page.click('#share button.go');
  await until(pat, `document.querySelectorAll('#share .link').length === 2`);
  // The newest comes first.
  const [visitorLink, memberLink] = await links(pat);
  check('links are short', /^[a-z0-9]{8}$/.test(memberLink) && /^[a-z0-9]{8}$/.test(visitorLink));
  const mail = await pat.page.getAttribute('#share .link a', 'href');
  check(
    'the email invitation has the link in it',
    mail.startsWith('mailto:?subject=') && decodeURIComponent(mail).includes(url + visitorLink),
    mail,
  );
  await pat.page.screenshot({ path: path.join(data, 'share.png') });

  // ---- coming in by link, first without the owner ----
  const sam = await open('', memberLink);
  games.push(sam);
  check('somebody new is asked for a name', await shows(sam, '#hosts', '/Type your name above/'));
  await sam.page.fill('#nick', 'Sam');
  await sam.page.click('#hosts button');
  check('a link works while the owner is away', await until(sam, 'G.on', 60000));
  await closePicker(sam);
  check(
    'a member link that allows it lets them build then',
    await value(sam, `G.role === 'member' && !G.owner && NET.hosting`),
  );
  await put(sam, A, 1);
  await save(sam);
  await quit(sam);
  await until(sam, '!G.on');
  await sam.page.waitForTimeout(800);

  await tab(pat, 'play');
  await pat.page.click('#worlds .w button');
  check('the owner opens the world', await until(pat, 'G.on && NET.hosting', 60000));
  await closePicker(pat);
  check('and finds what the friend built', await value(pat, `${at(A)} === 1`));

  // ---- playing together ----
  await tab(sam, 'join');
  check(
    'the friend finds the world again',
    await shows(sam, '#hosts', '/My world[\\s\\S]*being played now/'),
  );
  await sam.page.click('#hosts .world');
  check(
    'and comes in as a member',
    (await until(sam, 'G.on', 60000)) && (await until(pat, 'NET.others.size === 1')),
  );
  await until(sam, `G.role === 'member' && NET.client`);
  const vic = await open('Vic', visitorLink);
  games.push(vic);
  check('a visitor link needs no name twice', await until(vic, 'G.on && NET.client', 60000));
  check('and makes a visitor', await until(vic, `G.role === 'visitor'`), await value(vic, 'G.role'));
  await Promise.all([sam, vic].map(closePicker));
  await put(sam, B, 1);
  check(
    'what one builds, all see',
    (await until(pat, `${at(B)} === 1`)) && (await until(vic, `${at(B)} === 1`)),
  );
  await value(vic, `NET.queue.push({ k: 'set', e: [[${C}, 1]] })`);
  await vic.page.waitForTimeout(900);
  check("a visitor can't build, whatever their game sends", await value(pat, `${at(C)} === 0`));

  await vic.page.evaluate(() => window.__nlc.runCommand('send hello from Vic'));
  const wrote = "window.__said.includes('Vic: hello from Vic')";
  check('but can chat with everybody', (await until(pat, wrote)) && (await until(sam, wrote)));

  // ---- voice ----
  const mayTalk = (game) => value(game, 'NET.room.mayTalk()');
  check('invited players may talk with their voice', (await mayTalk(pat)) && (await mayTalk(vic)));
  const offer = (n) => `NET.queue.push({ k: 'voice', to: '${patId}', n: ${n} })`;
  const patId = await value(pat, 'NET.me');
  await pat.page.evaluate(() => {
    window.__offers = [];
    window.__nlc.NET.room.on('g', ({ data }) => data.k === 'voice' && window.__offers.push(data.n));
  });
  const talk = (game, what) =>
    game.page.evaluate(async (name) => (await import('/js/net/voice.js'))[name](), what);
  await Promise.all([talk(pat, 'joinVoice'), talk(sam, 'joinVoice')]);
  const hears = (game, name) =>
    until(
      game,
      `[...document.querySelectorAll('#voice .loud')].some((talker) => talker.textContent === '${name}')`,
    );
  check('and hear each other', (await hears(pat, 'Sam')) && (await hears(sam, 'Pat')));
  await value(sam, offer(1));
  check('the server passes on what sets up a talk', await until(pat, 'window.__offers.includes(1)'));

  // ---- what the server refuses ----
  const id = await value(pat, 'String(G.world.id)');
  const patAccount = await value(pat, 'G.world.online.o');
  const key = `${patAccount}~${id}`;
  const eve = await open('Eve');
  games.push(eve);
  await signUp(eve.page, 'Eve', 'eve likes blocks');
  const code = await value(pat, 'NET.code');
  const spying = await eve.page.evaluate(
    async ([room, world, owner, worldId]) => {
      const { useService } = await import('/js/core/service.js');
      const [lobby, db] = await Promise.all([useService('room'), useService('db')]);
      const card = db.doc(`worlds/${owner}/list/${worldId}`);
      const fails = (promise) =>
        promise.then(
          () => false,
          () => true,
        );
      return {
        seen: lobby.peers().length,
        card: (await card.get()).exists,
        room: await fails(lobby.join('ww-' + room, world)),
        write: await fails(card.set({ n: 'mine', v: 99 })),
        run: await fails(db.doc('runs/' + world).set({ p: lobby.peers()[0].peer })),
      };
    },
    [code, key, patAccount, id],
  );
  check(
    'a stranger sees and gets nothing of a private world',
    spying.seen === 1 && !spying.card && spying.room && spying.write && spying.run,
    spying,
  );
  check('and it is not in the list', !(await ask(eve, 'list')).result.length);
  check('nor can they go in by its key', (await ask(eve, 'enter', { key }, 'Eve')).error === 'no_world');
  const stolen = await ask(vic, 'makeLink', id, { r: 1, b: 1 });
  check(
    'a friend can only make links for their own worlds',
    stolen.result
      ? (await ask(eve, 'enter', { code: stolen.result.code }, 'Eve')).result?.o !== patAccount
      : true,
  );
  const visitorsSave = await vic.page.evaluate(
    async ([world, account]) => {
      const { useService } = await import('/js/core/service.js');
      const db = await useService('db');
      return db
        .doc(`away/${account}/list/${world}`)
        .set({ b: 1, k: 99 })
        .then(
          () => 'saved',
          (e) => e.message,
        );
    },
    [key, await value(vic, 'NET.me.split(".")[0]')],
  );
  check("a visitor can't save changes online", visitorsSave === 'permission_denied', visitorsSave);

  // ---- ranks that last ----
  await pat.page.keyboard.press('KeyM');
  await ready(pat);
  await pat.page.selectOption('#modal [aria-label="Rank for Vic"]', 'member');
  check('the owner can raise a visitor', await until(vic, `G.role === 'member'`));
  await pat.page.waitForTimeout(500);
  await quit(vic);
  await tab(vic, 'join');
  await shows(vic, '#hosts', '/My world/');
  await vic.page.click('#hosts .world');
  check(
    'and they are a member the next time too',
    (await until(vic, 'G.on', 60000)) &&
      (await until(vic, `G.role === 'member'`)) &&
      (await value(pat, `Object.values(G.roles).every((role) => role === 'member')`)),
  );

  // ---- a public world ----
  await pat.page.keyboard.press('Escape');
  await pat.page.keyboard.press('KeyM');
  await ready(pat);
  await pick(pat, 'Who can come in', 'public');
  check('public worlds have more settings', await shows(pat, '#share', '/People from the list/'));
  await ready(pat);
  check(
    'nobody can talk in a public world',
    (await until(sam, '!NET.room.mayTalk()')) && (await until(pat, '!NET.room.mayTalk()')),
  );
  check('and whoever was talking stops', await until(sam, `document.querySelector('#voice').hidden`));
  await value(sam, offer(2));
  await sam.page.waitForTimeout(900);
  check('whatever their game sends', await value(pat, '!window.__offers.includes(2)'));
  check('a public world is in the list', (await ask(eve, 'list')).result?.[0]?.n === 'My world');
  await tab(eve, 'join');
  await shows(eve, '#hosts', '/by Pat, look around, 3 players/');
  await eve.page.screenshot({ path: path.join(data, 'join.png') });
  await eve.page.click('#hosts .world');
  check(
    'a stranger comes in as a visitor',
    (await until(eve, 'G.on', 60000)) && (await until(eve, `G.role === 'visitor'`)),
  );
  await closePicker(eve);
  await pick(pat, 'People from the list', '1');
  check('and may build as soon as the owner says so', await until(eve, `G.role === 'member'`));
  await ready(pat);
  await pat.page.screenshot({ path: path.join(data, 'pause.png') });

  // ---- the connection breaks ----
  await until(pat, 'NET.others.size === 3');
  await stopServer();
  await pat.page.waitForTimeout(500);
  await put(pat, D, 1);
  await startServer();
  check(
    'when the server starts anew, everybody plays on',
    (await until(sam, `G.on && ${at(D)} === 1`, 40000)) && (await until(vic, `G.on && ${at(D)} === 1`)),
  );
  await pat.page.waitForTimeout(12000);
  check(
    'and nobody was lost',
    await until(pat, 'NET.others.size === 3'),
    await value(pat, 'NET.others.size'),
  );

  // ---- removing somebody ----
  await pat.page.keyboard.press('Escape');
  await pat.page.keyboard.press('KeyM');
  await pat.page.click('#modal .pl [aria-label="Remove Eve"]');
  await pat.page.click('#modal .pl [aria-label="Remove Eve"]');
  check('the owner removes a player', await until(eve, '!G.on'));
  check('who is told so', await shows(eve, '#joinsay', '/removed you/'));
  check(
    'and gone for the others',
    await until(sam, `![...NET.others.values()].some((other) => other.name === 'Eve')`),
  );
  const again = [
    await ask(eve, 'enter', { key }, 'Eve'),
    await ask(eve, 'enter', { code: memberLink }, 'Eve'),
  ];
  check(
    "they can't come back, not even with a link",
    again.every(({ error }) => error === 'blocked'),
    again,
  );
  await ready(pat);
  check('the owner sees who was removed', await shows(pat, '#share', '/Removed[\\s\\S]*Eve/'));
  await pat.page.click('text=Let back in');
  await ready(pat);
  check('and can undo it', !!(await ask(eve, 'enter', { key }, 'Eve')).result);

  // ---- a link made while playing ----
  await pat.page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url });
  await pat.page.click('#modal #share button.go');
  await until(pat, `document.querySelectorAll('#share .link').length === 3`);
  await shows(pat, '#invsay', '/link is (ready|copied)/');
  const inSight = (selector) =>
    pat.page.$eval(selector, (node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2) === node;
    });
  check(
    'a link made while playing is in sight, with its buttons, on a small screen',
    (await inSight('#share .link input')) && (await inSight('#share .link a')),
  );
  const [newLink] = await links(pat);
  const copied = await pat.page.evaluate(() => navigator.clipboard.readText());
  check('and is copied already', copied === url + newLink, copied);
  await pat.page.screenshot({ path: path.join(data, 'link.png') });

  // ---- turning a link off ----
  const off = '#share .link >> nth=-1 >> button:has-text("urn off")';
  await pat.page.click(off);
  await pat.page.click(off);
  await until(pat, `document.querySelectorAll('#share .link').length === 2`);
  check(
    'a link that is off lets nobody in',
    (await ask(eve, 'enter', { code: memberLink }, 'Eve')).error === 'no_link',
  );
  check('friends who came with it may come back', !!(await ask(sam, 'enter', { key }, 'Sam')).result);

  // ---- the owner leaves ----
  await pick(pat, 'While I’m away, people from the list', '1');
  await ready(pat);
  await save(pat);
  await quit(pat);
  const both = 'G.on && NET.room && !NET.waiting';
  check(
    'friends go on when the owner leaves',
    (await until(sam, `!G.on || ${both}`)) &&
      (await until(sam, `NET.hosting && ${both}`, 40000)) &&
      (await until(vic, `NET.client && ${both}`, 40000)),
  );
  check(
    'each with what they may do then',
    await until(vic, `G.role === 'visitor'`),
    await value(vic, 'G.role'),
  );
  check('a closed world is not in the list', !(await ask(eve, 'list')).result.length);
  await tab(eve, 'join');
  const closed = await ask(eve, 'enter', { key }, 'Eve');
  check('and closed to strangers', closed.result?.standing === -1, closed);
  await put(sam, F, 1);
  await save(sam);

  // ---- the owner is back, then deletes the world ----
  await tab(pat, 'play');
  await pat.page.click('#worlds .w button');
  check('the owner takes over again', await until(pat, `G.on && NET.hosting && ${at(F)} === 1`, 60000));
  check(
    'and the friends follow',
    (await until(sam, `NET.client && ${both}`, 60000)) && (await until(vic, `NET.client && ${both}`, 60000)),
  );
  await quit(sam);
  await quit(vic);
  await quit(pat);
  await tab(pat, 'play');
  await pat.page.waitForTimeout(1500);
  await openMore(pat.page);
  await pat.page.click('#worlds >> text=Delete');
  await pat.page.click('#worlds >> text=Really delete?');
  await pat.page.waitForTimeout(800);
  check('a deleted world is gone online', (await ask(sam, 'enter', { key }, 'Sam')).error === 'no_world');
  const errors = games.flatMap((game) => game.errors);
  check('no errors in any page', !errors.length, errors.slice(0, 5));
} catch (error) {
  check('the test ran to its end', false, String(error.stack).slice(0, 900));
  for (const game of games) {
    console.log(
      await game.page
        .evaluate(() => [
          window.__said?.slice(-4),
          document.querySelector('#joinsay')?.innerText,
          document.querySelector('#invsay')?.innerText,
        ])
        .catch(() => null),
      game.errors.slice(0, 3),
    );
  }
} finally {
  await Promise.all(games.map((game) => game.close()));
  await stopServer();
  if (process.env.KEEP) {
    console.log('pictures in ' + data);
  } else {
    fs.rmSync(data, { recursive: true, force: true });
  }
}
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
