/*
 * Worlds as files, and removing a player on the Claude page.
 *
 * What: saves a world to a file, opens it in another browser and checks what comes along and what must not;
 *   refuses files that are no worlds; then an owner removes a friend and lets them back in.
 * How: pages in real time, the second part over tests/fake-room.mjs. Run with `node tests/world-file.mjs`.
 *   Exits with code 1 if a check failed.
 */
import fs from 'node:fs';
import { openGame, openMore, openTab } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push({ name, passed: !!passed });
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}
const inPage = (expression) =>
  `(() => { const { G, P, W, E, NET, store } = window.__nlc; return ${expression}; })()`;
const value = (game, expression) => game.page.evaluate(inPage(expression));
const until = (game, expression, timeout = 40000) =>
  game.page
    .waitForFunction(inPage(expression), null, { timeout, polling: 80 })
    .then(() => true)
    .catch(() => false);
const shows = (game, selector, pattern) =>
  until(game, `${pattern}.test(document.querySelector('${selector}')?.innerText || '')`);

async function files() {
  const [here, there] = await Promise.all([0, 1].map(() => openGame('src', { realTime: true })));
  await value(here, '(store.player = 111, 1)');
  await value(there, '(store.player = 222, 1)');
  await here.page.click('#quick');
  await until(here, 'G.on');
  await here.page.evaluate(async () => {
    const { G, P, W, E, spawn, saveWorld, quitToMenu, store, persist } = window.__nlc;
    const { setBlocks } = await import('/js/world/edits.js');
    setBlocks([[40 + 40 * 384 + 50 * 384 * 384, 1]]);
    P.inv = { 'b:1': 7 };
    G.world.gloom = [111, 5];
    G.world.claims = { fire: { u: 111, n: 'Me', o: 'fire' }, ice: { u: 5, n: 'Sam', o: 'ice' } };
    G.world.guests = [{ u: 5, n: 'Sam', a: 'u_sam', b: 1 }];
    spawn('sheep', P.p.x + 3, P.p.y, P.p.z);
    saveWorld();
    window.__edits = JSON.stringify(G.world.edits);
    window.__creatures = E.mobs.length;
    quitToMenu();
    Object.assign(store.worlds[0], { online: { o: 'u_me', v: 3 }, access: { pub: 1, links: [] } });
    store.worlds[0].moss = { o: [111, 5], c: [] };
    persist();
  });
  await openMore(here.page);
  const [download] = await Promise.all([
    here.page.waitForEvent('download'),
    here.page.click('#worlds >> text=Save to file'),
  ]);
  const file = await download.path();
  check(
    'the file is named after the world',
    /^My world - No Limit Craft\.json$/.test(download.suggestedFilename()),
  );
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  check(
    'invitations, links and the online copy are not in it',
    ['guests', 'online', 'access', 'blocked'].every((key) => !(key in saved.world)),
    Object.keys(saved.world),
  );

  const choose = async (payload) => {
    await openTab(there.page, 'new');
    const [chooser] = await Promise.all([
      there.page.waitForEvent('filechooser'),
      there.page.click('#openfile'),
    ]);
    await chooser.setFiles(payload);
  };
  const asFile = (text) => ({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  for (const bad of ['hello', '{}', JSON.stringify({ ...saved, world: { ...saved.world, terrain: 'x' } })]) {
    await value(there, `(document.querySelector('#menusay').textContent = '', 1)`);
    await choose(asFile(bad));
    check(`"${bad.slice(0, 12)}" is refused`, await shows(there, '#menusay', '/not a world file/'));
  }
  check('and nothing was added', (await value(there, 'store.worlds.length')) === 0);
  await choose(asFile(fs.readFileSync(file, 'utf8')));
  check('the world is added', await shows(there, '#menusay', '/My world is here now/'));
  await choose(asFile(fs.readFileSync(file, 'utf8')));
  await until(there, 'store.worlds.length === 2');
  check('a second time as another world', await value(there, 'store.worlds[0].id !== store.worlds[1].id'));
  check(
    "the owner's things belong to them here too",
    await value(
      there,
      `JSON.stringify([store.worlds[0].gloom, store.worlds[0].claims.fire.u, store.worlds[0].claims.ice.u, store.worlds[0].moss.o]) === '[[222,5],222,5,[222,5]]'`,
    ),
  );
  await there.page.click('#worlds .w button');
  check('it can be played', await until(there, 'G.on && G.owner'));
  check(
    'with every block, thing and creature',
    (await there.page.evaluate(() => JSON.stringify(window.__nlc.G.world.edits))) ===
      (await here.page.evaluate(() => window.__edits)) &&
      (await value(there, `P.inv['b:1'] === 7`)) &&
      (await value(there, 'E.mobs.length')) >= (await here.page.evaluate(() => window.__creatures)) - 2,
  );
  check('no errors', ![...here.errors, ...there.errors].length, [...here.errors, ...there.errors]);
  await Promise.all([here.close(), there.close()]);
}

async function removing() {
  const bus = createBus();
  const [host, sam, alex] = await Promise.all(
    ['pat-1', 'sam-2', 'alex-3'].map((peer) =>
      openGame('src', {
        ...{ realTime: true, width: 420, height: 420 },
        beforeLoad: (page) => installFakeRoom(page, peer, bus, 'u_' + peer.split('-')[0]),
      }),
    ),
  );
  await value(host, '(store.player = 111, 1)');
  await value(sam, `(store.player = 222, document.querySelector('#nick').value = 'Sam', 1)`);
  await value(alex, `(store.player = 333, document.querySelector('#nick').value = 'Alex', 1)`);
  await host.page.click('#quick');
  await until(host, 'G.on');
  await host.page.click('#modal button:has-text("Giant camp")', { timeout: 8000 }).catch(() => {});
  await host.page.keyboard.press('KeyM');
  await host.page.click('text=Open this world to friends');
  await until(host, 'NET.openToAll');
  for (const friend of [sam, alex]) {
    await friend.page.click('[data-tab="join"]');
    await friend.page.click('#hosts button');
  }
  await until(host, 'NET.others.size === 2', 60000);
  await until(alex, 'NET.others.size === 2', 60000);
  await host.page.keyboard.press('Escape');
  await host.page.keyboard.press('KeyM');
  await host.page.click('#modal [aria-label="Remove Sam"]');
  await host.page.click('#modal [aria-label="Remove Sam"]');
  check('a removed friend is out', await until(sam, '!G.on'));
  check('and told so', await shows(sam, '#joinsay', '/removed you/'));
  check('for the others they are gone', await until(alex, 'NET.others.size === 1 && G.on'));
  await until(sam, `!!document.querySelector('#hosts button')`);
  await sam.page.click('#hosts button');
  await sam.page.waitForTimeout(5000);
  check(
    "they can't come back in",
    !(await value(sam, 'G.on')) && (await value(host, 'NET.others.size === 1')),
  );
  await sam.page.reload();
  await until(sam, '!!window.__nlc');
  await value(sam, '(store.player = 222, 1)');
  await host.page.keyboard.press('Escape');
  await host.page.keyboard.press('KeyM');
  await host.page.click('text=Let back in');
  await until(host, '!G.world.blocked.length');
  await sam.page.click('[data-tab="join"]');
  await until(sam, `!!document.querySelector('#hosts button')`);
  await sam.page.click('#hosts button');
  check('until the owner lets them back in', await until(sam, 'G.on', 60000));
  const errors = [host, sam, alex].flatMap((game) => game.errors);
  check('no errors with friends', !errors.length, errors);
  await Promise.all([host, sam, alex].map((game) => game.close()));
}

await Promise.all([files(), removing()]);
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
