/*
 * Sizes and previews: words like "giant", the size buttons, and punching to build.
 *
 * What: which size words mean what, how much bigger builds get, the box, the picture before anything is built, and
 *   orders in a Frost Realm.
 * How: see tests/snow-arena.mjs. Run with `node tests/build-size.mjs`. Exits with code 1 if a check failed.
 * Careful: the floor of arena() is at y 60 of 80, so `low()` makes one far lower for big things.
 */
import {
  arena,
  build,
  buildIt,
  check,
  choose,
  finish,
  key,
  order,
  page,
  run,
  said,
  say,
  state,
  tick,
} from './snow-arena.mjs';

const sizes = await page.evaluate(async () => {
  const { sizeFrom, stripSize } = await import('/js/commands/build-size.js');
  return {
    from: Object.fromEntries(
      [
        'castle',
        'small house',
        'big tower',
        'giant castle',
        'huge wall',
        'super giant castle',
        'colossal castle',
        'even bigger than giant',
        'super mega giant castle',
        'planet-sized cake',
        'castle as big as a mountain',
        '3 times bigger castle',
        '100x bigger castle',
        'a 5 x 5 wall',
        'giant little house',
      ].map((t) => [t, sizeFrom(t)]),
    ),
    strip: [
      'super mega giant castle',
      'a castle even bigger than giant',
      '10 times bigger cake',
      'bigfoot',
    ].map(stripSize),
  };
});
const { from } = sizes;
check('words without a size have none', !from.castle && !from['a 5 x 5 wall'], from);
check(
  'small < big < giant < colossal < biggest',
  from['small house'] < 1 &&
    from['big tower'] > 1 &&
    from['giant castle'] > from['big tower'] &&
    from['giant castle'] === from['huge wall'] &&
    from['colossal castle'] > from['giant castle'] &&
    from['planet-sized cake'] > from['colossal castle'],
  from,
);
check(
  'stronger words go further',
  from['super giant castle'] === from['colossal castle'] &&
    from['even bigger than giant'] > from['giant castle'] &&
    from['super mega giant castle'] === 4 &&
    from['castle as big as a mountain'] === 4,
  from,
);
check('numbers count too', from['3 times bigger castle'] === 3 && from['100x bigger castle'] === 4, from);
check('"giant little house" is giant', from['giant little house'] === 2, from);
check(
  'and only those words are taken out',
  sizes.strip.join() === 'castle,a castle,cake,bigfoot',
  sizes.strip,
);

await choose('Snowcrown');

/** A floor at y 10 with nothing above it, 200 blocks wide. */
const low = () =>
  run(`E.mobs.length = 0; for (let x = 60; x < 341; x++) for (let z = 80; z < 341; z++) for (let y = 10; y < 80; y++)
      W.vox[at(x, y, z)] = y === 10 ? 3 : 0;
    P.p.set(200.5, 11, 200.5); P.v.set(0, 0, 0); P.yaw = 0; P.pitch = -0.3; P.fx = {}; P.hp = 20; P.bar[0] = null; P.sel = 0;`);
/** How far the blocks above the floor reach. */
const extent = () =>
  run(`let x0 = 999, x1 = -1, z0 = 999, top = 0, n = 0; for (let x = 60; x < 341; x++) for (let z = 80; z < 341; z++)
    for (let y = 11; y < 80; y++) if (W.vox[at(x, y, z)]) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); top = Math.max(top, y - 10); }
    return { wide: x1 - x0 + 1, top, z0, n };`);

// ---- "build a ..." ----
const built = {};
for (const what of ['house', 'castle', 'pyramid', 'wall']) {
  for (const size of ['', 'giant ', 'colossal ']) {
    await low();
    // The way a helper or a chain of commands builds: at once.
    await page.evaluate((text) => window.__nlc.runCommand(text, true), `build a ${size}${what}`);
    await tick(4);
    built[size + what] = await extent();
  }
  const [normal, giant, colossal] = ['', 'giant ', 'colossal '].map((size) => built[size + what]);
  check(
    `a giant ${what} is about twice as big, a colossal one even bigger`,
    giant.wide > normal.wide * 1.7 &&
      giant.top > normal.top * 1.6 &&
      // A castle with all its rooms soon has as many blocks as a build may have.
      colossal.wide > giant.wide * (what === 'castle' ? 1.2 : 1.3) &&
      // Nothing above y 79 is counted here.
      (what === 'castle' || colossal.top > giant.top * 1.3),
    [normal, giant, colossal],
  );
}
await low();
await say('spawn a giant zombie');
await say('spawn a colossal zombie');
await tick(10);
// Wild creatures can come along meanwhile.
const zombies = await state("E.mobs.filter((m) => m.k === 'zombie' && m.s > 1.5).map((m) => m.s)");
check('creatures too', zombies.length === 2 && zombies[1] > zombies[0] && zombies[0] > 2, zombies);

// ---- the box and the picture ----
const openBox = async () => {
  await run('P.fx = {}');
  await key('KeyZ');
};
const lit = () => page.locator('#sizes [aria-pressed="true"]').textContent();
await low();
const empty = await state('hash()');
await openBox();
check('the box starts at Normal', (await lit()) === 'Normal');
await page.fill('#snow', 'colossal castle');
check('typing a size lights its button', (await lit()) === 'Colossal');
await page.click('#sizes button:text-is("Giant")');
check(
  'a button wins over the words',
  (await lit()) === 'Giant' && (await page.inputValue('#snow')) === 'castle',
);
await page.click('#modal button:has-text("Make it")');
await tick(3);
check(
  'the design is shown and nothing is built',
  (await state('hash()')) === empty && /giant snow castle is ready.*punch to build/.test(await said()),
  await said(),
);
const picture = () =>
  page.evaluate(async () => {
    const mesh = (await import('/js/core/renderer.js')).scene.children.find(
      (one) => one.isInstancedMesh && one.renderOrder === 2,
    );
    return mesh?.visible ? mesh.position.toArray() : null;
  });
const seen = await picture();
await run('P.pitch = 0.9');
await tick(3);
check('looking up at it leaves it there', seen && (await picture())?.join() === seen.join(), [
  seen,
  await picture(),
]);
await run('P.pitch = -0.3');
await openBox();
check(
  'Z again has the words and the size',
  (await page.inputValue('#snow')) === 'castle' && (await lit()) === 'Giant',
);
await page.click('#modal button:has-text("Throw it away")');
await key('KeyQ');
await tick(20);
check('it can be thrown away', (await state('hash()')) === empty, await said());

const heights = {};
for (const size of ['', 'giant ', 'biggest ']) {
  await low();
  await build(size + 'castle');
  // The left mouse button; the first click can go into catching the mouse.
  for (let i = 0; i < 4 && /is ready/.test(await said()); i++) {
    await page.mouse.click(240, 150);
    await page.waitForTimeout(60);
    await tick(2);
    if (await page.isVisible('#build-it')) {
      break;
    }
  }
  await buildIt();
  await tick(260, 0.1);
  heights[size] = await extent();
  check(`punching builds the ${size}castle`, /finished/.test(await said()), await said(2));
}
check(
  'giant is bigger than normal and biggest is bigger than giant',
  heights['giant '].top > heights[''].top * 1.7 &&
    heights['biggest '].top >= heights['giant '].top &&
    heights['biggest '].n > heights['giant '].n &&
    heights['biggest '].wide > heights['giant '].wide,
  heights,
);
check('it stands in front of you, not around you', heights['biggest '].z0 >= 202, heights);
check('its roof is there', heights['biggest '].top <= 69, heights);
await say('melt my snow');
check('"melt my snow" takes the biggest one away', (await state('hash()')) === empty, await said());

// ---- in your own domain ----
await low();
await key('KeyC');
await tick(80);
const wallIn = async (size) => {
  const before = await state('hash()');
  await run('P.fx.ice = 0');
  await key('KeyJ');
  await page.fill('#ice', 'make a wall');
  await page.click(`#sizes button:text-is("${size}")`);
  await page.click('#modal button:has-text("Do it")');
  await tick(3);
  const waits = before === (await state('hash()'));
  const count = await state(`W.vox.reduce((n, b) => n + (b ? 1 : 0), 0)`);
  // Q turns you into your domain in here.
  await page.evaluate(async () => (await import('/js/player/tools.js')).hit());
  await tick(150, 0.1);
  const added = (await state(`W.vox.reduce((n, b) => n + (b ? 1 : 0), 0)`)) - count;
  await order('melt my snow');
  return { waits, added };
};
const normal = await wallIn('Normal');
const giant = await wallIn('Giant');
check('the ice shows it first too', normal.waits && giant.waits, [normal, giant]);
check('and builds it in the size you chose', normal.added > 20 && giant.added > normal.added * 3, [
  normal,
  giant,
  await said(3),
]);
await order('make a wall');
await order('close the realm', 10);
await key('KeyQ');
await tick(20);
check('a design for the realm goes with it', !/coming|finished/.test(await said()), await said(2));
await arena();
await finish();
