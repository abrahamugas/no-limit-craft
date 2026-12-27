/*
 * Gloom Domain test: Gloomroot's huge move, who it holds, its golems, and how it ends.
 *
 * What: checks the domain the way a player meets it, and what it does to a player who is caught in one.
 * How: see tests/snow-arena.mjs. For the second part a made-up friend owns the domain. Run with
 *   `node tests/gloom-domain.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, spawn, state, tick } from './snow-arena.mjs';

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await say('give me gloomroot powers level 9');
await arena(-0.15);
await key('KeyH');
await tick();
check('H opens nothing below level 10', await state('W.realms.length === 0'), await said());
await say('give me gloomroot powers level 10');
await arena(-0.15);
const before = await state('hash()');
await spawn('zombie', 212.5, 200);
await spawn('cow', 200.5, 214);
await run('P.hp = 8;');
await key('KeyH');
await tick(80);
const realm = await state(
  'W.realms[0] && { kind: W.realms[0].kind, r: W.realms[0].r, left: W.realms[0].left > 1e6 }',
);
check('H opens the Gloom Domain', realm?.kind === 'gloom', await said());
check('it is 624 blocks wide, twice the Frost Realm', realm?.r === 312, realm);
check('it stays open until H is pressed again', realm?.left, realm);
check(
  'roots and stones grow in the middle',
  await state(`names()['Gloomroot'] > 300`),
  await state('names()'),
);
await tick(30);
const golems = 'E.mobs.filter((m) => m.domain)';
// One can need a second try to find a place to rise.
for (let more = 0; more < 6 && !(await state(`${golems}.length`)); more++) {
  await tick(10);
}
check(
  'golems rise around whoever is caught',
  await state(`${golems}.length > 0 && ${golems}.every((g) => g.owner && g.born)`),
);
// After ten seconds they are servants instead, see tests/servants.mjs.
check('the moss drains animals too', await state(`!E.mobs.some((m) => m.k === 'cow' && m.hp === m.t.hp)`));
await tick(160);
check('they and the moss beat an enemy', await state(`!E.mobs.some((m) => m.k === 'zombie')`));
check('the health goes to you', await state('P.hp > 9'), await state('P.hp'));
await run('window.__nlc.saveWorld();');
check(
  'the domain and its golems are not saved',
  await state(
    `!G.world.mobs.some(([k]) => k === 'cairnroot') && !G.world.edits.some(([i]) => i % 384 > 170 && W.realms[0].before.has(i))`,
  ),
);
await spawn('sheep', 205, 190);
await tick(3);
await run(`const s = E.mobs.find((m) => m.k === 'sheep'); s.p.set(900, 70, 900);`);
await tick(4);
check(
  'nobody inside can get out, not even by teleporting',
  await state(
    `(() => { const s = E.mobs.find((m) => m.k === 'sheep'); return !s || s.p.distanceTo(W.realms[0].p) <= 312.5; })()`,
  ),
);
await run('E.mobs = E.mobs.filter((m) => m.domain || m.owner);');
await key('KeyH');
await tick(10);
check('H again closes it', await state('W.realms.length === 0'), await said());
check('everything is back as it was', (await state('hash()')) === before);
check('its golems go with it', await state(`${golems}.length === 0`));
await key('KeyH');
await tick(2);
check('the next one opens right away', await state('W.realms.length === 1'), await said(3));
const quick = [];
for (let press = 0; press < 6; press++) {
  await tick(1);
  await key('KeyH');
  quick.push(await state('W.realms.length'));
}
check('H opens and closes it as fast as you press', quick.join('') === '010101', quick);
await tick(1);
await key('KeyH');
await tick(10);
check('and the world is still as it was', (await state('hash()')) === before);

// ---- somebody else's domain ----
await arena();
const theirs = `W.realms = [{ id: 77, kind: 'gloom', uid: 4242, p: new THREE.Vector3(200.5, 61, 200.5), r: 312, left: 1e9, before: new Map(), queue: [], heart: -1 }];`;
await run(`window.__keep = window.__nlc.NET.others; P.hp = 20; window.__nlc.NET.client = true; ${theirs}`);
await tick(30);
check('you are caught in somebody else\u2019s', await state('P.caught === 77'), await said());
check('it says that there is no way out', /no way out/i.test(await said(3)), await said(3));
const drained = await state('P.hp');
check('and the moss drains you', drained < 19.8, drained);
await run('P.p.set(1500, 70, 1500);');
await tick(2);
check(
  'teleporting away brings you back to its wall',
  await state('P.p.distanceTo(W.realms[0].p) <= 312'),
  await state('P.p.toArray()'),
);
await run('P.p.set(200.5, 61, 210); P.hp = 0.001;');
await tick(6);
check(
  'after a knock-out you are still caught',
  await state('P.caught === 77 && P.hp > 19'),
  await state('[P.caught, P.hp]'),
);
const rested = await state('P.hp');
await tick(60);
check('but the moss leaves you alone for a moment', (await state('P.hp')) >= rested, await state('P.hp'));
await run('W.realms = [];');
await tick(3);
check('you are free when it closes', await state('P.caught === 0'));
await run('window.__nlc.NET.client = false;');
await finish();
