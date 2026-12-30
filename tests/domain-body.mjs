/*
 * Turning into your own domain with Q, and the cairn that heals.
 *
 * What: Q in each kind of domain and out of it again, what ends it, that Q still hits elsewhere, and how the cairn of a
 *   Gloom Domain heals its maker until enough of its stones are broken.
 * How: see tests/snow-arena.mjs. Run with `node tests/domain-body.mjs`. Prints one line per check and exits with
 *   code 1 if any failed. SHOTS=folder also takes pictures there.
 * Careful: checks build on each other.
 */
import { arena, check, finish, key, page, run, said, say, state, tick } from './snow-arena.mjs';

const shot = async (name) => {
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  }
};
const materials = `(() => { const all = new Set(); S.me?.traverse((part) => part.isMesh && all.add(part.material));
  return [...all].filter((one) => one.map).length; })()`;

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await tick();
await say('survival mode');
await say('make me headmaster');
await say('no mobs at night');

await arena(0);
await run('W.vox[at(200, 62, 203)] = 1;');
await tick(1);
await key('KeyQ');
await tick(1);
check('outside a domain Q does not turn you', await state("P.domainBody === '' && !S.third"));
await page.keyboard.down('KeyQ');
await tick(40);
await page.keyboard.up('KeyQ');
check('there it still breaks blocks', await state('W.vox[at(200, 62, 203)] === 0'));

for (const [power, move, kind, words] of [
  ['snowcrown', 'KeyC', 'frost', /snow and ice/],
  ['plant', 'KeyH', 'garden', /leaves and petals/],
  ['gloomroot', 'KeyH', 'gloom', /dark and glowing Gloomroot/],
]) {
  await say('take away my powers');
  await say(`give me ${power} powers level 10`);
  await arena(-0.1);
  await key(move);
  await tick(5);
  check(`${kind}: opening it tells about Q`, words.test(await said(3)), await said(3));
  await key('KeyQ');
  await tick(60);
  check(`${kind}: Q turns you into it`, (await state('P.domainBody')) === kind, await said());
  check(`${kind}: it says into what`, words.test(await said(2)), await said(2));
  check(
    `${kind}: you see yourself, made of it`,
    await state(`S.third && ${materials} >= 4`),
    await state(materials),
  );
  await shot(kind);
  const from = await state('P.p.toArray()');
  await page.keyboard.down('KeyD');
  await tick(10);
  await page.keyboard.up('KeyD');
  check(`${kind}: you can walk`, (await state('P.p.toArray()')).join() !== from.join());
  await key('KeyV');
  await tick(2);
  await shot(kind + '-hand');
  await key('KeyV');
  await key('KeyQ');
  await tick(2);
  check(
    `${kind}: Q again turns you back`,
    await state(`P.domainBody === '' && !S.third && ${materials} === 0`),
  );
  await key('KeyQ');
  await tick(2);
  await run('P.fx = {};');
  await key(move);
  await tick(5);
  check(
    `${kind}: closing the domain turns you back`,
    await state("!W.realms.length && P.domainBody === ''"),
    await said(2),
  );
}

await arena(-0.1);
await key('KeyH');
await tick(5);
await key('KeyQ');
await tick(1);
await run('P.p.set(1500, 70, 1500);');
await tick(2);
check('leaving the domain turns you back', await state("P.domainBody === '' && !S.third"), await said());
await key('KeyH');
await tick(5);

// ---- the cairn ----
await arena(-0.1);
await key('KeyH');
await tick(60);
const REALM = 'W.realms[0]';
/** Health gained in two seconds with nobody caught, who would feed you too. The game counts those twice a real second. */
const heal = async () => {
  await run('E.mobs = [];');
  await page.waitForTimeout(600);
  await tick(1);
  await run('P.hp = 5; P.fx.drained = 5;');
  for (let i = 0; i < 40; i++) {
    await run('E.mobs = [];');
    await tick(1);
  }
  return (await state('P.hp')) - 5;
};
check('the cairn stands and heals', await state(`${REALM}.heals && ${REALM}.cairn.length > 100`));
const alive = await heal();
check('about 1 health every two seconds', alive > 0.8 && alive < 1.3, alive);
check('the panel says so', /cairn heals you/i.test(await page.textContent('#pow .left')));
const glowing = `${REALM}.cairn.filter((i) => BLOCKS[W.vox[i]]?.n === 'Glowing Gloomroot').length`;
check('its glow shows on the outside', (await state(glowing)) > 20, await state(glowing));
await run('P.p.set(200.5, 61, 199.5); P.yaw = 0; P.pitch = 0.05;');
await tick(2);
await shot('cairn');
const breakStones = (count) =>
  run(`${REALM}.cairn.filter((i) => W.vox[i] && !/Gloomroot/.test(BLOCKS[W.vox[i]].n)).slice(0, ${count})
    .forEach((i) => { W.vox[i] = 0; });`);
await breakStones(9);
await tick(10);
check('nine broken stones are not enough', await state(`${REALM}.heals`));
await breakStones(1);
await tick(10);
check('ten are', await state(`!${REALM}.heals`), await said());
check('its maker hears it', /cairn is broken/i.test(await said()), await said());
check('its light goes out', (await state(glowing)) === 0, await state(glowing));
await shot('cairn-dead');
const dead = await heal();
check('and it heals no more', dead < 0.1, dead);
await key('KeyH');
await tick(10);
check(
  'nothing of it stays behind',
  await state(
    `!names()['Gloomroot'] || !W.edits.size || ![...W.edits.values()].some((b) => /Gloomroot/.test(BLOCKS[b]?.n))`,
  ),
);
await key('KeyH');
await tick(60);
check('the next domain has a new cairn', await state(`${REALM}.heals`));
await finish();
