/*
 * Private dimensions between two real players.
 *
 * What: a friend without the power can't use the portal, knocks with a right click and is let in with C for one visit; a
 *   friend with their own domain has their own dimension, rules it without permission, and the headmaster can go into it.
 * How: a host and a friend in real time through tests/fake-room.mjs, like tests/private-space-friends.mjs. Run with
 *   `node tests/private-dimension-friends.mjs`. Prints one line per check and exits with code 1 if any failed.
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
    width: 480,
    height: 300,
    beforeLoad: (view) => installFakeRoom(view, peerId, bus),
  });
const [host, friend] = await Promise.all([open('host-1'), open('friend-2')]);
const IN_GAME = `const { G, P, W, E, NET, BLOCKS, getB } = window.__nlc; const other = [...NET.others.values()][0];
  const isIn = P.p.x >= 4096; const door = W.realms[0]?.door;`;
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(`(() => { ${IN_GAME} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const there = (game, code) => game.page.evaluate(`(() => { ${IN_GAME} ${code} })()`);
const tell = (game, text) => game.page.evaluate((words) => window.__nlc.runCommand(words), text);
const said = (game) => game.page.evaluate(() => window.__said.slice(-4).join(' | '));
const wait = (ms) => host.page.waitForTimeout(ms);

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
await tell(friend, 'survival mode');
await tell(host, 'remove all mobs');
await tell(host, 'give me gloomroot powers level 10');
await tell(host, 'give sam snowcrown powers level 10');
await until(host, "P.powers.some((p) => p.key === 'gloomroot')");
await until(friend, "P.powers.some((p) => p.key === 'snowcrown')");

const place = (game, z, yaw = 0) =>
  there(
    game,
    `for (let x = 180; x < 221; x++) for (let z = 170; z < 230; z++) for (let y = 60; y < 80; y++)
      W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 3 : 0;
    P.p.set(200.5, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = 0; P.hp = 20; P.fx = {}; P.cool = 0; P.fly = false;`,
  );
/** Stand in the domain, `away` from its portal, which is walked through along x. */
const before = (game, away, looksAtIt = true) =>
  there(
    game,
    `P.p.set(door.x + 0.5 - ${away}, door.y + 0.05, door.z + 0.5); P.v.set(0, 0, 0);
     P.yaw = Math.PI / 2 * ${looksAtIt ? 1 : -1}; P.pitch = 0; P.fx.portal = 0;`,
  );
const rightClick = async (game) => {
  await wait(150);
  await there(game, 'document.exitPointerLock?.();');
  await game.page.evaluate(async () => (await import('/js/player/tools.js')).use());
};
/**
 * The host frees the friend from moss. Before its ten seconds are over the friend is no servant yet, and the order may
 * come too early, so this waits until they are either a servant, and then frees them, or rid of the moss.
 */
const release = async () => {
  await tell(host, 'free sam');
  for (let i = 0; i < 4; i++) {
    await until(friend, '!!P.turned || (!P.moss && !P.rot)', 20000);
    if (!(await there(friend, 'return !!P.turned'))) {
      return;
    }
    await tell(host, 'free sam');
    await until(friend, '!P.turned', 12000);
  }
};

// ---- the headmaster's Gloom Domain ----
await place(host, 200.5);
await place(friend, 206.5);
await until(host, 'Math.abs(other.p.z - 206.5) < 0.5');
await host.page.keyboard.press('KeyH');
check(
  'the friend sees the portal of the domain',
  await until(friend, '!!door && door.x === 208'),
  await said(host),
);
await until(host, "W.realms[0]?.door && BLOCKS[getB(door.x, door.y + 5, door.z)]?.n.includes('loom')");
await wait(2500);
await before(friend, 0);
await wait(600);
check(
  'without the power walking in does nothing',
  !(await there(friend, 'return isIn')) && /Right-click the portal/.test(await said(friend)),
  await said(friend),
);

await before(friend, 4);
await host.page.keyboard.press('KeyK');
await wait(300);
check('K doesn\u2019t let in somebody who has not asked', !(await there(friend, 'return isIn')));
await release();
await before(friend, 4);
await until(
  host,
  'other.p.distanceTo(new window.__nlc.scene.position.constructor(door.x - 3.5, door.y, door.z + 0.5)) < 0.6',
);
await rightClick(friend);
check(
  'a right click on the portal asks its maker',
  await until(
    host,
    'window.__said.some((text) => /Sam wants to visit your Gloom Dimension/.test(text))',
    5000,
  ),
  [await said(friend), await said(host)],
);
await wait(300);
check('asking alone is not enough', !(await there(friend, 'return isIn')));
// The host looks away first, and then at the friend.
const lookAt = (away) =>
  there(
    host,
    `P.p.set(other.p.x - 4, door.y + 0.05, other.p.z); P.v.set(0, 0, 0); P.yaw = Math.PI / 2 * ${away ? -1 : 1}; P.pitch = 0;`,
  );
await lookAt(false);
await wait(200);
await host.page.keyboard.press('KeyC');
await wait(400);
check('C doesn\u2019t let them in any more', !(await there(friend, 'return isIn')), await said(friend));
await release();
await before(friend, 4);
await until(
  host,
  'other.p.distanceTo(new window.__nlc.scene.position.constructor(door.x - 3.5, door.y, door.z + 0.5)) < 0.6',
);
await lookAt(true);
await wait(200);
await host.page.keyboard.press('KeyK');
await wait(400);
check('nor does K when you look away', !(await there(friend, 'return isIn')), await said(friend));
await lookAt(false);
await wait(200);
await host.page.keyboard.press('KeyK');
check('K lets them in when you look at them', await until(friend, 'isIn', 5000), [
  await said(friend),
  await said(host),
]);
check('and leaves them free of moss', !(await there(friend, 'return !!P.moss')));
check(
  'they see the same land',
  (await there(friend, 'return BLOCKS[getB(4224, 18, 256)]?.n')) ===
    (await there(host, 'return BLOCKS[getB(4224, 18, 256)]?.n')),
  await there(friend, 'return BLOCKS[getB(4224, 18, 256)]?.n'),
);
await wait(1000);
check('and can stay', await there(friend, 'return isIn'), await said(friend));
await tell(friend, 'make it night');
await wait(300);
check('but don\u2019t rule it', /can.t use commands/.test(await said(friend)), await said(friend));

await before(host, 2.5);
await host.page.keyboard.down('KeyW');
check('its maker walks in', await until(host, 'isIn', 6000), await said(host));
await host.page.keyboard.up('KeyW');
await tell(host, 'make it rain');
check('the friend gets the weather', await until(friend, 'W.pockets[0]?.rain === 1', 5000));
await there(host, 'P.p.set(4230.5, 21, 262.5);');
await tell(host, 'turn the ground into gold');
check(
  'and the blocks',
  await until(friend, '[...W.edits.keys()].some((i) => i >= 2 ** 40)', 8000),
  await said(host),
);

await tell(friend, 'leave');
check('leaving takes them back to the land', await until(friend, '!isIn', 3000), await said(friend));
check('their pass is used up', await until(friend, '!W.pockets[0].guests.length', 5000));
await there(friend, 'P.p.set(4224.5, 20, 256.5);');
check('so they can\u2019t come in by any other way', await until(friend, '!isIn', 3000), await said(friend));
await tell(host, 'leave');
await until(host, '!isIn');
await wait(500);
await before(friend, 4);
await wait(1000);
await rightClick(friend);
await wait(400);
check('next time they have to be let in again', !(await there(friend, 'return isIn')), await said(friend));

// K also kills whoever a G move has trapped. That comes first, and nobody is let in by accident.
await there(
  host,
  `P.armor = 'icearmor'; G.mode = 'survival'; P.fx.pw = 0; P.p.set(other.p.x - 4, door.y + 0.05, other.p.z); P.yaw = -Math.PI / 2; P.pitch = 0;
   E.mobs = []; // Or a golem of the domain stands in the way.
   const m = window.__m = window.__nlc.spawn('zombie', P.p.x - 3, P.p.y, P.p.z); m.wt = 99; m.hp = m.t.hp;`,
);
await wait(300);
await host.page.keyboard.press('KeyG');
await wait(150);
await lookAt(false);
await wait(150);
await host.page.keyboard.press('KeyK');
await wait(300);
check('K lets nobody in while a G move closes', !(await there(friend, 'return isIn')), await said(host));
check(
  'then the card asks',
  await until(host, "!document.getElementById('judge').hidden", 8000),
  await said(host),
);
await host.page.keyboard.press('KeyK');
await wait(400);
check(
  'K kills and lets nobody in',
  (await there(host, 'return !!window.__m.gone')) && !(await there(friend, 'return isIn')),
  await said(host),
);

// The same without a keyboard.
await there(host, "P.armor = null; document.body.classList.add('touch');");
await host.page.evaluate(async () => (await import('/js/ui/power-hud.js')).drawPowerHud());
await lookAt(false);
check(
  'a touch screen gets a button',
  await until(host, "document.querySelector('#pow .letin')?.hidden === false", 3000),
);
await host.page.evaluate(() => document.querySelector('#pow .letin').click());
check('Let in works like K', await until(friend, 'isIn', 5000), [await said(friend), await said(host)]);
check('and the button goes away', await until(host, "document.querySelector('#pow .letin').hidden", 3000));
await there(host, "document.body.classList.remove('touch'); G.mode = 'creative';");
await host.page.evaluate(async () => (await import('/js/ui/power-hud.js')).drawPowerHud());
await tell(friend, 'leave');
await until(friend, '!isIn');

// ---- the friend's Frost Realm ----
await host.page.keyboard.press('KeyH');
await until(host, '!W.realms.length');
await until(friend, '!W.realms.length');
await place(host, 212.5, Math.PI);
await place(friend, 200.5);
await until(host, 'Math.abs(other.p.z - 200.5) < 0.5');
await wait(600);
await friend.page.keyboard.press('KeyC');
check('the friend opens a domain with a portal', await until(friend, '!!door', 6000), await said(friend));
await wait(4000);
await before(friend, 2.5);
await friend.page.keyboard.down('KeyW');
check(
  'and goes to their own dimension',
  await until(friend, 'isIn && P.p.x >= 8192', 6000),
  await said(friend),
);
await friend.page.keyboard.up('KeyW');
check(
  'made of snow',
  /snow|ice/i.test(await there(friend, 'return BLOCKS[getB(8320, 18, 256)]?.n')),
  await there(friend, 'return BLOCKS[getB(8320, 18, 256)]?.n'),
);
await until(host, 'other.p.x > 4096');
await tell(friend, 'make it night');
check(
  'they rule it without any permission',
  await until(friend, 'W.pockets[1]?.time === 0.8', 5000),
  await said(friend),
);
await tell(friend, 'spawn 3 cows');
check(
  'creatures too',
  await until(friend, "E.mobs.filter((m) => m.k === 'cow' && m.p.x > 4096).length === 3", 10000),
  await said(friend),
);
await tell(friend, 'undo');
await wait(300);
check(
  'but not what is about the whole world',
  /more than your own dimension/.test(await said(friend)),
  await said(friend),
);
await there(host, 'P.hp = 20;');
await before(host, 2.5);
await host.page.keyboard.down('KeyW');
check('the headmaster can go into it', await until(host, 'P.p.x >= 8192', 6000), await said(host));
await host.page.keyboard.up('KeyW');
await wait(300);
check(
  'without being let in',
  (await until(host, 'isIn', 1000)) && /Sam/.test(await said(host)),
  await said(host),
);
await tell(host, 'leave');
await until(host, '!isIn');
await tell(host, 'make sam visitor');
await tell(friend, 'leave');
check('the friend comes back too', await until(friend, '!isIn', 4000), await said(friend));

check('no errors in the pages', !host.errors.length && !friend.errors.length, [host.errors, friend.errors]);
const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
await Promise.all([host.close(), friend.close()]);
process.exit(failed ? 1 : 0);
