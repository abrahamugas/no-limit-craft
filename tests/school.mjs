/*
 * The PowerSchool: building, classes, teachers, battles, and schools in older worlds.
 *
 * How: the parts run side by side, because they don't depend on each other:
 *   building   floor space of both schools with the same measure, and a walk from the front door to every class;
 *   lessons    the teacher's screen, answers, demos, challenges, and battles that are won, lost and left;
 *   old        worlds saved before the big school, with and without buildings in its way.
 *   friends    a host and a friend in the same school, battling the same teacher at the same time.
 *   Run with `node tests/school.mjs`, or name the parts: `node tests/school.mjs lessons`.
 * Careful: modules are imported in the page by their own address, so they are the same ones the game uses.
 */
import { openGame } from './harness.mjs';
import { createBus, installFakeRoom } from './fake-room.mjs';

const results = [];
const check = (name, passed, detail) => {
  results.push(!!passed);
  console.log(
    `${passed ? 'ok  ' : 'FAIL'} ${name}${passed || detail === undefined ? '' : ' -> ' + JSON.stringify(detail)}`,
  );
};

async function start(options) {
  const game = await openGame('src', options);
  await game.page.evaluate(() => {
    window.tick = (count, dt = 0.05) => {
      for (let i = 0; i < count; i++) {
        window.__nlc.step(dt);
      }
    };
    window.lastSaid = () => window.__said[window.__said.length - 1];
    window.mod = (path) => import(new URL('js/' + path, location.href).href);
    window.press = (text) => {
      const button = [...document.querySelectorAll('#modal button')].find((b) =>
        b.textContent.includes(text),
      );
      button?.click();
      return !!button;
    };
  });
  return game;
}

async function newWorld({ page }) {
  await page.click('#quick');
  await page.click('#modal button:has-text("PowerSchool")');
  await page.evaluate(() => window.tick(10));
}

const parts = {
  async building() {
    const game = await start();
    const { page } = game;
    const seen = await page.evaluate(async () => {
      const { loadWorld, getB, BLOCKS } = window.__nlc;
      const { MAIN, WING, STOREYS, STOREY, classCount, classSpot } = await window.mod(
        'world/landmarks/big-school-plan.js',
      );
      const { sitesFor } = await window.mod('world/sites.js');
      const { CLASSES } = await window.mod('data/classes.js');
      const block = (x, y, z) => BLOCKS[getB(x, y, z)];
      const solid = (x, y, z) => block(x, y, z) && !block(x, y, z).soft;
      const floorSpace = (x0, z0, x1, z1, y0, y1) => {
        let cells = 0;
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            for (let z = z0; z <= z1; z++) {
              cells += solid(x, y - 1, z) && !solid(x, y, z) && !solid(x, y + 1, z) ? 1 : 0;
            }
          }
        }
        return cells;
      };
      const siteOf = (version) => sitesFor(true, 'home', version).find((site) => site.type === 'school');
      loadWorld(5, 'isles', null, null, { size: [384, 80], school: 1 });
      const small = siteOf(1);
      const old = floorSpace(
        small.x - 16,
        small.z - 10,
        small.x + 16,
        small.z + 16,
        small.y + 1,
        small.y + 1,
      );
      loadWorld(5, 'isles', null, null, { size: [384, 80], school: 2 });
      const before = window.__nlc.W.vox.slice();
      loadWorld(5, 'isles', null, null, { size: [384, 80], school: 5 });
      const site = siteOf(5);
      // Above the floor of the ground storey the basement may only add the railing around its stairs.
      let changedAbove = 0;
      for (let i = (site.y + 1) * 384 * 384; i < before.length; i++) {
        const away = Math.abs((i % 384) - site.x);
        changedAbove += before[i] !== window.__nlc.W.vox[i] && (away < 37 || away > 41) ? 1 : 0;
      }
      const top = site.y + STOREYS * STOREY - 1;
      const inside = ([x0, z0, x1, z1], back) =>
        floorSpace(
          site.x + x0 + 1,
          site.z + z0 + 1,
          site.x + x1 - 1,
          site.z + z1 - back,
          site.y - STOREY + 1,
          top,
        );
      const now = inside(MAIN, 1) + inside(WING, 0);

      // Walk: steps of at most half a block up and one block down, with room for a person.
      const height = (x, y, z) => {
        const b = block(x, y, z);
        return !b || b.soft || b.door ? 0 : b.box ? b.box[4] : 1;
      };
      const standing = (x, z, from) => {
        const feet = [];
        for (let y = Math.floor(from) + 1; y >= Math.floor(from) - 1; y--) {
          const h = height(x, y, z);
          const f = y + h;
          const fits = [0.05, 1, 1.75].every((up) => {
            const cell = Math.floor(f + up);
            const other = height(x, cell, z);
            return !other || cell + other <= f + 0.01;
          });
          if (h && f - from <= 0.55 && f - from >= -1.1 && fits) {
            feet.push(f);
          }
        }
        return feet;
      };
      const first = [site.x, site.z - 8, site.y + 1];
      const been = new Set([first.join()]);
      const next = [first];
      while (next.length) {
        const [x, z, f] = next.pop();
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const [X, Z] = [x + dx, z + dz];
          if (X < site.x + MAIN[0] || X > site.x + MAIN[2] || Z < site.z - 9 || Z > site.z + MAIN[3]) {
            continue;
          }
          for (const g of standing(X, Z, f)) {
            const key = [X, Z, g].join();
            if (!been.has(key)) {
              been.add(key);
              next.push([X, Z, g]);
            }
          }
        }
      }
      const spots = Array.from({ length: classCount(site) }, (_, index) => index);
      const closed = spots.filter((index) => {
        const { teacher } = classSpot(site, index);
        return !been.has([Math.floor(teacher.x), Math.floor(teacher.z) - 2, teacher.y].join());
      });
      return {
        old,
        now,
        times: now / old,
        closed,
        changedAbove,
        rooms: spots.length,
        classes: CLASSES.length,
      };
    });
    console.log(`     floor space: small ${seen.old}, big ${seen.now}, ${seen.times.toFixed(1)} times`);
    check('the big school has more than 50 times the floor space', seen.times > 50, seen);
    check('there is a room for every class', seen.rooms === seen.classes, seen);
    check('the basement changes nothing above it but the stairs', seen.changedAbove === 0, seen.changedAbove);
    check('you can walk from the front door to every class', !seen.closed.length, seen.closed);

    await newWorld(game);
    const world = await page.evaluate(async () => {
      const { E, W, P, G, runCommand } = window.__nlc;
      const { POWERS, BOOSTS } = await window.mod('data/powers.js');
      const { CLASSES } = await window.mod('data/classes.js');
      const missing = [...Object.keys(POWERS), ...Object.keys(BOOSTS)].filter(
        // The energy eye comes with Energy, so Dr Ampersby teaches it.
        (key) => key !== 'eye' && !CLASSES.some((entry) => entry.key === key),
      );
      const names = new Set(E.teachers.map(({ entry }) => entry.who)).size;
      const before = W.vox.slice();
      const changes = () => {
        const rooms = W.rooms;
        let total = 0;
        let school = 0;
        for (let i = 0; i < before.length; i++) {
          if (before[i] !== W.vox[i]) {
            const [x, z] = [i % 384, Math.floor(i / 384) % 384];
            total++;
            school += rooms.some((r) => x >= r.x0 - 1 && x <= r.x1 + 1 && z >= r.z0 - 1 && z <= r.z1 + 1)
              ? 1
              : 0;
          }
        }
        return { total, school };
      };
      // Built at once, the way a helper does it.
      await runCommand('build a castle', true);
      const castle = changes();
      await runCommand('undo');
      const undone = changes();
      const { digCrater } = await window.mod('world/craters.js');
      const holes = [
        [192.5, 17, 260.5],
        [126.5, 11, 270.5],
        [230.5, 30, 247.5],
        [192.5, 15, 180.5],
      ].map((at) => digCrater(new THREE.Vector3(...at), 3));
      const travel = {};
      for (const [words, key] of [
        ['take me to the fire class', 'fire'],
        ['teleport me to the snowcrown class', 'snowcrown'],
        ['take me to the mimic teacher', 'mimic'],
        ['go to the typed powers class', 'own'],
      ]) {
        await runCommand(words);
        window.tick(3);
        const near = [...E.teachers].sort((a, b) => a.p.distanceTo(P.p) - b.p.distanceTo(P.p))[0];
        travel[key] = near.entry.key === key && near.p.distanceTo(P.p) < 25 && !!near.g;
      }
      const wild = E.mobs.filter((mob) =>
        W.rooms.some((r) => mob.p.x > r.x0 && mob.p.x < r.x1 && mob.p.z > r.z0 && mob.p.z < r.z1),
      ).length;
      return {
        missing,
        holes,
        names,
        teachers: E.teachers.length,
        castle,
        undone,
        travel,
        wild,
        school: G.world.school,
      };
    });
    check('every power has a class', !world.missing.length, world.missing);
    check(
      'every class has its own teacher',
      world.names === seen.classes && world.teachers === seen.classes,
      world,
    );
    check(
      '"build a castle" at spawn leaves the school alone',
      world.castle.total > 500 && !world.castle.school,
      world.castle,
    );
    check('undo takes the castle back', world.undone.total === 0, world.undone);
    check(
      'explosions leave the school whole, but not the ground outside',
      world.holes.slice(0, 3).every((count) => !count) && world.holes[3] > 0,
      world.holes,
    );
    check('commands take you to a class', Object.values(world.travel).every(Boolean), world.travel);
    check('no wild creatures live on the school', world.wild === 0, world.wild);
    check('building: no page errors', !game.errors.length, game.errors);
    await game.close();
  },

  async lessons() {
    const game = await start();
    const { page } = game;
    await newWorld(game);
    const talk = await page.evaluate(async () => {
      const { E, P } = window.__nlc;
      const answers = await window.mod('player/teacher-answers.js');
      const { openTeacher, openClassBoard } = await window.mod('ui/teacher-screen.js');
      const { CLASSES } = await window.mod('data/classes.js');
      const { MOVE_KINDS } = await window.mod('data/move-kinds.js');
      const questions = [
        'what do my moves do?',
        'how do i level up?',
        'any tips',
        'how does a battle work',
        'what is z',
        'what does h do',
        'how do i get this power',
        'what if i lose',
        'who are you',
        'where am i',
        'what challenges are there',
        'hi',
        'how long do i wait',
        'purple elephants',
        '<img src=x>',
        '??',
      ];
      const poor = [];
      for (const entry of CLASSES) {
        for (const question of questions) {
          const answer = answers.knownAnswer(entry, question);
          if (
            typeof answer !== 'string' ||
            answer.length < 12 ||
            /undefined|NaN|null|\[object/.test(answer)
          ) {
            poor.push([entry.key, question, answer]);
          }
        }
        for (const move of answers.movesOf(entry)) {
          const answer = answers.knownAnswer(entry, `what is ${move.n}?`);
          if (!answer.startsWith(move.n) || !answers.explainMove(move)) {
            poor.push([entry.key, move.n, answer]);
          }
        }
      }
      const unexplained = Object.keys(MOVE_KINDS).filter((kind) => !answers.explainMove({ kind }));
      const fire = E.teachers.find(({ entry }) => entry.key === 'fire');
      await window.__nlc.runCommand('take me to the fire class');
      window.tick(5);
      openTeacher(fire);
      const without = document.querySelector('#askduel').disabled;
      const shownMoves = document.querySelectorAll('.lesson > div').length;
      const input = document.querySelector('#ask');
      input.value = 'what is z <b>bold</b>';
      input.form.requestSubmit();
      await new Promise((done) => setTimeout(done, 300));
      const log = document.querySelector('.talk').textContent;
      const markup = !!document.querySelector('.talk p b b, .talk img');
      const mobs = E.mobs.length;
      window.press('Show me');
      window.tick(5);
      const shown = E.mobs.length === mobs && fire.gesture > 0;
      openClassBoard();
      const listed = document.querySelectorAll('#pcs button').length;
      window.press('Wind class');
      window.tick(3);
      const wind = E.teachers.find(({ entry }) => entry.key === 'wind');
      return {
        poor,
        unexplained,
        without,
        shownMoves,
        log,
        markup,
        shown,
        listed,
        there: wind.p.distanceTo(P.p) < 25,
      };
    });
    check('every teacher answers every question', !talk.poor.length, talk.poor.slice(0, 5));
    check('every kind of move is explained', !talk.unexplained.length, talk.unexplained);
    check('a battle needs a power', talk.without);
    check('the screen lists four moves', talk.shownMoves === 4, talk.shownMoves);
    check(
      'a typed question gets an answer, as plain text',
      /Miss Cinderby: .{12,}/.test(talk.log) && !talk.markup,
      talk.log,
    );
    check('"Show me" shows the move', talk.shown);
    check('the class board lists all classes and takes you there', talk.listed === 20 && talk.there, talk);

    const battles = await page.evaluate(async () => {
      const { E, P, G } = window.__nlc;
      const duel = await window.mod('player/duel.js');
      const { hitCreature, hitCreatures } = await window.mod('entities/creatures.js');
      // Drawing in software is by far the slowest part, and these battles don't look at the picture.
      const { renderer } = await window.mod('core/renderer.js');
      renderer.render = () => {};
      const { openTeacher } = await window.mod('ui/teacher-screen.js');
      const { useMove } = await window.mod('player/moves.js');
      const { CLASSES } = await window.mod('data/classes.js');
      const { goToClass } = await window.mod('player/class-travel.js');
      const out = {};
      const own = (key, level = 1) => ({ key, name: '', level, xp: 0, at: 0 });
      const teacher = (key) => E.teachers.find(({ entry }) => entry.key === key);
      const ask = (key) => {
        goToClass(teacher(key).entry);
        window.tick(3);
        openTeacher(teacher(key));
        return window.press('Ask for a battle');
      };
      P.powers = [own('water'), own('fire')];
      P.active = 0;
      G.mode = 'survival';
      out.active = (openTeacher(teacher('fire')), P.powers[P.active].key);
      window.press('Back');
      out.started = ask('fire') && !!E.duel;
      out.quietBefore = E.teachers.every((t) => t === E.duel.foe || !t.foe);
      const health = P.hp;
      const max = E.duel.foe.max;
      hitCreatures([E.duel.foe], 5, 'hurt', () => null);
      out.countdown = E.duel.foe.hp === max;
      window.tick(70);
      const beforePunch = E.duel.foe.hp;
      hitCreature(E.duel.foe, 4, 'hurt', P.v);
      out.punch = beforePunch - E.duel.foe.hp;
      // Real moves until somebody wins; the player stays close and keeps getting back up.
      let used = 0;
      for (let i = 0; i < 2400 && E.duel; i++) {
        const { foe } = E.duel;
        E.duel.hp = 20;
        P.p.set(foe.p.x, foe.spot.y + 0.1, foe.p.z - 4);
        P.yaw = 0;
        P.pitch = 0;
        for (const slot of [0, 1, 2]) {
          used += useMove(slot) === false ? 0 : 1;
        }
        window.tick(1);
      }
      out.won = !E.duel && P.wins.fire === 1;
      out.levels = P.powers.map(({ key, level }) => key + level).join();
      out.kept = P.hp === health;
      out.home = teacher('fire').p.distanceTo(teacher('fire').spot.teacher) < 0.1;
      ask('fire');
      out.tougher = E.duel.foe.max > max;
      // Stand still and lose.
      const powers = JSON.stringify(P.powers.map(({ level }) => level));
      window.tick(1500);
      out.lost =
        !E.duel &&
        P.wins.fire === 1 &&
        P.hp === health &&
        powers === JSON.stringify(P.powers.map(({ level }) => level));
      ask('fire');
      window.tick(70);
      goToClass(teacher('ice').entry);
      window.tick(2);
      out.left = !E.duel;
      // Every teacher's battle runs, and each one can hit somebody who stands still.
      out.harmless = [];
      for (const entry of CLASSES) {
        ask(entry.key);
        const { foe } = E.duel;
        window.tick(65);
        let low = 20;
        for (let i = 0; i < 700 && E.duel; i++) {
          window.tick(1);
          low = Math.min(low, E.duel?.hp ?? 0);
        }
        const { box, y } = teacher(entry.key).spot;
        const inside =
          foe.p.x > box[0] && foe.p.x < box[2] && foe.p.z > box[1] && foe.p.z < box[3] && foe.p.y > y - 1;
        if (low > 17 || !inside) {
          out.harmless.push([entry.key, low, inside]);
        }
        duel.stopDuel();
      }
      P.powers = [own('fire', 10)];
      P.active = 0;
      ask('fire');
      window.tick(70);
      duel.noteUse(P.powers[0]);
      hitCreatures([E.duel.foe], 9999, 'hurt', () => null);
      out.top = P.powers[0].level === 10 && P.wins.fire === 2;
      G.role = 'visitor';
      ask('fire');
      out.visitor = !E.duel;
      G.role = 'headmaster';
      out.mobs = E.mobs.filter((mob) => mob.foe).length;
      return out;
    });
    check('opening the screen gets the power of the class ready', battles.active === 'fire', battles.active);
    check('a battle starts when you ask', battles.started && battles.quietBefore, battles);
    check('nothing counts during the countdown', battles.countdown);
    check('punches and weapons do a quarter', Math.abs(battles.punch - 1) < 0.2, battles.punch);
    check(
      'winning gives the power you used a level',
      battles.won && battles.levels === 'water1,fire2',
      battles,
    );
    check('battles never touch your real health', battles.kept);
    check('the teacher goes back to the desk', battles.home);
    check('teachers get tougher after you win', battles.tougher);
    check('losing costs nothing', battles.lost, battles);
    check('leaving the room ends the battle', battles.left);
    check('every teacher can fight, and stays in the room', !battles.harmless.length, battles.harmless);
    check('at level 10 a win still counts', battles.top, battles.top);
    check('visitors cannot battle', battles.visitor);
    check('teachers are never creatures', battles.mobs === 0);

    const challenges = await page.evaluate(async () => {
      const { E, P } = window.__nlc;
      const { startChallenge, challengeStatus, stopChallenge } = await window.mod('player/challenges.js');
      const { classPlace } = await window.mod('player/challenge-places.js');
      const { useMove } = await window.mod('player/moves.js');
      const { scene } = window.__nlc;
      const { spot, entry } = E.teachers[4];
      const out = {};
      P.powers = [{ key: 'ice', name: '', level: 1, xp: 0, at: 0 }];
      P.active = 0;
      const place = classPlace(spot, entry.who);
      const { getB, BLOCKS } = window.__nlc;
      const free = ([x, y, z]) => {
        const block = BLOCKS[getB(Math.floor(x), Math.floor(y), Math.floor(z))];
        return !block || block.soft || !!block.box;
      };
      const spots = [
        ...place.dummies,
        place.start,
        place.stand,
        ...[0, 1, 2, 3, 4, 5, 6].map((n) => place.ring(n)),
      ];
      out.free = spots.filter((at) => !free(at));
      startChallenge('smash', place);
      out.dummies = E.mobs.filter((mob) => mob.k === 'dummy' && Math.abs(mob.p.y - spot.y) < 2).length;
      startChallenge('dash', place);
      for (let n = 0; n < 7; n++) {
        const [x, y, z] = place.ring(n);
        P.p.set(x, y - 1.2, z);
        window.tick(1);
      }
      out.dash = P.powers[0].level;
      // The Power drill has to be possible with every power.
      const { goToClass } = await window.mod('player/class-travel.js');
      const rockets = await window.mod('player/rocket-fists.js');
      out.stuck = [];
      for (const teacher of E.teachers.filter((one) => one.entry.key !== 'own')) {
        P.powers = [{ key: teacher.entry.key, name: '', level: 1, xp: 0, at: 0 }];
        P.fx = {};
        goToClass(teacher.entry);
        startChallenge('drill', classPlace(teacher.spot, teacher.entry.who));
        for (let i = 0; i < 1300 && challengeStatus(); i++) {
          [0, 1, 2].forEach((slot) => {
            useMove(slot);
            // Rocket Fists only load on these keys. The hit button shoots.
            if (rockets.rocketSlot() === slot) {
              rockets.shootRocket();
            }
          });
          document.querySelector('#modal').hidden = true;
          window.tick(1);
        }
        if (P.powers[0].level < 2) {
          out.stuck.push(teacher.entry.key);
        }
      }
      goToClass(entry);
      startChallenge('aim', place);
      out.targets = scene.children.filter(
        (mesh) =>
          mesh.geometry?.type === 'SphereGeometry' &&
          mesh.position.y > spot.y + 2 &&
          mesh.position.y < spot.y + 7.5 &&
          Math.abs(mesh.position.z - spot.z) < 8,
      ).length;
      stopChallenge();
      return out;
    });
    check('challenge places in a classroom are free', !challenges.free.length, challenges.free);
    check('dummies stand in the classroom', challenges.dummies === 5, challenges.dummies);
    check('passing Beacon dash in a classroom gives a level', challenges.dash === 2, challenges);
    check('every power can pass the Power drill', !challenges.stuck.length, challenges.stuck);
    check('all targets hang inside the classroom', challenges.targets >= 8, challenges.targets);

    const saved = await page.evaluate(async () => {
      const { P, G, saveWorld, quitToMenu, playWorld, E } = window.__nlc;
      P.wins = { fire: 3 };
      saveWorld();
      const { world } = G;
      quitToMenu();
      const menu = E.teachers.length;
      window.tick(1);
      const later = E.teachers.length;
      playWorld(world);
      window.tick(3);
      return { menu, later, wins: P.wins, teachers: E.teachers.length };
    });
    check(
      'wins are saved with the world',
      saved.wins.fire === 3 && saved.teachers === 20 && saved.later === 0,
      saved,
    );
    check('lessons: no page errors', !game.errors.length, game.errors);
    await game.close();
  },

  async old() {
    const game = await start();
    const { page } = game;
    const seen = await page.evaluate(async () => {
      const { G, W, E, P, playWorld, quitToMenu, runCommand, getB, saveWorld } = window.__nlc;
      const side = 384;
      const at = (x, y, z) => x + z * side + y * side * side;
      const { CHEST } = await window.mod('data/blocks.js');
      const record = (more) => ({
        id: 'w' + Math.random(),
        name: 'Old',
        seed: 7,
        type: 'isles',
        size: [384, 80],
        mode: 'survival',
        role: 'headmaster',
        edits: [],
        ...more,
      });
      const out = {};
      // Messages are noted a moment after they appear.
      const heard = async () => (await new Promise((done) => setTimeout(done, 50)), window.__said.join(' '));
      const open = (world) => {
        window.__said.length = 0;
        playWorld(world);
        window.tick(3);
      };
      const clear = () => {
        const { x, y, z } = P.p;
        return !window.__nlc.BLOCKS[getB(Math.floor(x), Math.floor(y + 1), Math.floor(z))];
      };

      open(record({ pos: [192.5, 17.2, 234.5], edits: [[at(300, 30, 100), 5]] }));
      out.untouched = {
        school: G.world.school,
        teachers: E.teachers.length,
        far: getB(300, 30, 100),
        clear: clear(),
        said: await heard(),
      };
      quitToMenu();

      const mine = [
        [at(150, 40, 260), 5],
        [at(150, 41, 260), CHEST],
        [at(192, 16, 236), 0],
      ];
      open(record({ edits: mine, chests: { [at(150, 41, 260)]: ['b:5'] } }));
      const small = W.vox.slice();
      out.built = {
        school: G.world.school,
        teachers: E.teachers.length,
        block: getB(150, 40, 260),
        said: await heard(),
      };
      await runCommand('make the powerschool bigger');
      window.tick(3);
      out.grown = {
        school: G.world.school,
        teachers: E.teachers.length,
        block: getB(150, 40, 260),
        chest: getB(150, 41, 260) === CHEST && !!G.chests[at(150, 41, 260)],
        floor: getB(192, 16, 236) > 0,
        clear: clear(),
        said: window.lastSaid(),
      };
      saveWorld();
      await runCommand('make the powerschool smaller');
      window.tick(3);
      let different = 0;
      for (let i = 0; i < small.length; i++) {
        different += small[i] !== W.vox[i] ? 1 : 0;
      }
      out.shrunk = { school: G.world.school, teachers: E.teachers.length, different };
      quitToMenu();

      // Worlds that already have the big school, from before the basement.
      const above = [
        [at(192, 20, 247), 0],
        [at(100, 40, 205), 5],
      ];
      const look = async () => ({
        school: G.world.school,
        teachers: E.teachers.length,
        chest: getB(201, 10, 260) === CHEST && !!G.chests[at(201, 10, 260)],
        kept: getB(192, 20, 247) === 0 && getB(100, 40, 205) === 5,
        clear: clear(),
        said: await heard(),
      });
      open(record({ school: 2, edits: above }));
      out.cellar = await look();
      quitToMenu();
      // And from before the class under the entrance hall.
      open(record({ school: 3, edits: above }));
      out.vault = await look();
      quitToMenu();
      const shelf = [
        [at(212, 9, 223), 5],
        [at(212, 7, 218), 0],
      ];
      open(record({ school: 3, edits: [...above, ...shelf] }));
      out.shelf = await look();
      await runCommand('make the powerschool bigger');
      window.tick(3);
      out.asked = { ...(await look()), shelf: getB(212, 9, 223) === 5, floor: getB(212, 7, 218) > 0 };
      quitToMenu();
      // What somebody built in the other new class is not in the way.
      open(record({ school: 4, edits: [...above, ...shelf] }));
      out.circle = { ...(await look()), shelf: getB(212, 9, 223) === 5 };
      quitToMenu();
      const cave = [
        [at(200, 10, 260), 0],
        [at(200, 11, 260), 0],
        [at(201, 10, 260), CHEST],
      ];
      const dugOut = { pos: [200.5, 10.1, 260.5], chests: { [at(201, 10, 260)]: ['b:5'] } };
      open(record({ school: 2, edits: [...above, ...cave], ...dugOut }));
      out.cave = await look();
      window.__said.length = 0;
      await runCommand('take me to the thornbloom class');
      out.cave.travel = (await heard()).includes('basement');
      await runCommand('make the powerschool bigger');
      window.tick(3);
      out.dug = await look();
      await runCommand('take me to the thornbloom class');
      window.tick(2);
      out.dug.there = P.p.y < 12;
      await runCommand('make the powerschool smaller');
      window.tick(2);
      out.back = { school: G.world.school, cave: getB(200, 10, 260) === 0 && getB(201, 10, 260) === CHEST };
      quitToMenu();
      open(record({ school: 1 }));
      G.role = 'operator';
      await runCommand('make the powerschool bigger');
      out.operator = G.world.school;
      return out;
    });
    const { untouched, built, grown, shrunk } = seen;
    check(
      'an old world gets the big school',
      untouched.school === 5 && untouched.teachers === 20 && untouched.far === 5,
      untouched,
    );
    check(
      'its player is not stuck in a wall, and is told',
      untouched.clear && /much bigger/.test(untouched.said),
      untouched,
    );
    check(
      'a world with buildings in the way keeps its school',
      built.school === 1 && !built.teachers && built.block === 5,
      built,
    );
    check('and says how to change that', /make the powerschool bigger/.test(built.said), built.said);
    check(
      '"make the powerschool bigger" keeps what was placed',
      grown.school === 5 && grown.teachers === 20 && grown.block === 5 && grown.chest,
      grown,
    );
    check('dug holes do not cut the new school open', grown.floor && grown.clear, grown);
    check(
      '"make the powerschool smaller" brings everything back',
      shrunk.school === 1 && !shrunk.teachers && !shrunk.different,
      shrunk,
    );
    const { cellar, cave, dug, back } = seen;
    check(
      'a big school gets the basement, and keeps the rest',
      cellar.school === 5 && cellar.teachers === 20 && cellar.kept && /basement/.test(cellar.said),
      cellar,
    );
    check(
      'a cave under the school stays, and the player is told',
      cave.school === 2 && cave.teachers === 15 && cave.chest && /powerschool bigger/.test(cave.said),
      cave,
    );
    check(
      'a school with a basement gets the new classes, and keeps the rest',
      seen.vault.school === 5 &&
        seen.vault.teachers === 20 &&
        seen.vault.kept &&
        /new class/.test(seen.vault.said),
      seen.vault,
    );
    check(
      'so does one that lacks only the last class',
      seen.circle.school === 5 &&
        seen.circle.teachers === 20 &&
        seen.circle.kept &&
        seen.circle.shelf &&
        /Alchemy/.test(seen.circle.said),
      seen.circle,
    );
    check(
      'but not when somebody built there',
      seen.shelf.school === 3 && seen.shelf.teachers === 18 && /powerschool bigger/.test(seen.shelf.said),
      seen.shelf,
    );
    check(
      'until they ask for it',
      seen.asked.school === 5 && seen.asked.teachers === 20 && seen.asked.shelf && seen.asked.floor,
      seen.asked,
    );
    check('a class in a missing basement says so', cave.travel);
    check(
      'they can get the basement by asking',
      dug.school === 5 && dug.chest && dug.kept && dug.there && dug.clear,
      dug,
    );
    check('and the cave comes back with the small school', back.school === 1 && back.cave, back);
    check('only the headmaster can change the school', seen.operator === 1, seen.operator);
    check('old: no page errors', !game.errors.length, game.errors);
    await game.close();
  },
};

/** In real time, because the network code runs on timers. */
parts.friends = async () => {
  const bus = createBus();
  const open = (id) =>
    start({ realTime: true, width: 320, height: 200, beforeLoad: (page) => installFakeRoom(page, id, bus) });
  const [host, friend] = await Promise.all([open('host-1'), open('friend-2')]);
  const until = ({ page }, expression) =>
    page
      .waitForFunction(
        `(() => { const { G, P, E, W, NET } = window.__nlc; return ${expression}; })()`,
        null,
        {
          timeout: 40000,
          polling: 100,
        },
      )
      .then(() => true)
      .catch(() => false);
  await host.page.click('#quick');
  await host.page.click('#modal button:has-text("PowerSchool")');
  await host.page.keyboard.press('KeyM');
  await host.page.click('#modal button:has-text("Open this world to friends")');
  await until(host, 'NET.hosting');
  await host.page.keyboard.press('Escape');
  await friend.page.click('[data-tab="join"]');
  await friend.page.fill('#nick', 'Sam');
  await friend.page.dispatchEvent('#nick', 'change');
  await friend.page.click('#hosts button', { timeout: 40000 });
  await until(friend, 'G.on');
  await friend.page.click('#modal button:has-text("PowerSchool")');
  check(
    'a friend sees the same school and teachers',
    await until(friend, 'E.teachers.length === 20 && !!W.rooms.length'),
  );
  const begin = ({ page }, key) =>
    page.evaluate(async (power) => {
      const { E, P } = window.__nlc;
      const { goToClass } = await window.mod('player/class-travel.js');
      const { startDuel } = await window.mod('player/duel.js');
      P.powers = [{ key: power, name: '', level: 1, xp: 0, at: 0 }];
      P.active = 0;
      goToClass(E.teachers[0].entry);
      startDuel(E.teachers[0]);
      return !!E.duel;
    }, key);
  const both = [await begin(host, 'fire'), await begin(friend, 'water')];
  check('both battle the same teacher at once', both.every(Boolean), both);
  await until(friend, 'E.duel.countdown <= 0');
  await friend.page.evaluate(async () => {
    const { E, P } = window.__nlc;
    const { hitCreatures } = await window.mod('entities/creatures.js');
    const { noteUse } = await window.mod('player/duel.js');
    noteUse(P.powers[0]);
    hitCreatures([E.duel.foe], 9999, 'hurt', () => null);
  });
  check(
    'a friend wins a level',
    await until(friend, 'P.powers[0].level === 2 && P.wins.fire === 1 && !E.duel'),
  );
  check(
    'and the host is still battling',
    await until(host, '!!E.duel && !P.wins.fire && P.powers[0].level === 1'),
  );
  // Nothing counts before the countdown is over.
  await until(host, 'E.duel.countdown <= 0');
  await host.page.evaluate(async () => {
    const { hitFoe } = await import('/js/player/duel.js');
    hitFoe(9, 'rawspark', null, false);
  });
  check('Sparkstone beats a teacher in one hit', await until(host, '!E.duel && P.wins.fire === 1'));
  check('friends: no page errors', !host.errors.length && !friend.errors.length, [
    host.errors,
    friend.errors,
  ]);
  await Promise.all([host.close(), friend.close()]);
};

const wanted = process.argv.slice(2);
await Promise.all(
  Object.entries(parts)
    .filter(([name]) => !wanted.length || wanted.includes(name))
    .map(([name, run]) =>
      run().catch((error) => check(`${name} runs to the end`, false, String(error).slice(0, 700))),
    ),
);
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
