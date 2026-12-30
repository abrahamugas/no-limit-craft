/*
 * Chests between a host and two friends: everybody sees the same things in a regular chest, and only their own in a
 * private one.
 *
 * What: putting in and taking out, two players at once, lost and doubled messages, a player who leaves halfway,
 *   breaking, and games that were changed to cheat.
 * How: three browser pages in real time, connected through tests/fake-room.mjs. `lose` drops or doubles chosen
 *   messages on their way. Run with `npm run test:chests`. Exits with code 1 if any check failed.
 * Careful: checks build on each other.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const relay = createBus();
/** Kind of message -> how many of them still get lost, or "twice". */
const lose = {};
const bus = {
  attach: relay.attach,
  post(from, message) {
    const kind = message.kind === 'emit' ? message.data.k : '';
    if (lose[kind] > 0) {
      lose[kind]--;
      return;
    }
    relay.post(from, message);
    if (lose[kind] === 'twice') {
      relay.post(from, message);
    }
  },
};
const open = (peerId) =>
  openGame('src', {
    realTime: true,
    width: 500,
    height: 400,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const games = await Promise.all(['host-1', 'sam-2', 'alex-3'].map(open));
const [host, sam, alex] = games;

const SPOT = 200 + 202 * 384 + 61 * 384 * 384;
const scope = `const { G, P, W, NET, BLOCKS } = window.__nlc; const spot = ${SPOT};
  const id = (name) => BLOCKS.findIndex((b) => b?.n === name);
  const uid = (name) => [...NET.others.values()].find((o) => o.name === name)?.uid;`;
const value = (game, expression) => game.page.evaluate(`(() => { ${scope} return ${expression}; })()`);
const until = (game, expression, timeout = 20000) =>
  game.page
    .waitForFunction(`(() => { ${scope} return ${expression}; })()`, null, { timeout, polling: 60 })
    .then(() => true)
    .catch(() => false);
const say = (game, text) => game.page.evaluate((t) => window.__nlc.runCommand(t), text);
const said = (game, pattern) => until(game, `window.__said.some((line) => ${pattern}.test(line))`);
const send = (game, message) => value(game, `NET.queue.push(${JSON.stringify(message)}) && 1`);
const wait = (ms) => host.page.waitForTimeout(ms);
const text = (game) => game.page.evaluate(() => document.getElementById('modal').innerText);
const shows = (game, pattern) =>
  until(
    game,
    `!document.getElementById('modal').hidden && ${pattern}.test(document.getElementById('modal').innerText)`,
  );
const click = (game, words) =>
  game.page.click(`#modal button:has-text("${words}")`, { timeout: 15000, noWaitAfter: true });
const openIt = (game) =>
  game.page.evaluate(async () => (await import('/js/ui/chest.js')).openChest({ x: 200, y: 61, z: 202 }));
const shut = (game) => value(game, "(document.getElementById('modal').hidden = true, 1)");
const give = (game, inv, bar = Object.keys(inv)) =>
  value(
    game,
    `(P.inv = ${JSON.stringify(inv)}, P.bar = ${JSON.stringify(bar)}, P.sel = 0, P.armor = null, 1)`,
  );
const has = (game, key) => value(game, `P.inv['${key}'] || 0`);
const place = (game, name) =>
  game.page.evaluate(
    `(async () => { ${scope} (await import('/js/world/edits.js')).setBlocks([[spot, ${name ? `id('${name}')` : 0}]]); })()`,
  );
const breakIt = (game) =>
  game.page.evaluate(
    `(async () => { ${scope} (await import('/js/player/tools.js')).breakBlockAt({ x: 200, y: 61, z: 202, b: 1, n: [0, 1, 0], t: 2 }); })()`,
  );
const isThere = (name) =>
  Promise.all(
    games.map((game) => until(game, name ? `BLOCKS[W.vox[spot]]?.n === '${name}'` : '!W.vox[spot]')),
  ).then((all) => all.every(Boolean));

async function join(game, name) {
  await game.page.click('[data-tab="join"]');
  await game.page.fill('#nick', name);
  await game.page.dispatchEvent('#nick', 'change');
  await game.page.locator('#hosts button').click({ timeout: 30000 });
  await until(game, 'G.on', 60000);
  await game.page.click('#modal button:has-text("Giant camp")').catch(() => {});
  await until(host, `[...NET.others.values()].some((o) => o.name === '${name}' && o.uid)`);
}
const stand = (game, x, z = 200.5) => value(game, `(P.p.set(${x}, 61, ${z}), P.v.set(0, 0, 0), 1)`);
const seenAt = (name, x) =>
  until(host, `Math.abs([...NET.others.values()].find((o) => o.name === '${name}').p.x - ${x}) < 1`);

await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await say(host, 'remove all mobs');
await say(host, 'survival mode');
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await join(sam, 'Sam');
const makeFloor = (game) =>
  value(
    game,
    `(() => { for (let x = 186; x < 216; x++) for (let z = 186; z < 216; z++)
      for (let y = 60; y < 80; y++) W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 4 : 0; return 1; })()`,
  );
await Promise.all([host, sam].map(makeFloor));
await stand(host, 198.5);
await stand(sam, 200.5);
await seenAt('Sam', 200.5);

// ---- the same things for everybody ----
await place(host, 'Chest');
await value(host, `(G.chests[spot] = [['w:axe', 1], ['b:14', 6]], 1)`);
await until(sam, `W.vox[spot] === id('Chest')`);
await openIt(sam);
check('a friend sees what is in the chest', await shows(sam, '/Battle axe[^]*Gold x6/'), await text(sam));
await openIt(host);
check('and the host the same', await shows(host, '/Battle axe[^]*Gold x6/'));
await give(sam, { 'b:3': 9 });
await openIt(sam);
await click(sam, 'Put Slate');
check(
  'what one puts in, the other sees at once, with the chest open',
  await shows(host, '/Slate x9/'),
  await text(host),
);
check('and it left their bag', (await has(sam, 'b:3')) === 0);
await give(host, {});
await click(host, 'Slate x9');
check(
  'the other can take it',
  (await has(host, 'b:3')) === 9 &&
    (await until(sam, `!/Slate/.test(document.getElementById('modal').innerText)`)),
);

// ---- two at once ----
await give(sam, {});
await Promise.all([click(sam, 'Battle axe'), click(host, 'Battle axe')]);
await wait(2500);
check(
  'two players who take the same thing at once: one of them gets it',
  (await has(sam, 'w:axe')) + (await has(host, 'w:axe')) === 1,
  [await has(sam, 'w:axe'), await has(host, 'w:axe')],
);

// ---- lost and doubled messages ----
await give(sam, { 'b:10': 7 });
Object.assign(lose, {
  chest: 1,
  chestis: 1,
  chestput: 1,
  chestdid: 1,
  chesttake: 1,
  chestgive: 1,
  chestgot: 1,
});
await openIt(sam);
check('opening works when messages get lost', await shows(sam, '/Gold x6/'), await text(sam));
await click(sam, 'Put Brick');
await until(host, `G.chests[spot].some(([key]) => key === 'b:10')`);
await wait(3500);
check(
  'lost messages: put in exactly once',
  (await value(host, `G.chests[spot].filter(([key]) => key === 'b:10').length`)) === 1 &&
    !(await has(sam, 'b:10')),
);
await openIt(sam);
await click(sam, 'Gold x6');
await until(sam, `P.inv['b:14'] > 0`);
await wait(3500);
check(
  'lost messages: taken exactly once',
  (await has(sam, 'b:14')) === 6 && !(await value(host, `G.chests[spot].some(([key]) => key === 'b:14')`)),
  await has(sam, 'b:14'),
);
Object.assign(lose, Object.fromEntries(Object.keys(lose).map((kind) => [kind, 'twice'])));
await openIt(sam);
await click(sam, 'Put Gold');
await until(host, `G.chests[spot].some(([key]) => key === 'b:14')`);
await wait(800);
await openIt(sam);
await click(sam, 'Brick x7');
await until(sam, `P.inv['b:10'] > 0`);
await wait(2500);
check(
  'doubled messages copy nothing',
  (await has(sam, 'b:10')) === 7 && (await value(host, 'G.chests[spot].length')) === 1,
  [await has(sam, 'b:10'), await value(host, 'G.chests[spot]')],
);
Object.keys(lose).forEach((kind) => delete lose[kind]);

// ---- invented weapons ----
await sam.page.evaluate(async () => {
  const { WEAPONS } = await import('/js/data/weapons.js');
  WEAPONS.xabc1 = {
    n: 'Zing',
    dmg: 9,
    r: 4.5,
    cd: 0.4,
    shape: 'blade',
    col: '#ff0000',
    fx: 'fire',
    shot: false,
    custom: 1,
  };
});
await give(sam, { 'w:xabc1': 1 });
await openIt(sam);
await click(sam, 'Put Zing');
await openIt(host);
check('an invented weapon keeps its name for others', await shows(host, '/Zing/'), await text(host));

// ---- cheating ----
await send(sam, { k: 'chesttake', n: 'fake1', i: SPOT, w: 's', l: ['w:ray', 1] });
await send(sam, { k: 'chestput', n: 'fake2', i: SPOT + 5, l: { key: 'b:3', n: 5 } });
await send(sam, { k: 'chestput', n: 'fake3', i: SPOT, l: { key: 'b:99999', n: 5 } });
await wait(1200);
check(
  'a changed game gets nothing that is not there, and puts nothing where no chest is',
  (await has(sam, 'w:ray')) === 0 &&
    (await value(host, `!G.chests[spot + 5] && G.chests[spot].length === 2`)),
  await value(host, 'G.chests[spot]'),
);
await stand(sam, 214.5, 212.5);
await seenAt('Sam', 214.5);
await give(sam, {});
await send(sam, { k: 'chesttake', n: 'fake4', i: SPOT, w: 's', l: ['b:14', 6] });
await wait(1000);
check('nor from far away', (await has(sam, 'b:14')) === 0);
await stand(sam, 200.5);
await seenAt('Sam', 200.5);

// ---- breaking a regular chest ----
await shut(host);
await breakIt(sam);
check('a friend breaks it', await isThere('').then(() => value(host, '!W.vox[spot]')));
check(
  'and gets what was in it',
  await until(sam, `P.inv['b:14'] === 6 && P.inv['w:xabc1'] === 1`),
  await value(sam, 'P.inv'),
);
check('nothing is left for a second time', await value(host, '!G.chests[spot]'));

// ---- a private chest ----
await place(sam, 'Private chest');
await until(host, `W.vox[spot] === id('Private chest')`);
check('it belongs to the friend who put it down', await value(host, `W.locks.get(spot)?.o === uid('Sam')`));
await join(alex, 'Alex');
check(
  'somebody who comes later knows that too',
  await until(alex, `W.locks.get(spot)?.o === uid('Sam') && W.locks.get(spot).n === 'Sam'`),
);
await makeFloor(alex);
await value(alex, `(W.vox[spot] = id('Private chest'), 1)`);
await stand(alex, 202.5);
await seenAt('Alex', 202.5);
await give(sam, { 'b:14': 6 });
await openIt(sam);
await shows(sam, '/private chest/i');
await click(sam, 'Put Gold');
await shows(sam, '/Gold x6/');
await give(alex, { 'b:3': 4 });
await openIt(alex);
check('others can open it', await shows(alex, '/empty/i'), await text(alex));
check("and don't see the owner's things", !/Gold/.test(await text(alex)), await text(alex));
await click(alex, 'Put Slate');
check('they see their own', await shows(alex, '/Slate x4/'));
await openIt(host);
check('the headmaster sees neither', (await shows(host, '/empty/i')) && !/Gold|Slate/.test(await text(host)));
await shut(host);
await send(alex, { k: 'chesttake', n: 'fake5', i: SPOT, w: 'm', l: ['b:14', 6] });
await wait(1000);
check("a changed game can't take somebody else's", (await has(alex, 'b:14')) === 0);

await breakIt(alex);
await breakIt(host);
await send(alex, { k: 'set', e: [[SPOT, 0]], b: 1 });
await wait(1200);
check('only its owner can break it', await isThere('Private chest'));
await give(sam, {});
await breakIt(sam);
check('the owner can', await isThere(''));
check('and gets their things', await until(sam, `P.inv['b:14'] === 6`), await value(sam, 'P.inv'));
check(
  'the others hear about it',
  await said(alex, '/next chest you open/'),
  await value(alex, 'window.__said.slice(-3)'),
);
await place(host, 'Chest');
await isThere('Chest');
await value(host, '(G.chests[spot] = [], 1)');
await openIt(alex);
check('and find their things in the next chest they open', await shows(alex, '/Slate x4/'), await text(alex));
await openIt(host);
check('where nobody else sees them', !/Slate/.test(await text(host)));

// ---- a command by a friend, run by the host ----
await host.page.evaluate(`(async () => { ${scope}
  const { onBehalfOf, setBlocks } = await import('/js/world/edits.js');
  onBehalfOf(uid('Sam'), () => setBlocks([[spot + 1, id('Private chest')]])); })()`);
check(
  'what the host builds for a friend is the friend\u2019s, in every game',
  (await until(alex, `W.locks.get(spot + 1)?.o === uid('Sam')`)) &&
    (await value(host, `W.locks.get(spot + 1).o === uid('Sam')`)),
);

// ---- leaving halfway ----
await value(host, `(G.chests[spot] = [['w:katana', 1]], 1)`);
await openIt(alex);
await shows(alex, '/Curved sword/');
const alexId = await value(host, `uid('Alex')`);
Object.assign(lose, { chestgive: 99 });
await click(alex, 'Curved sword');
await until(host, '!G.chests[spot].length');
await value(alex, '(window.__nlc.quitToMenu(), 1)');
check(
  'whoever leaves before a thing arrives still has it here',
  await until(host, `G.kept.w?.[${alexId}]?.some(([key]) => key === 'w:katana')`),
  await value(host, 'G.kept'),
);

const errors = games.flatMap((game) => game.errors);
check('no errors in the pages', !errors.length, errors);
await Promise.all(games.map((game) => game.close()));
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
