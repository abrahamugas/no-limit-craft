/*
 * Does the game really paint a picture?
 *
 * What: starts a world and looks at one picture in each graphics mode: it must not be empty, and the two must differ.
 * How: always paints, also with NLC_PAINT=no, which the other suites use on GitHub. Run with
 *   `node tests/paints.mjs`. Prints one line per check and exits with code 1 if any failed.
 * Careful: painting without a graphics card is slow, so keep this one short.
 */
import { openGame } from './harness.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}

const game = await openGame('src', { width: 480, height: 300, paint: true });
const { page } = game;
const run = (text) => page.evaluate((words) => window.__nlc.runCommand(words), text);

/** The colours of a 24 x 15 grid over the canvas, each as one number. */
const picture = () =>
  page.evaluate(async () => {
    window.__nlc.step(0.05);
    const small = document.createElement('canvas');
    [small.width, small.height] = [24, 15];
    const context = small.getContext('2d');
    // In the same turn as the frame, before the browser clears it.
    context.drawImage(document.querySelector('#view'), 0, 0, 24, 15);
    const { data } = context.getImageData(0, 0, 24, 15);
    return Array.from(
      { length: 24 * 15 },
      (_, i) => data[i * 4] * 65536 + data[i * 4 + 1] * 256 + data[i * 4 + 2],
    );
  });
const kinds = (colors) => new Set(colors).size;

await page.click('#quick');
await run('build a house');
await page.evaluate(() => {
  for (let i = 0; i < 20; i++) window.__nlc.step(0.05);
});
const pixel = await picture();
check('pixel graphics paint a picture', kinds(pixel) > 40, kinds(pixel));
await run('realistic mode');
const real = await picture();
check('realistic graphics paint a picture', kinds(real) > 40, kinds(real));
check('and a different one', String(real) !== String(pixel));
check('no errors while painting', !game.errors.length, game.errors);

await game.close();
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
