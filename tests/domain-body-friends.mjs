/*
 * Turning into your own domain, and the healing cairn, between two players.
 *
 * What: a friend's Gloom Domain: the host sees what they turned into, the cairn heals the friend, and the host breaks it by
 *   hand. The friend then sees the host's shape in the same way.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/private-space-friends.mjs. Run with
 *   `node tests/domain-body-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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
    width: 320,
    height: 200,
    beforeLoad: (view) => installFakeRoom(view, peerId, bus),
  });
const [host, friend] = await Promise.all([open('host-1'), open('friend-2')]);
const IN_GAME =
  'const { G, P, W, E, S, NET, BLOCKS } = window.__nlc; const other = [...NET.others.values()][0];';
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const there = (game, code) => game.page.evaluate(`(() => { ${IN_GAME} ${code} })()`);
const tell = (game, text) => game.page.evaluate((words) => window.__nlc.runCommand(words), text);
const said = (game) => game.page.evaluate(() => window.__said.slice(-5).join(' | '));

await host.page.click('#quick');
await until(host, 'G.on');
await host.page.click('#modal button:has-text("PowerSchool")');
await host.page.keyboard.press('KeyM');
await host.page.click('#modal button:has-text("Open this world to friends")');
await until(host, 'NET.hosting');
await host.page.keyboard.press('Escape');
await friend.page.click('[data-tab="join"]');
await friend.page.fill('#nick', 'Sam');
await friend.page.dispatchEvent('#nick', 'change');
await friend.page.locator('#hosts button').click({ timeout: 60000 });
await until(friend, 'G.on');
await friend.page.click('#modal button:has-text("Giant camp")');
await until(host, '!!other');
await tell(host, 'make me headmaster');
await tell(host, 'survival mode');
await tell(host, 'remove all mobs');
await tell(host, 'make sam headmaster');
await tell(host, 'give sam gloomroot powers level 10');
await tell(host, 'give me snowcrown powers level 10');
check(
  'the friend has Gloomroot',
  await until(friend, "P.powers.some((p) => p.key === 'gloomroot')"),
  await said(host),
);

const place = (game, z, mode) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 170; z < 230; z++) for (let y = 60; y < 85; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;
    G.mode = '${mode}';`,
  );
await place(host, 195.5, 'creative');
await place(friend, 200.5, 'survival');
await until(host, 'Math.abs(other.p.x - 200.5) < 1');
await friend.page.keyboard.press('KeyH');
check('their domain opens', await until(friend, "W.realms[0]?.kind === 'gloom'"), await said(friend));
await friend.page.keyboard.press('KeyQ');
check('the friend turns', await until(friend, "P.domainBody === 'gloom'"), await said(friend));
check('the host sees it', await until(host, "other.domain === 'gloom' && !!other.g.userData.whirl"));
await host.page.keyboard.press('KeyQ');
await host.page.waitForTimeout(500);
check(
  'the host can\u2019t turn in a domain of somebody else',
  await there(host, 'return P.domainBody === "";'),
);
check('the friend knows that the cairn heals', await until(friend, 'W.realms[0].heals'));
await until(host, 'W.realms[0].queue.length === 0');
await there(friend, 'P.hp = 5; P.fx.drained = 60;');
check('it heals the friend', await until(friend, 'P.hp > 6'), await there(friend, 'return P.hp;'));

// The host walks around it and hits its stones, by hand.
const broken = await host.page.evaluate(async () => {
  const { W, P, BLOCKS } = window.__nlc;
  const { hit } = await import('/js/player/tools.js');
  const [realm] = W.realms;
  const start = performance.now();
  let hits = 0;
  while (realm.heals && performance.now() - start < 40000) {
    const free = (i) => !W.vox[i + 147456] && !W.vox[i + 2 * 147456] && !W.vox[i + 3 * 147456];
    const stone = realm.cairn.find((i) => W.vox[i] && !/Gloomroot/.test(BLOCKS[W.vox[i]].n) && free(i));
    const [x, y, z] = [stone % 384, Math.floor(stone / 147456), Math.floor(stone / 384) % 384];
    // Straight above it, looking down. It has room above it.
    P.fly = true;
    P.v.set(0, 0, 0);
    P.p.set(x + 0.5, y + 1.5, z + 0.5);
    P.pitch = -1.54;
    P.cool = 0;
    await new Promise((done) => setTimeout(done, 120));
    hit();
    hits++;
  }
  return { hits, heals: realm.heals };
});
check('another player can break it by hand', !broken.heals, broken);
check('the friend no longer has it', await until(friend, '!W.realms[0].heals'));
const heard = await friend.page
  .waitForFunction(() => window.__said.some((text) => /cairn is broken/i.test(text)), null, {
    timeout: 15000,
  })
  .catch(() => false);
check('and hears why', heard, await said(friend));

await friend.page.keyboard.press('KeyH');
check('closing it turns the friend back', await until(friend, "!W.realms.length && P.domainBody === ''"));
check('the host sees that too', await until(host, "other.domain === '' && !other.g.userData.whirl"));
await place(host, 195.5, 'survival');
await there(host, "P.active = P.powers.findIndex((p) => p.key === 'snowcrown');");
await host.page.keyboard.press('KeyC');
await until(host, "W.realms[0]?.kind === 'frost'");
await host.page.keyboard.press('KeyQ');
check('the host turns into snow and ice', await until(host, "P.domainBody === 'frost'"), await said(host));
check('the friend sees it', await until(friend, "other.domain === 'frost' && !!other.g.userData.whirl"));
check('no errors in the pages', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close()]);
process.exit(failed ? 1 : 0);
