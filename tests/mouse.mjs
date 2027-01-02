/*
 * Catching the mouse: it disappears when you play, also after the browser said no.
 *
 * What: opens a world without a click (as when a world takes long to open), clicks right after the browser refused,
 *   leaves the box of a new world with Esc, plays where the browser always refuses, and checks that text boxes and the menu keep the mouse free.
 * How: one browser page with real clicks and keys. The browser itself refuses without a click. The refusal after
 *   Esc, which Chrome does not do in tests, is pretended. Run with `npm run test:mouse`. Exits with code 1 if any check failed.
 */
import { openGame } from './harness.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const game = await openGame('src', {
  beforeLoad: (page) =>
    page.addInitScript(() => {
      const real = Element.prototype.requestPointerLock;
      window.__asked = 0;
      // The harness pretends that the mouse never moves.
      Object.defineProperty(MouseEvent.prototype, 'movementX', { get: () => window.__moved || 0 });
      window.__refuse = 0;
      Element.prototype.requestPointerLock = function (...options) {
        window.__asked++;
        return performance.now() < window.__refuse
          ? Promise.reject(new DOMException('The user has exited the lock', 'SecurityError'))
          : real.apply(this, options);
      };
    }),
});
const { page } = game;
page.setDefaultTimeout(5000);
const wait = (ms) => page.waitForTimeout(ms);
const isCaught = () => page.evaluate(() => document.pointerLockElement?.id === 'view');
const caughtSoon = (ms = 3000) =>
  page
    .waitForFunction(() => document.pointerLockElement?.id === 'view', null, { polling: 30, timeout: ms })
    .then(
      () => true,
      () => false,
    );
const free = async () => {
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForFunction(() => !document.pointerLockElement, null, { polling: 30 });
};
const refuse = (ms) => page.evaluate((time) => (window.__refuse = performance.now() + time), ms);
const clickWorld = () => page.mouse.click(300, 250);
/** How many blocks or creatures the player hit: every hit swings the hand. */
const swing = () => page.evaluate('window.__nlc.S.swing');

// ---- a world that opens long after the click ----
// Chrome forgets a click after five seconds. Anything a test runs in the page counts as a click, so only wait here.
await page.evaluate(() => {
  const { store, playWorld } = window.__nlc;
  const world = { id: 1, name: 'Slow', terrain: 'isles', mode: 'creative', seed: 5, powers: {} };
  store.worlds.unshift(world);
  world.start = 'camp';
  setTimeout(playWorld, 5300, world);
});
await wait(9000);
check('without a click the browser keeps the mouse on the screen', !(await isCaught()));
await page.keyboard.press('KeyW');
check('the first key then hides it', await caughtSoon());

// ---- a click that the browser refuses at first ----
await free();
await page.keyboard.press('KeyW');
await wait(300);
check('a mouse that was let go on purpose stays free', !(await isCaught()));
await page.evaluate('window.__nlc.S.swing = 0');
await refuse(1250);
await clickWorld();
await wait(200);
check('right after Esc the browser refuses', !(await isCaught()));
check('one click is enough anyway', await caughtSoon());
check('that click hits nothing', !(await swing()), await swing());
await free();
await wait(100);
await clickWorld();
check('the next click works at once', await caughtSoon());
check('and hits nothing either', !(await swing()), await swing());

// ---- text boxes and the menu ----
await free();
await refuse(900);
await clickWorld();
await page.keyboard.press('Slash');
await wait(1500);
check('the command bar keeps the mouse free', !(await isCaught()) && (await page.isVisible('#say')));
await page.keyboard.press('Escape');
check('closing it hides the mouse', await caughtSoon());
await free();
await page.keyboard.press('KeyM');
await page.click('text=Save and quit');
await wait(600);
check('the start page keeps the mouse free', !(await isCaught()) && (await page.isVisible('#menu')));

// ---- leaving "Where do you want to start?" with Esc, which browsers don't count as a key ----
const hint = () => page.isVisible('#catch');
const turns = async () => {
  const before = await page.evaluate('window.__nlc.P.yaw');
  await page.evaluate('window.__moved = 40');
  await page.mouse.move(320, 260);
  await page.evaluate('window.__moved = 0');
  return (await page.evaluate('window.__nlc.P.yaw')) !== before;
};
await page.evaluate(() => {
  const { playWorld } = window.__nlc;
  playWorld({
    id: 2,
    name: 'New',
    terrain: 'isles',
    mode: 'creative',
    seed: 7,
    size: [384, 80],
    school: 5,
  });
});
check('a new world asks where to start', await page.isVisible('.pc'));
await wait(6000);
await page.keyboard.press('Escape');
await wait(300);
check('after Esc the mouse is still there', !(await isCaught()) && !(await page.isVisible('#modal')));
check('the screen says what to do', await hint());
check('the view follows the mouse anyway', await turns());
await clickWorld();
check('a click hides it', (await caughtSoon()) && !(await hint()));
await free();
check('a mouse that was let go on purpose turns nothing', !(await turns()) && !(await hint()));
await page.keyboard.press('KeyM');
await page.click('text=Save and quit');

// ---- where the browser always refuses ----
await page.click('#quick');
await caughtSoon();
await free();
await refuse(1e9);
await clickWorld();
await wait(2500);
const asked = await page.evaluate('window.__asked');
await wait(1000);
check('it stops asking', (await page.evaluate('window.__asked')) === asked);
await page.evaluate('window.__nlc.S.swing = 0');
await clickWorld();
check('clicks hit there without hiding the mouse', (await swing()) && !(await isCaught()), await swing());

check('no errors', !game.errors.length, game.errors);
await game.close();
const failed = results.filter(({ passed }) => !passed).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
