/*
 * Chat between players: a host and two friends.
 *
 * What: the Chat button and the command "send ..." show a message to everybody in the world, whatever their rank, and
 *   commands that begin with "send" still do what they did.
 * How: three pages in real time through tests/fake-room.mjs, like tests/alchemy-friends.mjs. Run with
 *   `node tests/chat.mjs`.
 * Careful: checks build on each other.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const bus = createBus();
const open = (peerId) =>
  openGame('src', {
    realTime: true,
    width: 640,
    height: 400,
    beforeLoad: (view) => installFakeRoom(view, peerId, bus),
  });
const [host, sam, alex] = await Promise.all([open('host-1'), open('sam-2'), open('alex-3')]);
const there = (game, code) => game.page.evaluate(`(() => { const { G, P, NET } = window.__nlc; ${code} })()`);
const value = (game, expression) => there(game, `return ${expression};`);
const until = (game, expression, timeout = 8000) =>
  game.page
    .waitForFunction(`(() => { const { G, P, NET } = window.__nlc; return ${expression}; })()`, null, {
      timeout,
      polling: 50,
    })
    .then(() => true)
    .catch(() => false);
const lines = (game) => game.page.evaluate(() => window.__said.slice(-8));
const saw = (game, line, timeout) => until(game, `window.__said.includes(${JSON.stringify(line)})`, timeout);
const pause = (ms) => host.page.waitForTimeout(ms);
/** Slash, a command, Enter. */
const type = async (game, text) => {
  await game.page.keyboard.press('Slash');
  await game.page.fill('#cmd', text);
  await game.page.keyboard.press('Enter');
};

/** The Chat button. While the game has caught the mouse nothing can be clicked, so let it go first, like Escape does. */
const pressChat = async (game) => {
  await game.page.evaluate(() => document.exitPointerLock());
  await game.page.waitForFunction(() => !document.pointerLockElement, null, { polling: 50 });
  await game.page.click('#top button:text-is("Chat")', { timeout: 5000 });
};

await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await type(host, 'send anybody?');
check(
  'alone in a world you are told that nobody reads it',
  await saw(host, 'Nobody else is here to read that yet.'),
  [await lines(host)],
);
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
for (const [game, name] of [
  [sam, 'Sam'],
  [alex, 'Alex'],
]) {
  await game.page.click('[data-tab="join"]');
  await game.page.fill('#nick', name);
  await game.page.dispatchEvent('#nick', 'change');
  await game.page.locator('#hosts button').first().click({ timeout: 60000 });
  await until(game, 'G.on', 60000);
  await game.page.click('#modal button:has-text("Giant camp")');
}
for (const game of [host, sam, alex]) {
  await until(game, 'NET.others.size === 2', 30000);
}

// ---- the command ----
await type(sam, 'Send Hello, then look at MY house; ok?');
const hello = 'Sam: Hello, then look at MY house; ok?';
check('"send ..." reaches the host as it was typed', await saw(host, hello), await lines(host));
check('and the other friend', await saw(alex, hello), await lines(alex));
check('and shows up for yourself', await saw(sam, hello), await lines(sam));
check('without needing permission for commands', await value(sam, "G.role === 'member' && !G.allow[NET.me]"));

// ---- the button ----
await pressChat(alex);
check('the Chat button opens the box with Send in it', (await alex.page.inputValue('#cmd')) === 'Send ');
check('ready to type', await value(alex, "document.activeElement.id === 'cmd'"));
check('and its button says Send', (await alex.page.textContent('#say button')) === 'Send');
await alex.page.keyboard.type('me to the castle');
await alex.page.click('#say button', { timeout: 5000 }).catch(() => {});
check('everything after Send is the message', await saw(host, 'Alex: me to the castle'), await lines(host));
await pressChat(alex);
await alex.page.fill('#cmd', 'no send').catch(() => {});
await alex.page.keyboard.press('Enter');
check('also when Send was rubbed out', await saw(sam, 'Alex: no send'), await lines(sam));
await pressChat(alex);
await alex.page.keyboard.press('Enter');
check('nothing written, nothing sent', await until(alex, "document.getElementById('say').hidden"));
await alex.page.keyboard.press('KeyY');
check('Y opens it too', (await alex.page.inputValue('#cmd')) === 'Send ');
await alex.page.keyboard.press('ArrowUp');
check(
  'without old commands, which would go out as messages',
  (await alex.page.inputValue('#cmd')) === 'Send ',
);
await alex.page.keyboard.press('Escape');
await alex.page.keyboard.press('Slash');
check(
  'the slash key still opens an empty box for commands',
  (await alex.page.inputValue('#cmd')) === '' && (await alex.page.textContent('#say button')) === 'Do it',
);
await alex.page.keyboard.press('Escape');

// ---- everybody may ----
await there(host, "G.roles['sam-2'] = 'visitor'");
await host.page.evaluate(async () => (await import('/js/ranks.js')).broadcastRoles());
await until(sam, "G.role === 'visitor'");
await type(sam, 'send I only visit');
check('visitors can chat', await saw(host, 'Sam: I only visit'), await lines(host));
await there(sam, "P.turned = { name: 'Host' }");
await type(sam, 'send let me go');
check('and servants of the moss', await saw(alex, 'Sam: let me go'), await lines(alex));
await there(sam, 'P.turned = null');

// ---- other commands with "send" ----
await type(host, 'send me to 200 90 200');
check('"send me to 200 90 200" still takes you there', await until(host, 'Math.abs(P.p.x - 200) < 2'));
await type(host, 'send me home');
await type(host, 'send my golems away');
await pause(600);
check(
  'commands that begin with send are no messages',
  !(await lines(sam)).some((line) => /^(Host|Player): /.test(line)),
  await lines(sam),
);

// ---- what others send can't be trusted ----
const marked = '<img src=x onerror="window.__bad = 1"> hi';
await type(alex, `send ${marked}`);
check('a message is only text', (await saw(host, `Alex: ${marked}`)) && !(await value(host, 'window.__bad')));
await there(alex, "NET.queue.push({ k: 'chat', t: 7 }, { k: 'chat' }, { k: 'chat', t: '  \\n ' });");
await there(alex, "NET.queue.push({ k: 'chat', t: 'x'.repeat(5000), n: 'Host' });");
check(
  'a long one is cut, under the real name',
  await saw(host, 'Alex: ' + 'x'.repeat(200)),
  await lines(host),
);
await pause(10500);
await there(alex, "for (let i = 0; i < 30; i++) NET.queue.push({ k: 'chat', t: 'spam ' + i });");
await pause(3500);
const spam = await value(host, "window.__said.filter((line) => line.startsWith('Alex: spam')).length");
check('nobody can flood the screen', spam > 0 && spam <= 8, spam);
for (let i = 0; i < 9; i++) {
  await type(sam, `send fast ${i}`);
}
check(
  'whoever writes too fast is told',
  await saw(sam, 'Slow down a little, then send it again.'),
  await lines(sam),
);

for (const [name, game] of Object.entries({ host, sam, alex })) {
  check(`no errors in the page of ${name}`, !game.errors.length, game.errors);
}
await Promise.all([host, sam, alex].map((game) => game.close()));
const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
