/*
 * Voice chat between players: a host and two friends, one of them without a microphone.
 *
 * What: turning voice on from the chat box, really hearing each other, muting, silencing, leaving and coming back,
 *   listening only, and refusing what nobody asked for.
 * How: three pages in real time through tests/fake-room.mjs, like tests/chat.mjs. Chromium pretends to have a
 *   microphone that beeps, and the sound really travels between the browsers. Run with `node tests/voice.mjs`.
 * Careful: checks build on each other. The rule for public worlds is the server's, so tests/server.mjs checks that.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

/** Runs in the page before the game: count microphones asked for, and maybe have none. */
function devices(hasMic) {
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  window.__asked = 0;
  window.__tracks = [];
  navigator.mediaDevices.getUserMedia = async (wish) => {
    window.__asked++;
    if (!hasMic) {
      throw new DOMException('none', 'NotFoundError');
    }
    const stream = await real(wish);
    window.__tracks.push(...stream.getTracks());
    return stream;
  };
  if (!hasMic) {
    navigator.mediaDevices.enumerateDevices = async () => window.__devices || [{ kind: 'audiooutput' }];
  }
}

const bus = createBus();
const open = (peerId, hasMic = true) =>
  openGame('src', {
    realTime: true,
    width: 760,
    height: 480,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    beforeLoad: async (view) => {
      await installFakeRoom(view, peerId, bus);
      await view.addInitScript(devices, hasMic);
    },
  });
const [host, sam, alex] = await Promise.all([open('host-1'), open('sam-2'), open('alex-3', false)]);
const there = (game, code) => game.page.evaluate(`(() => { const { G, P, NET } = window.__nlc; ${code} })()`);
const value = (game, expression) => there(game, `return ${expression};`);
const until = (game, expression, timeout = 20000) =>
  game.page
    .waitForFunction(`(() => { const { G, P, NET } = window.__nlc; return ${expression}; })()`, null, {
      timeout,
      polling: 50,
    })
    .then(() => true)
    .catch(() => false);
const saw = (game, pattern, timeout) =>
  until(game, `window.__said.some((line) => ${pattern}.test(line))`, timeout);
const panel = (game) => game.page.textContent('#voice');
const shows = (game, pattern, timeout) =>
  until(game, `${pattern}.test(document.querySelector('#voice').textContent)`, timeout);
/** The name of this player lights up, because their sound arrives and is loud. */
const LOUD = (name) =>
  `[...document.querySelectorAll('#voice .loud')].some((talker) => talker.textContent.startsWith('${name}'))`;
const hears = (game, name, timeout) => until(game, LOUD(name), timeout);
const never = async (game, expression, ms) => !(await until(game, expression, ms));
/** Chat, then Voice (or Stop voice). */
const pressVoice = async (game) => {
  await game.page.keyboard.press('KeyY');
  await game.page.click('#say-voice', { timeout: 5000 });
};

await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await pressVoice(host);
check('alone in a world you are told that nobody is here', await saw(host, '/Nobody else is here to talk/'));
check('and the microphone stays off', (await value(host, 'window.__asked')) === 0);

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

// ---- the button ----
await sam.page.keyboard.press('Slash');
check('the box for commands has no Voice button', await sam.page.isHidden('#say-voice'));
await sam.page.keyboard.press('Escape');
await value(alex, '(window.__devices = [{ kind: "videoinput" }], 1)');
await alex.page.keyboard.press('KeyY');
await alex.page.waitForTimeout(300);
check('nor has the chat box without a microphone or speaker', await alex.page.isHidden('#say-voice'));
await alex.page.keyboard.press('Escape');
await value(alex, '(window.__devices = null, 1)');

// ---- talking ----
await pressVoice(host);
check(
  'pressing Voice shows who you talk with',
  await shows(host, '/Mute.*Stop voice.*You/'),
  await panel(host),
);
check('your own name lights up while you speak', await hears(host, 'You'));
check('the others are told how to join', await saw(sam, '/turned on voice.*Chat, then Voice/'));
check('but nobody else gives their microphone', (await value(sam, 'window.__asked')) === 0);
await pressVoice(sam);
check('two players hear each other', (await hears(host, 'Sam')) && (await hears(sam, 'Player')), [
  await panel(host),
  await panel(sam),
]);
await pressVoice(alex);
check(
  'without a microphone you can still listen',
  await saw(alex, '/No microphone found, so you only listen/'),
);
check('and hear everybody', (await hears(alex, 'Sam')) && (await hears(alex, 'Player')), await panel(alex));
check('who see you there', await shows(host, '/Alex \\(muted\\)/'), await panel(host));
if (process.env.SHOT) {
  await host.page.screenshot({ path: process.env.SHOT });
}

// ---- muting ----
await sam.page.keyboard.press('KeyU');
check('U mutes you', await shows(sam, '/Unmute.*You \\(muted\\)/'), await panel(sam));
check('which the others see', await shows(host, '/Sam \\(muted\\)/'), await panel(host));
check('and the sound is really off', await value(sam, 'window.__tracks.every((track) => !track.enabled)'));
await sam.page.keyboard.press('KeyU');
check('U again and they hear you', await hears(host, 'Sam'));
await host.page.evaluate(() => document.exitPointerLock());
await host.page.click('#voice .talker:has-text("Sam")');
check(
  'pressing a name stops you hearing them',
  (await shows(host, '/Sam \\(silenced by you\\)/')) && (await never(host, LOUD('Sam'), 1500)),
);
check('only for you', await hears(alex, 'Sam'));
await host.page.click('#voice .talker:has-text("Sam")');
check('and again brings them back', await hears(host, 'Sam'));

// ---- a form, a name and a rank don't matter ----
await there(host, "G.roles['sam-2'] = 'visitor'");
await host.page.evaluate(async () => (await import('/js/ranks.js')).broadcastRoles());
await until(sam, "G.role === 'visitor'");
await pressVoice(sam);
check('Stop voice ends it', await until(sam, "document.querySelector('#voice').hidden"));
check(
  'turns the microphone off',
  await value(sam, "window.__tracks.every((track) => track.readyState === 'ended')"),
);
check(
  'and takes you off the list',
  await until(host, "!/Sam/.test(document.querySelector('#voice').textContent)"),
);
await pressVoice(sam);
check('visitors can talk too, also a second time', (await hears(host, 'Sam')) && (await hears(alex, 'Sam')));
await there(sam, "document.querySelector('#nick').value = 'Samira'");
check('a new name keeps the line', await hears(host, 'Samira'), await panel(host));

// ---- what others send can't be trusted ----
await there(
  alex,
  `NET.queue.push({ k: 'voice', to: 'host-1', n: 1, t: 1, f: 1, o: 'nonsense' }, { k: 'voice', to: 'host-1', o: 7 },
    { k: 'voice', to: 'host-1', n: 1, a: 'nonsense' }, { k: 'voice', to: 'host-1' });`,
);
await host.page.waitForTimeout(1000);
check('nonsense breaks nothing', (await hears(host, 'Samira')) && (await shows(host, '/Alex \\(muted\\)/')));

// ---- leaving ----
await sam.page.evaluate(() => window.__nlc.quitToMenu());
check(
  'leaving the world ends it too',
  await value(
    sam,
    "document.querySelector('#voice').hidden && window.__tracks.every((t) => t.readyState === 'ended')",
  ),
);
check(
  'for the others as well',
  await until(host, "!/Sam/.test(document.querySelector('#voice').textContent)"),
);
await there(host, 'NET.room.mayTalk = () => false');
check('when the world becomes public, voice stops', await saw(host, '/Voice is off in public worlds/'));
await pressVoice(host);
await host.page.waitForTimeout(500);
check('and can not be turned on', await value(host, "document.querySelector('#voice').hidden"));

for (const [name, game] of Object.entries({ host, sam, alex })) {
  check(`no errors in the page of ${name}`, !game.errors.length, game.errors);
}
await Promise.all([host, sam, alex].map((game) => game.close()));
const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
