/*
 * Describing a build after the punch: castles with floors and rooms, and every other build.
 *
 * What: what the words mean, that every room of every castle, house, igloo, pyramid and tower can be walked to, the box,
 *   building, chests that start empty and keep what is put in, and builds of the powers.
 * How: see tests/snow-arena.mjs. The walk goes through the drawn cells with the steps a player can take: up one block,
 *   down three, two blocks high. Run with `node tests/describe.mjs`. Exits with code 1 if a check failed.
 */
import {
  arena,
  build,
  check,
  choose,
  finish,
  key,
  page,
  run,
  said,
  say,
  state,
  tick,
} from './snow-arena.mjs';

// ---- the words ----
const wishes = await page.evaluate(async () => {
  const { castleWish } = await import('/js/commands/castle-words.js');
  const { describedMaker, notesFor, aboutPlan } = await import('/js/commands/describe.js');
  const wish = (text) => castleWish(text);
  const make = (base, words) => describedMaker(base, words, 'plain', () => null);
  return {
    many: wish('dark blue walls, a gold roof, 4 floors and two chest rooms on the second floor'),
    run: wish('a chest room a library and a purple bedroom'),
    black: wish('it is black and red with tall towers and a lava moat'),
    not: wish('not pink, no bedrooms'),
    big: wish('a big chest room'),
    giant: wish('make it giant'),
    other: wish('a cat room'),
    top: wish('a throne room on the top floor'),
    chests: wish('12 private chests full of diamonds'),
    joined: make('build a red castle with 5 floors', 'chest room').wish,
    odd: notesFor(make('build a castle', 'shaped like a banana')),
    full: notesFor(make('build a castle', 'chests full of gold')),
    crowd: notesFor(make('build a castle', '1 floor, 9 libraries')),
    about: aboutPlan(make('build a castle', '')),
    ship: notesFor(make('build a ship', 'a throne room')),
  };
});
check(
  'parts, floors and rooms are understood',
  /dark blue/.test(wishes.many.colors.wall) &&
    /gold/.test(wishes.many.colors.roof) &&
    wishes.many.floors === 4 &&
    wishes.many.rooms.map(({ kind, floor }) => kind + floor).join() === 'chest1,chest1' &&
    !wishes.many.unknown.length,
  wishes.many,
);
check(
  'also without commas',
  wishes.run.rooms
    .map(({ kind }) => kind)
    .sort()
    .join() === 'bed,chest,library',
  wishes.run,
);
check(
  'two colors are walls and roof',
  /black/.test(wishes.black.colors.wall) &&
    /red/.test(wishes.black.colors.roof) &&
    wishes.black.tallTowers &&
    wishes.black.moat === 'lava',
  wishes.black,
);
check('"not" and "no" count', !wishes.not.colors.wall && wishes.not.never.includes('bed'), wishes.not);
check('a big room is no big castle', !wishes.big.scale && wishes.giant.scale === 2, [
  wishes.big,
  wishes.giant,
]);
check('any other room is a room too', wishes.other.rooms[0]?.label === 'cat', wishes.other);
check('"top floor"', wishes.top.rooms[0]?.floor === 'top', wishes.top);
check('private chests and how many', wishes.chests.isPrivate && wishes.chests.chests === 12, wishes.chests);
check(
  'the order and the description go together',
  /red/.test(wishes.joined.colors.wall) && wishes.joined.floors === 5 && wishes.joined.rooms.length === 1,
  wishes.joined,
);
check('it says what it does not know', /banana/.test(wishes.odd.join()), wishes.odd);
check('and that chests start empty', /always start empty/.test(wishes.full.join()), wishes.full);
check('and what has no room', /no room for another library/.test(wishes.crowd.join()), wishes.crowd);
check(
  'without words there are 3 floors with a throne room, bedrooms and a chest room',
  /^3 floors:.*throne room.*chest room.*bedrooms/.test(wishes.about),
  wishes.about,
);
check('a ship has no rooms', /castles, houses/.test(wishes.ship.join()), wishes.ship);

// ---- every room can be reached ----
const walks = await page.evaluate(async () => {
  const { roomDesign, designInBox } = await import('/js/commands/castle-plan.js');
  const { castleWish } = await import('/js/commands/castle-words.js');
  const { boundsOf } = await import('/js/commands/build-size.js');
  const { BLOCKS, CHEST, STORAGE } = await import('/js/data/blocks.js');
  const walk = (design) => {
    const cells = new Map(design.cells.map(([x, y, z, block]) => [[x, y, z].join(), block]));
    const { from, size } = boundsOf(design.cells);
    const [x0, x1, z0, z1] = [from[0] - 2, from[0] + size[0] + 1, from[2] - 2, from[2] + size[2] + 1];
    const solid = (x, y, z) => {
      const block = cells.get([x, y, z].join()) ?? (y < 0 ? 1 : 0);
      return !!block && !BLOCKS[block].soft;
    };
    const free = (x, y, z, high = 2) => {
      for (let i = 0; i < high; i++) if (solid(x, y + i, z)) return false;
      return true;
    };
    const seen = new Set();
    const list = [[0, 0, z0]];
    seen.add(list[0].join());
    while (list.length) {
      const [x, y, z] = list.pop();
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const [nx, nz] = [x + dx, z + dz];
        if (nx < x0 || nx > x1 || nz < z0 || nz > z1) continue;
        for (let ny = y + 1; ny >= y - 3; ny--) {
          const canGo =
            free(nx, ny, nz, 2 + Math.max(0, y - ny)) &&
            solid(nx, ny - 1, nz) &&
            (ny <= y || free(x, y, z, 3));
          if (canGo && !seen.has([nx, ny, nz].join())) {
            seen.add([nx, ny, nz].join());
            list.push([nx, ny, nz]);
          }
          if (canGo) break;
        }
      }
    }
    const lost = [];
    let chests = 0;
    let treasure = 0;
    for (const [x, y, z, block] of design.cells) {
      treasure += block === CHEST;
      if (block !== STORAGE) continue;
      chests++;
      const near = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dz]) =>
        [-2, -1, 0, 1].some((dy) =>
          [1, 2, 3].some((far) => seen.has([x + dx * far, y + dy, z + dz * far].join())),
        ),
      );
      if (!near) lost.push([x, y, z]);
    }
    const floors = new Set(
      [...seen]
        .map((place) => place.split(',').map(Number))
        .filter(([x, , z]) => cells.has([x, -1, z].join()))
        .map(([, y]) => y),
    );
    return {
      lost: lost.length,
      chests,
      treasure,
      floors: [...floors].sort((a, b) => a - b).join(),
      top: Math.max(...floors),
    };
  };
  const wish = castleWish('a chest room on every floor');
  const result = {};
  for (const style of ['castle', 'house', 'igloo', 'pyramid', 'tower']) {
    for (const scale of [0.6, 1, 1.4, 2.4]) {
      const design = roomDesign(style, wish, scale);
      result[`${style} ${scale}`] = {
        ...walk(design),
        want: design.floors,
        height: Math.max(4, Math.round(2 + 3 * scale)),
      };
    }
  }
  for (const [wide, deep] of [
    [19, 15],
    [26, 16],
    [31, 60],
    [40, 40],
  ]) {
    const design = designInBox('castle', wish, wide, deep, 0);
    result[`castle ${wide} x ${deep}`] = { ...walk(design), want: design.floors, height: 0 };
  }
  for (const text of ['a moat', 'lava moat, 6 floors, every room is a trap room']) {
    const design = roomDesign('castle', castleWish(text + ', chest room on the top floor'), 1);
    result[text] = { ...walk(design), want: design.floors, height: 5 };
  }
  return result;
});
for (const [name, walk] of Object.entries(walks)) {
  check(
    `${name}: every chest and floor can be reached`,
    walk.chests > 0 &&
      !walk.lost &&
      !walk.treasure &&
      (!walk.height || walk.top >= (walk.want - 1) * walk.height),
    walk,
  );
}

// ---- in the game ----
await choose('Snowcrown');
await arena();
const empty = await state('hash()');
const punch = async (words = null, ticks = 230) => {
  await key('KeyQ');
  await tick(6);
  if (words !== null) {
    await page.fill('#describe', words);
    await page.click('#build-it');
    await tick(ticks, 0.1);
  }
};
/** What stands on the floor, by name. */
const standing = () =>
  run(`const c = {}; for (let x = 160; x < 241; x++) for (let z = 160; z < 241; z++) for (let y = 61; y < 80; y++) {
    const b = W.vox[at(x, y, z)]; if (b) c[BLOCKS[b].n] = (c[BLOCKS[b].n] || 0) + 1; } return c;`);
const count = async (name) => (await standing())[name] || 0;

await say('build a castle');
check(
  '"build a castle" is shown first',
  (await state('hash()')) === empty && /is ready/.test(await said()),
  await said(),
);
await punch();
check('a punch asks how you want it', await page.isVisible('#describe'));
check('and builds nothing yet', (await state('hash()')) === empty);
await page.click('#modal button:has-text("chest room")');
await page.click('#modal button:has-text("4 floors")');
check(
  'ideas can be tapped and it says what it understood',
  (await page.inputValue('#describe')) === 'chest room, 4 floors' &&
    /4 floors/.test(await page.textContent('#understood')),
  await page.textContent('#understood'),
);
await page.click('#modal button:has-text("Back to game")');
await punch();
await page.click('#modal button:has-text("Throw it away")');
await tick(3);
check(
  'it can be thrown away',
  (await state('hash()')) === empty && !(await page.isVisible('#modal')),
  await said(),
);

await say('build a castle');
await punch('red walls, a chest room');
check('it is built as described', (await count('Red bricks')) > 300 && (await count('Storage chest')) === 6, [
  await count('Red bricks'),
  await count('Storage chest'),
]);
check('and nothing in it is pink', !/pink/i.test(Object.keys(await standing()).join()), await standing());
check(
  'it says where the chest room is',
  /chest room is on the ground floor/.test(await said(3)),
  await said(3),
);

// The chests.
const chest = await state("find('Storage chest')");
const open = async (block = 'STORAGE') => {
  await run(`P.fly = true; P.p.set(${chest[0] - 1.5}, ${chest[1]}, ${chest[2] + 0.5});`);
  await page.evaluate(
    async ([[x, y, z], name]) => {
      const { openChest } = await import('/js/ui/chest.js');
      openChest({ x, y, z, b: (await import('/js/data/blocks.js'))[name] });
    },
    [chest, block],
  );
};
const shown = () => page.textContent('#modal');
await open();
check('a chest starts empty', /empty/.test(await shown()), await shown());
await run("P.bar[0] = 'b:14'; P.sel = 0; P.inv['b:14'] = 5;");
await open();
await page.click('#modal button:has-text("in the chest")');
await open();
check(
  'and holds what is put in, for everybody',
  /same things/.test(await shown()) && /Gold x5/.test(await shown()),
  await shown(),
);
await page.click('#modal button:has-text("Back to game")');
await say('remove my build');
check('"remove my build" takes the castle away', (await state('hash()')) === empty, await said());
check('and keeps what was in its chests', /next chest you open/.test(await said(2)), await said(2));
await arena();
await say('build a castle');
await punch('red walls, private chests');
check(
  'private chests can be asked for',
  (await count('Private chest')) === 6 && !(await count('Storage chest')),
  await standing(),
);
check('and are the builder\u2019s', (await state('W.locks.size')) === 6);
await say('undo');
check('"undo" works too', (await state('hash()')) === empty && !(await state('W.locks.size')), await said());

for (const [text, words, name, chests] of [
  ['build a house', '2 floors and a chest room', 'Oakheart planks', 6],
  ['build an igloo', '3 chests', 'Snow bricks', 3],
  ['build a pyramid', 'gold with 4 chests', 'Pure gold plate', 4],
  ['build a ship', 'red', 'Red bricks', 0],
]) {
  await arena();
  await say(text);
  await punch(words);
  const found = [await standing(), await said(2)];
  check(
    `"${text}" + "${words}"`,
    (await count(name)) > 20 && (await count('Storage chest')) === chests && !(await count('Chest')),
    found,
  );
  await say('remove my build');
  check('and it goes away again', (await state('hash()')) === empty, await said());
}
await arena();
await run('P.fly = true; P.p.y = 300; P.pitch = 0.5');
await say('build a house');
await punch('');
check(
  'high in the sky, with nothing to look at, it is built level with you',
  /finished/.test(await said()),
  await said(),
);
await say('remove my build');
await arena();
await say('build a castle then make it night');
check('in a chain of commands it appears at once', (await state('hash()')) !== empty);
await say('undo');

// ---- with a power ----
await arena();
// Far enough back that all of it stands on the floor.
await run('P.p.z = 163.5');
await build('castle');
await punch('blue, a library and 2 chest rooms');
check(
  'a snow castle has rooms and chests, and stays snow',
  (await count('Snow bricks')) > 500 &&
    (await count('Storage chest')) === 12 &&
    !(await count('Blue bricks')),
  [await standing(), await said(4)],
);
await say('melt my snow');
check('and melts', (await state('hash()')) === empty);

await finish();
