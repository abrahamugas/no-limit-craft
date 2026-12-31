/*
 * Singularity between players: a host and two friends.
 *
 * What: potions, teleporting, Future Sight and Demons when friends use them on each other and on the host, and that
 *   nobody can use them without the power by sending the messages.
 * How: like tests/storm-friends.mjs, three pages in real time on a stone floor. Run with
 *   `node tests/singularity-friends.mjs`.
 * Careful: checks build on each other.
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
    width: 240,
    height: 160,
    beforeLoad: (page) => installFakeRoom(page, peerId, bus),
  });
const [host, sam, alex] = await Promise.all(['host-1', 'sam-2', 'alex-3'].map(open));
const NAMES = 'const { G, P, W, E, S, NET } = window.__nlc;';
const run = (game, code) => game.page.evaluate(`(() => { ${NAMES} ${code} })()`);
const value = (game, expression) => run(game, `return ${expression};`);
const until = (game, expression, timeout = 30000) =>
  game.page
    .waitForFunction(`(() => { ${NAMES} return ${expression}; })()`, null, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
const say = (game, text) => game.page.evaluate((t) => window.__nlc.runCommand(t), text);
const said = (game, pattern) => until(game, `window.__said.some((line) => ${pattern}.test(line))`);
const send = (game, message) => run(game, `NET.queue.push(${JSON.stringify(message)});`);
const pause = (ms) => host.page.waitForTimeout(ms);
const everybody = (code) => Promise.all([host, sam, alex].map((game) => run(game, code)));
const stand = async (game, x, z, yaw = 0) => {
  await run(
    game,
    `P.p.set(${x}, 61, ${z}); P.v.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = 0; P.hp = 20; P.fly = false; P.fx = {}; P.cool = 0; P.effects = {};`,
  );
  const me = await value(game, 'NET.me');
  for (const other of [host, sam, alex].filter((one) => one !== game)) {
    await until(
      other,
      `Math.hypot(NET.others.get('${me}').p.x - ${x}, NET.others.get('${me}').p.z - ${z}) < 0.4`,
    );
  }
};
const clean = () => everybody('window.__said.length = 0;');
/** Fill in a box: { field id: text }, then press the button. */
const fill = async (game, key, fields, button) => {
  await run(
    game,
    'P.fx["move0:singularity"] = P.fx["move1:singularity"] = P.fx["move2:singularity"] = P.fx["move3:singularity"] = 0',
  );
  // The host also refuses moves that follow each other too soon, in real time.
  await run(host, 'NET.others.forEach((other) => (other.asked = {}));');
  await game.page.keyboard.press(key);
  for (const [id, text] of Object.entries(fields)) {
    await game.page.fill('#' + id, text);
  }
  await game.page.click(`#modal button:has-text("${button}")`);
};

async function join(game, name) {
  await game.page.click('[data-tab="join"]');
  await game.page.fill('#nick', name);
  await game.page.dispatchEvent('#nick', 'change');
  await game.page.locator('#hosts button').click({ timeout: 40000 });
  await until(game, 'G.on', 60000);
  await game.page.click('#modal button:has-text("Giant camp")').catch(() => {});
  await until(host, `[...NET.others.values()].some((o) => o.name === '${name}' && o.uid)`);
}
await host.page.click('#quick');
await until(host, 'G.on', 60000);
await host.page.click('#modal button:has-text("PowerSchool")');
await say(host, 'remove all mobs');
await say(host, 'survival mode');
await host.page.evaluate(async () => (await import('/js/net/connection.js')).hostWorld());
await join(sam, 'Sam');
await join(alex, 'Alex');
await everybody(`G.mode = 'survival'; G.set.nightMobs = false; G.time = 0.2;
  for (let x = 160; x < 260; x++) for (let z = 160; z < 260; z++) for (let y = 60; y < 79; y++)
    W.vox[x + z * 384 + y * 147456] = y === 60 ? 3 : 0;`);
await stand(host, 230.5, 240.5);
await stand(alex, 200.5, 212.5, Math.PI);
await stand(sam, 200.5, 200.5);
const alexId = await value(alex, 'NET.me');
const samId = await value(sam, 'NET.me');
const uidOf = (game) => value(game, 'window.__nlc.store.player');
const [samUid, alexUid] = [await uidOf(sam), await uidOf(alex)];

// ---- without the power ----
await clean();
await send(sam, { k: 'brew', t: alexId, l: ['poison'], n: 'poison' });
await send(sam, { k: 'send', t: alexId, p: [180, 61, 180], n: 'x' });
await send(sam, { k: 'demon', t: samUid, v: 1 });
await send(sam, { k: 'foresaw', t: alexId });
// Only the host may answer.
await send(sam, { k: 'potion', to: alexId, l: ['poison'], n: 'poison', b: 'Host' });
await send(sam, { k: 'demons', l: [[samUid, 'Sam']] });
await pause(1200);
check(
  'without the power its messages do nothing',
  (await value(
    alex,
    'P.hp === 20 && P.p.x > 195 && !P.effects.poison && !(P.fx.freeze > 0) && !NET.demons.length',
  )) && !(await value(host, 'G.world.demons?.length')),
);

await say(host, 'give sam singularity');
check(
  'the headmaster gives it by command',
  await until(sam, `P.powers.some((p) => p.key === 'singularity')`),
);
await until(host, `NET.others.get('${samId}').singular === 1`);
await say(host, 'give alex singularity');
check('only one friend can have it', await said(host, '/can.t have Singularity, because Sam has it/'));

// ---- potions ----
await clean();
// Alex is 12 blocks away. The host refuses a message that comes from too far.
await send(sam, { k: 'brew', t: alexId, l: ['poison'], n: 'poison' });
check('nobody can give a potion from afar', await said(sam, '/too far away/'));
await pause(1600);
await send(sam, {
  k: 'brew',
  t: samId,
  l: ['speed', 'jump', 'strength', 'regen', 'flight', 'shadowed'],
  n: 'super',
});
check(
  'the host cuts down a potion that does everything',
  (await until(sam, 'P.effects.speed > 0')) &&
    (await value(sam, 'Object.keys(P.effects).join()')) === 'speed,jump',
  await value(sam, 'P.effects'),
);
await run(sam, 'P.effects = {}');
await stand(alex, 200.5, 235.5, Math.PI);
await fill(sam, 'KeyZ', { potion: 'poison', 'potion-who': 'alex' }, 'Brew it');
check(
  'further than 30 blocks it isn\u2019t even brewed',
  /too far away/.test(await sam.page.textContent('#modal')) && (await value(sam, '!P.vial')),
);
await sam.page.click('#modal button:has-text("Back to game")');
await stand(alex, 200.5, 212.5, Math.PI);
await fill(sam, 'KeyZ', { potion: 'poison and slowness', 'potion-who': 'alex' }, 'Brew it');
await pause(800);
check(
  'for a friend it waits in your hand',
  (await value(sam, 'P.fx.vial > 20 && P.vial.name === "Alex"')) &&
    (await value(alex, '!Object.keys(P.effects).length')) &&
    /touch or punch Alex/.test(await sam.page.textContent('#pow')),
);
// Walk up to them.
await run(sam, 'P.p.set(200.5, 61, 206);');
await until(host, `NET.others.get('${samId}').p.z > 205`);
await run(sam, 'P.p.set(200.5, 61, 211.4);');
check('touching them gives it to them', await until(alex, 'P.effects.poison > 50 && P.effects.slow > 50'));
check('and hears from whom', await said(alex, '/Sam gave you a potion of poison/'));
check('whoever brewed it hears that it worked', await said(sam, '/Alex got the potion/'));
check('others see the effect', await until(host, `NET.others.get('${alexId}').effects.includes('poison')`));
check('it takes health', await until(alex, 'P.hp < 19'));
await pause(1600);
await stand(sam, 230.5, 237.6);
await fill(
  sam,
  'KeyZ',
  { potion: 'jump', 'potion-who': await value(host, `document.querySelector('#nick').value || 'Player'`) },
  'Brew it',
);
await pause(500);
check('close is not a touch', await value(host, '!P.effects.jump'));
await run(sam, 'P.cool = 0; P.sel = 0; P.bar[0] = null;');
await sam.page.keyboard.press('KeyQ');
check('a punch works too, and the headmaster can’t refuse', await until(host, 'P.effects.jump > 50'));
check('the hand is empty then', await value(sam, '!P.vial'));
await stand(sam, 200.5, 200.5);
await run(host, `G.role = 'headmaster'; P.effects = {};`);

// ---- marks ----
await stand(alex, 220.5, 220.5);
await clean();
await fill(sam, 'KeyX', { 'mark-name': 'Den' }, 'Mark it');
await stand(sam, 210.5, 230.5);
await fill(sam, 'KeyX', { 'mark-who': 'Alex', 'mark-where': 'den' }, 'Send');
check('a friend is asked first', await until(alex, `!document.querySelector('#contract').hidden`));
check(
  'the contract says who and where',
  /Sam wants to send you to .Den./.test(await alex.page.textContent('#contract')),
);
// Nobody else can sign it.
await send(sam, { k: 'signed', i: 1, v: 1 });
await pause(800);
check('until then nothing happens', (await value(alex, 'P.p.x')) > 219);
await alex.page.keyboard.press('KeyK');
check(
  'X sends a friend to your spot, wherever they are',
  await until(alex, 'Math.hypot(P.p.x - 200.5, P.p.z - 200.5) < 1'),
  await value(alex, 'P.p'),
);
check('and tells them', await said(alex, '/Sam sent you to .Den./'));
await run(alex, `G.mode = 'spectator'`);
await until(host, `NET.others.get('${alexId}').mode === 'spectator'`);
await stand(alex, 240.5, 220.5);
await fill(sam, 'KeyX', { 'mark-who': 'Alex', 'mark-where': 'den' }, 'Send');
check('ghosts are left alone', (await said(sam, '/is a ghost now/')) && (await value(alex, 'P.p.x')) > 239);
await run(alex, `G.mode = 'survival'`);

// ---- contracts ----
await until(host, `NET.others.get('${alexId}').mode === 'survival'`);
const sendAlex = async () => {
  await stand(alex, 240.5, 220.5);
  await clean();
  await fill(sam, 'KeyX', { 'mark-who': 'Alex', 'mark-where': 'den' }, 'Send');
};
const cardShown = `!document.querySelector('#contract').hidden`;
const inDen = 'Math.hypot(P.p.x - 200.5, P.p.z - 200.5) < 1';
const refused = () => said(sam, '/Alex didn.t sign your contract/');
await sendAlex();
await until(alex, cardShown);
// The card is below the edge of these tiny windows, so this isn't a real click.
await run(alex, `document.querySelector('#contract button:nth-child(2)').click();`);
check('they can refuse', (await refused()) && !(await value(alex, inDen)));
check('and the card is gone', !(await value(alex, cardShown)));
await alex.page.keyboard.press('KeyM');
await alex.page.click('#contract-rule button:text-is("Always on")');
await alex.page.click('#modal button:has-text("Back to game")');
for (const time of ['first', 'second']) {
  await sendAlex();
  check(`always on signs by itself, the ${time} time`, await until(alex, inDen));
}
await say(alex, 'contracts always off');
for (const time of ['first', 'second']) {
  await sendAlex();
  check(`always off refuses by itself, the ${time} time`, (await refused()) && !(await value(alex, inDen)));
}
await say(alex, 'contracts on');
await sendAlex();
check('on signs the next one', await until(alex, inDen));
await sendAlex();
check('and then you are asked again', await until(alex, cardShown));
await say(alex, 'contracts off');
check('off also answers the one that waits', (await refused()) && !(await value(alex, cardShown)));
check('and only that one', await value(alex, `G.set.contracts === 'ask'`));
await say(host, 'make alex visitor');
await until(alex, `G.role === 'visitor'`);
await sendAlex();
await until(alex, cardShown);
await alex.page.keyboard.press('KeyK');
check('a visitor can sign too', await until(alex, inDen));
await say(host, 'make alex member');
await until(alex, `G.role === 'member'`);
await sendAlex();
await until(alex, cardShown);
await run(host, 'const now = performance.now.bind(performance); performance.now = () => now() + 40000;');
check('without an answer it runs out', await said(sam, '/Alex didn.t answer your contract/'));
await alex.page.keyboard.press('KeyK');
await pause(600);
check('and can\u2019t be signed any more', !(await value(alex, inDen)));

// The headmaster and whoever has Singularity always have a contract.
const hostName = await value(host, `document.querySelector('#nick').value || 'Player'`);
await run(host, `G.set.contracts = 'never';`);
await fill(sam, 'KeyX', { 'mark-who': hostName, 'mark-where': 'den' }, 'Send');
check('the headmaster is never asked, whatever their setting', await until(host, inDen));
await say(host, 'give me singularity');
await run(sam, `G.set.contracts = 'never';`);
await run(
  host,
  `P.marks = [{ n: 'Hall', p: [230.5, 61, 230.5], d: W.dimension }]; P.active = P.powers.findIndex((p) => p.key === 'singularity');`,
);
await fill(host, 'KeyX', { 'mark-who': 'Sam', 'mark-where': 'hall' }, 'Send');
check(
  'nor is whoever has Singularity, by the headmaster',
  await until(sam, 'Math.hypot(P.p.x - 230.5, P.p.z - 230.5) < 1'),
);
await fill(host, 'KeyX', { 'mark-who': 'Alex', 'mark-where': 'hall' }, 'Send');
check('the headmaster asks everybody else', await until(alex, cardShown));
await alex.page.keyboard.press('Digit0');
await run(host, `G.role = 'operator'; G.set.contracts = 'ask';`);
await stand(host, 240.5, 240.5);
await fill(sam, 'KeyX', { 'mark-who': hostName, 'mark-where': 'den' }, 'Send');
check('a creator who isn\u2019t headmaster is asked', await until(host, cardShown));
await host.page.keyboard.press('KeyK');
check('and can sign', await until(host, inDen));
await run(host, `G.role = 'headmaster';`);
await say(host, 'take away my powers');
await stand(host, 230.5, 240.5);

// ---- Demon ----
await clean();
await run(sam, 'P.fx["move3:singularity"] = 0');
await sam.page.keyboard.press('KeyH');
await send(sam, { k: 'demon', t: samUid, v: 1 });
await pause(600);
check('no Demon before level 10', !(await value(host, 'G.world.demons?.length')));
await say(host, "set sam's singularity power to level 10");
await until(host, `NET.others.get('${samId}').singular === 10`);
await stand(alex, 200.5, 204, Math.PI);
await stand(sam, 200.5, 201);
await run(alex, 'P.hp = 5');
await fill(sam, 'KeyH', { 'demon-who': 'alex' }, 'Make a Demon');
check('H makes a friend a Demon', await until(alex, `NET.demons.some(([id]) => id === ${alexUid})`));
check('with full health', await until(alex, 'P.hp === 20'));
check('everybody sees the horns', await until(host, `!!NET.others.get('${alexId}').g.userData.demon`));
await fill(sam, 'KeyH', { 'demon-who': 'me' }, 'Make a Demon');
check('there can be more than one', await until(host, 'G.world.demons.length === 2'));
await until(sam, 'NET.demons.length === 2');
await say(sam, 'stop being a demon');
check('a Demon can stop', await until(host, 'G.world.demons.length === 1'));

// a hit of the Demon
await clean();
await stand(sam, 200.5, 201);
await stand(alex, 200.5, 203.4, Math.PI);
await run(alex, 'P.cool = 0; P.sel = 0; P.bar[0] = null;');
await alex.page.keyboard.press('KeyQ');
check(
  'its hit gives every bad effect',
  await until(
    sam,
    `['slow', 'weak', 'poison', 'burn', 'dizzy', 'blind', 'heavy', 'fragile'].every((k) => P.effects[k] > 15) && P.fx.freeze > 0`,
  ),
  await value(sam, 'P.effects'),
);
check('and says who did it', await said(sam, '/Alex is a Demon/'));
await run(sam, 'P.hp = 1');
check('which can knock out', await said(sam, '/bonked by Alex, the Demon/'));
check('and that ends the curse', await until(sam, '!Object.keys(P.effects).length'));
await run(alex, 'P.hp = 0.1; P.effects = { harm: 0, poison: 5, burn: 5 }; P.fx.safe = 0;');
await run(sam, 'P.p.set(200.5, 61, 201);');
await until(host, `NET.others.get('${samId}').p.z < 202 && NET.others.get('${samId}').p.x < 202`);
await run(host, 'NET.others.forEach((other) => (other.asked = {}));');
await send(sam, { k: 'brew', t: alexId, l: ['harm'], n: 'harm' });
check('knocking out the Demon ends it for everybody', await until(host, '!G.world.demons.length'));
check('also in its own game', await until(alex, '!NET.demons.length'));

// ---- Future Sight ----
await say(host, 'give alex thornbloom powers');
await until(alex, `P.powers.some((p) => p.key === 'plant')`);
await stand(sam, 200.5, 200.5);
await stand(alex, 200.5, 203.5, Math.PI);
await clean();
await run(sam, 'P.fx["move2:singularity"] = 0; P.sel = 0; P.bar[0] = null;');
await sam.page.keyboard.press('KeyC');
await until(sam, 'P.fx.foresight > 55');
await until(alex, `P.powers.length > 0`);
await run(alex, 'P.fx["move0:plant"] = 0; P.active = 0;');
// The hold lasts three seconds, too short to follow from out here on a slow computer. So both games watch for it.
await alex.page.evaluate(() => {
  setInterval(() => (window.__held ||= window.__nlc.P.fx.freeze > 0), 30);
});
await sam.page.evaluate(() => {
  const { P } = window.__nlc;
  const waiting = setInterval(() => {
    if (P.p.z > 204) {
      clearInterval(waiting);
      // Several clicks, as a player would: on a slow computer the first can come before the other side is ready.
      let clicks = 0;
      const clicking = setInterval(() => {
        P.cool = 0;
        document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q', bubbles: true }));
        document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ', key: 'q', bubbles: true }));
        if (++clicks === 5) {
          clearInterval(clicking);
        }
      }, 500);
    }
  }, 30);
});
await alex.page.keyboard.press('KeyZ');
check(
  'a friend’s move misses, and you are behind them',
  await until(sam, 'P.p.z > 204'),
  await value(sam, '[P.p.x, P.p.z]'),
);
check('and nothing happened to you', await value(sam, '!(P.fx.core > 0) && P.hp === 20'));
check(
  'looking at them',
  await value(
    sam,
    `(() => { const o = NET.others.get('${alexId}');
  return Math.cos(P.yaw - Math.atan2(o.p.x - P.p.x, o.p.z - P.p.z)) > 0.9; })()`,
  ),
);
check('they can’t move for a moment', await until(alex, 'window.__held'));
check('and your clicks hurt them', await until(alex, 'P.hp < 20'), await value(alex, 'P.hp'));

// ---- the headmaster ends one ----
await run(sam, 'P.fx["move3:singularity"] = 0');
await fill(sam, 'KeyH', { 'demon-who': 'alex' }, 'Make a Demon');
await until(host, 'G.world.demons.length === 1');
await say(host, "end alex's demon");
check('the headmaster can end somebody’s Demon', await until(alex, '!NET.demons.length'));

// ---- in a domain ----
await say(host, 'give me gloomroot powers level 10');
await run(sam, `G.set.contracts = 'always';`);
await run(alex, `G.set.contracts = 'always'; P.hp = 20;`);
await stand(alex, 205.5, 205.5);
await stand(sam, 200.5, 200.5);
await fill(sam, 'KeyX', { 'mark-name': 'Den' }, 'Mark it');
await stand(host, 230.5, 240.5);
const hostUid = await uidOf(host);
const toggle = () =>
  host.page.evaluate(async (uid) => {
    const { toggleRealm } = await import('/js/world/frost-realm.js');
    toggleRealm({ uid, p: window.__nlc.P.p }, 'gloom');
  }, hostUid);
// On a slow computer this part takes longer than the 10 seconds after which the moss turns somebody into a servant,
// who can't open any box. It is about teleporting only, so the moss makes no progress meanwhile.
for (const game of [sam, alex]) {
  await run(game, 'window.__noMoss = setInterval(() => { P.rot = 0; P.hp = 20; }, 50);');
}
await toggle();
await until(sam, 'P.caught > 0');
await until(alex, 'P.caught > 0');
await clean();
await run(sam, `for (const name in P.fx) if (name.startsWith('move')) P.fx[name] = 0;`);
await sam.page.keyboard.press('KeyX');
check(
  'in a domain a friend\u2019s moves work',
  await until(sam, '!!document.querySelector("#mark-where, #mark-name")'),
);
await sam.page.keyboard.press('Escape');
await run(host, 'NET.others.forEach((other) => (other.asked = {}));');
await send(sam, { k: 'demon', t: alexUid, v: 1 });
await send(sam, { k: 'brew', t: samId, l: ['speed'], n: 'speed' });
await send(sam, { k: 'send', t: alexId, p: [200.5, 61, 200.5], n: 'Den' });
check('the host stops a teleport from a changed game', await said(sam, '/can.t teleport into, out of/'));
await pause(800);
check('nobody was moved', await value(alex, 'Math.hypot(P.p.x - 200.5, P.p.z - 200.5) > 3'));
check(
  'but their other abilities work',
  (await until(host, 'G.world.demons.length === 1')) && (await until(sam, 'P.effects.speed > 0')),
);
await say(host, "end alex's demon");
await until(alex, '!NET.demons.length');
await run(host, `P.marks = [{ n: 'Hall', p: [230.5, 61, 230.5], d: W.dimension }];`);
await say(host, 'give me singularity');
await clean();
await run(host, `P.active = P.powers.findIndex((p) => p.key === 'singularity');`);
await fill(host, 'KeyX', { 'mark-who': 'Alex', 'mark-where': 'hall' }, 'Send');
check('its maker can\u2019t teleport anybody either', await said(host, '/can.t teleport into, out of/'));
await toggle();
await until(sam, 'P.caught === 0 && !W.realms.length');
await until(alex, 'P.caught === 0 && !W.realms.length');
for (const game of [sam, alex]) {
  await run(game, 'clearInterval(window.__noMoss);');
}
await run(alex, 'P.hp = 20;');
await clean();
await fill(sam, 'KeyX', { 'mark-who': 'Alex', 'mark-where': 'den' }, 'Send');
check('when it is closed everything works again', await until(alex, inDen));
await say(host, 'take away my powers');
await stand(alex, 205.5, 205.5);

// ---- and the clock ends one ----
await pause(400);
await run(sam, 'P.fx["move3:singularity"] = 0');
await fill(sam, 'KeyH', { 'demon-who': 'alex' }, 'Make a Demon');
check(
  'a Demon sees the time',
  await until(alex, "/Demon (10:00|9:\\d\\d)/.test(document.querySelector('#effects').textContent)"),
);
await run(host, 'G.world.demons[0][2] = 1');
check('and it ends in their game when it is over', await until(alex, '!NET.demons.length'));

for (const [name, game] of Object.entries({ host, sam, alex })) {
  check(`no errors in the page of ${name}`, !game.errors.length, game.errors);
}
await Promise.all([host, sam, alex].map((game) => game.close()));
const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
