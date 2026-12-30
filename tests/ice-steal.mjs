/*
 * The ice that steals: "steal alex's sword" inside your own Frost Realm, with a host and two friends.
 *
 * What: who can be stolen from, what is taken, and that nothing is ever copied or lost, also when messages
 *   get lost, arrive twice, or the thief leaves halfway.
 * How: three browser pages in real time, connected through tests/fake-room.mjs. `lose` below drops chosen
 *   messages on their way. Run with `npm run test:steal`. Prints one line per check and exits with code 1 if
 *   any failed.
 * Careful: checks build on each other. Everybody's health is topped up, because the realm would knock them out.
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
    width: 320,
    height: 220,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const [host, sam, alex] = await Promise.all(['host-1', 'sam-2', 'alex-3'].map(open));

const value = (game, expression) =>
  game.page.evaluate(`(() => { const { G, P, W, NET } = window.__nlc; return ${expression}; })()`);
const until = (game, expression, timeout = 20000) =>
  game.page
    .waitForFunction(`(() => { const { G, P, W, NET } = window.__nlc; return ${expression}; })()`, null, {
      timeout,
      polling: 60,
    })
    .then(() => true)
    .catch(() => false);
const say = (game, text) => game.page.evaluate((t) => window.__nlc.runCommand(t), text);
const said = (game, pattern, timeout) =>
  until(game, `window.__said.some((line) => ${pattern}.test(line))`, timeout);
const send = (game, message) => value(game, `NET.queue.push(${JSON.stringify(message)}) && 1`);
const lines = (game) => value(game, 'window.__said.slice(-4)');

/** Type an order to the ice, without the wait between two thefts unless `keepWait`. */
async function order(game, text, keepWait) {
  // The host takes one order in 0.7 seconds; the game itself makes you wait a second.
  await host.page.waitForTimeout(800);
  await Promise.all(
    [host, sam, alex].map((one) => value(one, '(window.__said.length = 0, 1)').catch(() => 0)),
  );
  if (!keepWait) {
    await host.page.evaluate(async () => (await import('/js/net/steal-messages.js')).forgetWaits());
  }
  await game.page.evaluate(async (words) => {
    window.__nlc.P.fx.ice = 0;
    await (await import('/js/commands/ice-orders.js')).runIceOrder(words);
  }, text);
}
const give = (game, inv, bar, sel = 0) =>
  value(
    game,
    `(P.inv = ${JSON.stringify(inv)}, P.bar = ${JSON.stringify(bar)}, P.sel = ${sel}, P.armor = null, 1)`,
  );
const has = (game, key) => value(game, `P.inv[${JSON.stringify(key)}] || 0`);
const settled = (game) => until(game, '!Object.keys(P.taken).length');

async function join(game, name) {
  await game.page.click('[data-tab="join"]');
  await game.page.fill('#nick', name);
  await game.page.dispatchEvent('#nick', 'change');
  await game.page.locator('#hosts button').click({ timeout: 30000 });
  await until(game, 'G.on', 60000);
  await game.page.click('#modal button:has-text("Giant camp")').catch(() => {});
  await until(host, `[...NET.others.values()].some((o) => o.name === '${name}' && o.uid)`);
}
const stand = (game, x) =>
  value(
    game,
    `(P.p.set(${x}, 61, 200.5), P.v.set(0, 0, 0), window.__top ??= setInterval(() => (P.hp = 20), 100), 1)`,
  );

await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await say(host, 'remove all mobs');
await say(host, 'survival mode');

await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await join(sam, 'Sam');
await join(alex, 'Alex');
await say(host, 'give sam snowcrown powers');
await until(host, `[...NET.others.values()].find((o) => o.name === 'Sam').crown > 0`);

// A floor in the air, the same in every game.
for (const game of [host, sam, alex]) {
  await value(
    game,
    `(() => { for (let x = 176; x < 226; x++) for (let z = 176; z < 226; z++)
      for (let y = 60; y < 90; y++) W.vox[x + z * 384 + y * 384 * 384] = y === 60 ? 4 : 0; return 1; })()`,
  );
}
await stand(sam, 200.5);
await stand(alex, 206.5);
await stand(host, 194.5);
const seenAt = (name, x) =>
  `Math.abs([...NET.others.values()].find((o) => o.name === '${name}').p.x - ${x}) < 1`;
await until(host, `${seenAt('Sam', 200.5)} && ${seenAt('Alex', 206.5)}`);
await until(sam, seenAt('Alex', 206.5));

await order(sam, "steal alex's sword");
check('outside her realm the ice does nothing', await said(sam, '/only listens inside your own/'));
await send(sam, { k: 'steal', p: 'alex-3', t: 'sword' });
check('also when a changed game asks', await said(sam, '/only steals inside your own/'));
await value(sam, '(P.fx["move1:snowcrown"] = P.fx["move2:snowcrown"] = 0, 1)');
await sam.page.keyboard.press('KeyC');
await until(sam, 'W.realms.length === 1');
await until(host, 'W.realms.length === 1 && !W.realms[0].queue.length');

// ---- the simple case ----
await give(alex, { 'w:sword': 1, 'w:katana': 1, 'b:4': 40, 'b:3': 5 }, ['b:4', 'w:sword', 'w:katana', 'b:3']);
await give(sam, { 'b:5': 3 }, ['b:5']);
await order(sam, "steal Alex's sword");
check('"steal alex\'s sword" brings it to her', await until(sam, `P.inv['w:sword'] === 1`), await lines(sam));
check('and it is gone from Alex', (await has(alex, 'w:sword')) === 0 && !(await value(alex, 'P.bar[1]')));
check(
  'she reads what she got',
  await said(sam, '/stole this from Alex for you: Sword\\./'),
  await lines(sam),
);
check(
  'Alex reads who took what',
  await said(alex, '/^Sam.s ice stole this from you: Sword\\./'),
  await lines(alex),
);
check('what she holds stays in her hand', (await value(sam, 'P.bar[P.sel]')) === 'b:5');
check('nothing is left on its way', await settled(alex));
// On a slow computer the wait can be over already. Then this steals something, and the next one has to wait.
let waits = false;
for (let i = 0; i < 4 && !waits; i++) {
  await order(sam, 'steal something from alex', true);
  await said(sam, '/can steal again in \\d+ second|stole this from Alex/');
  waits = await value(sam, 'window.__said.some((line) => /can steal again in \\d+ second/.test(line))');
}
check('she has to wait before the next one', waits, await lines(sam));
await settled(alex);
await give(alex, { 'w:katana': 1, 'b:4': 40, 'b:3': 5 }, ['b:4', null, 'w:katana', 'b:3']);
await value(sam, '(delete P.inv["b:4"], 1)');

const before = await has(alex, 'b:4');
await order(sam, 'take the stuff from alex');
check(
  'without a thing it takes what they hold, at most 16 blocks',
  (await until(sam, `P.inv['b:4'] === 16`)) && (await has(alex, 'b:4')) === before - 16,
  [await lines(sam), await value(alex, 'P.inv')],
);
await order(sam, "steal alex's feather");
check('something they don\u2019t have', await said(sam, '/didn.t find that/'), await lines(sam));
await order(sam, "steal alex's curved sword");
check('and no wait after that', await until(sam, `P.inv['w:katana'] === 1`), await lines(sam));

// ---- the headmaster ----
await give(host, { 'w:sword': 1 }, ['w:sword']);
await value(host, "(G.mode = 'creative', 1)");
await until(sam, `NET.others.get('host-1').mode === 'creative'`);
const hostName = await value(host, `document.getElementById('nick').value || 'Player'`);
await order(sam, `steal ${hostName}'s sword`);
check(
  'never from a headmaster in creative mode',
  await said(sam, '/never steals from the headmaster/'),
  await lines(sam),
);
await value(sam, '(window.__said.length = 0, 1)');
await send(sam, { k: 'steal', p: 'host-1', t: 'sword' });
check('the host refuses a changed game too', await said(sam, '/never steals from the headmaster/'));
check('and the headmaster keeps everything', (await has(host, 'w:sword')) === 1);
// Sam has Alex's sword from before.
await value(sam, '(delete P.inv["w:sword"], 1)');
await value(host, "(G.mode = 'survival', 1)");
await until(sam, `NET.others.get('host-1').mode === 'survival'`);
await sam.page.waitForTimeout(500);
await order(sam, `steal ${hostName}'s sword`);
check(
  'but in survival it does',
  (await until(sam, `P.inv['w:sword'] === 1`)) && (await has(host, 'w:sword')) === 0,
  [await lines(sam), await lines(host)],
);
await settled(host);
await give(host, { 'w:sword': 1 }, ['w:sword']);
await value(sam, '(delete P.inv["w:sword"], 1)');
await order(sam, 'freeze alex');
check('freezing is still freezing', await until(alex, 'P.fx.core > 0'), await lines(sam));

// ---- suits, invented weapons and creative mode ----
await alex.page.evaluate(async () => {
  const { WEAPONS } = await import('/js/data/weapons.js');
  const { SUITS } = await import('/js/data/suits.js');
  WEAPONS.xabc1 = {
    n: 'Zing',
    dmg: 9999,
    r: 4.5,
    cd: 0.4,
    shape: 'blade',
    col: '#ff0000',
    fx: 'fire',
    shot: false,
    custom: 1,
  };
  window.__suit = Object.keys(SUITS)[0];
  const { P } = window.__nlc;
  P.inv = { ['a:' + window.__suit]: 1, 'w:xabc1': 1 };
  P.bar = ['a:' + window.__suit, 'w:xabc1'];
  P.armor = window.__suit;
});
await order(sam, "steal alex's suit");
check(
  'a worn suit comes off',
  (await until(sam, `Object.keys(P.inv).some((key) => key[0] === 'a')`)) &&
    (await value(alex, 'P.armor === null')),
  await lines(sam),
);
await order(sam, "steal alex's zing");
check('an invented weapon comes along', await until(sam, `P.inv['w:xabc1'] === 1`), await lines(sam));
check(
  'with its looks, but no more damage than the game allows',
  await sam.page.evaluate(async () => (await import('/js/data/weapons.js')).WEAPONS.xabc1?.dmg === 20),
);

check(
  'Sparkstone can be taken, but not made out of a hotbar',
  await alex.page.evaluate(async () => {
    const { SPARKSTONE } = await import('/js/data/blocks.js');
    const { findLoot } = await import('/js/player/ice-steal.js');
    const { P } = window.__nlc;
    const key = 'b:' + SPARKSTONE;
    P.inv = {};
    P.bar = [key, 'w:sparkpick'];
    const onlyShown = findLoot('sparkstone');
    P.inv = { [key]: 2 };
    return onlyShown === null && findLoot('sparkstone') === key;
  }),
);

// ---- lost and doubled messages ----
await give(alex, { 'w:axe': 1, 'w:bow': 1, 'w:spear': 1, 'w:mace': 1, 'w:whip': 1 }, []);
await give(sam, {}, []);
Object.assign(lose, { robbed: 1, loot: 2, got: 1, gone: 1 });
await order(sam, "steal alex's battle axe");
check('lost messages are sent again', await until(sam, `P.inv['w:axe'] === 1`, 30000), await lines(sam));
check(
  'and there is still one axe',
  (await settled(alex)) && (await has(alex, 'w:axe')) === 0 && (await has(sam, 'w:axe')) === 1,
  lose,
);
Object.assign(lose, { rob: 'twice', robbed: 'twice', loot: 'twice', got: 'twice', gone: 'twice' });
await order(sam, "steal alex's bow");
await until(sam, `P.inv['w:bow'] > 0`);
await sam.page.waitForTimeout(3000);
check(
  'doubled messages copy nothing',
  (await has(sam, 'w:bow')) === 1 && (await has(alex, 'w:bow')) === 0 && (await has(alex, 'w:whip')) === 1,
);
Object.assign(lose, { rob: 0, robbed: 0, loot: 0, got: 0, gone: 0 });

// ---- visitors, the host as victim, and changed games ----
await say(host, 'make alex visitor');
await until(alex, 'G.role === "visitor"');
await order(sam, "steal alex's spear");
check('a visitor can be stolen from too', await until(sam, `P.inv['w:spear'] === 1`), await lines(sam));
await say(host, 'make alex member');
await until(alex, 'G.role === "member"');
await value(host, "(G.mode = 'creative', 1)");
await until(sam, `NET.others.get('host-1').mode === 'creative'`);
await host.page.evaluate(async () => (await import('/js/ranks.js')).setOwnRole('member'));
await until(sam, `G.roles['host-1'] === 'member'`);
await order(sam, `steal ${hostName}'s sword`);
check(
  'the creator is only safe while they are headmaster',
  (await until(sam, `P.inv['w:sword'] === 1`)) && (await has(host, 'w:sword')) === 0,
  await lines(sam),
);
await host.page.evaluate(async () => (await import('/js/ranks.js')).setOwnRole('headmaster'));
await value(host, "(G.mode = 'survival', 1)");
await send(alex, { k: 'steal', p: 'sam-2', t: 'spear' });
await send(alex, { k: 'robbed', i: 'made-up', l: { key: 'w:ray', n: 1 } });
await send(alex, { k: 'got', i: 'made-up' });
await send(alex, { k: 'loot', to: 'sam-2', i: 'made-up', n: 'Alex', l: { key: 'w:ray', n: 1 } });
await send(alex, { k: 'rob', to: 'sam-2', i: 'made-up', n: 'Alex', t: 'spear' });
await sam.page.waitForTimeout(1500);
check(
  'nobody else can steal, or hand things out',
  (await has(sam, 'w:spear')) === 1 && (await has(sam, 'w:ray')) === 0 && (await has(alex, 'w:ray')) === 0,
);
await value(alex, '(P.freed = W.realms[0].id, 1)');
await stand(alex, 370.5);
await until(sam, seenAt('Alex', 370.5));
await until(host, seenAt('Alex', 370.5));
await order(sam, "steal alex's whip");
check(
  'only from somebody inside',
  (await said(sam, '/Alex is not in your realm/')) && (await has(alex, 'w:whip')) === 1,
  await lines(sam),
);

// ---- the thief leaves halfway ----
await stand(alex, 206.5);
await until(host, seenAt('Alex', 206.5));
await until(sam, seenAt('Alex', 206.5));
Object.assign(lose, { loot: 99 });
await order(sam, "steal alex's whip");
await until(alex, `Object.keys(P.taken).length === 1 && !P.inv['w:whip']`);
check(
  'on its way it still counts as his when his game saves',
  await alex.page.evaluate(
    async () => (await import('/js/player/ice-steal.js')).inventoryToSave()['w:whip'] === 1,
  ),
);
await value(sam, '(window.__nlc.quitToMenu(), 1)');
check(
  'the thing comes back to him',
  (await until(alex, `P.inv['w:whip'] === 1 && !Object.keys(P.taken).length`)) &&
    (await said(alex, '/have this back/')),
  await lines(alex),
);

// ---- alone, as in npm run dev ----
await say(host, 'give me snowcrown powers');
await value(alex, '(window.__nlc.quitToMenu(), 1)');
await until(host, '!NET.others.size && !W.realms.length');
await value(host, '(P.fx["move1:snowcrown"] = P.fx["move2:snowcrown"] = P.fx["rest:frost"] = 0, 1)');
await stand(host, 200.5);
await host.page.keyboard.press('KeyC');
await until(host, 'W.realms.length === 1');
await order(host, 'steal something');
check(
  'alone, the ice says there is nobody',
  await said(host, '/no player in your realm to steal from/'),
  await lines(host),
);

const errors = [host, sam, alex].flatMap((game) => game.errors);
check('no errors in the pages', !errors.length, errors);
await Promise.all([host, sam, alex].map((game) => game.close()));
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
