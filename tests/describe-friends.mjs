/*
 * Describing a build in a friend's world: the friend builds, the host sees the same.
 *
 * How: two pages in real time, like tests/alchemy-friends.mjs. Run with `node tests/describe-friends.mjs`.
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
    height: 320,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const [host, sam] = await Promise.all(['host-1', 'sam-2'].map(open));
const NAMES = 'const { G, P, W, NET, BLOCKS } = window.__nlc;';
const run = (game, code) => game.page.evaluate(`(() => { ${NAMES} ${code} })()`);
const until = (game, expression, timeout = 40000) =>
  game.page
    .waitForFunction(`(() => { ${NAMES} return ${expression}; })()`, null, { timeout, polling: 100 })
    .then(() => true)
    .catch(() => false);
const say = (game, text) => game.page.evaluate((t) => window.__nlc.runCommand(t), text);
await host.page.click('#quick');
await until(host, 'G.on');
await host.page.click('#modal button:has-text("PowerSchool")');
await say(host, 'remove all mobs');
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await sam.page.click('[data-tab="join"]');
await sam.page.fill('#nick', 'Sam');
await sam.page.dispatchEvent('#nick', 'change');
await sam.page.locator('#hosts button').click({ timeout: 40000 });
await until(sam, 'G.on');
await sam.page.click('#modal button:has-text("Giant camp")');
await until(host, `[...NET.others.values()].some((o) => o.name === 'Sam' && o.uid)`);
for (const game of [host, sam]) {
  await run(
    game,
    `for (let x = 160; x < 260; x++) for (let z = 160; z < 260; z++) for (let y = 60; y < 79; y++)
      W.vox[x + z * 384 + y * 147456] = y === 60 ? 3 : 0;`,
  );
}
await say(host, 'make sam operator');
await until(sam, "G.role === 'operator'");
await run(sam, 'P.p.set(200.5, 61, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.3; P.fly = false;');

await say(sam, 'build a house');
await until(sam, 'window.__said.some((line) => /is ready/.test(line))');
await sam.page.keyboard.press('KeyQ');
await sam.page.waitForSelector('#describe', { state: 'visible', timeout: 20000 });
await sam.page.fill('#describe', '2 floors, red walls and a chest room');
await sam.page.click('#build-it');
check(
  'a friend with the right to use commands can describe a build',
  await until(sam, 'window.__said.some((line) => /finished/.test(line))'),
  await run(sam, 'return window.__said.slice(-4)'),
);
const COUNT = `(() => { const c = {}; for (const b of W.edits.values()) if (b) c[BLOCKS[b].n] = (c[BLOCKS[b].n] || 0) + 1;
  return c; })()`;
const theirs = await run(sam, `return ${COUNT}`);
check(
  'the host sees the same, with its chests',
  theirs['Storage chest'] === 6 &&
    theirs['Red bricks'] > 200 &&
    (await until(
      host,
      `JSON.stringify(Object.entries(${COUNT}).sort()) === ${JSON.stringify(JSON.stringify(Object.entries(theirs).sort()))}`,
    )),
  [theirs, await run(host, `return ${COUNT}`)],
);
await run(sam, 'P.p.set(230.5, 61, 170.5);');
for (const [text, answer] of [
  ['build a zorp', 'A .zorp. is ready'],
  ['build a robot', 'Clankbot statue is ready'],
  ['build hi words', '.hi. in letters is ready'],
]) {
  await say(sam, text);
  check(
    `a friend gets an answer to "${text}" too`,
    await until(sam, `window.__said.some((line) => /${answer}/.test(line))`, 10000),
    await run(sam, 'return window.__said.slice(-4)'),
  );
}
check('no errors in the pages', !host.errors.length && !sam.errors.length, [host.errors, sam.errors]);
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
await Promise.all([host.close(), sam.close()]);
process.exit(failed.length ? 1 : 0);
