/*
 * Friends in a world while its owner is away.
 *
 * What: an owner, a friend who may build and a friend who may only look, with and without the owner: opening,
 *   building, handing over, coming back, merging, backups, taking invitations back, and a store that fails.
 * How: three browser pages in real time, connected through tests/fake-room.mjs, which also stands in for the
 *   online store with its access rules. Run with `node tests/away.mjs`. Exits with code 1 if a check failed.
 * Careful: checks build on each other. The page's own saving timer is slow, so tests call saveOnline().
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const bus = createBus();
const open = (peerId) =>
  openGame('src', {
    realTime: true,
    width: 420,
    height: 320,
    beforeLoad: async (page) => {
      await installFakeRoom(page, peerId, bus, 'u_' + peerId.split('-')[0]);
      // The harness freezes the clock's meaning; handing over needs real time.
      await page.addInitScript(() => {
        Date.now = () => 1700000000000 + Math.floor(performance.now());
      });
    },
  });
const [host, sam, alex] = await Promise.all(['pat-1', 'sam-2', 'alex-3'].map(open));

const inPage = (expression) =>
  `(() => { const { G, P, W, E, NET, store } = window.__nlc; return ${expression}; })()`;
const value = (game, expression) => game.page.evaluate(inPage(expression));
const until = (game, expression, timeout = 40000) =>
  game.page
    .waitForFunction(inPage(expression), null, { timeout, polling: 80 })
    .then(() => true)
    .catch(() => false);
const shows = (game, selector, pattern) =>
  until(game, `${pattern}.test(document.querySelector('${selector}')?.innerText || '')`);
const said = (game, pattern) => until(game, `window.__said.some((line) => ${pattern}.test(line))`);
const tab = (game, name) => game.page.click(`[data-tab="${name}"]`);
const quit = (game) => value(game, '(window.__nlc.quitToMenu(), 1)');
const save = (game) => game.page.evaluate(() => window.__nlc.saveOnline());
const put = (game, index, block) =>
  game.page.evaluate(
    async ([i, b]) => (await import('/js/world/edits.js')).setBlocks([[i, b]]),
    [index, block],
  );
const at = (index) => `W.vox[${index}]`;
const cell = (x, y, z) => x + z * 384 + y * 384 * 384;
const closePicker = (game) => game.page.click('#modal button:has-text("Giant camp")').catch(() => {});
const worldName = '/Go to My world while Pat is away/';
const goIn = async (game) => {
  await tab(game, 'join');
  await shows(game, '#hosts', worldName);
  await game.page.click('#hosts button');
};
const [A, B, C, D, F, H] = [40, 44, 48, 52, 56, 60].map((x) => cell(x, 50, 40));

await value(host, `(store.player = 111, document.querySelector('#nick').value = 'Pat', 1)`);
await value(sam, '(store.player = 222, 1)');
await value(alex, '(store.player = 333, 1)');

// ---- the owner invites two friends ----
await tab(sam, 'join');
await sam.page.fill('#nick', 'Sam');
await tab(host, 'invite');
await shows(host, '#invwait', '/Sam/');
await host.page.fill('#invname', 'Sam');
await host.page.check('#invbuild');
await host.page.press('#invname', 'Enter');
await until(host, 'G.on');
await closePicker(host);
check('the invited friend comes in', await until(sam, 'G.on', 90000));
await closePicker(sam);
const id = await value(host, 'G.world.id');
const mine = `worlds/u_pat/list/${id}`;
check('the world is online after the first invitation', await until(host, 'G.world.online?.v >= 1'));
await tab(alex, 'join');
await alex.page.fill('#nick', 'Alex');
await host.page.keyboard.press('KeyM');
await shows(host, '#invwait', '/Alex/');
await host.page.fill('#invname', 'Alex');
await host.page.press('#invname', 'Enter');
await until(alex, 'G.on', 90000);
await closePicker(alex);
check(
  'the choice is kept for each friend',
  await until(host, `G.world.guests.map((g) => g.n + g.b).join() === 'Sam1,Alex0'`),
);
await host.page.keyboard.press('Escape');
await value(host, '(P.inv = { "b:1": 5 }, 1)');
await put(host, A, 1);
await until(sam, `${at(A)} === 1`);
await save(host);
const personal = await host.page.evaluate(async () => {
  const { sharedPart } = await import('/js/core/world-parts.js');
  return ['inv', 'powers', 'pos', 'role', 'guests'].filter((key) => key in sharedPart(window.__nlc.G.world));
});
check("the owner's own things are not put online", personal.length === 0, personal);

// ---- the owner leaves, the friends stay ----
await quit(host);
const both = 'G.on && NET.room && !NET.waiting';
check('when the owner leaves, the friends go on', (await until(sam, both)) && (await until(alex, both)));
const runners = await Promise.all([sam, alex].map((game) => value(game, 'NET.hosting ? 1 : 0')));
await until(sam, 'NET.hosting');
await until(alex, 'NET.client && G.on');
check(
  'one of them runs the world, the one who may build',
  (await value(sam, 'NET.hosting')) && (await value(alex, 'NET.client')),
  runners,
);
check(
  'with what the owner built',
  (await until(sam, `${at(A)} === 1`)) && (await until(alex, `${at(A)} === 1`)),
);
check(
  'the ranks are as the owner chose',
  (await value(sam, `G.role === 'member' && !G.owner`)) && (await until(alex, `G.role === 'visitor'`)),
  [await value(sam, 'G.role'), await value(alex, 'G.role')],
);
await put(sam, B, 1);
await value(sam, `(G.chests[${C}] = [['b:1', 7]], 1)`);
check('a build by one friend reaches the other', await until(alex, `${at(B)} === 1`));
await value(alex, `NET.queue.push({ k: 'set', e: [[${D}, 1]] })`);
await alex.page.waitForTimeout(700);
check(
  "somebody who may only look can't build, whatever their game sends",
  await value(sam, `${at(D)} === 0`),
);
await save(sam);
check("it is saved under the friend, not over the owner's save", bus.data.has(`away/u_sam/list/u_pat~${id}`));

// ---- the owner comes back ----
await value(host, `(store.worlds[0].edits.push([${F}, 1]), 1)`);
await tab(host, 'play');
await host.page.click('#quick');
check('the owner gets the world back', await until(host, 'G.on && G.owner && NET.hosting', 60000));
check(
  "with what the friend built, and the owner's own changes",
  await value(host, `${at(A)} === 1 && ${at(B)} === 1 && ${at(F)} === 1 && G.chests[${C}]?.[0][1] === 7`),
  await value(host, `[${at(A)}, ${at(B)}, ${at(F)}, G.chests[${C}]]`),
);
check('the owner is told who built', await said(host, '/Sam built here while you were away/'));
check(
  'the owner keeps their own things and rank',
  await value(host, `P.inv['b:1'] === 5 && G.role === 'headmaster'`),
);
check(
  'the friends come along',
  (await until(sam, 'NET.client && G.on', 60000)) && (await until(alex, 'NET.client && G.on', 60000)),
);
check(
  'and are members again',
  (await until(sam, `G.role === 'member'`)) && (await until(alex, `G.role === 'member'`)),
);

// ---- somebody who may only look, alone ----
await quit(sam);
await tab(sam, 'play');
await save(host);
await quit(host);
check('a friend who may only look can stay too', await until(alex, 'G.on && NET.hosting', 60000));
check('as a visitor', await value(alex, `G.role === 'visitor'`));
await put(alex, D, 1);
await save(alex);
check('and nothing of it is saved', ![...bus.data.keys()].some((path) => path.startsWith('away/u_alex')));
await goIn(sam);
check('somebody who may build takes over', await until(sam, 'G.on && NET.hosting', 60000));
check('without what was never saved', await value(sam, `${at(D)} === 0 && ${at(B)} === 1`));
check('and the other follows', await until(alex, 'G.on && NET.client', 60000));
await quit(alex);

// ---- a page that closes without saying goodbye ----
await put(sam, H, 1);
await save(sam);
await sam.page.evaluate(() => {
  window.__fakeRoomPost({ room: 'lobby', kind: 'leave', peer: 'sam-2', by: 'u_sam' });
});
await sam.page.reload();
await goIn(alex);
check('the next one gets in anyway, with the last save', await until(alex, `G.on && ${at(H)} === 1`, 60000));
await quit(alex);

// ---- the store fails ----
bus.broken.add('u_pat');
await host.page.click('#quick');
check('without the online store the owner can still play', await until(host, 'G.on', 60000));
check('and is told', await said(host, '/online copy of this world can.t be reached/'));
await put(host, D, 1);
const before = JSON.stringify(bus.data.get(mine));
await save(host);
await quit(host);
bus.broken.clear();
check('nothing is overwritten by that', JSON.stringify(bus.data.get(mine)) === before);
await host.page.click('#quick');
await until(host, 'G.on && NET.hosting', 60000);
check(
  'the next time both are put together',
  await value(host, `${at(D)} === 1 && ${at(H)} === 1`),
  await value(host, `[${at(D)}, ${at(H)}]`),
);
await quit(host);

// ---- going back, and taking invitations back ----
await tab(host, 'invite');
check('there is a version from before', await shows(host, '#invbackups', '/before Sam built/'));
await host.page.click('#invbackups button');
await host.page.click('#invbackups button:has-text("Really go back?")');
check('going back works', await shows(host, '#invsay', '/as it was before/'));
check(
  'only what came after is gone',
  await value(
    host,
    `(() => { const e = new Map(store.worlds[0].edits); return e.get(${D}) === 1 && e.get(${B}) === 1 && !e.get(${H}); })()`,
  ),
);
check('and the version of just now is kept too', await shows(host, '#invbackups', '/before you went back/'));
await host.page.click('#invguests .pl:has-text("Sam") button:has-text("Builds")');
check('the owner can change who may build', await shows(host, '#invguests', '/Sam[^]*Only looks/'));
await until(host, `!document.querySelector('#t-invite form').inert`);
await host.page.click('#invguests .pl:has-text("Alex") button:has-text("Remove")');
await until(host, 'store.worlds[0].guests.length === 1');
await until(host, `!document.querySelector('#t-invite form').inert`);
await sam.page.evaluate(() => 0);
await goIn(sam);
check(
  'a friend who may no longer build is a visitor',
  await until(sam, `G.on && G.role === 'visitor'`, 60000),
);
await quit(sam);
await goIn(alex);
check("a friend without an invitation can't come in", await shows(alex, '#joinsay', '/invite you again/'));

// ---- deleting the world ----
await tab(host, 'play');
await host.page.click('#worlds .w button:has-text("Delete")');
await host.page.click('#worlds .w button:has-text("Really delete?")');
await host.page.waitForTimeout(1500);
check(
  'a deleted world is gone online too',
  ![...bus.data.keys()].some((path) => path.startsWith('worlds/')),
  [...bus.data.keys()],
);
check("nobody ever wrote to somebody else's part", bus.refused.length === 0, bus.refused);

for (const [name, game] of Object.entries({ host, sam, alex })) {
  check(`no page errors (${name})`, game.errors.length === 0, game.errors);
  await game.close();
}
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
