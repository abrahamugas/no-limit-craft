/*
 * Who owns what: the headmaster rule and "one player per power", with a host and two friends.
 *
 * What: only the world's creator is headmaster, only they choose operators, and no two friends can have
 *   the same power, also when a friend's game sends messages that the screens would never send.
 * How: three browser pages in real time, connected through tests/fake-room.mjs. Run with
 *   `node tests/owners.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other. The pages start together, because loading takes most of the time.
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
    width: 320,
    height: 220,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const [host, sam, alex] = await Promise.all(['host-1', 'sam-2', 'alex-3'].map(open));

const value = (game, expression) =>
  game.page.evaluate(`(() => { const { G, P, NET, store } = window.__nlc; return ${expression}; })()`);
const until = (game, expression, timeout = 15000) =>
  game.page
    .waitForFunction(`(() => { const { G, P, NET, store } = window.__nlc; return ${expression}; })()`, null, {
      timeout,
      polling: 60,
    })
    .then(() => true)
    .catch(() => false);
const say = (game, text) => game.page.evaluate((t) => window.__nlc.runCommand(t), text);
const said = (game, pattern) => until(game, `window.__said.some((line) => ${pattern}.test(line))`);
const forget = (game) => value(game, '(window.__said.length = 0, 1)');
const send = (game, message) => value(game, `NET.queue.push(${JSON.stringify(message)}) && 1`);
const choose = (game, power) =>
  game.page.evaluate(
    async (p) => (await import('/js/player/abilities.js')).chooseSchoolPower(p),
    typeof power === 'string' ? { key: power } : power,
  );
const typed = (game, word) =>
  game.page.evaluate(async (w) => (await import('/js/data/powers.js')).readPower(w).power, word);
const powers = `P.powers.map((p) => p.n || p.key).join(' ')`;
const owner = (name) => `G.world.claims[${JSON.stringify(name)}]?.n`;

async function join(game, name) {
  await game.page.click('[data-tab="join"]');
  await game.page.fill('#nick', name);
  await game.page.dispatchEvent('#nick', 'change');
  await game.page.locator('#hosts button').click({ timeout: 30000 });
  await until(game, 'G.on', 60000);
  await game.page.click('#modal button:has-text("Giant camp")').catch(() => {});
  await until(host, `[...NET.others.values()].some((o) => o.name === '${name}' && o.uid)`);
}
const leave = (game) => value(game, '(window.__nlc.quitToMenu(), 1)');

// ---- headmaster ----
await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
check('the creator starts as headmaster', await value(host, 'G.role === "headmaster"'));
await say(host, 'remove all mobs');
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await join(sam, 'Sam');
await join(alex, 'Alex');
check('friends are members', (await value(sam, 'G.role')) === 'member');

await say(sam, 'make me headmaster');
check('a friend cannot type it', await said(sam, '/Only the person who made this world/'));
await say(host, 'make sam headmaster');
check('and cannot be given it', await said(host, '/Only the person who made this world/'));
await say(host, 'make sam operator');
check('the headmaster can make an operator', await until(sam, 'G.role === "operator"'));
await forget(sam);
await send(sam, { k: 'rank', id: 'sam-2', r: 'headmaster' });
await send(sam, { k: 'rank', id: 'alex-3', r: 'headmaster' });
await send(sam, { k: 'rank', id: 'host-1', r: 'visitor' });
await send(sam, { k: 'rank', id: 'alex-3', r: 'constructor' });
await send(sam, { k: 'rank', id: 'alex-3', r: 'operator' });
check('the host answers an operator who tries', await said(sam, '/Only the headmaster can choose who/'));
check(
  'and no rank changed',
  await value(
    host,
    'G.role === "headmaster" && G.roles["sam-2"] === "operator" && G.roles["alex-3"] === "member"',
  ),
  await value(host, 'G.roles'),
);
await value(sam, '(G.role = "headmaster", G.owner = true, 1)');
await forget(sam);
await send(sam, { k: 'cmd', t: 'give me ice powers' });
check(
  'a changed game that calls itself headmaster is refused by the host',
  await said(sam, '/Only a headmaster can give/'),
);
await value(sam, '(G.role = "operator", G.owner = false, 1)');
await say(sam, 'make alex visitor');
check('an operator can still make somebody a visitor', await until(alex, 'G.role === "visitor"'));
await say(sam, 'make alex member');
check('and a member again', await until(alex, 'G.role === "member"'));
await sam.page.evaluate(async () => (await import('/js/ui/pause.js')).openPause());
const options = await sam.page.$$eval('.pl', (rows) =>
  rows.map((row) => [
    row.querySelector('b').textContent,
    row.querySelector('select').disabled,
    [...row.querySelectorAll('option')].map((option) => option.value).join(' '),
  ]),
);
const row = (name) => options.find(([who]) => who === name);
check(
  'the menu offers an operator only what they may choose',
  row('You')[1] && row('Alex')[2] === 'member visitor' && options.filter(([, off]) => off).length === 2,
  options,
);
await sam.page.keyboard.press('Escape');

// ---- one player per power ----
await choose(sam, 'fire');
check('the host writes down who chose fire', await until(host, `${owner('fire')} === 'Sam'`));
await until(alex, 'NET.claims.fire');
check('a second friend is told that it is taken', /^Sam already has Fire/.test(await choose(alex, 'fire')));
await alex.page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
check('and the register shows it', await alex.page.isVisible('.pc:disabled:has-text("Taken by Sam")'));
await alex.page.fill('#own', 'fire');
await alex.page.click('#modal button:has-text("Choose it")');
check(
  'also when typing it',
  await until(alex, `/Sam already has Fire/.test(document.querySelector('#ownsay').textContent)`),
);
await alex.page.keyboard.press('Escape');
const eat = (game, fruit) =>
  game.page.evaluate(async (key) => {
    const { eatFruit } = await import('/js/player/power-sources.js');
    eatFruit(window.__nlc.BLOCKS.findIndex((block) => block?.fruit === key));
  }, fruit);
await eat(alex, 'fire');
check(
  'its fruit gives nothing',
  (await value(alex, powers)) === '' && (await said(alex, '/just tastes good/')),
);
await eat(alex, 'wind');
check('a free fruit is taken for a while', await until(host, `${owner('wind')} === 'Alex'`));
await value(alex, '(P.powers[0].left = 0.01, 1)');
check('and free again when it wears off', await until(host, `!${owner('wind')}`));

await say(host, 'give me fire powers');
check('the headmaster can have it too', await until(host, `${powers} === 'fire'`));
check('without taking it from Sam', await value(host, `${owner('fire')} === 'Sam'`));
await say(host, 'give alex fire powers');
check('a headmaster cannot give it twice', await said(host, '/Alex can.t have Fire, because Sam has it/'));

// ---- the same moment, and changed games ----
await value(alex, '(NET.claims = {}, 1)');
await alex.page.evaluate(async () => {
  window.__nlc.NET.claims = {};
  (await import('/js/player/abilities.js')).chooseSchoolPower({ key: 'fire' });
});
check(
  'when two choose the same, the first keeps it',
  (await said(alex, '/Sam has Fire in this world/')) && (await until(alex, `${powers} === ''`)),
);
check('and the other can choose again', /Ice is yours/.test(await choose(alex, 'ice')));
await until(host, `${owner('ice')} === 'Alex'`);
await send(alex, { k: 'mine', l: [[['constructor'], 0], [['fire', '#1'], 0], 7, [['ice'], 0]] });
await alex.page.waitForTimeout(600);
check(
  'strange lists change nothing for others',
  await value(
    host,
    `${owner('fire')} === 'Sam' && ${owner('ice')} === 'Alex' && !Object.hasOwn(G.world.claims, 'constructor')`,
  ),
);

// ---- typed words ----
const bubbles = await typed(sam, 'bubbles');
const bubble = await typed(alex, 'bubble');
await choose(sam, bubbles);
check(
  'changing powers opens the old one again',
  await until(host, `!${owner('fire')} && ${owner('own:bubble')} === 'Sam'`),
  await value(host, 'G.world.claims'),
);
await until(alex, `NET.claims['own:bubble']`);
check('"bubble" and "bubbles" are one power', /^Sam already has/.test(await choose(alex, bubble)));
check(
  'and so are two words with the same moves',
  /^Sam already has/.test(await choose(alex, { ...bubble, n: 'Froth' })),
);

// ---- sharing, Mimic and leaving ----
await say(host, 'give sam mimic powers');
check('the headmaster shares Mimic', await until(sam, `P.powers.some((p) => p.key === 'mimic')`));
await forget(host);
await say(host, 'give alex mimic powers');
check('with one friend at a time', await said(host, '/because Sam has it/'));
await until(sam, `[...NET.others.values()].some((o) => o.name === 'Alex' && o.powers.length)`);
await say(sam, 'turn me into alex');
check(
  'copying Alex gives the looks but not the power that Alex has',
  await value(sam, `P.form?.kind === 'p' && !P.powers.some((p) => p.key === 'ice')`),
  await value(sam, 'window.__said.slice(-1)'),
);
await say(sam, 'change back');
await say(host, 'give everyone all powers');
await until(sam, 'P.powers.length > 6');
await sam.page.waitForTimeout(1200);
const both = async () => {
  const [a, b] = [await value(sam, `${powers}.split(' ')`), await value(alex, `${powers}.split(' ')`)];
  return { a, b, twice: a.filter((name) => b.includes(name)) };
};
const shared = await both();
check(
  '"give everyone all powers" gives no power twice',
  !shared.twice.length && shared.b.includes('ice'),
  shared,
);

await say(host, "take away alex's fire power");
await until(host, `!${owner('fire')}`);
await say(host, 'give sam fire powers');
await until(sam, `P.powers.some((p) => p.key === 'fire')`);
await until(alex, `NET.claims.fire?.n === 'Sam'`);
await value(sam, '(window.__nlc.saveWorld(), 1)');
await leave(sam);
await said(host, '/Sam left/');
check('a power stays with a friend who left', /^Sam already has/.test(await choose(alex, 'fire')));
await say(host, "take away sam's fire power");
check('a headmaster can open it up', await until(alex, '!NET.claims.fire'));
check(
  'for somebody else',
  /Fire is yours/.test(await choose(alex, 'fire')) && (await until(host, `${owner('fire')} === 'Alex'`)),
);
await say(host, "take away sam's mimic power");
await join(sam, 'Sam');
check(
  'who loses it when they come back',
  (await until(sam, `P.powers.length && !P.powers.some((p) => p.key === 'fire' || p.key === 'mimic')`)) &&
    (await said(sam, '/A headmaster took Mimic away/')),
  await value(sam, powers),
);
const after = await both();
check('nobody shares a power in the end', !after.twice.length, after);
await value(host, '(window.__nlc.saveWorld(), 1)');
check(
  'the owners are saved with the world',
  await value(host, `JSON.parse(JSON.stringify(store.worlds[0])).claims.fire.n === 'Alex'`),
);

for (const [name, game] of Object.entries({ host, sam, alex })) {
  check(`no page errors (${name})`, !game.errors.length, game.errors);
}
await Promise.all([host, sam, alex].map((game) => game.close()));
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
