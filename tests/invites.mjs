/*
 * Inviting players by name, with an owner and two friends.
 *
 * What: checks that a waiting friend is brought into the world by name, that the invitation lasts, that
 *   nobody else sees the world, and that an invitation can be taken back.
 * How: three browser pages in real time, connected through tests/fake-room.mjs. Run with
 *   `node tests/invites.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other.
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
    width: 480,
    height: 360,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const [host, sam, alex] = await Promise.all(['host-1', 'sam-2', 'alex-3'].map(open));

const value = (game, expression) =>
  game.page.evaluate(`(() => { const { G, P, NET, store } = window.__nlc; return ${expression}; })()`);
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(`(() => { const { G, P, NET, store } = window.__nlc; return ${expression}; })()`, null, {
      timeout,
      polling: 60,
    })
    .then(() => true)
    .catch(() => false);
const text = (game, selector) => game.page.innerText(selector);
const shows = (game, selector, pattern) =>
  until(game, `${pattern}.test(document.querySelector('${selector}')?.innerText || '')`);
const tab = (game, name) => game.page.click(`[data-tab="${name}"]`);
const quit = (game) => value(game, '(window.__nlc.quitToMenu(), 1)');
const invite = async (name) => {
  await host.page.fill('#invname', name);
  await host.page.press('#invname', 'Enter');
};
const closePicker = (game) => game.page.click('#modal button:has-text("Giant camp")', { timeout: 60000 });

// Every page of the harness uses the same random seed, so give each its own player id.
await value(sam, '(store.player = 222, 1)');
await value(alex, '(store.player = 333, 1)');

// ---- inviting by name ----
await tab(host, 'invite');
check('nobody is waiting at first', await shows(host, '#invwait', '/Nobody is waiting/'));
await invite('Sam');
check('a name that is not waiting is refused', await shows(host, '#invsay', '/Nobody called Sam/'));
check('and starts no world', (await value(host, '!G.on && store.worlds.length === 0')) === true);
await tab(sam, 'join');
await sam.page.fill('#nick', 'Sam');
await tab(alex, 'join');
await alex.page.fill('#nick', 'sam');
check(
  'waiting players are listed',
  await until(host, `document.querySelectorAll('#invwait button').length === 2`),
);
await until(
  host,
  `[...document.querySelectorAll('#invwait button')].every((b) => /^sam$/i.test(b.textContent))`,
);
await invite('SAM');
check('two players with one name are not mixed up', await shows(host, '#invsay', '/2 players called/'));
await host.page.fill('#invname', 'Sa');
await alex.page.fill('#nick', 'Alex');
await shows(host, '#invwait', '/Alex/');
check('a list that changes keeps what is typed', (await host.page.inputValue('#invname')) === 'Sa');
await invite(' sam ');
check('inviting starts the world', await until(host, 'G.on', 60000));
await closePicker(host);
check('the invited friend comes in by themselves', await until(sam, 'G.on', 90000));
await closePicker(sam);
check('as a member', await value(sam, 'G.role === "member" && !G.owner'));
check('the owner sees them', await until(host, `[...NET.others.values()].some((o) => o.name === 'Sam')`));
check(
  'somebody else does not see the world',
  (await value(alex, '!G.on')) && (await alex.page.locator('#hosts button').count()) === 0,
);
await alex.page.evaluate(async () => {
  const { NET } = window.__nlc;
  const { joinWorld } = await import('/js/net/connection.js');
  const peer = NET.lobby.peers().find((p) => p.presence.h);
  joinWorld({ peer: peer.peer, c: peer.presence.h.c });
});
await alex.page.waitForTimeout(4000);
check('and gets no world when their game asks anyway', await value(alex, '!G.on'));
await alex.page.evaluate(async () => (await import('/js/net/connection.js')).leaveWorld());

// ---- coming back ----
await quit(sam);
await tab(sam, 'join');
check(
  'after leaving they are not pulled back in',
  (await shows(sam, '#hosts', '/Join .* in My world/')) && (await value(sam, '!G.on')),
);
await sam.page.click('#hosts button');
check('they can come back without a new invitation', await until(sam, 'G.on', 60000));
await quit(host);
check('when the owner leaves they are told', await shows(sam, '#joinsay', '/closed the world/'));
check(
  'and see what they are invited to',
  await shows(sam, '#hosts', '/You are invited to My world/'),
  await text(sam, '#hosts'),
);
await tab(host, 'play');
await host.page.click('#quick');
await until(host, 'G.on', 60000);
check('playing the world again opens it by itself', await until(host, 'NET.hosting'));
check(
  'the friend gets the button, and is not pulled in',
  (await shows(sam, '#hosts', '/Join .* in My world/')) && (await value(sam, '!G.on')),
);
check('still only for them', (await alex.page.locator('#hosts button').count()) === 0);

// ---- the pause screen ----
const time = await value(host, 'G.time');
await host.page.keyboard.press('KeyM');
await host.page.waitForSelector('#invname');
const paused = await value(host, 'G.time');
await host.page.waitForTimeout(500);
check('an open world with nobody in it still pauses', (await value(host, 'G.time')) === paused, time);
await tab(alex, 'play');
await tab(alex, 'join');
await shows(host, '#invwait', '/Alex/');
await invite('Alex');
check('inviting works while playing', await until(alex, 'G.on', 60000));
await quit(alex);

// ---- taking an invitation back ----
await host.page.click('#invguests .pl:has-text("Sam") button:has-text("Remove")');
check(
  'a removed friend no longer sees the world',
  await until(sam, `!document.querySelector('#hosts button') && !store.invites.length`),
  await text(sam, '#hosts'),
);
check(
  'the other invitation stays',
  await value(host, 'G.world.guests.length === 1 && G.world.guests[0].n === "Alex"'),
);
await host.page.click('#modal button:has-text("Open this world to friends")');
check('opening it to everybody still works', await shows(sam, '#hosts', '/Join .* in My world/'));
await quit(host);
check('quitting closes it', await until(sam, `!document.querySelector('#hosts button')`));

// ---- quitting while it is still opening ----
await host.page.evaluate(async () => {
  const { playWorld } = await import('/js/session.js');
  playWorld(window.__nlc.store.worlds[0]);
  window.__nlc.quitToMenu();
});
await host.page.waitForTimeout(800);
check('a world left at once is not left open', await value(host, '!NET.hosting && !NET.room'));

for (const [name, game] of Object.entries({ host, sam, alex })) {
  check(`no page errors (${name})`, game.errors.length === 0, game.errors);
  await game.close();
}
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
