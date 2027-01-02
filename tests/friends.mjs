/*
 * Friends, group chats and mail at the game's own web address.
 *
 * What: runs the real server like tests/accounts.mjs, with three friends and a stranger, each in a browser of their own.
 * How: see tests/server.mjs for WRANGLER. Run with `node tests/friends.mjs`. Exits with code 1 if a check failed.
 *   KEEP=1 keeps the pictures.
 * Careful: checks build on each other.
 */
import fs from 'node:fs';
import path from 'node:path';
import { openGame, openTab, signUp } from './harness.mjs';
import { startCloud } from './cloud-server.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const cloud = await startCloud();
const site = { url: cloud.url, close: async () => {} };
const games = [];
async function open(name) {
  const game = await openGame('', {
    ...{ site, realTime: true, width: 900, height: 760 },
    beforeLoad: (page) =>
      page.addInitScript(() => {
        const begin = 1700000000000 + Math.floor(performance.timeOrigin % 1e9);
        Date.now = () => begin + Math.floor(performance.now());
      }),
  });
  games.push(game);
  if (name) {
    await signUp(game.page, name, 'green blocks 7');
  }
  return game;
}
const inPage = (expression) =>
  `(() => { const { G, P, NET, store } = window.__nlc; return ${expression}; })()`;
const value = (game, expression) => game.page.evaluate(inPage(expression));
const until = (game, expression, timeout = 15000) =>
  game.page
    .waitForFunction(inPage(expression), null, { timeout, polling: 80 })
    .then(() => true)
    .catch(() => false);
const textOf = (selector) => `(document.querySelector('${selector}')?.innerText || '')`;
const shows = (game, selector, pattern) => until(game, `${pattern}.test(${textOf(selector)})`);
const count = (game, selector, number) => until(game, `${textOf(selector + ' .count')} === '${number}'`);
const picture = (game, name) => game.page.screenshot({ path: path.join(cloud.data, name + '.png') });
/** Ask the server directly, as somebody who changed the game's code could. */
const ask = (game, ...question) =>
  game.page.evaluate(async (all) => {
    const { askServer } = await import('/js/net/account.js');
    return askServer('social', ...all).then(
      (result) => ({ result }),
      (error) => ({ error: error.message }),
    );
  }, question);
const press = (game, text, where = '') =>
  game.page.click(`${where} button:visible:text-is("${text}")`, { timeout: 6000 });
const addFriend = async (game, name) => {
  await openTab(game.page, 'friends');
  await game.page.fill('[name="friend"]', name);
  await press(game, 'Add friend', '#t-friends');
};
const account = (game) => value(game, 'store.account.a');

try {
  const nobody = await open();
  check('without an account there is no mailbox', !(await nobody.page.isVisible('#mailbox')));
  await value(nobody, '1');
  check('nor friends', (await ask(nobody, 'load')).error === 'permission_denied');

  const [robin, sam, kim, eve] = await Promise.all(['Robin', 'Sam', 'Kim', 'Eve'].map(open));
  check('the start page has Add friend', await robin.page.isVisible('#ways >> text=Add friend'));
  const place = await robin.page.locator('#mailbox').boundingBox();
  check('the mailbox is in the top right corner', place.x > 800 && place.y < 40, place);

  // ---- becoming friends ----
  await addFriend(robin, 'Nobody');
  check(
    'a name that does not exist is refused',
    await shows(robin, '#t-friends .note', '/no player with that name/'),
  );
  await addFriend(robin, 'robin');
  check('and so is your own', await shows(robin, '#t-friends .note', '/your own name/'));
  await addFriend(robin, 'sam');
  check('a friend is asked, capitals or not', await shows(robin, '#t-friends .note', '/Asked Sam/'));
  check('and shows as waiting', await shows(robin, '#t-friends', '/Hasn.t answered yet/'));
  check(
    'without saying whether they are online',
    !(await value(robin, `/Online/.test(${textOf('#t-friends')})`)),
  );
  const [robinId, samId, kimId, eveId] = await Promise.all([robin, sam, kim, eve].map(account));
  check(
    'somebody who was only asked gets no mail',
    (await ask(robin, 'sendMail', samId, 'hi')).error === 'not_friends',
  );
  check('the friend sees a number on the mailbox', await count(sam, '#mailbox', 1));
  await sam.page.click('#mailbox');
  check('and the request in it', await shows(sam, '#t-mail', '/Robin[^]*wants to be your friend/'));
  await press(sam, 'Accept', '#t-mail');
  check('accepting makes friends', await shows(sam, '#t-mail select', '/Robin \\(online\\)/'));
  check('the number goes', await until(sam, `document.querySelector('#mailbox .count').hidden`));
  check('on both sides, with who is online', await shows(robin, '#t-friends .person.on', '/Sam[^]*Online/'));
  check('nobody can accept what was never asked', (await ask(eve, 'accept', robinId)).error === 'no_player');

  await addFriend(kim, 'Robin');
  await shows(robin, '#t-friends', '/Want to be your friend[^]*Kim/');
  await press(robin, 'Accept', '#t-friends');
  check(
    'a request can be accepted on the Friends page',
    await shows(kim, '#t-friends .person.on', '/Robin/'),
  );

  // ---- mail ----
  await openTab(sam.page, 'play');
  await openTab(robin.page, 'friends');
  await robin.page.click('[aria-label="Mail to Sam"]');
  await press(robin, 'Hey, wanna play?');
  await press(robin, 'Send mail');
  check('mail is sent', await shows(robin, '#t-friends .note', '/Sent to Sam/'));
  check('and the mailbox of the friend shows it', await count(sam, '#mailbox', 1));
  await picture(sam, 'start');
  await sam.page.click('#mailbox');
  check(
    'with what was written',
    await shows(sam, '#t-mail .mail.new', '/Robin[^]*New[^]*Hey, wanna play\\?/'),
  );
  await picture(sam, 'mailbox');
  check('opening it is reading it', await until(sam, `document.querySelector('#mailbox .count').hidden`));
  await sam.page.click('[aria-label="Answer Robin"]');
  await sam.page.fill('[name="mail"]', '<b>Yes</b>, in a minute');
  await press(sam, 'Send mail');
  await robin.page.click('#mailbox');
  check(
    'an answer is shown as plain text',
    await shows(robin, '#t-mail .mail', '/<b>Yes<\\/b>, in a minute/'),
  );
  check('strangers can not send mail', (await ask(eve, 'sendMail', robinId, 'hi')).error === 'not_friends');
  const samMail = (await ask(sam, 'load')).result.mail[0];
  await ask(eve, 'deleteMail', samMail.id);
  check('nor delete it', (await ask(sam, 'load')).result.mail.length === 1);

  // ---- offline ----
  await openTab(robin.page, 'friends');
  await sam.page.goto('about:blank');
  check(
    'a friend who closes the game goes offline',
    await shows(robin, '#t-friends .person:not(.on)', '/Sam[^]*Offline/'),
  );
  await ask(robin, 'sendMail', samId, 'Call me when you are back');
  await sam.page.goto(cloud.url);
  check('mail waits for somebody who was away', await count(sam, '#mailbox', 1));
  check('and they are online again', await shows(robin, '#t-friends', '/Sam\\s*Online/'));

  // ---- a group ----
  await press(robin, 'New group chat');
  await press(robin, 'Make group');
  check('a group needs a friend', await shows(robin, '#t-friends .social', '/Tick at least one/'));
  await robin.page.fill('[name="group"]', 'Castle crew');
  await robin.page.click('.picks label:has-text("Sam")');
  await robin.page.click('.picks label:has-text("Kim")');
  await picture(robin, 'friends');
  await press(robin, 'Make group');
  check('the group opens', await shows(robin, '#t-friends .social h3', '/Castle crew/'));
  const write = async (game, text) => {
    await game.page.fill('[name="line"]', text);
    await game.page.press('[name="line"]', 'Enter');
  };
  await write(robin, 'Who wants to build?');
  check('friends see a number', await count(sam, '#b-friends', 1));
  await openTab(sam.page, 'friends');
  await sam.page.click('.chat[type="button"]');
  check('and can read it', await shows(sam, '.talk', '/Robin[^]*Who wants to build\\?/'));
  await write(sam, 'Me!');
  check('an answer comes in by itself', await shows(robin, '.talk', '/Me!/'));
  const [{ id: group }] = (await ask(robin, 'load')).result.groups;
  check('a stranger can not read it', (await ask(eve, 'lines', group)).error === 'no_group');
  check('nor write in it', (await ask(eve, 'write', group, 'boo')).error === 'no_group');
  check(
    'only who made it puts players in',
    (await ask(sam, 'addToGroup', group, [robinId])).error === 'permission_denied',
  );
  check('and only their friends', (await ask(robin, 'addToGroup', group, [eveId])).error === 'not_friends');

  // ---- while playing ----
  await openTab(kim.page, 'play');
  await kim.page.click('#quick');
  await until(kim, 'G.on', 60000);
  await kim.page.click('#modal button:has-text("Giant camp")', { timeout: 6000 }).catch(() => {});
  await write(robin, 'Kim, are you coming?');
  check(
    'the group shows up in the game',
    await shows(kim, '#log', '/Robin in Castle crew: Kim, are you coming\\?/'),
  );
  await ask(robin, 'sendMail', kimId, 'Bring wood');
  check('and so does mail', await shows(kim, '#log', '/Mail from Robin: Bring wood/'));
  check('the mailbox in the game counts both', await count(kim, '#b-mail', 4));
  await picture(kim, 'playing');
  // The mouse is caught by the game, so the way there is the menu. Without that the mailbox itself works too.
  await kim.page.keyboard.press('m');
  await press(kim, 'Friends and mail', '#modal');
  check('the menu opens the mail', await shows(kim, '#modal', '/Bring wood/'));
  await press(kim, 'Friends and groups', '#modal');
  await kim.page.click('#modal .chat[type="button"]');
  await write(kim, 'w a s d, on my way');
  check('somebody who plays can answer', await shows(robin, '.talk', '/on my way/'));
  await picture(kim, 'playing-group');
  await kim.page.keyboard.press('Escape');
  await write(robin, 'Great');
  check('after closing it, news shows up again', await shows(kim, '#log', '/Castle crew: Great/'));
  check('and is counted', await count(kim, '#b-mail', 1));
  await picture(robin, 'group');

  // ---- the server starts again ----
  await cloud.stop();
  await cloud.start();
  await until(robin, `document.querySelector('.talk')`);
  await robin.page.waitForTimeout(4000);
  await write(robin, 'Still here?');
  check('a restart of the server loses nothing', await shows(sam, '.talk', '/Me![^]*Still here\\?/'));

  // ---- a Join button ----
  const play = async (game) => {
    await openTab(game.page, 'play');
    await game.page.click('#quick');
    await until(game, 'G.on', 60000);
    await game.page.click('#modal button:has-text("Giant camp")', { timeout: 6000 }).catch(() => {});
  };
  const openMail = async (game) => {
    await game.page.keyboard.press('m');
    await press(game, 'Friends and mail', '#modal');
  };
  await play(robin);
  await openMail(robin);
  for (const name of ['Sam', 'Kim']) {
    const friend = name === 'Sam' ? samId : kimId;
    await robin.page.selectOption('#modal [name="to"]', friend);
    await press(robin, 'Come to my world!', '#modal');
    await press(robin, 'Send mail', '#modal');
    check(`mail with a Join button goes to ${name}`, await shows(robin, '#modal .note', `/Sent to ${name}/`));
  }
  const world = await value(robin, 'String(G.world.id)');
  await openTab(sam.page, 'mail');
  await sam.page.click('.mail button.go');
  check('it takes a friend from the start page there', await until(sam, 'G.on && NET.client', 60000));
  await openMail(kim);
  await picture(kim, 'join-button');
  await kim.page.click('#modal .mail button.go');
  check('and a friend who is playing something else', await until(kim, 'G.on && NET.client', 60000));
  check('all in the same world', await until(robin, 'NET.others.size === 2'));
  check('where they can build', await until(kim, `G.role === 'member'`));
  check(
    'nobody can offer the world of somebody else',
    (await ask(kim, 'sendMail', robinId, 'hi', world)).error === 'no_world',
  );
  for (const game of [sam, kim, robin]) {
    await value(game, '(window.__nlc.quitToMenu(), 1)');
  }

  // ---- blocking and leaving ----
  await openTab(sam.page, 'friends');
  await sam.page.click('[aria-label="More for Robin"]');
  await press(sam, 'Block', '#t-friends');
  await press(sam, 'Really block?', '#t-friends');
  check('a blocked player is no friend', await shows(sam, '#t-friends', '/Blocked[^]*Robin/'));
  check('and out of their groups', (await ask(sam, 'load')).result.groups.length === 0);
  check('they can not send mail', (await ask(robin, 'sendMail', samId, 'why')).error === 'not_friends');
  check('asking again looks sent', (await ask(robin, 'add', 'Sam')).result?.isFriend === false);
  check('but does not arrive', (await ask(sam, 'load')).result.asks.length === 0);
  check('the others stay in the group', (await ask(kim, 'load')).result.groups[0].m.length === 2);
  await ask(robin, 'leaveGroup', group);
  check('when the owner leaves, the group goes on', (await ask(kim, 'load')).result.groups[0].o === kimId);
  await ask(kim, 'leaveGroup', group);
  check('until the last one leaves', (await ask(kim, 'load')).result.groups.length === 0);

  // ---- limits ----
  let last = {};
  for (let i = 0; i < 45 && !last.error; i++) {
    last = await ask(robin, 'sendMail', kimId, 'again ' + i);
  }
  check('a flood of mail is stopped', last.error === 'too_many', last);

  const errors = games.flatMap((game) => game.errors);
  check('no errors in any page', !errors.length, errors.slice(0, 5));
} catch (error) {
  check('the test ran to its end', false, String(error.stack).slice(0, 900));
  for (const [index, game] of games.entries()) {
    console.log(await game.page.innerText('#menu').catch(() => ''), game.errors.slice(0, 3));
    await picture(game, 'broken-' + index).catch(() => {});
  }
} finally {
  await Promise.all(games.map((game) => game.close()));
  await cloud.stop();
  if (process.env.KEEP) {
    console.log('pictures in ' + cloud.data);
  } else {
    fs.rmSync(cloud.data, { recursive: true, force: true });
  }
}
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
