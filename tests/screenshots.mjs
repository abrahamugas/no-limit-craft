/*
 * Side-by-side screenshots of the published game and the modular one.
 *
 * What: renders the same scene in _released/ and src/, in pixel and in storybook graphics, and writes
 *   test-output/<build>-<mode>.png plus the average colour difference between the two builds.
 * How: same seeded page as the other tests; starts a quick-play world, builds a house and spawns a
 *   few creatures in front of the player, then takes a picture in each graphics mode.
 *   Run with `node tests/screenshots.mjs` and look at the four pictures.
 * Careful: the pictures are close but not pixel-identical. Block textures are speckled with random
 *   numbers while the page loads, and the two builds run their start-up code in a different order.
 */
import fs from 'node:fs';
import path from 'node:path';
import { openGame, ROOT } from './harness.mjs';

const OUTPUT = path.join(ROOT, 'test-output');
fs.mkdirSync(OUTPUT, { recursive: true });

const API = {
  _released: '({ run: (t) => runCommand(t), step, P })',
  src: '({ run: (t) => window.__nlc.runCommand(t), step: window.__nlc.step, P: window.__nlc.P })',
};

/** Average colour of each cell of a 24 x 15 grid over the canvas, read back in the page. */
async function grid(page, file) {
  return page.evaluate(
    async (dataUrl) => {
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 24;
      canvas.height = 15;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, 24, 15);
      return [...context.getImageData(0, 0, 24, 15).data];
    },
    'data:image/png;base64,' + fs.readFileSync(file).toString('base64'),
  );
}

const grids = {};
for (const build of ['_released', 'src']) {
  const game = await openGame(build);
  const { page } = game;
  await page.evaluate(`window.__s = ${API[build]}`);
  const say = (text, ticks = 10) =>
    page.evaluate(
      async ([command, count]) => {
        await window.__s.run(command);
        for (let i = 0; i < count; i++) window.__s.step(0.05);
      },
      [text, ticks],
    );
  await page.evaluate(() => window.__reseed(7));
  await page.click('#quick');
  await say('remove all mobs');
  await say('teleport me home');
  await say('build a small house then spawn 3 cows then spawn a dragon then spawn 2 zombies', 40);
  await say('all mobs stay', 20);
  for (const mode of ['pixel', 'storybook']) {
    await say(mode + ' graphics', 6);
    const name = build.replace('_', '') + '-' + mode;
    const file = path.join(OUTPUT, name + '.png');
    await page.screenshot({ path: file });
    grids[name] = await grid(page, file);
  }
  console.log(build, 'errors:', game.errors.length ? game.errors : 'none');
  await game.close();
}

for (const mode of ['pixel', 'storybook']) {
  const a = grids['released-' + mode];
  const b = grids['src-' + mode];
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    total += Math.abs(a[i] - b[i]);
  }
  console.log(`${mode}: average colour difference ${(total / a.length).toFixed(2)} of 255`);
}
