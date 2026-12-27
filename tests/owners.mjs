/*
 * Who owns what: the headmaster rule, "one player per power" and "two powers each", with a host and two friends.
 *
 * What: only the world's creator is headmaster, only they choose operators, and no two friends can have
 *   the same power or more than two, for good, also when a friend's game sends messages that the screens would never send.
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
  const { chooseSchoolPower } = await import('/js/player/abilities.js');
  window.__nlc.NET.claims = {};
  chooseSchoolPower({ key: 'fire' });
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
  'a second power comes next to the first',
  (await until(host, `${owner('fire')} === 'Sam' && ${owner('own:bubble')} === 'Sam'`)) &&
    (await value(sam, powers)) === 'fire Bubbles',
  await value(host, 'G.world.claims'),
);
await until(alex, `NET.claims['own:bubble']`);
check('"bubble" and "bubbles" are one power', /^Sam already has/.test(await choose(alex, bubble)));
check(
  'and so are two words with the same moves',
  /^Sam already has/.test(await choose(alex, { ...bubble, n: 'Froth' })),
);

// ---- two powers each, for good ----
check('a third one is refused', /You have 2 powers/.test(await choose(sam, 'water')));
await sam.page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
check(
  'and the register offers nothing more',
  (await sam.page.isVisible('#modal :text("That is all")')) && !(await sam.page.$('#modal .pc')),
);
await sam.page.keyboard.press('Escape');
await eat(sam, 'earth');
check('a fruit is an extra', (await value(sam, powers)) === 'fire Bubbles earth');
const shrine = (game, dimension) =>
  game.page.evaluate(async (where) => {
    const { W } = await import('/js/core/state.js');
    const before = W.dimension;
    W.dimension = where;
    (await import('/js/player/power-sources.js')).useShrine();
    W.dimension = before;
  }, dimension);
const shrines = await sam.page.evaluate(async () => {
  const { DIMENSIONS } = await import('/js/data/dimensions.js');
  return Object.entries(DIMENSIONS).map(([key, { powers }]) => [key, powers || []]);
});
const shrineOf = (power) => shrines.find(([, list]) => list.includes(power))[0];
await shrine(sam, shrineOf('earth'));
check(
  'a shrine cannot make the fruit power stay',
  await value(sam, `P.powers.length === 3 && P.powers[2].left > 0`),
  await value(sam, 'window.__said.slice(-2)'),
);
await value(sam, '(P.powers[2].left = 0.01, 1)');
await until(sam, 'P.powers.length === 2');
await until(host, `!${owner('earth')}`);

await forget(host);
await say(host, 'give sam water powers');
check(
  'the headmaster is told to switch instead',
  await said(host, '/Sam already has Fire and Bubble, and only you can have more than 2/'),
  await value(host, 'window.__said'),
);
await say(host, "change sam's power to water");
check('and to say which one', await said(host, '/Say which one to switch/'));
await say(host, "change sam's ice power to water");
check('one that Sam has', await said(host, '/Sam doesn.t have Ice/'));
await say(host, "change sam's fire power to water");
check(
  'the headmaster can switch it',
  await until(sam, `${powers} === 'Bubbles water'`),
  await value(sam, powers),
);
check(
  'which opens the old one',
  await until(host, `!${owner('fire')} && ${owner('water')} === 'Sam'`),
  await value(host, 'G.world.claims'),
);
await say(host, "swap sam's bubbles power for mimic");
check(
  'also a typed one, and for one that can only be shared',
  await until(sam, `${powers} === 'water mimic'`),
  await value(sam, powers),
);
await forget(sam);
await say(sam, 'change my water power to fire');
check('friends cannot switch', await said(sam, '/Only a headmaster can give/'));
await say(host, 'change my fire power to shadow');
check(
  'the headmaster can switch their own',
  await until(host, `${powers} === 'shadow'`),
  await value(host, powers),
);
await choose(host, 'wind');
await choose(host, 'earth');
check(
  'and collect any number',
  (await value(host, powers)) === 'shadow wind earth',
  await value(host, powers),
);

// ---- sharing, Mimic and leaving ----
await forget(host);
await say(host, 'give alex mimic powers');
check('Mimic is shared with one friend at a time', await said(host, '/because Sam has it/'));
await until(sam, `[...NET.others.values()].some((o) => o.name === 'Alex' && o.powers.length)`);
await say(sam, 'turn me into alex');
check(
  'copying Alex gives the looks but not the power that Alex has',
  await value(sam, `P.form?.kind === 'p' && !P.powers.some((p) => p.key === 'ice')`),
  await value(sam, 'window.__said.slice(-1)'),
);
await say(sam, 'change back');
await forget(host);
await say(host, 'give everyone all powers');
check(
  '"give everyone all powers" is only for the headmaster',
  (await said(host, '/Sam can only have 2 powers/')) &&
    (await value(host, 'P.powers.length > 10')) &&
    (await value(sam, powers)) === 'water mimic',
);
const both = async () => {
  const [a, b] = [await value(sam, `${powers}.split(' ')`), await value(alex, `${powers}.split(' ')`)];
  return { a, b, twice: a.filter((name) => b.includes(name)) };
};

// ---- energy, and friends from before the limit ----
await choose(alex, 'energy');
check(
  'energy is one power and brings shadow and the eye',
  (await value(alex, powers)) === 'ice energy shadow eye' &&
    (await until(host, `${owner('eye')} === 'Alex' && ${owner('shadow')} === 'Alex'`)),
  await value(alex, powers),
);
await alex.page.waitForTimeout(500);
check('and does not count as too many', await alex.page.isHidden('#modal'));
await value(
  alex,
  `(P.powers.push(...['fire', 'speed'].map((key, i) => ({ key, level: 4 + i, xp: 0, from: 'given' }))), 1)`,
);
const picker = '#modal :text("Pick 2 powers to keep")';
check('a friend with more has to pick two', await alex.page.waitForSelector(picker).then(() => true));
await until(host, `${owner('speed')} === 'Alex'`);
await alex.page.keyboard.press('Escape');
check('and cannot close it', await alex.page.waitForSelector(picker).then(() => true));
await alex.page.screenshot({ path: '/tmp/picker.png' });
await alex.page.click('.pc:has-text("Energy")');
await alex.page.click('.pc:has-text("Fire")');
check('a third cannot be picked', await alex.page.isDisabled('.pc:has-text("Ice")'));
await alex.page.click('#modal button:has-text("Keep Energy and Fire")');
check(
  'they keep those with their levels, and energy with what it brings',
  (await value(alex, `P.powers.map((p) => p.key + p.level).join(' ')`)) === 'energy10 shadow10 eye1 fire4',
  await value(alex, `P.powers.map((p) => p.key + p.level).join(' ')`),
);
check('the others are free again', await until(host, `!${owner('ice')} && !${owner('speed')}`));
await say(host, "change alex's energy power to ice");
check(
  'switching energy takes what it brought',
  await until(alex, `${powers} === 'fire ice'`),
  await value(alex, powers),
);
check(
  'for the host too',
  await until(host, `!${owner('shadow')} && !${owner('eye')} && !${owner('energy')}`),
);

await say(host, "take away sam's water power");
await until(sam, `${powers} === 'mimic'`);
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
  (await until(sam, `!P.powers.length`)) && (await said(sam, '/A headmaster took Mimic away/')),
  await value(sam, powers),
);
const after = await both();
await sam.page.evaluate(async () => (await import('/js/ui/power-register.js')).openRegister());
await sam.page.click('#modal .pc:has-text("Earth")');
check(
  'choosing asks first',
  (await sam.page.isVisible('#modal :text("Choose Earth for good?")')) && (await value(sam, powers)) === '',
);
await sam.page.click('#modal button:has-text("Go back")');
await sam.page.click('#modal .pc:has-text("Earth")');
await sam.page.click('#modal button:has-text("Yes, Earth")');
check('and then gives it', await until(sam, `${powers} === 'earth'`));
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
